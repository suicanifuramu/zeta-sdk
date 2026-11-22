import { ZetaAuthError } from "./errors.js";
import { decodeJwtPayload, getTokenExpiry, normalizeBearerToken } from "./jwt.js";
import type { Logger } from "./logger.js";
import type { TokenStore } from "./storage.js";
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

export interface TokenManagerOptions {
  deviceId: string;
  store?: TokenStore;
  fetch: typeof fetch;
  baseUrl: string;
  /** Common headers for `POST /v1/auth/tokens`; requires no Authorization. */
  commonHeaders: () => Record<string, string>;
  /** Stored account gender for `getState()`; `""` when unknown. */
  getGender?: () => string;
  onTokens?: (tokens: {
    accessToken: string;
    refreshToken: string | null;
  }) => void | Promise<void>;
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
}

const REFRESH_MARGIN_MS = 10 * 60 * 1000;
const ENSURE_MARGIN_MS = 30 * 1000;

function stringClaim(
  payload: Record<string, unknown> | null,
  key: string,
): string {
  const value = payload?.[key];
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

/**
 * Owns the access/refresh token lifecycle: single-flight refresh, expiry checks,
 * rotation and persistence through a {@link TokenStore}.
 */
export class TokenManager {
  private readonly deviceId: string;
  private readonly store: TokenStore;
  private readonly fetchImpl: typeof fetch;
  private readonly baseUrl: string;
  private readonly commonHeaders: () => Record<string, string>;
  private readonly getGender?: () => string;
  private readonly onTokens?: TokenManagerOptions["onTokens"];
  private readonly logger?: Logger;
  private refreshPromise: Promise<string> | null = null;

  constructor(options: TokenManagerOptions) {
    this.deviceId = options.deviceId;
    this.store = options.store ?? new MemoryTokenStore();
    this.fetchImpl = options.fetch;
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.commonHeaders = options.commonHeaders;
    this.getGender = options.getGender;
    this.onTokens = options.onTokens;
    this.logger = options.logger;
  }

  /** Device id sent as `x-sticky` and in the refresh body. */
  getDeviceId(): string {
    return this.deviceId;
  }

  getAccessToken(): string | null {
    return this.store.getAccessToken();
  }

  getRefreshToken(): string | null {
    return this.store.getRefreshToken();
  }

  getState(): AuthState {
    const accessToken = this.store.getAccessToken();
    const payload = decodeJwtPayload(accessToken ?? "");
    const expiresAt = getTokenExpiry(accessToken ?? "");
    return {
      hasAccessToken: Boolean(accessToken),
      hasRefreshToken: Boolean(this.store.getRefreshToken()),
      deviceId: this.deviceId,
      expiresAt,
      expiresInSeconds: expiresAt
        ? Math.max(0, Math.floor((expiresAt - Date.now()) / 1000))
        : 0,
      userId: stringClaim(payload, "uid") || stringClaim(payload, "sub"),
      timezone: stringClaim(payload, "tz"),
      country: stringClaim(payload, "cty"),
      gender: this.getGender ? this.getGender() : "",
    };
  }

  /** Returns a valid access token, refreshing when it expires within 30 seconds. */
  async ensureAccessToken(): Promise<string> {
    const accessToken = this.store.getAccessToken();
    if (accessToken && getTokenExpiry(accessToken) > Date.now() + ENSURE_MARGIN_MS) {
      return accessToken;
    }
    return this.refresh();
  }

  /**
   * Refresh the access token. Concurrent callers share one request.
   *
   * When `force` is false and the current token has more than ten minutes left it
   * is returned without a network call.
   */
  refresh(options: { force?: boolean } = {}): Promise<string> {
    if (this.refreshPromise) return this.refreshPromise;

    const promise = this.performRefresh(options.force === true).finally(() => {
      if (this.refreshPromise === promise) this.refreshPromise = null;
    });
    this.refreshPromise = promise;
    return promise;
  }

  /** Drop both tokens from the store. */
  clear(): void {
    this.store.setAccessToken(null);
    this.store.setRefreshToken(null);
  }

  private async performRefresh(force: boolean): Promise<string> {
    const current = this.store.getAccessToken();
    if (
      !force &&
      current &&
      getTokenExpiry(current) > Date.now() + REFRESH_MARGIN_MS
    ) {
      this.logger?.debug?.(
        "[auth] access token is still valid; skipping refresh",
      );
      return current;
    }

    const refreshToken = this.store.getRefreshToken();
    if (!refreshToken) {
      throw new ZetaAuthError("Refresh token is not set");
    }

    let response: Response;
    try {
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
      throw new ZetaAuthError("Session refresh request failed", { cause });
    }

    if (!response.ok) {
      this.logger?.warn?.(
        `[auth] session refresh failed with status ${response.status}`,
      );
      if (response.status === 401 || response.status === 403) this.clear();
      throw new ZetaAuthError(`Session refresh failed (${response.status})`, {
        status: response.status,
      });
    }

    let data: RefreshTokenResponse;
    try {
      const text = await response.text();
      data = (text ? JSON.parse(text) : {}) as RefreshTokenResponse;
    } catch (cause) {
      throw new ZetaAuthError("Invalid refresh response", { cause });
    }

    const accessToken =
      typeof data.accessToken === "string"
        ? normalizeBearerToken(data.accessToken)
        : "";
    if (!accessToken) {
      throw new ZetaAuthError("accessToken is missing in response");
    }

    this.store.setAccessToken(accessToken);

    let nextRefreshToken = this.store.getRefreshToken();
    if (typeof data.refreshToken === "string") {
      const rotated = normalizeBearerToken(data.refreshToken);
      if (rotated) {
        nextRefreshToken = rotated;
        this.store.setRefreshToken(rotated);
      }
    }

    if (this.onTokens) {
      try {
        await this.onTokens({ accessToken, refreshToken: nextRefreshToken });
      } catch (error) {
        // The tokens are already stored; a failing persister must not fail the
        // refresh (the caller would otherwise see a stale auth state).
        this.logger?.warn?.("[auth] onTokens callback failed", error);
      }
    }

    return accessToken;
  }
}
