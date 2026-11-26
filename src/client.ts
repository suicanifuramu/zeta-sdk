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
import type {
  ParsedCredentials,
  RefreshPolicy,
  TokensHandler,
} from "./core/tokens.js";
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

export type { TokensHandler } from "./core/tokens.js";

export interface ZetaClientOptions {
  /** Device id sent as `x-sticky` and in the refresh body. Required. */
  deviceId: string;
  /**
   * Initial refresh token for the default `MemoryTokenStore`. Not allowed
   * together with `tokenStore` (seed the store instead). Because the memory
   * store is not persistent, `onTokens` is then required unless
   * `refreshPolicy` is `"never"` or `unsafeEphemeralRefresh` is set.
   */
  refreshToken?: string;
  /** Initial access token for the default `MemoryTokenStore`. Not allowed with `tokenStore`. */
  accessToken?: string;
  /**
   * Credential persistence. Defaults to a `MemoryTokenStore` seeded from
   * `accessToken` / `refreshToken`. Use `FileTokenStore` from `"zeta-sdk/node"`
   * to share tokens safely between runs and processes.
   */
  tokenStore?: TokenStore;
  /**
   * Called after every successful refresh with the rotated pair. Zeta refresh
   * tokens are single-use, so a throw/rejection is a persistence failure
   * (`ZetaTokenPersistError`) and blocks requests until `auth.flush()`.
   */
  onTokens?: TokensHandler;
  /**
   * `"auto"` (default) refreshes when needed. `"never"` never spends the
   * refresh token (for probes / read-only scripts that borrow the access token
   * another process keeps fresh in a shared store).
   */
  refreshPolicy?: RefreshPolicy;
  /**
   * Allow refreshing without a persistent store or `onTokens`. The rotated
   * refresh token is lost when the process exits and the old one is already
   * invalid. Only for throwaway credentials.
   */
  unsafeEphemeralRefresh?: boolean;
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
 * Pick the token store and fail fast when a refresh could spend the single-use
 * refresh token without a durable place for its successor.
 */
function resolveTokenStore(options: ZetaClientOptions): TokenStore {
  const policy = options.refreshPolicy ?? "auto";
  if (policy !== "auto" && policy !== "never") {
    throw new TypeError(
      `ZetaClient: \`refreshPolicy\` must be "auto" or "never" (got ${JSON.stringify(policy)})`,
    );
  }

  if (
    options.tokenStore &&
    (options.accessToken !== undefined || options.refreshToken !== undefined)
  ) {
    throw new TypeError(
      "ZetaClient: pass initial tokens to the `tokenStore` (e.g. FileTokenStore `seed`), " +
        "not as `accessToken` / `refreshToken` options; they would be ignored",
    );
  }

  const store =
    options.tokenStore ??
    new MemoryTokenStore({
      accessToken: options.accessToken,
      refreshToken: options.refreshToken,
    });

  const mayRefresh =
    policy === "auto" &&
    (options.tokenStore !== undefined || Boolean(options.refreshToken?.trim()));
  if (
    mayRefresh &&
    !store.persistent &&
    !options.onTokens &&
    options.unsafeEphemeralRefresh !== true
  ) {
    throw new TypeError(
      "ZetaClient: refresh tokens are single-use, but the rotated token would not be " +
        'persisted. Use `tokenStore: new FileTokenStore(...)` from "zeta-sdk/node", ' +
        'pass `onTokens`, set `refreshPolicy: "never"`, or opt out with ' +
        "`unsafeEphemeralRefresh: true`.",
    );
  }

  return store;
}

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

    const store = resolveTokenStore(options);

    this.auth = new TokenManager({
      deviceId,
      store,
      fetch: fetchImpl,
      baseUrl,
      commonHeaders: () => buildCommonHeaders(headerContext),
      getGender: () => this.state.gender,
      onTokens: options.onTokens,
      refreshPolicy: options.refreshPolicy,
      unsafeEphemeralRefresh: options.unsafeEphemeralRefresh,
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
