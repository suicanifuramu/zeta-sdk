/**
 * Scripted `fetch` mock. Each call shifts one response off the queue and records
 * the method, URL, headers and body.
 */

export interface ScriptedResponse {
  status?: number;
  headers?: Record<string, string>;
  /** Whole response body (string or bytes). Ignored when `chunks` is set. */
  body?: string | Uint8Array | null;
  /** Streamed body chunks. Strings are UTF-8 encoded. */
  chunks?: Array<string | Uint8Array>;
  /** Leave a streamed body open after the chunks (for abort tests). */
  holdOpen?: boolean;
  /** Throw this instead of returning a response (network error simulation). */
  error?: unknown;
}

export interface RecordedRequest {
  method: string;
  url: string;
  /** Header keys are preserved exactly as the client sent them. */
  headers: Record<string, string>;
  body: unknown;
}

function normalizeHeaders(headers: HeadersInit | undefined): Record<string, string> {
  if (!headers) return {};
  if (headers instanceof Headers) {
    return Object.fromEntries(headers.entries());
  }
  if (Array.isArray(headers)) {
    return Object.fromEntries(headers);
  }
  return { ...(headers as Record<string, string>) };
}

function makeResponse(script: ScriptedResponse): Response {
  const status = script.status ?? 200;
  const headers = script.headers;
  const encoder = new TextEncoder();

  if (script.chunks) {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of script.chunks ?? []) {
          controller.enqueue(
            typeof chunk === "string" ? encoder.encode(chunk) : chunk,
          );
        }
        if (!script.holdOpen) controller.close();
      },
    });
    return new Response(stream, { status, headers });
  }

  let body: BodyInit | null | undefined;
  if (script.body instanceof Uint8Array) {
    const copy = new Uint8Array(script.body.byteLength);
    copy.set(script.body);
    body = copy.buffer;
  } else {
    body = script.body;
  }
  return new Response(body ?? null, { status, headers });
}

export class MockFetch {
  readonly calls: RecordedRequest[] = [];
  private readonly responses: ScriptedResponse[];

  constructor(responses: ScriptedResponse[] = []) {
    this.responses = [...responses];
  }

  queue(...responses: ScriptedResponse[]): void {
    this.responses.push(...responses);
  }

  get remaining(): number {
    return this.responses.length;
  }

  text(index: number): string {
    const body = this.calls[index]?.body;
    return typeof body === "string" ? body : "";
  }

  json(index: number): unknown {
    const text = this.text(index);
    return text ? (JSON.parse(text) as unknown) : undefined;
  }

  formData(index: number): FormData {
    const body = this.calls[index]?.body;
    if (!(body instanceof FormData)) {
      throw new Error(`Call ${index} has no FormData body`);
    }
    return body;
  }

  fetch = async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const script = this.responses.shift();
    if (!script) {
      throw new Error("MockFetch: no scripted response left");
    }

    const url =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    this.calls.push({
      method: init?.method ?? "GET",
      url,
      headers: normalizeHeaders(init?.headers),
      body: init?.body ?? null,
    });

    if (script.error !== undefined) throw script.error;
    return makeResponse(script);
  };
}

export function createMockFetch(responses: ScriptedResponse[] = []): MockFetch {
  return new MockFetch(responses);
}
