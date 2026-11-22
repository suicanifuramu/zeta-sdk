import { describe, expect, it, vi } from "vitest";
import { MessagesResource } from "../../src/resources/messages.js";
import { makeAccessToken } from "../helpers/jwt.js";
import { TEST_BASE_URL, createTestHttp } from "../helpers/client.js";
import { createMockFetch } from "../helpers/mock-fetch.js";
import type { ScriptedResponse } from "../helpers/mock-fetch.js";

const TOKEN = makeAccessToken(60 * 60 * 1000);

function setup(responses: ScriptedResponse[]) {
  const mock = createMockFetch(responses);
  const { http } = createTestHttp({ mock, accessToken: TOKEN });
  return { mock, messages: new MessagesResource(http) };
}

function url(path: string): string {
  return `${TEST_BASE_URL}${path}`;
}

function sse(value: unknown): string {
  return `data: ${JSON.stringify(value)}\n\n`;
}

async function collect<T>(iterable: AsyncIterable<T>): Promise<T[]> {
  const values: T[] = [];
  for await (const value of iterable) values.push(value);
  return values;
}

describe("MessagesResource", () => {
  it("lists the latest messages with the default limit", async () => {
    const body = { messages: [{ id: "m1", roomId: "room-1", text: "hi" }] };
    const { mock, messages } = setup([{ body: JSON.stringify(body) }]);

    const result = await messages.list("room-1");

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(url("/v1/rooms/room-1/messages?limit=30"));
    expect(mock.calls[0]!.body).toBeNull();
  });

  it("lists older messages with a room-prefixed cursor", async () => {
    const { mock, messages } = setup([{ body: "{}" }]);

    await messages.list("room-1", { limit: 10, cursor: "msg-9" });

    expect(mock.calls[0]!.url).toBe(
      url("/v1/rooms/room-1/messages?limit=10&cursor=room-1%3Amsg-9"),
    );
  });

  it("opens the send stream with the TEXT body and returns a ZetaStream", async () => {
    const { mock, messages } = setup([
      { chunks: [sse({ chunkMessage: { contents: [{ text: "partial" }] } })] },
    ]);

    const stream = await messages.stream("room-1", { text: "hello" });
    const events = await collect(stream);

    expect(events).toEqual([{ chunkMessage: { contents: [{ text: "partial" }] } }]);
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(url("/v1/rooms/room-1/messages/stream"));
    expect(mock.calls[0]!.headers.accept).toBe("text/event-stream");
    expect(mock.calls[0]!.headers["Content-Type"]).toBe("application/json");
    expect(mock.json(0)).toEqual({ type: "TEXT", text: "hello" });
  });

  it("opens the regenerate stream with no body", async () => {
    const { mock, messages } = setup([{ chunks: [sse({ event: "PING" })] }]);

    const stream = await messages.regenerateStream("room-1", "msg-1");
    const events = await collect(stream);

    expect(events).toEqual([{ event: "PING" }]);
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(
      url("/v1/rooms/room-1/messages/msg-1/candidates/stream"),
    );
    expect(mock.calls[0]!.body).toBeNull();
  });

  it("send assembles cumulative chunk contents and lets replyMessage override them", async () => {
    const onEvent = vi.fn();
    const reply = {
      id: "m2",
      roomId: "room-1",
      senderId: "bot",
      text: "Hello",
      contents: [{ text: "Hello", position: "LEFT" }],
    };
    const { mock, messages } = setup([
      {
        chunks: [
          sse({ chunkMessage: { contents: [{ text: "He" }] } }),
          sse({ chunkMessage: { contents: [{ text: "Hello" }] } }),
          sse({ replyMessage: reply }),
        ],
      },
    ]);

    const result = await messages.send("room-1", { text: "hi" }, { onEvent });

    expect(result).toEqual({
      message: reply,
      contents: [{ text: "Hello", position: "LEFT" }],
      error: null,
      events: 3,
    });
    expect(onEvent).toHaveBeenCalledTimes(3);
    expect(onEvent.mock.calls[1]![0]).toEqual({
      chunkMessage: { contents: [{ text: "Hello" }] },
    });
    expect(mock.calls[0]!.url).toBe(url("/v1/rooms/room-1/messages/stream"));
    expect(mock.json(0)).toEqual({ type: "TEXT", text: "hi" });
  });

  it("send keeps the last chunk when no replyMessage arrives", async () => {
    const { messages } = setup([
      {
        chunks: [
          sse({ chunkMessage: { contents: [{ text: "a" }] } }),
          sse({ chunkMessage: { contents: [{ text: "ab" }] } }),
        ],
      },
    ]);

    const result = await messages.send("room-1", { text: "hi" });

    expect(result).toEqual({
      message: null,
      contents: [{ text: "ab" }],
      error: null,
      events: 2,
    });
  });

  it.each([
    ["ERROR event", { event: "ERROR" }],
    ["CHAT_ERROR type", { type: "CHAT_ERROR" }],
  ])("send reports a streamed %s", async (_label, failure) => {
    const { messages } = setup([{ chunks: [sse(failure)] }]);

    const result = await messages.send("room-1", { text: "hi" });

    expect(result.error).toEqual(failure);
    expect(result.message).toBeNull();
    expect(result.contents).toEqual([]);
    expect(result.events).toBe(1);
  });

  it("send ends silently when the caller aborts mid-stream", async () => {
    const controller = new AbortController();
    const onEvent = vi.fn(() => controller.abort());
    const { messages } = setup([
      {
        chunks: [
          sse({ chunkMessage: { contents: [{ text: "one" }] } }),
          sse({ chunkMessage: { contents: [{ text: "two" }] } }),
        ],
        holdOpen: true,
      },
    ]);

    const result = await messages.send(
      "room-1",
      { text: "hi" },
      { signal: controller.signal, onEvent },
    );

    expect(controller.signal.aborted).toBe(true);
    expect(onEvent).toHaveBeenCalledTimes(1);
    expect(result.events).toBe(1);
    expect(result.error).toBeNull();
    expect(result.contents).toEqual([{ text: "one" }]);
  });

  it("send ends silently when the request is aborted before the stream opens", async () => {
    const controller = new AbortController();
    controller.abort();
    const { messages } = setup([{ error: new Error("aborted") }]);

    const result = await messages.send(
      "room-1",
      { text: "hi" },
      { signal: controller.signal },
    );

    expect(result).toEqual({
      message: null,
      contents: [],
      error: null,
      events: 0,
    });
  });

  it("regenerate ends silently when the request is aborted before the stream opens", async () => {
    const controller = new AbortController();
    controller.abort();
    const { messages } = setup([{ error: new Error("aborted") }]);

    const result = await messages.regenerate("room-1", "msg-1", {
      signal: controller.signal,
    });

    expect(result).toEqual({
      message: null,
      contents: [],
      error: null,
      events: 0,
      candidate: null,
      postProcessError: null,
    });
  });

  it("regenerate selects the newest candidate and applies its contents", async () => {
    const reply = {
      id: "m2",
      roomId: "room-1",
      senderId: "bot",
      text: "streamed",
    };
    const newest = {
      id: "c2",
      text: "new",
      contents: [{ text: "new", position: "LEFT" }],
    };
    const { mock, messages } = setup([
      {
        chunks: [
          sse({ chunkMessage: { contents: [{ text: "streamed" }] } }),
          sse({ replyMessage: reply }),
        ],
      },
      {
        body: JSON.stringify({
          candidates: [{ id: "c1", text: "old" }, newest],
        }),
      },
      { body: JSON.stringify({ success: true }) },
    ]);

    const result = await messages.regenerate("room-1", "msg-1");

    expect(result.message).toEqual(reply);
    expect(result.error).toBeNull();
    expect(result.events).toBe(2);
    expect(result.candidate).toEqual(newest);
    expect(result.contents).toEqual([{ text: "new", position: "LEFT" }]);
    expect(result.postProcessError).toBeNull();
    expect(mock.calls[0]!.url).toBe(
      url("/v1/rooms/room-1/messages/msg-1/candidates/stream"),
    );
    expect(mock.calls[1]!.method).toBe("GET");
    expect(mock.calls[1]!.url).toBe(
      url("/v1/rooms/room-1/messages/msg-1/candidates?limit=100"),
    );
    expect(mock.calls[2]!.method).toBe("PUT");
    expect(mock.calls[2]!.url).toBe(url("/v1/rooms/room-1/messages/msg-1"));
    expect(mock.json(2)).toEqual({ type: "CANDIDATE", candidateId: "c2" });
  });

  it("regenerate wraps a plain-string candidate content as LEFT text", async () => {
    const { messages } = setup([
      { chunks: [sse({ chunkMessage: { contents: [{ text: "streamed" }] } })] },
      {
        body: JSON.stringify({
          candidates: [{ id: "c1", text: "plain", content: "plain" }],
        }),
      },
      { body: JSON.stringify({ success: true }) },
    ]);

    const result = await messages.regenerate("room-1", "msg-1");

    expect(result.contents).toEqual([{ text: "plain", position: "LEFT" }]);
    expect(result.candidate?.id).toBe("c1");
  });

  it("regenerate skips candidate selection when selectNewest is false", async () => {
    const { mock, messages } = setup([
      { chunks: [sse({ chunkMessage: { contents: [{ text: "a" }] } })] },
    ]);

    const result = await messages.regenerate("room-1", "msg-1", {
      selectNewest: false,
    });

    expect(result.candidate).toBeNull();
    expect(result.contents).toEqual([{ text: "a" }]);
    expect(mock.calls).toHaveLength(1);
  });

  it("regenerate does not select candidates after a stream error", async () => {
    const { mock, messages } = setup([
      { chunks: [sse({ event: "ERROR" })] },
    ]);

    const result = await messages.regenerate("room-1", "msg-1");

    expect(result.error).toEqual({ event: "ERROR" });
    expect(result.candidate).toBeNull();
    expect(mock.calls).toHaveLength(1);
  });

  it("lists candidates with the default limit", async () => {
    const body = { candidates: [{ id: "c1", text: "a" }] };
    const { mock, messages } = setup([{ body: JSON.stringify(body) }]);

    const result = await messages.getCandidates("room-1", "msg-1");

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(
      url("/v1/rooms/room-1/messages/msg-1/candidates?limit=100"),
    );
  });

  it("selects a candidate", async () => {
    const body = { success: true, message: { id: "msg-1" } };
    const { mock, messages } = setup([{ body: JSON.stringify(body) }]);

    const result = await messages.selectCandidate("room-1", "msg-1", "c2");

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("PUT");
    expect(mock.calls[0]!.url).toBe(url("/v1/rooms/room-1/messages/msg-1"));
    expect(mock.json(0)).toEqual({ type: "CANDIDATE", candidateId: "c2" });
  });

  it("edits a candidate with an explicit requestId", async () => {
    const body = { success: true, message: { id: "msg-1" } };
    const { mock, messages } = setup([{ body: JSON.stringify(body) }]);

    const result = await messages.edit("room-1", "msg-1", "c1", "edited", {
      requestId: "req-1",
    });

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("PUT");
    expect(mock.calls[0]!.url).toBe(
      url("/v1/rooms/room-1/messages/msg-1/candidates/c1"),
    );
    expect(mock.json(0)).toEqual({ requestId: "req-1", text: "edited" });
  });

  it("deletes messages from a pointer", async () => {
    const body = { success: true, deletedCount: 3 };
    const { mock, messages } = setup([{ body: JSON.stringify(body) }]);

    const result = await messages.delete("room-1", "msg-5");

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("DELETE");
    expect(mock.calls[0]!.url).toBe(url("/v1/rooms/room-1/room-messages"));
    expect(mock.json(0)).toEqual({
      messagePointer: { messageId: "msg-5", roomId: "room-1" },
    });
  });
});
