import { describe, expect, it, vi } from "vitest";
import { ZetaStreamError } from "../../src/core/errors.js";
import { parseSSE, ZetaStream } from "../../src/core/sse.js";

const encoder = new TextEncoder();

function byteIndexOf(haystack: Uint8Array, needle: Uint8Array): number {
  outer: for (let i = 0; i <= haystack.length - needle.length; i += 1) {
    for (let j = 0; j < needle.length; j += 1) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

function streamOf(
  chunks: Array<string | Uint8Array>,
  holdOpen = false,
): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(
          typeof chunk === "string" ? encoder.encode(chunk) : chunk,
        );
      }
      if (!holdOpen) controller.close();
    },
  });
}

async function collect<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const values: T[] = [];
  for await (const value of iterable) values.push(value);
  return values;
}

describe("parseSSE", () => {
  it("parses across chunk boundaries, CRLF, comments and ignored lines", async () => {
    const source = [
      ": keep-alive\r\n",
      "event: IGNORE\r\n",
      "id: 42\r\n",
      "retry: 100\r\n",
      "\r\n",
      'data: {"n":1}\r\n',
      "\r\n",
      'data: {"text":"こんにちは"}\n',
      "\n",
      "data: [DONE]\r\n",
      "data: not-json\r\n",
      'data: {"n":2}',
    ].join("");

    const bytes = encoder.encode(source);
    // Split inside the Japanese character and between the \r and \n of [DONE].
    const midMultibyte =
      byteIndexOf(bytes, encoder.encode("ん")) + 1;
    const crlfSplit =
      byteIndexOf(bytes, encoder.encode("data: [DONE]")) + "data: [DONE]".length;
    expect(midMultibyte).toBeGreaterThan(0);
    expect(crlfSplit).toBeGreaterThan(midMultibyte);

    const logger = { warn: vi.fn() };
    const events = await collect(
      parseSSE<Record<string, unknown>>(
        streamOf([
          bytes.slice(0, midMultibyte),
          bytes.slice(midMultibyte, crlfSplit),
          bytes.slice(crlfSplit),
        ]),
        { logger },
      ),
    );

    expect(events).toEqual([{ n: 1 }, { text: "こんにちは" }, { n: 2 }]);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn.mock.calls[0]![0]).toBe("[SSE] Failed to parse:");
  });

  it("flushes a trailing data line without a newline", async () => {
    const events = await collect(
      parseSSE(streamOf(['data: {"last":true}'])),
    );
    expect(events).toEqual([{ last: true }]);
  });

  it("skips comments, blank lines, [DONE] and non-data lines", async () => {
    const events = await collect(
      parseSSE(
        streamOf([
          "\n",
          ": keep-alive\n",
          "event: MESSAGE\n",
          "id: 7\n",
          "data: [DONE]\n",
          "\n",
          'data: {"ok":true}\n',
        ]),
      ),
    );
    expect(events).toEqual([{ ok: true }]);
  });

  it("ends silently when the stream is aborted", async () => {
    const controller = new AbortController();
    const stream = new ZetaStream<{ n: number }>(
      new Response(
        streamOf(['data: {"n":1}\n\n'], true),
      ),
      { signal: controller.signal },
    );

    const seen: Array<{ n: number }> = [];
    for await (const event of stream) {
      seen.push(event);
      controller.abort();
    }

    expect(seen).toEqual([{ n: 1 }]);
    expect(stream.aborted).toBe(true);
  });

  it("ends silently when already aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const stream = new ZetaStream(
      new Response(streamOf(['data: {"n":1}\n\n'], true)),
      { signal: controller.signal },
    );

    expect(await collect(stream)).toEqual([]);
  });

  it("aborts via ZetaStream.abort()", async () => {
    const stream = new ZetaStream<{ n: number }>(
      new Response(streamOf(['data: {"n":1}\n\n'], true)),
    );
    const seen: Array<{ n: number }> = [];
    for await (const event of stream) {
      seen.push(event);
      stream.abort();
    }
    expect(seen).toEqual([{ n: 1 }]);
  });

  it("can only be consumed once", async () => {
    const stream = new ZetaStream(new Response(streamOf(['data: {"n":1}\n\n'])));
    expect(await collect(stream)).toEqual([{ n: 1 }]);
    await expect(collect(stream)).rejects.toBeInstanceOf(ZetaStreamError);
  });

  it("throws ZetaStreamError for a non-aborted read failure", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.error(new Error("boom"));
      },
    });

    await expect(collect(parseSSE(stream))).rejects.toBeInstanceOf(
      ZetaStreamError,
    );
  });
});
