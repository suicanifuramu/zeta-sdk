import type { HeaderContext, ZetaLanguage } from "../../src/core/headers.js";
import { HttpClient } from "../../src/core/http.js";
import type { Logger } from "../../src/core/logger.js";
import { createClientState, normalizeGender } from "../../src/core/state.js";
import type { ClientState } from "../../src/core/state.js";
import { MemoryTokenStore } from "../../src/core/storage.js";
import type { TokenStore } from "../../src/core/storage.js";
import { TokenManager } from "../../src/core/tokens.js";
import type { RefreshPolicy, TokensHandler } from "../../src/core/tokens.js";
import type { MockFetch } from "./mock-fetch.js";

export const TEST_BASE_URL = "https://api.test.invalid";
export const TEST_DEVICE_ID = "device-fake-0001";
export const TEST_APP_VERSION = "3.51.94";

export interface TestHttpOptions {
  mock: MockFetch;
  deviceId?: string;
  appVersion?: string;
  language?: ZetaLanguage;
  sentry?: boolean;
  accessToken?: string | null;
  refreshToken?: string | null;
  /** Replaces the default MemoryTokenStore seeded from accessToken/refreshToken. */
  store?: TokenStore;
  refreshPolicy?: RefreshPolicy;
  /**
   * Defaults to true so transport tests can refresh with the memory store.
   * Persistence tests set it to false.
   */
  unsafeEphemeralRefresh?: boolean;
  extraHeaders?: Record<string, string>;
  onTokens?: TokensHandler;
  onAppVersionChange?: (version: string) => void;
  logger?: Logger;
  baseUrl?: string;
  /** Initial stored gender (`""` when omitted). */
  gender?: string;
}

export function createTestHttp(options: TestHttpOptions): {
  http: HttpClient;
  tokens: TokenManager;
  headerContext: HeaderContext;
  state: ClientState;
} {
  const headerContext: HeaderContext = {
    deviceId: options.deviceId ?? TEST_DEVICE_ID,
    appVersion: options.appVersion ?? TEST_APP_VERSION,
    language: options.language ?? "JAPANESE",
    sentry: options.sentry !== false,
  };
  const baseUrl = options.baseUrl ?? TEST_BASE_URL;
  const state = createClientState();
  state.gender = normalizeGender(options.gender);

  const tokens = new TokenManager({
    deviceId: headerContext.deviceId,
    store:
      options.store ??
      new MemoryTokenStore({
        accessToken: options.accessToken ?? null,
        refreshToken: options.refreshToken ?? null,
      }),
    refreshPolicy: options.refreshPolicy,
    unsafeEphemeralRefresh: options.unsafeEphemeralRefresh ?? true,
    fetch: options.mock.fetch,
    baseUrl,
    commonHeaders: () => ({
      accept: "application/json, text/plain, */*",
      "x-client-version": headerContext.appVersion,
      "x-client-native-version": headerContext.appVersion,
      "x-client-type": "app",
      "x-device-type": "android",
      "x-user-language": headerContext.language,
      "x-sticky": headerContext.deviceId,
    }),
    getGender: () => state.gender,
    onTokens: options.onTokens,
    logger: options.logger,
  });

  const http = new HttpClient({
    baseUrl,
    fetch: options.mock.fetch,
    tokens,
    headers: headerContext,
    state,
    extraHeaders: options.extraHeaders,
    logger: options.logger,
    onAppVersionChange: options.onAppVersionChange,
  });

  return { http, tokens, headerContext, state };
}
