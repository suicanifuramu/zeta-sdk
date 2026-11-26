import { ZetaAuthError, ZetaTokenPersistError } from "./errors.js";
import type { TokenPersistSink } from "./errors.js";
import { decodeJwtPayload, getTokenExpiry, normalizeBearerToken } from "./jwt.js";
import type { Logger } from "./logger.js";
import type { StoredTokens, TokenStore } from "./storage.js";
import { MemoryTokenStore } from "./storage.js";

/** Credentials accepted by {@link parseCredentials}. */
export interface ParsedCredentials {
  accessToken?: string;
  refreshToken?: string;
  deviceId?: string;
}

function decodeCookieValue(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function nonEmpty(value: string | undefined | null): string | undefined {
  const trimmed = typeof value === "string" ? value.trim() : "";
  return trimmed ? trimmed : undefined;
}

/**
 * Port of the reference client's `importTokens` / `readJsonToken`.
 *
 * Accepts a cookie-style string (`REFRESH_TOKEN=…; DEVICE_ID=…`), a JSON object
 * (`accessToken` / `refreshToken` / `deviceId`, snake_case variants accepted), or a
 * bare token. A bare value with exactly three dot-separated parts is treated as an
 * access token, anything else as a refresh token.
 */
export function parseCredentials(input: string): ParsedCredentials {
  const text = String(input ?? "").trim();
  if (!text) return {};

  if (/REFRESH_TOKEN=|TOKEN=|DEVICE_ID=/i.test(text)) {
    const values: Record<string, string> = {};
    for (const part of text.split(";")) {
      const [rawKey, ...rawValue] = part.trim().split("=");
      const key = rawKey?.trim();
      const value = rawValue.join("=").trim();
      if (key && value) values[key] = decodeCookieValue(value);
    }

    const parsed: ParsedCredentials = {};
    const accessToken =
      nonEmpty(values.TOKEN) ?? nonEmpty(values.token) ?? nonEmpty(values.accessToken);
    const refreshToken =
      nonEmpty(values.REFRESH_TOKEN) ??
      nonEmpty(values.refresh_token) ??
      nonEmpty(values.refreshToken);
    const deviceId =
      nonEmpty(values.DEVICE_ID) ??
      nonEmpty(values.device_id) ??
      nonEmpty(values.deviceId);

    if (accessToken) parsed.accessToken = normalizeBearerToken(accessToken);
    if (refreshToken) parsed.refreshToken = normalizeBearerToken(refreshToken);
    if (deviceId) parsed.deviceId = deviceId;
    return parsed;
  }

  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== "object" || value === null || Array.isArray(value)) {
      return {};
    }
    const record = value as Record<string, unknown>;
    const parsed: ParsedCredentials = {};
    const accessToken = nonEmpty(
      (record.accessToken ?? record.access_token) as string | undefined,
    );
    const refreshToken = nonEmpty(
      (record.refreshToken ?? record.refresh_token) as string | undefined,
    );
    const deviceId = nonEmpty(
      (record.deviceId ?? record.device_id) as string | undefined,
    );

    if (accessToken) parsed.accessToken = normalizeBearerToken(accessToken);
    if (refreshToken) parsed.refreshToken = normalizeBearerToken(refreshToken);
    if (deviceId) parsed.deviceId = deviceId;
    return parsed;
  } catch {
    const token = normalizeBearerToken(text);
    if (!token) return {};
    if (token.split(".").length === 3) return { accessToken: token };
    return { refreshToken: token };
  }
}

export interface RefreshTokenResponse {
  accessToken?: string;
  refreshToken?: string;
}

/**
 * Called after every successful refresh with the pair that must be persisted.
 * A throw/rejection is a persistence failure (`ZetaTokenPersistError`).
 * `accessToken` is `null` only when the server rotated the refresh token but
 * returned no access token.
 */
export type TokensHandler = (tokens: StoredTokens) => void | Promise<void>;

/**
 * `"auto"` refreshes when needed. `"never"` never spends the refresh token: an
 * expired access token is re-read from the store (another process may have
 * refreshed it) and otherwise fails with `ZetaAuthError`.
 */
export type RefreshPolicy = "auto" | "never";

export interface TokenManagerOptions {
  deviceId: string;
  /** Defaults to an empty (non-persistent) `MemoryTokenStore`. */
  store?: TokenStore;
  fetch: typeof fetch;
  baseUrl: string;
  /** Common headers for `POST /v1/auth/tokens`; requires no Authorization. */
  commonHeaders: () => Record<string, string>;
  /** Stored account gender for `getState()`; `""` when unknown. */
  getGender?: () => string;
  onTokens?: TokensHandler;
  /** Defaults to `"auto"`. */
  refreshPolicy?: RefreshPolicy;
  /**
   * Allow refreshing although neither the store is persistent nor `onTokens` is
   * set. The rotated refresh token is then lost when the process exits.
   */
  unsafeEphemeralRefresh?: boolean;
  logger?: Logger;
}

export interface AuthState {
  hasAccessToken: boolean;
  hasRefreshToken: boolean;
  deviceId: string;
  expiresAt: number;
  expiresInSeconds: number;
  userId: string;
  timezone: string;
  country: string;
  /**
   * Stored account gender (`GET /v1/users/me`), uppercased; `""` when unknown.
   * The reference keeps this in `localStorage`; the SDK keeps it on the client.
   */
  gender: string;
  refreshPolicy: RefreshPolicy;
  /** Rotated tokens are only in memory; authenticated requests are blocked until `flush()`. */
  persistPending: boolean;
}

interface PendingPersist {
  tokens: StoredTokens;
  failed: TokenPersistSink[];
}

type RefreshOutcome =
  | { ok: true; data: RefreshTokenResponse }
  | { ok: false; status: number };

const REFRESH_MARGIN_MS = 10 * 60 * 1000;
const ENSURE_MARGIN_MS = 30 * 1000;
const EMPTY_TOKENS: StoredTokens = Object.freeze({
  accessToken: null,
  refreshToken: null,
});

function stringClaim(
  payload: Record<string, unknown> | null,
  key: string,
): string {
  const value = payload?.[key];
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

function expiresAfter(token: string | null, marginMs: number): token is string {
  return Boolean(token) && getTokenExpiry(token ?? "") > Date.now() + marginMs;
}

function cleanToken(value: unknown): string | null {
  return typeof value === "string" ? normalizeBearerToken(value) || null : null;
}

function sanitizeTokens(value: Partial<StoredTokens> | null | undefined): StoredTokens {
  return {
    accessToken: cleanToken(value?.accessToken),
    refreshToken: cleanToken(value?.refreshToken),
  };
}

function isPromiseLike<T>(value: T | PromiseLike<T>): value is PromiseLike<T> {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { then?: unknown }).then === "function"
  );
}

/**
 * Owns the access/refresh token lifecycle.
 *
 * Zeta refresh tokens are single-use, so the manager is fail-closed:
 *
 * - it refuses to refresh unless the rotated tokens have a durable destination
 *   (persistent store or `onTokens`);
 * - every refresh runs as reload -> refresh -> save inside the store lock, so
 *   tokens rotated by another process are reused instead of spending a dead one;
 * - a failed save keeps the new tokens in memory and blocks authenticated
 *   requests until `flush()` succeeds;
 * - a rejected refresh token (401/403) is never deleted from the store.
 */
export class TokenManager {
  private readonly deviceId: string;
  private readonly store: TokenStore;
  private readonly fetchImpl: typeof fetch;
  private readonly baseUrl: string;
  private readonly commonHeaders: () => Record<string, string>;
  private readonly getGender?: () => string;
  private readonly onTokens?: TokensHandler;
  private readonly refreshPolicy: RefreshPolicy;
  private readonly unsafeEphemeralRefresh: boolean;
  private readonly logger?: Logger;

  private cache: StoredTokens = { ...EMPTY_TOKENS };
  private loaded = false;
  private loadPromise: Promise<void> | null = null;
  private refreshPromise: Promise<string> | null = null;
  private flushPromise: Promise<void> | null = null;
  private pending: PendingPersist | null = null;
  /** Refresh token the server rejected; ignored when the store still returns it. */
  private rejectedRefreshToken: string | null = null;

  constructor(options: TokenManagerOptions) {
    this.deviceId = options.deviceId;
    this.store = options.store ?? new MemoryTokenStore();
    this.fetchImpl = options.fetch;
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.commonHeaders = options.commonHeaders;
    this.getGender = options.getGender;
    this.onTokens = options.onTokens;
    this.refreshPolicy = options.refreshPolicy ?? "auto";
    this.unsafeEphemeralRefresh = options.unsafeEphemeralRefresh === true;
    this.logger = options.logger;
    this.startInitialLoad();
  }

  /** Device id sent as `x-sticky` and in the refresh body. */
  getDeviceId(): string {
    return this.deviceId;
  }

  /** In-memory access token (`null` before the store has been loaded). */
  getAccessToken(): string | null {
    return this.cache.accessToken;
  }

  /** In-memory refresh token (`null` before load or after the server rejected it). */
  getRefreshToken(): string | null {
    return this.cache.refreshToken;
  }

  getState(): AuthState {
    const accessToken = this.cache.accessToken;
    const payload = decodeJwtPayload(accessToken ?? "");
    const expiresAt = getTokenExpiry(accessToken ?? "");
    return {
      hasAccessToken: Boolean(accessToken),
      hasRefreshToken: Boolean(this.cache.refreshToken),
      deviceId: this.deviceId,
      expiresAt,
      expiresInSeconds: expiresAt
        ? Math.max(0, Math.floor((expiresAt - Date.now()) / 1000))
        : 0,
      userId: stringClaim(payload, "uid") || stringClaim(payload, "sub"),
      timezone: stringClaim(payload, "tz"),
      country: stringClaim(payload, "cty"),
      gender: this.getGender ? this.getGender() : "",
      refreshPolicy: this.refreshPolicy,
      persistPending: this.pending !== null,
    };
  }

  /**
   * Re-read the store into memory and return a copy. While a persist is
   * pending the in-memory tokens are newer than the store and are kept.
   */
  async load(): Promise<StoredTokens> {
    const tokens = await this.readStore();
    this.adopt(tokens);
    this.loaded = true;
    return { ...this.cache };
  }

  /** Returns a valid access token, refreshing when it expires within 30 seconds. */
  async ensureAccessToken(): Promise<string> {
    await this.ensureLoaded();
    if (this.pending) await this.flush();
    const accessToken = this.cache.accessToken;
    if (expiresAfter(accessToken, ENSURE_MARGIN_MS)) return accessToken;
    return this.refresh();
  }

  /**
   * Refresh the access token. Concurrent callers share one request.
   *
   * When `force` is false and the current token has more than ten minutes left it
   * is returned without a network call. Either way a token that another process
   * stored in the meantime is reused instead of refreshing again.
   */
  refresh(options: { force?: boolean } = {}): Promise<string> {
    if (this.refreshPromise) return this.refreshPromise;

    const promise = this.performRefresh(options.force === true).finally(() => {
      if (this.refreshPromise === promise) this.refreshPromise = null;
    });
    this.refreshPromise = promise;
    return promise;
  }

  /**
   * Called by `HttpClient` after a 401 for a request sent with `usedToken`.
   * Reuses a newer in-memory token when one exists, otherwise forces a refresh.
   */
  async handleUnauthorized(usedToken: string | null): Promise<string> {
    const current = this.cache.accessToken;
    if (current !== usedToken && expiresAfter(current, ENSURE_MARGIN_MS)) {
      return current;
    }
    const joined = this.refreshPromise !== null;
    const token = await this.refresh({ force: true });
    // A joined non-forced refresh may have returned the token that just failed.
    if (joined && token === usedToken) return this.refresh({ force: true });
    return token;
  }

  /**
   * Retry persisting tokens whose save failed. Resolves when nothing is pending;
   * rejects with `ZetaTokenPersistError` when the retry fails again.
   */
  flush(): Promise<void> {
    const pending = this.pending;
    if (!pending) return Promise.resolve();
    if (this.flushPromise) return this.flushPromise;

    const promise = this.withStoreLock(() =>
      this.persist(pending.tokens, pending.failed),
    ).finally(() => {
      if (this.flushPromise === promise) this.flushPromise = null;
    });
    this.flushPromise = promise;
    return promise;
  }

  /**
   * Drop the pending-persist state after saving `ZetaTokenPersistError.tokens`
   * yourself. Requests are unblocked; the store keeps its previous content.
   */
  markPersisted(): void {
    this.pending = null;
  }

  /** Explicit logout: drop both tokens from memory and from the store. */
  async clear(): Promise<void> {
    if (this.refreshPromise) await this.refreshPromise.catch(() => undefined);
    this.cache = { ...EMPTY_TOKENS };
    this.pending = null;
    this.rejectedRefreshToken = null;
    this.loaded = true;
    await this.withStoreLock(async () => {
      await this.store.save({ ...EMPTY_TOKENS });
    });
  }

  private startInitialLoad(): void {
    let result: StoredTokens | PromiseLike<StoredTokens>;
    try {
      result = this.store.load();
    } catch {
      return; // the first async call retries the load and reports the error
    }

    if (!isPromiseLike(result)) {
      this.adopt(sanitizeTokens(result));
      this.loaded = true;
      return;
    }

    const promise: Promise<void> = Promise.resolve(result)
      .then(
        (tokens) => {
          if (this.loaded) return;
          this.adopt(sanitizeTokens(tokens));
          this.loaded = true;
        },
        (cause: unknown) => {
          throw new ZetaAuthError("Failed to load tokens from the token store", {
            cause,
          });
        },
      )
      .finally(() => {
        if (this.loadPromise === promise) this.loadPromise = null;
      });
    // Reported to the first caller that awaits it; never an unhandled rejection.
    promise.catch(() => undefined);
    this.loadPromise = promise;
  }

  private ensureLoaded(): Promise<void> {
    if (this.loaded) return Promise.resolve();
    if (!this.loadPromise) {
      const promise: Promise<void> = this.readStore()
        .then((tokens) => {
          this.adopt(tokens);
          this.loaded = true;
        })
        .finally(() => {
          if (this.loadPromise === promise) this.loadPromise = null;
        });
      this.loadPromise = promise;
    }
    return this.loadPromise;
  }

  private async readStore(): Promise<StoredTokens> {
    try {
      return sanitizeTokens(await this.store.load());
    } catch (cause) {
      throw new ZetaAuthError("Failed to load tokens from the token store", {
        cause,
      });
    }
  }

  /**
   * Replace the in-memory tokens unless they are newer than the store. A stored
   * pair whose refresh token the server rejected is a dead session and is
   * ignored as a whole (its access token belongs to the same session).
   */
  private adopt(tokens: StoredTokens): void {
    if (this.pending) return;
    if (
      tokens.refreshToken !== null &&
      tokens.refreshToken === this.rejectedRefreshToken
    ) {
      this.cache = { ...EMPTY_TOKENS };
      return;
    }
    this.cache = { ...tokens };
  }

  private async withStoreLock<T>(fn: () => Promise<T>): Promise<T> {
    const withLock = this.store.withLock?.bind(this.store);
    if (!withLock) return fn();

    let entered = false;
    try {
      return await withLock(() => {
        entered = true;
        return fn();
      });
    } catch (error) {
      if (entered) throw error;
      throw new ZetaAuthError("Failed to acquire the token store lock", {
        cause: error,
      });
    }
  }

  private assertCanPersist(): void {
    if (this.store.persistent || this.onTokens || this.unsafeEphemeralRefresh) return;
    throw new ZetaAuthError(
      "Refusing to refresh: the token store is not persistent and no onTokens " +
        "callback is set, so the rotated refresh token would be lost (Zeta refresh " +
        'tokens are single-use). Use FileTokenStore from "zeta-sdk/node", pass ' +
        "onTokens, or set unsafeEphemeralRefresh: true.",
    );
  }

  private async performRefresh(force: boolean): Promise<string> {
    await this.ensureLoaded();
    if (this.pending) await this.flush();

    const before = this.cache.accessToken;
    if (!force && expiresAfter(before, REFRESH_MARGIN_MS)) {
      this.logger?.debug?.(
        "[auth] access token is still valid; skipping refresh",
      );
      return before;
    }

    return this.withStoreLock(() => this.refreshLocked(force, before));
  }

  private async refreshLocked(
    force: boolean,
    before: string | null,
  ): Promise<string> {
    // Another process may have rotated the tokens while we waited for the lock.
    this.adopt(await this.readStore());

    for (let attempt = 0; ; attempt += 1) {
      const { accessToken, refreshToken } = this.cache;

      if (accessToken !== before && expiresAfter(accessToken, ENSURE_MARGIN_MS)) {
        this.logger?.debug?.(
          "[auth] reusing the access token stored by another client",
        );
        return accessToken;
      }
      if (!force && expiresAfter(accessToken, REFRESH_MARGIN_MS)) {
        return accessToken;
      }

      if (this.refreshPolicy === "never") {
        if (!force && expiresAfter(accessToken, ENSURE_MARGIN_MS)) {
          return accessToken;
        }
        throw new ZetaAuthError(
          'Access token is missing or expired and refreshPolicy is "never"; ' +
            "refresh it with a client that persists the rotated tokens",
        );
      }

      if (!refreshToken) {
        throw new ZetaAuthError(
          this.rejectedRefreshToken
            ? "Refresh token was rejected by the server; store a new refresh token"
            : "Refresh token is not set",
        );
      }

      this.assertCanPersist();
      const outcome = await this.requestTokens(refreshToken);
      if (outcome.ok) return this.commit(outcome.data, refreshToken);

      // The refresh token is dead. If another client rotated it without our
      // lock, the store already holds the successor: retry once with it.
      const current = await this.readStore();
      if (
        attempt === 0 &&
        current.refreshToken &&
        current.refreshToken !== refreshToken
      ) {
        this.logger?.warn?.(
          "[auth] refresh token was rotated by another client; retrying with the stored one",
        );
        this.adopt(current);
        continue;
      }

      // Never delete the stored credentials automatically: a wrong decision
      // here would be irreversible. Forget them in memory only.
      this.rejectedRefreshToken = refreshToken;
      this.cache = { ...EMPTY_TOKENS };
      throw new ZetaAuthError(`Session refresh failed (${outcome.status})`, {
        status: outcome.status,
      });
    }
  }

  private async requestTokens(refreshToken: string): Promise<RefreshOutcome> {
    let response: Response;
    try {
      // No AbortSignal on purpose: aborting after the server rotated the token
      // would lose the only valid refresh token.
      response = await this.fetchImpl(`${this.baseUrl}/v1/auth/tokens`, {
        method: "POST",
        headers: {
          ...this.commonHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          deviceId: this.deviceId,
          type: "refresh",
          refreshToken,
        }),
      });
    } catch (cause) {
      this.logger?.warn?.(
        "[auth] refresh request failed without a response; if the server processed it, " +
          "the stored refresh token is no longer valid",
      );
      throw new ZetaAuthError("Session refresh request failed", { cause });
    }

    if (response.status === 401 || response.status === 403) {
      this.logger?.warn?.(
        `[auth] session refresh rejected with status ${response.status}`,
      );
      await response.text().catch(() => "");
      return { ok: false, status: response.status };
    }

    if (!response.ok) {
      this.logger?.warn?.(
        `[auth] session refresh failed with status ${response.status}`,
      );
      throw new ZetaAuthError(`Session refresh failed (${response.status})`, {
        status: response.status,
      });
    }

    try {
      const text = await response.text();
      return {
        ok: true,
        data: (text ? JSON.parse(text) : {}) as RefreshTokenResponse,
      };
    } catch (cause) {
      this.logger?.warn?.(
        "[auth] refresh response could not be read; the refresh token may already be rotated",
      );
      throw new ZetaAuthError("Invalid refresh response", { cause });
    }
  }

  private async commit(
    data: RefreshTokenResponse,
    usedRefreshToken: string,
  ): Promise<string> {
    const accessToken = cleanToken(data.accessToken);
    const rotated = cleanToken(data.refreshToken);

    if (!accessToken) {
      if (rotated) {
        // The server consumed the old refresh token; keep its successor.
        const next: StoredTokens = { accessToken: null, refreshToken: rotated };
        this.cache = next;
        this.rejectedRefreshToken = null;
        await this.persist(next, ["store", "onTokens"]);
      }
      throw new ZetaAuthError("accessToken is missing in response");
    }

    if (!rotated) {
      this.logger?.warn?.(
        "[auth] refresh response did not include a new refresh token; keeping the previous one",
      );
    }

    const next: StoredTokens = {
      accessToken,
      refreshToken: rotated ?? usedRefreshToken,
    };
    this.cache = next;
    this.rejectedRefreshToken = null;
    await this.persist(next, ["store", "onTokens"]);
    return accessToken;
  }

  /** Save to the given sinks; on failure keep `tokens` pending and throw. */
  private async persist(
    tokens: StoredTokens,
    sinks: readonly TokenPersistSink[],
  ): Promise<void> {
    const failed: TokenPersistSink[] = [];
    let storeError: unknown;
    let callbackError: unknown;

    if (sinks.includes("store")) {
      try {
        await this.store.save({ ...tokens });
      } catch (error) {
        failed.push("store");
        storeError = error;
      }
    }

    if (sinks.includes("onTokens") && this.onTokens) {
      try {
        await this.onTokens({ ...tokens });
      } catch (error) {
        failed.push("onTokens");
        callbackError = error;
      }
    }

    if (failed.length === 0) {
      this.pending = null;
      return;
    }

    this.pending = { tokens: { ...tokens }, failed };
    this.logger?.warn?.(
      `[auth] failed to persist the rotated tokens (${failed.join(", ")}); ` +
        "authenticated requests are blocked until auth.flush() succeeds",
    );
    throw new ZetaTokenPersistError(
      `Rotated tokens could not be persisted (${failed.join(", ")})`,
      { tokens, failed, storeError, callbackError },
    );
  }
}
