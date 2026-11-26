/** Base class for every error thrown by the SDK. */
export class ZetaError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = new.target.name;
  }
}

export interface ZetaApiErrorInit {
  status: number;
  code: string | null;
  serverMessage: string | null;
  /** Raw response body (already truncated for `message`, kept whole here). */
  body: string;
  method: string;
  path: string;
}

/** Non-2xx response from a JSON/multipart request. */
export class ZetaApiError extends ZetaError {
  readonly status: number;
  readonly code: string | null;
  readonly serverMessage: string | null;
  readonly body: string;
  readonly method: string;
  readonly path: string;

  constructor(message: string, init: ZetaApiErrorInit) {
    super(message);
    this.status = init.status;
    this.code = init.code;
    this.serverMessage = init.serverMessage;
    this.body = init.body;
    this.method = init.method;
    this.path = init.path;
  }
}

export interface ZetaAuthErrorInit {
  status?: number;
  cause?: unknown;
}

/** Token refresh failed, or no credentials are available. */
export class ZetaAuthError extends ZetaError {
  readonly status?: number;

  constructor(message: string, options: ZetaAuthErrorInit = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    if (options.status !== undefined) this.status = options.status;
  }
}

/** Persistence sinks that can fail after a refresh. */
export type TokenPersistSink = "store" | "onTokens";

export interface ZetaTokenPersistErrorInit {
  tokens: { accessToken: string | null; refreshToken: string | null };
  failed: readonly TokenPersistSink[];
  storeError?: unknown;
  callbackError?: unknown;
}

/**
 * A refresh succeeded but the rotated tokens could not be persisted.
 *
 * The server has already invalidated the previous refresh token, so the only
 * valid copy lives in memory (`client.auth`) and on this error's `tokens`
 * property. `tokens` is non-enumerable so it does not show up in
 * `JSON.stringify` or default `console.log` output. Until `auth.flush()`
 * succeeds (or `auth.markPersisted()` is called after saving `tokens`
 * yourself), every authenticated request fails with this error instead of
 * running on credentials that would be lost when the process exits.
 *
 * Not a `ZetaAuthError` on purpose: generic "re-login" handling must not
 * swallow it.
 */
export class ZetaTokenPersistError extends ZetaError {
  declare readonly tokens: {
    readonly accessToken: string | null;
    readonly refreshToken: string | null;
  };
  readonly failed: readonly TokenPersistSink[];
  readonly storeError?: unknown;
  readonly callbackError?: unknown;

  constructor(message: string, init: ZetaTokenPersistErrorInit) {
    const cause = init.failed.includes("store")
      ? init.storeError
      : init.callbackError;
    super(message, { cause });
    Object.defineProperty(this, "tokens", {
      value: Object.freeze({
        accessToken: init.tokens.accessToken,
        refreshToken: init.tokens.refreshToken,
      }),
      enumerable: false,
      writable: false,
      configurable: false,
    });
    this.failed = Object.freeze([...init.failed]);
    if (init.failed.includes("store")) this.storeError = init.storeError;
    if (init.failed.includes("onTokens")) this.callbackError = init.callbackError;
  }
}

export interface ZetaStreamErrorInit {
  path?: string;
  status?: number;
  /** Parsed body `code` when it is a string. */
  code?: string | null;
  /** Parsed body `message` when it is a string. */
  serverMessage?: string | null;
  body?: string;
  cause?: unknown;
}

/** An SSE request failed before/while streaming. */
export class ZetaStreamError extends ZetaError {
  readonly path?: string;
  readonly status?: number;
  readonly code: string | null;
  readonly serverMessage: string | null;
  readonly body?: string;

  constructor(message: string, options: ZetaStreamErrorInit = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    if (options.path !== undefined) this.path = options.path;
    if (options.status !== undefined) this.status = options.status;
    this.code = options.code ?? null;
    this.serverMessage = options.serverMessage ?? null;
    if (options.body !== undefined) this.body = options.body;
  }
}

/**
 * Client-side validation failed before a request was sent. `issues` holds one
 * message per invalid field; `message` joins them with `"; "`.
 */
export class ZetaValidationError extends ZetaError {
  readonly issues: readonly string[];

  constructor(issues: readonly string[], message?: string) {
    super(message ?? `Invalid request: ${issues.join("; ")}`);
    this.issues = issues;
  }
}
