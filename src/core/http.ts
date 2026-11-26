import {
  ZetaApiError,
  ZetaStreamError,
} from "./errors.js";
import type { HeaderContext } from "./headers.js";
import { buildCommonHeaders } from "./headers.js";
import type { Logger } from "./logger.js";
import { createClientState } from "./state.js";
import type { ClientState } from "./state.js";
import type { TokenManager } from "./tokens.js";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type QueryScalar = string | number | boolean;
export type QueryValue =
  | QueryScalar
  | null
  | undefined
  | readonly QueryScalar[];
export type QueryParams = Record<string, QueryValue>;

export interface HttpRequestOptions {
  query?: QueryParams;
  /** JSON-serialized when present. `null`/`undefined` means "no body". */
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Defaults to true. When false no token is ensured and no Authorization is sent. */
  auth?: boolean;
}

export type HttpMultipartOptions = Omit<HttpRequestOptions, "body">;

export interface HttpStreamOptions {
  query?: QueryParams;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export interface HttpClientOptions {
  baseUrl: string;
  fetch: typeof fetch;
  tokens: TokenManager;
  headers: HeaderContext;
  /** Shared per-client state (gender, ...). A fresh one is created when omitted. */
  state?: ClientState;
  extraHeaders?: Record<string, string>;
  logger?: Logger;
  onAppVersionChange?: (version: string) => void;
}

interface ExecuteOptions {
  headers?: Record<string, string>;
  signal?: AbortSignal;
  auth: boolean;
}

function hasHeader(headers: Record<string, string>, name: string): boolean {
  const lower = name.toLowerCase();
  return Object.keys(headers).some((key) => key.toLowerCase() === lower);
}

function appendQuery(
  parts: string[],
  key: string,
  value: QueryScalar,
): void {
  parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
}

/**
 * Serializes the query with `encodeURIComponent` (space -> `%20`, never `+`),
 * matching the reference client rather than `URLSearchParams`.
 */
function buildPath(path: string, query?: QueryParams): string {
  if (!query) return path;
  const parts: string[] = [];
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    if (typeof value === "object") {
      for (const item of value) appendQuery(parts, key, item);
      continue;
    }
    appendQuery(parts, key, value);
  }
  if (parts.length === 0) return path;
  return `${path}${path.includes("?") ? "&" : "?"}${parts.join("&")}`;
}

function parseErrorBody(text: string): {
  code: string | null;
  message: string | null;
} {
  try {
    const body: unknown = JSON.parse(text);
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return { code: null, message: null };
    }
    const record = body as Record<string, unknown>;
    return {
      code: typeof record.code === "string" ? record.code : null,
      message: typeof record.message === "string" ? record.message : null,
    };
  } catch {
    return { code: null, message: null };
  }
}

/** Returns the minimum app version when the body is an APP_UPDATE_REQUIRED error. */
function getRequiredMinVersion(text: string): string | null {
  try {
    const body: unknown = JSON.parse(text);
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return null;
    }
    const record = body as { code?: unknown; data?: unknown };
    if (record.code !== "APP_UPDATE_REQUIRED") return null;

    let data: unknown = record.data;
    if (typeof data === "string") data = JSON.parse(data);
    if (typeof data !== "object" || data === null || Array.isArray(data)) {
      return null;
    }
    const minVersion = (data as { minimumRequiredVersion?: unknown })
      .minimumRequiredVersion;
    return typeof minVersion === "string" && minVersion ? minVersion : null;
  } catch {
    return null;
  }
}

function truncate(text: string): string {
  return text.slice(0, 160);
}

/**
 * Transport layer shared by every resource: common headers, auth, query
 * serialization, the one-shot 401 retry, the one-shot APP_UPDATE_REQUIRED retry
 * and the standard error shape.
 */
export class HttpClient {
  readonly tokens: TokenManager;
  /** Mutable per-client state shared with the resources (gender, ...). */
  readonly state: ClientState;
  /** Logger supplied to the client; resources pass it to `ZetaStream` for SSE warnings. */
  readonly logger?: Logger;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly headerContext: HeaderContext;
  private readonly extraHeaders: Record<string, string>;
  private readonly onAppVersionChange?: (version: string) => void;

  constructor(options: HttpClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.fetchImpl = options.fetch;
    this.tokens = options.tokens;
    this.headerContext = options.headers;
    this.state = options.state ?? createClientState();
    this.extraHeaders = options.extraHeaders ?? {};
    this.logger = options.logger;
    this.onAppVersionChange = options.onAppVersionChange;
  }

  /** Version currently sent as `x-client-version` (auto-bumped on APP_UPDATE_REQUIRED). */
  get appVersion(): string {
    return this.headerContext.appVersion;
  }

  /** JSON request. Empty successful bodies resolve to `{}`. */
  async request<T>(
    method: HttpMethod,
    path: string,
    options: HttpRequestOptions = {},
  ): Promise<T> {
    const hasBody = options.body !== undefined && options.body !== null;
    const body = hasBody ? JSON.stringify(options.body) : undefined;
    return this.execute<T>(
      method,
      buildPath(path, options.query),
      body,
      {
        headers: options.headers,
        signal: options.signal,
        auth: options.auth !== false,
      },
      // The reference post/put/patch/del helpers always set this header, even
      // without a body; GET never does.
      method === "GET" ? null : "application/json",
    );
  }

  /** Multipart request. Never sets Content-Type (the runtime adds the boundary). */
  async multipart<T>(
    method: HttpMethod,
    path: string,
    form: FormData,
    options: HttpMultipartOptions = {},
  ): Promise<T> {
    return this.execute<T>(
      method,
      buildPath(path, options.query),
      form,
      {
        headers: options.headers,
        signal: options.signal,
        auth: options.auth !== false,
      },
      null,
    );
  }

  /**
   * Opens an SSE request (`accept: text/event-stream`) and returns the raw
   * `Response`. Use `new ZetaStream(response, { signal })` to iterate events.
   */
  async stream(
    path: string,
    body?: unknown,
    options: HttpStreamOptions = {},
  ): Promise<Response> {
    const requestPath = buildPath(path, options.query);
    const payload = body === undefined ? undefined : JSON.stringify(body);
    let authRetried = false;
    let versionRetried = false;

    while (true) {
      const token = await this.tokens.ensureAccessToken();
      const headers = this.buildHeaders(options.headers, token, "application/json");
      headers.accept = "text/event-stream";

      const response = await this.fetchImpl(`${this.baseUrl}${requestPath}`, {
        method: "POST",
        headers,
        body: payload,
        signal: options.signal,
      });

      if (response.status === 401 && !authRetried) {
        authRetried = true;
        await response.text().catch(() => "");
        await this.tokens.handleUnauthorized(token);
        continue;
      }

      if (response.status === 400 && !versionRetried) {
        const text = await response.text().catch(() => "");
        const minVersion = getRequiredMinVersion(text);
        if (minVersion && minVersion !== this.headerContext.appVersion) {
          versionRetried = true;
          this.setAppVersion(minVersion);
          continue;
        }
        throw this.streamError(requestPath, 400, text);
      }

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw this.streamError(requestPath, response.status, text);
      }

      return response;
    }
  }

  /** `token` is the access token returned by `ensureAccessToken()`, or null for `auth: false`. */
  private buildHeaders(
    perCall: Record<string, string> | undefined,
    token: string | null,
    contentType: string | null,
  ): Record<string, string> {
    const headers: Record<string, string> = {
      ...buildCommonHeaders(this.headerContext),
      ...this.extraHeaders,
      ...perCall,
    };

    if (contentType && !hasHeader(headers, "content-type")) {
      headers["Content-Type"] = contentType;
    }

    if (token) headers.Authorization = `Bearer ${token}`;

    return headers;
  }

  private async execute<T>(
    method: HttpMethod,
    path: string,
    body: BodyInit | undefined,
    options: ExecuteOptions,
    contentType: string | null,
  ): Promise<T> {
    let authRetried = false;
    let versionRetried = false;

    while (true) {
      const token = options.auth ? await this.tokens.ensureAccessToken() : null;
      const headers = this.buildHeaders(options.headers, token, contentType);

      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers,
        body,
        signal: options.signal,
      });

      if (response.status === 401 && options.auth && !authRetried) {
        authRetried = true;
        this.logger?.debug?.("[http] 401 received; refreshing token");
        await response.text().catch(() => "");
        await this.tokens.handleUnauthorized(token);
        continue;
      }

      if (response.status === 400 && !versionRetried) {
        const text = await response.text().catch(() => "");
        const minVersion = getRequiredMinVersion(text);
        if (minVersion && minVersion !== this.headerContext.appVersion) {
          versionRetried = true;
          this.setAppVersion(minVersion);
          continue;
        }
        throw this.apiError(method, path, 400, text);
      }

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw this.apiError(method, path, response.status, text);
      }

      const text = await response.text();
      return (text ? JSON.parse(text) : {}) as T;
    }
  }

  private setAppVersion(version: string): void {
    const previous = this.headerContext.appVersion;
    if (previous === version) return;
    this.headerContext.appVersion = version;
    this.logger?.debug?.(
      `[http] app version updated: ${previous} -> ${version}`,
    );
    this.onAppVersionChange?.(version);
  }

  /**
   * SSE failures keep the spec message format (`POST path -> status`, with the
   * body only on 400) but still expose the parsed `code`/`serverMessage`.
   */
  private streamError(
    path: string,
    status: number,
    text: string,
  ): ZetaStreamError {
    const parsed = parseErrorBody(text);
    const message =
      status === 400
        ? `POST ${path} -> 400: ${truncate(text)}`
        : `POST ${path} -> ${status}`;
    return new ZetaStreamError(message, {
      path,
      status,
      code: parsed.code,
      serverMessage: parsed.message,
      body: text,
    });
  }

  private apiError(
    method: HttpMethod,
    path: string,
    status: number,
    text: string,
  ): ZetaApiError {
    const parsed = parseErrorBody(text);
    const message =
      status === 400
        ? `${method} ${path} -> 400: ${truncate(text)}`
        : `${method} ${path} -> ${status}${text ? `: ${truncate(text)}` : ""}`;
    return new ZetaApiError(message, {
      status,
      code: parsed.code,
      serverMessage: parsed.message,
      body: text,
      method,
      path,
    });
  }
}
