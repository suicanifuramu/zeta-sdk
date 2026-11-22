export { ZetaClient } from "./client.js";
export type { TokensHandler, ZetaClientOptions } from "./client.js";

export {
  ZetaApiError,
  ZetaAuthError,
  ZetaError,
  ZetaStreamError,
} from "./core/errors.js";
export type {
  ZetaApiErrorInit,
  ZetaAuthErrorInit,
  ZetaStreamErrorInit,
} from "./core/errors.js";

export { buildCommonHeaders, detectLanguage, languageFromLocale } from "./core/headers.js";
export type { HeaderContext, ZetaLanguage } from "./core/headers.js";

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

export { MemoryTokenStore } from "./core/storage.js";
export type { MemoryTokenStoreOptions, TokenStore } from "./core/storage.js";

export { parseCredentials, TokenManager } from "./core/tokens.js";
export type {
  AuthState,
  ParsedCredentials,
  RefreshTokenResponse,
  TokenManagerOptions,
} from "./core/tokens.js";

export { DEFAULT_APP_VERSION } from "./core/version.js";

export * from "./types/index.js";
export * from "./helpers/index.js";
