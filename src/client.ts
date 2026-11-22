import {
  buildCommonHeaders,
  detectLanguage,
  generateSampleRand,
  generateTraceId,
  startSentryTransaction as resetSentryTransaction,
} from "./core/headers.js";
import type {
  HeaderContext,
  SentryContext,
  ZetaLanguage,
} from "./core/headers.js";
import { HttpClient } from "./core/http.js";
import type { Logger } from "./core/logger.js";
import { createClientState, normalizeGender } from "./core/state.js";
import type { ClientState } from "./core/state.js";
import { MemoryTokenStore } from "./core/storage.js";
import type { TokenStore } from "./core/storage.js";
import { parseCredentials, TokenManager } from "./core/tokens.js";
import type { ParsedCredentials } from "./core/tokens.js";
import { DEFAULT_APP_VERSION } from "./core/version.js";
import { AccountResource } from "./resources/account.js";
import { ChatProfilesResource } from "./resources/chat-profiles.js";
import { CreatorResource } from "./resources/creator/index.js";
import { DiscoveryResource } from "./resources/discovery.js";
import { MessagesResource } from "./resources/messages.js";
import { PlotsResource } from "./resources/plots.js";
import { QuizResource } from "./resources/quiz.js";
import { RecommendationsResource } from "./resources/recommendations.js";
import { RoomsResource } from "./resources/rooms.js";
import { SearchResource } from "./resources/search.js";

export type TokensHandler = (tokens: {
  accessToken: string;
  refreshToken: string | null;
}) => void | Promise<void>;

export interface ZetaClientOptions {
  /** Device id sent as `x-sticky` and in the refresh body. Required. */
  deviceId: string;
  /** Initial refresh token when no `tokenStore` is supplied. */
  refreshToken?: string;
  /** Initial access token when no `tokenStore` is supplied. */
  accessToken?: string;
  /** Credential persistence. Defaults to a `MemoryTokenStore` seeded from the options. */
  tokenStore?: TokenStore;
  /** Called after every successful refresh, including rotated refresh tokens. */
  onTokens?: TokensHandler;
  /** Header language. Defaults to the runtime locale (api-spec §2 mapping). */
  language?: ZetaLanguage;
  /**
   * Initial account gender, uppercased (`"MALE"` / `"FEMALE"`). Updated from
   * `account.getMe()`; used as the `discovery.getRanking` default before falling
   * back to `"MALE"`.
   */
  gender?: string;
  /** Starting app version. Defaults to `DEFAULT_APP_VERSION`; bumped on APP_UPDATE_REQUIRED. */
  appVersion?: string;
  onAppVersionChange?: (version: string) => void;
  /** Defaults to `https://api.zeta-ai.io`. */
  baseUrl?: string;
  /** Defaults to `globalThis.fetch`. */
  fetch?: typeof fetch;
  /** Send `sentry-trace` and `baggage`. Defaults to true. */
  sentryHeaders?: boolean;
  /** Extra headers merged after the common set and before Authorization. */
  headers?: Record<string, string>;
  logger?: Logger;
}

const DEFAULT_BASE_URL = "https://api.zeta-ai.io";

/**
 * Entry point for the Zeta Chat API.
 *
 * The client owns a single `TokenManager` (exposed as `auth`) and an `HttpClient`,
 * and wires every resource to that transport. All state is per instance.
 */
export class ZetaClient {
  readonly auth: TokenManager;
  readonly account: AccountResource;
  readonly discovery: DiscoveryResource;
  readonly search: SearchResource;
  readonly plots: PlotsResource;
  readonly rooms: RoomsResource;
  readonly messages: MessagesResource;
  readonly recommendations: RecommendationsResource;
  readonly chatProfiles: ChatProfilesResource;
  readonly quiz: QuizResource;
  readonly creator: CreatorResource;

  private readonly http: HttpClient;
  private readonly state: ClientState;
  private readonly sentryContext: SentryContext;

  constructor(options: ZetaClientOptions) {
    const deviceId = String(options.deviceId ?? "").trim();
    if (!deviceId) {
      throw new TypeError("ZetaClient: `deviceId` is required");
    }

    const fetchImpl: typeof fetch =
      options.fetch ??
      ((input, init) => globalThis.fetch(input, init));
    const baseUrl = options.baseUrl ?? DEFAULT_BASE_URL;

    this.sentryContext = {
      traceId: generateTraceId(),
      transaction: "Splash",
      sampleRand: generateSampleRand(),
    };
    this.state = createClientState();
    this.state.gender = normalizeGender(options.gender);

    const headerContext: HeaderContext = {
      deviceId,
      appVersion: options.appVersion ?? DEFAULT_APP_VERSION,
      language: options.language ?? detectLanguage(),
      sentry: options.sentryHeaders !== false,
      sentryContext: this.sentryContext,
    };

    const store =
      options.tokenStore ??
      new MemoryTokenStore({
        accessToken: options.accessToken,
        refreshToken: options.refreshToken,
      });

    this.auth = new TokenManager({
      deviceId,
      store,
      fetch: fetchImpl,
      baseUrl,
      commonHeaders: () => buildCommonHeaders(headerContext),
      getGender: () => this.state.gender,
      onTokens: options.onTokens,
      logger: options.logger,
    });

    this.http = new HttpClient({
      baseUrl,
      fetch: fetchImpl,
      tokens: this.auth,
      headers: headerContext,
      state: this.state,
      extraHeaders: options.headers,
      logger: options.logger,
      onAppVersionChange: options.onAppVersionChange,
    });

    this.account = new AccountResource(this.http);
    this.discovery = new DiscoveryResource(this.http);
    this.search = new SearchResource(this.http);
    this.plots = new PlotsResource(this.http);
    this.rooms = new RoomsResource(this.http);
    this.messages = new MessagesResource(this.http);
    this.recommendations = new RecommendationsResource(this.http);
    this.chatProfiles = new ChatProfilesResource(this.http);
    this.quiz = new QuizResource(this.http);
    this.creator = new CreatorResource(this.http);
  }

  /** App version currently used for requests. */
  get appVersion(): string {
    return this.http.appVersion;
  }

  /** Stored account gender (`"MALE"` / `"FEMALE"`), or `""` when unknown. */
  get gender(): string {
    return this.state.gender;
  }

  /**
   * Sets the stored gender (trimmed + uppercased; `""` clears it). Mirrors the
   * reference `setGender`. `account.getMe()` also updates it.
   */
  setGender(gender: string): void {
    this.state.gender = normalizeGender(gender);
  }

  /**
   * Starts a new Sentry transaction: regenerates the trace id shared by later
   * requests and sets the `sentry-transaction` baggage value (default `"Splash"`).
   * Mirrors the reference `startSentryTransaction`.
   */
  startSentryTransaction(name: string): void {
    resetSentryTransaction(this.sentryContext, name);
  }

  /** Parse a cookie string, JSON blob or bare token (api-spec §3.1). */
  static parseCredentials(input: string): ParsedCredentials {
    return parseCredentials(input);
  }
}
