import { ZetaStreamError } from "./errors.js";
import type { Logger } from "./logger.js";

export interface ParseSSEOptions {
  signal?: AbortSignal;
  logger?: Logger;
}

interface ParsedLine<T> {
  value: T;
}

function parseLine<T>(line: string, logger?: Logger): ParsedLine<T> | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith(":")) return null;
  if (!trimmed.startsWith("data:")) return null;

  const jsonText = trimmed.slice(5).trim();
  if (!jsonText || jsonText === "[DONE]") return null;

  try {
    return { value: JSON.parse(jsonText) as T };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger?.warn?.(
      "[SSE] Failed to parse:",
      jsonText.slice(0, 200),
      message,
    );
    return null;
  }
}

/**
 * Parse an SSE byte stream (api-spec §6.2).
 *
 * - Lines are split on `\r?\n`; the trailing partial line stays buffered.
 * - Comments, blank lines and every line that does not start with `data:` are
 *   ignored (so `event:`, `id:` and `retry:` never dispatch).
 * - `[DONE]` and empty payloads are skipped.
 * - Malformed JSON is logged through `logger.warn` and skipped.
 * - Aborting `signal` cancels the reader and ends iteration without throwing.
 */
export async function* parseSSE<T = unknown>(
  stream: ReadableStream<Uint8Array>,
  options: ParseSSEOptions = {},
): AsyncGenerator<T, void, void> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  const logger = options.logger;
  const signal = options.signal;
  let buffer = "";
  let aborted = signal?.aborted === true;

  const onAbort = (): void => {
    aborted = true;
    void reader.cancel().catch(() => undefined);
  };

  if (signal) {
    if (signal.aborted) {
      await reader.cancel().catch(() => undefined);
      return;
    }
    signal.addEventListener("abort", onAbort, { once: true });
  }

  try {
    while (!aborted) {
      let result: ReadableStreamReadResult<Uint8Array>;
      try {
        result = await reader.read();
      } catch {
        if (aborted || signal?.aborted) return;
        throw new ZetaStreamError("SSE stream read failed");
      }

      if (result.done) break;

      buffer += decoder.decode(result.value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const parsed = parseLine<T>(line, logger);
        if (parsed) yield parsed.value;
      }
    }

    if (aborted) return;

    // Flush any multi-byte remainder and the final line (no trailing newline).
    buffer += decoder.decode();
    for (const line of buffer.split(/\r?\n/)) {
      const parsed = parseLine<T>(line, logger);
      if (parsed) yield parsed.value;
    }
  } finally {
    signal?.removeEventListener("abort", onAbort);
    try {
      reader.releaseLock();
    } catch {
      // The reader may already be released/cancelled.
    }
  }
}

export interface ZetaStreamOptions {
  signal?: AbortSignal;
  logger?: Logger;
}

/**
 * Single-consumption `AsyncIterable` over an SSE response, with local `abort()`.
 * Events are JSON-decoded by {@link parseSSE}; the stream is not re-iterable.
 */
export class ZetaStream<T> implements AsyncIterable<T> {
  private readonly response: Response;
  private readonly controller = new AbortController();
  private readonly logger?: Logger;
  private readonly detachExternal?: () => void;
  private consumed = false;

  constructor(response: Response, options: ZetaStreamOptions = {}) {
    this.response = response;
    this.logger = options.logger;

    const external = options.signal;
    if (external) {
      if (external.aborted) {
        this.controller.abort();
      } else {
        const onAbort = (): void => this.controller.abort();
        external.addEventListener("abort", onAbort, { once: true });
        this.detachExternal = () =>
          external.removeEventListener("abort", onAbort);
      }
    }
  }

  /** Signal that is aborted by {@link abort} or by the caller-supplied signal. */
  get signal(): AbortSignal {
    return this.controller.signal;
  }

  get aborted(): boolean {
    return this.controller.signal.aborted;
  }

  /** Stop reading; iteration ends silently. */
  abort(): void {
    this.controller.abort();
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<T, void, void> {
    if (this.consumed) {
      throw new ZetaStreamError("ZetaStream can only be consumed once");
    }
    this.consumed = true;

    try {
      const body = this.response.body;
      if (!body) {
        if (this.controller.signal.aborted) return;
        throw new ZetaStreamError("SSE response has no body");
      }
      yield* parseSSE<T>(body, {
        signal: this.controller.signal,
        logger: this.logger,
      });
    } finally {
      this.detachExternal?.();
    }
  }
}
