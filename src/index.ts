export { ZetaClient } from "./client.js";
export type { TokensHandler, ZetaClientOptions } from "./client.js";

export {
  ZetaApiError,
  ZetaAuthError,
  ZetaError,
  ZetaStreamError,
  ZetaTokenPersistError,
  ZetaValidationError,
} from "./core/errors.js";
export type {
  TokenPersistSink,
  ZetaApiErrorInit,
  ZetaAuthErrorInit,
  ZetaStreamErrorInit,
  ZetaTokenPersistErrorInit,
} from "./core/errors.js";

export {
  buildCommonHeaders,
  detectLanguage,
  generateSampleRand,
  generateSpanId,
  generateTraceId,
  getSentryTraceHeaders,
  languageFromLocale,
  startSentryTransaction,
} from "./core/headers.js";
export type {
  HeaderContext,
  SentryContext,
  SentryTraceOptions,
  ZetaLanguage,
} from "./core/headers.js";

export { HttpClient } from "./core/http.js";
export type {
  HttpClientOptions,
  HttpMethod,
  HttpMultipartOptions,
  HttpRequestOptions,
  HttpStreamOptions,
  QueryParams,
  QueryScalar,
  QueryValue,
} from "./core/http.js";

export { decodeJwtPayload, getTokenExpiry, normalizeBearerToken } from "./core/jwt.js";
export type { Logger } from "./core/logger.js";

export { appendFile, toFormData } from "./core/multipart.js";
export type {
  FileInput,
  FormFieldValue,
  FormFields,
  PreparedImage,
} from "./core/multipart.js";

export { parseSSE, ZetaStream } from "./core/sse.js";
export type {
  ParseSSEOptions,
  ZetaStreamOptions,
} from "./core/sse.js";

export { sleep } from "./core/sleep.js";

export { createClientState, normalizeGender } from "./core/state.js";
export type { ClientState } from "./core/state.js";

export { MemoryTokenStore } from "./core/storage.js";
export type {
  MemoryTokenStoreOptions,
  StoredTokens,
  TokenStore,
} from "./core/storage.js";

export { parseCredentials, TokenManager } from "./core/tokens.js";
export type {
  AuthState,
  ParsedCredentials,
  RefreshPolicy,
  RefreshTokenResponse,
  TokenManagerOptions,
} from "./core/tokens.js";

export { DEFAULT_APP_VERSION } from "./core/version.js";

export { Resource } from "./resources/base.js";

export { AccountResource } from "./resources/account.js";
export {
  ChatProfilesResource,
  RoomPlotChatProfilesResource,
  UserChatProfilesResource,
} from "./resources/chat-profiles.js";
export { CreatorResource } from "./resources/creator/index.js";
export { CreatorExampleChatResource } from "./resources/creator/example-chat.js";
export type {
  ExampleChatBody,
  ExampleChatReplyPart,
  ExampleChatResult,
  ExampleChatStreamOptions,
  ExampleChatStreamRequest,
  GenerateExampleChatOptions,
} from "./resources/creator/example-chat.js";
export { CreatorImagesResource } from "./resources/creator/images.js";
export type {
  CreatorImagesRequestOptions,
  SetChatProfileImageOptions,
} from "./resources/creator/images.js";
export { CreatorLorebooksResource } from "./resources/creator/lorebooks.js";
export type {
  CreatorLorebooksRequestOptions,
  LorebookRecommendParams,
} from "./resources/creator/lorebooks.js";
export {
  CreatorPlotsResource,
  DELETE_BACKOFF_MS,
  DELETE_CONFIRM_MS,
} from "./resources/creator/plots.js";
export type {
  CreatorPlotsRequestOptions,
  DeleteAndVerifyOptions,
  GetCreatorPlotStatsOptions,
  ListCreatorPlotsParams,
  UpdateStorySettingsOptions,
} from "./resources/creator/plots.js";
export { CreatorPluginsResource } from "./resources/creator/plugins.js";
export type {
  CreatorPluginsRequestOptions,
  PlotPluginPutResult,
} from "./resources/creator/plugins.js";
export { CreatorProfileImagesResource } from "./resources/creator/profile-images.js";
export type {
  CreatorProfileImagesRequestOptions,
  ProfileImageListParams,
  RegisterProfileImageJobsBody,
  WaitForJobOptions,
} from "./resources/creator/profile-images.js";
export { DiscoveryResource } from "./resources/discovery.js";
export { MessagesResource } from "./resources/messages.js";
export { PlotsResource } from "./resources/plots.js";
export { QuizResource } from "./resources/quiz.js";
export { RecommendationsResource } from "./resources/recommendations.js";
export type { RecommendationRequestOptions } from "./resources/recommendations.js";
export { getNextCursor, RoomsResource } from "./resources/rooms.js";
export { SearchResource } from "./resources/search.js";

export * from "./types/index.js";
export * from "./helpers/index.js";
