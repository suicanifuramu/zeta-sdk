# Zeta Chat — API Specification (reverse-engineered from the web client)

Source of truth: `zeta/src` of the reference web client (React 19 + Vite). All facts below are
derived from that code. Items that are inferred rather than directly visible are marked
**(inferred)**. No secrets are reproduced; credentials appear as placeholders such as
`<accessToken>`.

---

## 1. Overview

### 1.1 Hosts

| Host | Purpose | Evidence |
|---|---|---|
| `https://api.zeta-ai.io` | All REST and SSE API traffic. Constant `BASE` in both clients. | `zeta/src/lib/api.ts:107`, `zeta/src/lib/auth.ts:13` |
| `https://image.zeta-ai.io` | Image CDN for plot covers and character/chat-profile images. Only used to rewrite URLs (`?w=&q=&f=webp`), never with API headers. | `zeta/src/lib/image-url.ts:1`, `zeta/index.html:9-10` |
| `https://zeta-ai.io` | Not called by the client. The README tells users to log in there and copy the `DEVICE_ID` / `REFRESH_TOKEN` cookies into the app. | `zeta/README.md:15-35` |
| `https://fonts.googleapis.com`, `https://fonts.gstatic.com` | UI fonts only (non-API). | `zeta/index.html:11-13` |

All API paths in the code are relative and prefixed with `BASE`, e.g. `POST https://api.zeta-ai.io/v1/auth/tokens`.

### 1.2 Transport

- HTTPS + `fetch` (browser Fetch API). No custom agent, no HTTP/2-specific code.
- Request bodies: JSON (`Content-Type: application/json`) for all normal calls; `multipart/form-data`
  for image uploads (the browser sets the boundary; the client deliberately omits `Content-Type`).
- Responses: JSON (`text` is read, then `JSON.parse`). Empty body is treated as `{}`.
- Streaming: Server-Sent Events over `POST` with `Accept: text/event-stream` (see §6).
- No request timeouts are configured anywhere. The only cancellation is an `AbortController` per chat
  page, used for SSE streams (`zeta/src/pages/chat.tsx:76-83`).
- No automatic retries except: one retry after a 401 (after refreshing the token) and one retry after
  an `APP_UPDATE_REQUIRED` 400 (after bumping the client version).

### 1.3 Content types in use

| Direction | Type |
|---|---|
| JSON request | `application/json` |
| Multipart upload | `multipart/form-data` (implicit boundary) |
| JSON response | `application/json` (parsed regardless of header) |
| SSE response | `text/event-stream` |

---

## 2. Common headers

`getCommonHeaders()` (`zeta/src/lib/headers.ts:73-84`) returns the headers below. It is merged into
every API request. `buildHeaders()` in `api.ts:109-118` merges `getCommonHeaders()`, then per-call
overrides, then `Authorization`.

| Header (exact casing) | Value / derivation | Required? |
|---|---|---|
| `accept` | `application/json, text/plain, */*` (lowercase key on purpose) | Always sent |
| `x-client-version` | `APP_VERSION` (see §2.1) | Always sent |
| `x-client-native-version` | `APP_VERSION` (same value) | Always sent |
| `x-client-type` | `"app"` (`CLIENT_TYPE`) | Always sent; overridden to `web` for the search-autocomplete helper |
| `x-device-type` | `"android"` (`DEVICE_TYPE`) | Always sent; overridden to `pc_web` for the search-autocomplete helper |
| `x-user-language` | `JAPANESE` / `ENGLISH` / `KOREAN`, from `navigator.language` (see mapping) | Always sent |
| `x-sticky` | Device id (`getDeviceId()`; generated as 16 lowercase hex chars, but a user-pasted id is stored as-is) | Always sent |
| `sentry-trace` | `${traceId}-${spanId}-0` | Always sent |
| `baggage` | `sentry-environment=production,sentry-release=zeta-chat@<APP_VERSION>-web,sentry-public_key=<public key>,sentry-trace_id=<traceId>,sentry-transaction=<transaction>,sentry-sampled=0,sentry-sample_rand=<random 0..1>,sentry-sample_rate=0.001` | Always sent |
| `Authorization` | `Bearer <accessToken>`; omitted when no token is in memory | Sent on every call made through `request()`/`fetchEventStream()` once authenticated |
| `Content-Type` | `application/json` for POST/PUT/PATCH/DELETE bodies; omitted for GET; omitted for multipart | Per call |

Notes:

- No `User-Agent` is set explicitly; the browser supplies it. No `Origin`/`Referer` handling.
- Language mapping (`headers.ts:17-27`): `ja` → `JAPANESE`, `ja-JP` → `JAPANESE`, `en` → `ENGLISH`,
  `en-US` → `ENGLISH`, `ko` → `KOREAN`; every other value → `ENGLISH`.
- Sentry tracing (`headers.ts:29-71`): `startSentryTransaction(name)` is called on every route change
  (`App.tsx:49-65`) with names `Home`, `Chat`, `Ranking`, `Rooms`, `Search`, `Settings`, `Create`,
  `Unknown`; if no transaction was started yet, `getCommonHeaders()` starts one named `Splash`.
  A fresh 16-byte hex `traceId` per transaction and a fresh 8-byte hex `spanId` per request are
  generated. `sentry-sampled` is hardcoded to `"0"` while `sentry-sample_rate` is `0.001`.
  The public key is a constant `SENTRY_PUBLIC_KEY` in `headers.ts:15` (a public DSN key, not a
  credential; reproduced in the real client, omitted here).
- The autocomplete helper `getSearchSuggestions()` sends `x-client-type: web` and
  `x-device-type: pc_web` because the Android client gets `APP_UPDATE_REQUIRED` on that endpoint
  (`api.ts:426-439`). `searchHashtagSuggestions()` hits the same path **without** the override
  (`api.ts:1129-1138`).
- SSE requests use the same headers but replace `accept` with `text/event-stream` and force
  `Content-Type: application/json` (`api.ts:143-183`).

### 2.1 How `APP_VERSION` is obtained

- `headers.ts:2,6` imports `APP_VERSION as BUILD_VERSION` from `./version` and exports a
  runtime-mutable `APP_VERSION` initialized to the build value. `setAppVersion(v)` replaces it
  (and logs the change).
- `src/lib/version.ts` is **generated** and git-ignored (`zeta/.gitignore:40-41`); it exports
  `export const APP_VERSION = "<version>"`.
- `zeta/scripts/fetch-version.mjs` (run by `predev` and `prebuild`, `package.json:7,9`):
  1. imports `google-play-scraper`;
  2. calls `gplay.default.app({ appId: "com.scatterlab.messenger" })`;
  3. writes the returned `app.version` to `src/lib/version.ts`.
  4. Fallbacks: constant `FALLBACK = "0.0.1"`. If the fetch throws and `version.ts` already exists,
     the cached file is kept and the script exits 0. If it throws and no file exists, `0.0.1` is
     written. If Play returns no version, `0.0.1` is used.
- At runtime, a 400 whose JSON body has `code: "APP_UPDATE_REQUIRED"` and a
  `data.minimumRequiredVersion` different from the current `APP_VERSION` causes
  `setAppVersion(minVersion)` and one automatic retry of the same request (`api.ts:120-137`,
  `166-179`, `231-237`).

---

## 3. Authentication

Implemented in `zeta/src/lib/auth.ts`.

### 3.1 Inputs and storage

| Item | Storage | Key | Notes |
|---|---|---|---|
| Device id | `localStorage` | `zeta_device_id` | generated as 16 hex chars from 8 random bytes (`makeDeviceId`, `auth.ts:69-72`); a pasted id is stored trimmed and as-is |
| Refresh token | `localStorage` | `zeta_refresh_token` | Bearer prefix stripped before storing (`normalizeBearerToken`) |
| Access token | memory variable **and** `sessionStorage` | `zeta_access_token` | never written to `localStorage` (`auth.ts:1-10`, `101-107`) |
| Gender | `localStorage` | `zeta_gender` | uppercase; set from `GET /v1/users/me.gender` after a session refresh (`use-settings-session.ts:34-35`) |

The login UX: the user pastes `DEVICE_ID` and `REFRESH_TOKEN` (from the website cookies) into the
settings page, then presses "セッション更新". `useSettingsSession.handleRefreshSession()`
(`hooks/use-settings-session.ts:21-42`) does:

1. `setDeviceId(deviceId)`;
2. if the pasted text contains `=` or starts with `{`, `importTokens(input)`, else
   `updateRefreshToken(input)` (a bare value is assumed to be the refresh token);
3. `await refreshSession(true)` — `true` forces a network refresh even if the current access token
   is still valid;
4. stores the (possibly rotated) refresh token, then `GET /v1/users/me` and `setGender(profile.gender)`.

`importTokens` (`auth.ts:190-201`) accepts:

- a cookie-style string containing `REFRESH_TOKEN=` / `TOKEN=` / `DEVICE_ID=`, split on `;`,
  `key=value`, values `decodeURIComponent`-decoded (keys are case-insensitive variants);
- JSON with `accessToken|access_token`, `refreshToken|refresh_token`, `deviceId|device_id`;
- a bare token: exactly 3 dot-separated parts → access token, otherwise → refresh token.

`readJsonToken` (`auth.ts:27-63`) implements the cookie/JSON parsing used by `importTokens`,
`updateAccessToken`, `updateRefreshToken`.

### 3.2 Refresh endpoint

`refreshSession(forceNetwork = false)` (`auth.ts:235-296`):

```
POST https://api.zeta-ai.io/v1/auth/tokens
Headers: getCommonHeaders() + Content-Type: application/json
         (NO Authorization header)
Body: {
  "deviceId": "<device id>",
  "type": "refresh",
  "refreshToken": "<refresh token>"
}
Response 200 JSON: { "accessToken": "<jwt>", "refreshToken"?: "<jwt>" }
```

Behavior, quoted from the code:

- Single-flight: a module-level `refreshPromise` is returned to every concurrent caller
  (`auth.ts:233-237`); `finally { refreshPromise = null }` (`291-294`).
- Before hitting the network (when `forceNetwork` is false):
  `if (accessToken && getTokenExpiry(accessToken) > Date.now() + 600000)` → log
  "Token was already refreshed by another process", reschedule, dispatch `zeta-auth-updated`,
  and return the existing token (`241-254`).
- If no refresh token: `throw new Error("Refresh Token is not set")` (`256-257`).
- On non-2xx: if status is 401 or 403 → `clearSession()`; then
  `throw new Error(\`Session refresh failed (${res.status})\`)` (`272-277`).
- On 2xx: the body must contain `accessToken`, otherwise
  `throw new Error("accessToken is missing in response")` (`279-280`).
- Token rotation: `storeAccessToken(data.accessToken)`; if `data.refreshToken` is present it replaces
  the stored refresh token (`282-283`). So rotation is supported but optional in the client code.
- **Observed server behavior (not from the reference code):** refresh tokens are single-use. Every
  successful refresh returns a new `refreshToken`, and the one sent in the request stops working
  immediately; reusing it returns 401. Refreshing without persisting the response therefore
  loses the session. Confirmed in operation when a script refreshed without saving the response
  and the stored tokens were rejected afterwards. Whether a reused token also revokes its
  successor ("family" revocation) is unknown. The SDK's persistence guard
  (`docs/sdk-design.md`, `TokenManager`) is built on this behavior.
- After success: `scheduleRefresh()`, dispatch a `zeta-auth-updated` window event carrying
  `getAuthState()`, return the access token.

### 3.3 Expiry handling

- `decodeJwt` (`auth.ts:114-132`) base64url-decodes the JWT payload; `getTokenExpiry` returns
  `payload.exp * 1000` or `0`.
- `ensureAccessToken()` (`298-303`): if the in-memory token has **more than 30 s** left, return it;
  otherwise call `refreshSession()` (non-forced).
- `scheduleRefresh()` (`305-326`): delay = `max(expiry - now - 600000, 10000)` ms — i.e. refresh
  **10 minutes before expiry**, never sooner than 10 s. On failure it logs and dispatches
  `zeta-auth-error` with the message.
- `initAuth()` (`328-350`): loads local auth; if `sessionStorage` has an access token with >30 s left,
  use it (and schedule refresh) and return `true`; else if a refresh token exists, `refreshSession()`
  and return `true`; otherwise return `false`. AuthProvider marks `authenticated` from this result
  (`auth-context.tsx:52-65`).
- `getAuthState()` (`215-231`) exposes `hasAccessToken`, `hasRefreshToken`, `deviceId`, `expiresAt`,
  `expiresInSeconds`, `userId` (`uid` or `sub` claim), `timezone` (`tz`), `country` (`cty`), `gender`.

### 3.4 Retry-on-401

Every JSON request goes through `request<T>()` (`api.ts:215-261`):

```
const res = await fetch(BASE + path, { ...options, headers: buildHeaders(...) })
if (res.status === 401 && retry) {
  await refreshSession(true)
  return request<T>(path, options, false, versionRetry)   // exactly one retry
}
```

SSE requests do the same in `fetchEventStream()` (`api.ts:166-169`).

Consequences:

- A 401 always triggers a **forced** network refresh (ignores the 10-minute window).
- Only one retry per call. A second 401 is surfaced as an `ApiRequestError`/`Error`.
- Because `refreshSession` is single-flight, N parallel 401s cause exactly one refresh request.
- The `Authorization` header is rebuilt from `getAccessToken()` on the retry, so it uses the new token.
- If the refresh fails (e.g. 401/403 from `/v1/auth/tokens`), that error propagates and the session is
  cleared (refresh token and access token removed, gender cleared, `zeta-auth-updated` dispatched).
  `clearSession` keeps the device id (`auth.ts:352-362`).

---

## 4. Error handling

### 4.1 `ApiRequestError`

`api.ts:189-201`:

```ts
export class ApiRequestError extends Error {
  readonly status: number
  readonly code: string | null       // JSON body `code` when it is a string
  readonly serverMessage: string | null // JSON body `message` when it is a string
}
```

`parseErrorBody` (`203-213`) tries `JSON.parse(text)` and reads top-level `code` and `message` only.
Non-JSON bodies yield `{ code: null, message: null }`.

Message formats (`api.ts:240-256`):

- 400: `` `${method} ${path} -> 400: ${text.slice(0, 160)}` `` (text may be empty)
- other: `` `${method} ${path} -> ${status}${text ? `: ${text.slice(0, 160)}` : ""}` ``

Successful responses: `const text = await res.text(); return (text ? JSON.parse(text) : {}) as T`
(`259-260`). There is no status-based success check other than `res.ok`.

### 4.2 Special status codes

| Status | Handling |
|---|---|
| 401 | Refresh (forced) + retry once. See §3.4. |
| 400 with `code: "APP_UPDATE_REQUIRED"` | Parse `data`; if `data` is a JSON string, parse it again. Read `minimumRequiredVersion`. If present and different from `APP_VERSION`, call `setAppVersion`, retry once with `versionRetry=false`. Otherwise throw `ApiRequestError`. (`api.ts:120-137`, `231-246`) |
| 400 with other codes | `ApiRequestError` with `code`/`serverMessage`. Used by publish error mapping. |
| 403 | Ordinary `ApiRequestError`. Known case: sending a stored (secret-less) image URL to user-profile update returns 403 "Invalid image url" (`api.ts:793-795`). |
| 404 | Ordinary `ApiRequestError`; `plot-delete.ts` treats 404 from the creator GET (and from DELETE) as "already gone". |
| 5xx | Ordinary `ApiRequestError`; UIs show the message directly in toasts. |

SSE failures throw a plain `Error`: `POST ${path} -> ${status}` (`api.ts:181`), or
`POST ${path} -> 400: ${text.slice(0,160)}` when a 400 is not an app-update error (`178`).
In-stream errors are JSON events, not HTTP errors (see §6).

### 4.3 `UserError` and display policy

- `lib/user-error.ts`: `class UserError extends Error` with `name = "UserError"`. Its message is
  Japanese text written by the client and safe to show.
- `lib/creator-util.ts:25-29`: `errorMessage(error)` returns the message only for `UserError`;
  every other error is logged with `console.warn` and replaced with
  `"通信でエラーが発生しました。時間をおいて、もう一度お試しください。"` (`GENERIC_ERROR_TEXT`).
  This is what keeps HTTP paths/JSON bodies out of the creator UI.
- Chat/profile screens generally show raw error messages in `sonner` toasts, prefixed with Japanese
  context (e.g. `送信失敗: ...`).

### 4.4 Publish error mapping (`lib/publish-errors.ts`)

Constants:

```ts
PUBLISH_FALLBACK_TEXT = "公開できませんでした。通信状態を確認して、もう一度お試しください。"
ABUSE_TEXT = "入力内容に不適切な表現が含まれています"
PLUGIN_PUBLISH_TEXT = "現在の状態ではプラグイン設定を公開できません。設定をもう一度ご確認ください"
```

`mapPublishError(error, draft, limits)` returns either `{ kind: "fields", issues: LimitIssue[] }`
or `{ kind: "message", message }`:

1. `UserError` → its message.
2. Not `ApiRequestError` → `PUBLISH_FALLBACK_TEXT`.
3. `code` matches `/^PlotAbused|^PlotAboutImageAbused$/` → `ABUSE_TEXT`.
4. Otherwise `issueForCode`:

| Server code | Section / target | Message |
|---|---|---|
| any `PLUGIN_*` | `plugins` / `plugin-<pluginId>` when the server message names a draft plugin id (word-boundary, case-insensitive), else `plugins` / `plugins` | `PLUGIN_PUBLISH_TEXT` |
| `PLOT_NAME_CONSTRAINT_VIOLATION` | `basic` / `plot-name` | client over-limit text if detected, else `タイトルを確認してください` |
| `PLOT_CONTENT_CONSTRAINT_VIOLATION` | `basic` / `plot-description` | over-limit text else `説明を確認してください` |
| `PLOT_CHARACTER_CONSTRAINT_VIOLATION` | `characters` / `char-add` | over-limit text else `キャラクターの設定を確認してください` |
| `PLOT_CHARACTER_NAME_DUPLICATE_CONSTRAINT_VIOLATION` | `characters` / `char-name-<first duplicate index>` | `同じ名前のキャラクターが存在します` |
| `PLOT_CHARACTER_IMAGE_CONSTRAINT_VIOLATION` | `characters` / `char-image-0` | `プロフィール画像を設定してください` (server checks characters[0] only) |
| `PLOT_CHAT_PROFILE_CONSTRAINT_VIOLATION` | `chatProfiles` / `cp-image-N`, else `cp-summary-N`, else `cp-name-N`, else `cp-add` | `プロフィール画像を設定してください` / `トークプロフィール紹介を入力してください` / `トークプロフィール名を入力してください` / `cp-add` over-limit text else `トークプロフィールの設定を確認してください` |
| `PLOT_CHAT_PROFILE_NAME_DUPLICATE_CONSTRAINT_VIOLATION` | `chatProfiles` / `cp-name-<first duplicate index>` | `同じ名前のトークプロフィールが存在します` |
| `PLOT_EXAMPLE_CONVERSATION_CONSTRAINT_VIOLATION` | `examples` / `ex-section` | over-limit `ex-total` text else `状況例を確認してください` |
| `PLOT_INTRO_CONSTRAINT_VIOLATION` | `intros` / `intro-create` when there are no intros, else `intro-add` | over-limit text else `イントロには1つ以上のメッセージが必要です` |
| `PLOT_INTRO_IMAGE_CAPTION_LENGTH_EXCEEDED` | `intros` / `intro-total` | over-limit text else `イントロの文字数を確認してください` |
| `PLOT_SHORT_DESCRIPTION_CONSTRAINT_VIOLATION` | `publicity` / `pub-short-input` | over-limit text else `簡単な説明文を確認してください` |
| `PLOT_CREATOR_COMMENT_CONSTRAINT_VIOLATION` | `publicity` / `pub-comment-input` | over-limit text else `クリエイターコメントを確認してください` |
| `PLOT_ABOUT_CONSTRAINT_VIOLATION` | `publicity` / `pub-about-input` | over-limit text else `紹介文を確認してください` |
| anything else | — | fallback message |

Duplicate index is the first entry whose trimmed, lower-cased name repeats an earlier name
(`duplicateIndex`, `publish-errors.ts:33-42`).

`LimitIssue`:

```ts
export interface LimitIssue {
  section: "basic" | "characters" | "chatProfiles" | "examples" | "lorebooks"
         | "intros" | "settings" | "publicity" | "plugins"
  target: string   // DOM id of the field to focus
  message: string
}
```

---

## 5. Endpoints

Legend: “source” is `file:function` in `zeta/src`. Unless stated otherwise, the host is
`https://api.zeta-ai.io`, common headers from §2 are sent, and the body is JSON.

### 5.1 Auth

#### POST `/v1/auth/tokens`
- **Source**: `lib/auth.ts:refreshSession`
- **Headers**: common headers + `Content-Type: application/json`; **no Authorization**.
- **Body**:
  ```json
  { "deviceId": "string (16 hex chars)", "type": "refresh", "refreshToken": "string" }
  ```
- **Response**: `{ accessToken: string, refreshToken?: string }`
- **Notes**: single-flight; used both for first login and renewal; `forceNetwork=true` skips the
  “still valid” shortcut; 401/403 clears the session; rotation of `refreshToken` is optional.
  Called automatically on 401 from any other endpoint.

### 5.2 Users, account and session overview

#### GET `/v1/users/me`
- **Source**: `lib/api.ts:442 getMyProfile`
- **Response**: `MyProfileResponse` (§7). Only `gender` is consumed by this build (stored as the
  ranking/search default and used by the settings session flow).

#### GET `/v1/coin/balance`
- **Source**: `lib/api.ts:663 getCoinBalance`
- **Response**: `CoinBalanceResponse` → `{ balance: number, freeBalance?: number, paidBalance?: number }`
- **Notes**: used inside `getSessionOverview` (tolerates failure).

#### GET `/v1/coin/auto-payment/settings`
- **Source**: `lib/api.ts:667 getCoinAutoPaymentSettings`
- **Response**: typed `unknown`; the declared interface `AutoPaymentSettingsResponse` is
  `{ enabled: boolean, threshold?: number, amount?: number }`.
- **Notes**: not called by any UI in this build.

#### GET `/v1/creators/me/stats`
- **Source**: `lib/api.ts:671 getCreatorStats`
- **Response**: `CreatorStatsResponse` → `{ followingCount, followerCount, plotCount, totalInteractions? }`

#### GET `/v1/zeta-pass/subscription`
- **Source**: `lib/api.ts:675 getZetaPassSubscription`
- **Response**: `SubscriptionResponse` → `{ type, status, expiresAt?, autoRenew? }`

#### GET `/v1/zeta-pass/promotion/eligibility`
- **Source**: `lib/api.ts:679 getZetaPassPromotionEligibility`
- **Response**: `PromotionEligibilityResponse` → `{ eligible: boolean, reason?, promotionType? }`

#### GET `/v1/zeta-pass/pro-conversion/status`
- **Source**: `lib/api.ts:683 getZetaPassProConversionStatus`
- **Response**: `ProConversionStatusResponse` → `{ status, progress?, requiredInteractions? }`
- **Notes**: not called by any UI in this build.

#### GET `/v1/notifications/latest-updated-at`
- **Source**: `lib/api.ts:687 getLatestNotificationTime`
- **Response**: `NotificationTimeResponse` → `{ latestUpdatedAt: string }`

#### GET `/v1/app-push/settings/{type}`
- **Source**: `lib/api.ts:691 getAppPushSetting` (default `type = "CREATOR_NEW_PLOT"`)
- **Path param**: `type` — URL-encoded push setting type.
- **Response**: `unknown`; declared `PushSettingResponse` = `{ enabled: boolean, types?: string[] }`.
- **Notes**: not called by any UI in this build.

#### GET `/v1/open-stores/ZETA_STORE/products?productType=<type>`
- **Source**: `lib/api.ts:695 getStoreProducts`
- **Query**: `productType` (string, URL-encoded, required by the function).
- **Response**: `StoreProductsResponse` → `{ products?: { id, name, price, currency, description?, imageUrl? }[] }`
- **Notes**: not called by any UI in this build.

**Composite (no endpoint)**: `getSessionOverview()` (`api.ts:701-718`) runs
`Promise.allSettled([getCoinBalance, getCreatorStats, getZetaPassSubscription,
getZetaPassPromotionEligibility, getLatestNotificationTime, getUserChatProfiles(20)])` and returns
`SessionOverview` with `null` for each failed call.

### 5.3 Discovery, ranking and home

#### GET `/v1/infinite-plots?limit=<n>&cursor=<cursor>`
- **Source**: `lib/api.ts:338 getHomePlots` (defaults `limit=16`, `cursor=""`; the home hook passes 20)
- **Query**: `limit` (number, required); `cursor` (opaque string, omitted when empty; URL-encoded).
- **Response**: `ApiHomeResponse` → `{ plots?: Plot[], cursor?: string, nextCursor?: string, roomId?: string }`
- **Notes**: cursor semantics = “next page”; the client prefers `nextCursor` then `cursor`
  (`use-home-plots.ts:59`). The hook stops when a page adds no new ids and has no cursor.

#### GET `/v1/special-curation`
- **Source**: `lib/api.ts:347 getSpecialCuration`
- **Response**: `SpecialCurationResponse` → `{ plots?, banners?, specialPlots? }`
- **Notes**: not called by any UI in this build.

#### GET `/v1/banners`
- **Source**: `lib/api.ts:351 getBanners`
- **Response**: `unknown` (declared `Banner` = `{ id, imageUrl, linkUrl?, title?, description? }`).
- **Notes**: unused in this build.

#### GET `/v1/popups`
- **Source**: `lib/api.ts:355 getPopups`
- **Response**: `unknown` (declared `Popup` = `{ id, title, message, imageUrl?, actionUrl?, actionText? }`).
- **Notes**: unused in this build.

#### GET `/v1/feature-flags/{name}`
- **Source**: `lib/api.ts:359 getFeatureFlag`
- **Path param**: `name` — URL-encoded.
- **Response**: `unknown` (declared `FeatureFlagResponse` = `{ enabled, name, config? }`).
- **Notes**: unused in this build.

#### GET `/v1/genres/ranking`
- **Source**: `lib/api.ts:364 getGenresRanking`
- **Response**: `GenreRankingResponse` → `{ genres?: { id, name, rank, plotCount }[] }`
- **Notes**: unused in this build.

#### GET `/v1/plots/ranking?limit&gender&type&filterType=GENRE&filterValues`
- **Source**: `lib/api.ts:368 getRanking`
- **Query**:
  - `limit` (default 20; ranking UI passes 100)
  - `gender` (`MALE` | `FEMALE`; default `getGender() || "MALE"`)
  - `type` (`TREND` is translated to `TRENDING`; UI uses `TRENDING`, `BEST`, `NEW`)
  - `filterType=GENRE` (constant)
  - `filterValues` (default `"all"`, URL-encoded)
- **Response**: `ApiRankingResponse` → `{ rankings?: Plot[], roomId?: string }`
- **Notes**: the UI replaces each plot's `rank` with its row position (1-based) but keeps
  `rankDiff` from the server (`use-ranking-plots.ts:65-71`). It requests up to 100 items and
  reveals them 20 at a time client-side.

#### GET `/v1/plots/liked?limit=<n>`
- **Source**: `lib/api.ts:476 getLikedPlots` (default 30)
- **Response**: `LikedPlotsResponse` → `{ plots?, cursor?, nextCursor? }`
- **Notes**: unused in this build.

#### GET `/v1/plots/{plotId}/similar-plots?limit=<n>`
- **Source**: `lib/api.ts:467 getSimilarPlots` (default 12)
- **Response**: `SimilarPlotsResponse` → `{ plots?: Plot[] }`
- **Notes**: unused in this build.

### 5.4 Search

#### GET `/v2/plots/search?keyword&order&limit[&cursor][&source]`
- **Source**: `lib/api.ts:395 searchPlots`
- **Query**:
  - `keyword` (string, required; may be `#tag`)
  - `order` (`RECOMMENDED` default | `LATEST` | `MALE_RECOMMENDED` | `FEMALE_RECOMMENDED`)
  - `limit` (default 18; UI passes 18)
  - `cursor` (opaque, omitted when empty)
  - `source` (optional tracking hint; the type comment says `RECOMMEND` / `RELATED`, but no
    caller in this build sets it)
- **Response**: `PlotSearchResponse` → `{ items?: { type: string, plot: Plot }[], nextCursor?: string | null, requestId?: string }`
- **Notes**: UI maps `items[].plot`, filters items without `id`, substitutes `imageUrl` with
  `coverImageUrl` when the former is absent, de-duplicates by id, and continues while
  `nextCursor` is truthy (`use-plot-search.ts:58-78`).

#### GET `/v2/plots/search/plot-count?keyword=<keyword>`
- **Source**: `lib/api.ts:414 getPlotSearchCount`
- **Response**: `{ count?: number }`; returns `0` when absent.
- **Notes**: decorative; failures are ignored. UI displays `9,999+` above 9999.

#### GET `/v1/plots/search/autocomplete?keyword=<keyword>`
- **Sources**: `lib/api.ts:427 getSearchSuggestions` and `lib/api.ts:1129 searchHashtagSuggestions`
- **Query**: `keyword` (URL-encoded).
- **Response**: `{ hashtags?: { hashtag: string, count?: number }[] }`
- **Notes**: `getSearchSuggestions` overrides `x-client-type: web` and `x-device-type: pc_web`
  (Android gets `APP_UPDATE_REQUIRED`); returns items with a non-empty `hashtag`.
  `searchHashtagSuggestions` sends normal app headers and returns `hashtags[].hashtag` as
  `string[]`. Debounce: search box 200 ms (`use-search-suggestions.ts:4`), hashtag editor 300 ms
  (`publicity-section.tsx:330`).

### 5.5 Plots and characters (public)

#### GET `/v1/plots/{plotId}`
- **Source**: `lib/api.ts:447 getPlot`
- **Path param**: `plotId`.
- **Response**: `PlotDetailResponse` (§7), validated by `PlotDetailResponseSchema`.
- **Notes**: used by plot detail dialog, chat header, new-chat prefetch, character description
  fallback, export, and quiz automation. The schema requires `id` and `name`; the dialog falls back
  across `title/description/synopsis/summary/hashTags/tags/chatCount/viewCount`.

#### GET `/v2/plots/{plotId}/images`
- **Source**: `lib/api.ts:453 getPlotImages`
- **Response**: `unknown` (declared `PlotImage` = `{ id, url, type, order }`).
- **Notes**: unused in this build.

#### GET `/v2/plots/{plotId}/characters/{characterId}/images`
- **Source**: `lib/api.ts:457 getCharacterImages`
- **Response**: `CharacterImageResponse` → `{ images: { imageUrl: string, aspectRatio: number }[] }`,
  validated by `CharacterImageResponseSchema`.
- **Notes**: used by the character detail sheet carousel; failures are only logged.

### 5.6 Rooms

#### GET `/v1/rooms/active-room-id?plotId=<plotId>`
- **Source**: `lib/api.ts:480 getActiveRoomId`
- **Response**: `ActiveRoomIdResponse` → `{ roomId?: string }`
- **Notes**: errors are swallowed by `new-chat.ts` and treated as “no active room”.

#### POST `/v1/rooms`
- **Source**: `lib/api.ts:486 createRoom`
- **Body**: `{ plotId: string }`, or `{ plotId: string, intent: string }` when an intent is given.
  The only intent used in the code is `"AUTO"` from the publish dialog
  (`publish-dialog.tsx:144`).
- **Response**: `CreateRoomResponse` →
  ```ts
  {
    id: string
    createdAt: string
    lastMessage: { id, sender: { id, type }, contents: unknown[], messageTime: string }
    isActive: boolean
    title: string | null
    unreadCount: number
    plot: PlotDetailResponse
  }
  ```
- **Notes**: used for starting a chat, resetting a room (creates a new room and navigates), and
  starting a chat right after publishing.

#### GET `/v1/rooms?limit&orderBy.property=LAST_MESSAGE_TIME&orderBy.direction=DESC[&cursor]`
- **Source**: `lib/api.ts:497 getRooms` (default `limit=30`)
- **Query**: `limit`; `orderBy.property` fixed to `LAST_MESSAGE_TIME`; `orderBy.direction` fixed to
  `DESC`; optional `cursor` (URL-encoded).
- **Response**: `ApiRoomsResponse` → `{ rooms?: Room[], nextCursor?: string | null, cursor?: string | null }`
- **Notes**: `getNextRoomsCursor(data)` returns `data.nextCursor || data.cursor || null`
  (`api.ts:504-506`). The rooms page stops paging on a repeated cursor or a page with no new ids
  (`rooms.tsx:83-86`).

#### GET `/v1/rooms/{roomId}`
- **Source**: `lib/api.ts:508 getRoom`
- **Response**: `RoomDetailResponse` (`Room` + `{ plot?: PlotDetailResponse, unreadCount?: number }`)
- **Notes**: the room detail embeds the plot (characters, chatProfiles, name, imageUrl), which the
  chat page uses for avatars, header and profile selection. `Room` also accepts arbitrary extra keys.

#### DELETE `/v1/rooms/{roomId}`
- **Source**: `lib/api.ts:512 deleteRoom`
- **Response**: `DeleteRoomResponse` → `{ success: boolean }`
- **Notes**: “退出” in the chat header deletes the room (messages are lost) and navigates to
  `/rooms` (`chat-header.tsx:133-148`).

#### GET `/v1/rooms/{roomId}/model-setting`
- **Source**: `lib/api.ts:516 getRoomModelSetting`
- **Response**: `ModelSettingResponse` → `{ model?, type?, temperature?, maxTokens? }`
- **Notes**: only used for the header subtitle `Model: <model|type>`; a failure shows `オンライン`.

#### GET `/v1/rooms/{roomId}/settings/cyoa`
- **Source**: `lib/api.ts:522 getRoomCyoaSetting`
- **Response**: `CyoaSettingResponse` → `{ enabled: boolean, settings?: Record<string, unknown> }`
- **Notes**: unused in this build; per-message `cyoa` is used instead (§8.5).

#### GET `/v1/rooms/{roomId}/intros/before-selection`
- **Source**: `lib/api.ts:526 getIntroBeforeSelection`
- **Response**: `IntroBeforeSelectionResponse` → `{ introMessages?: Message[] }`
- **Notes**: called when a room has zero messages; the returned intro messages are displayed while
  the profile-selection sheet is open.

#### POST `/v1/rooms/{roomId}/intros`
- **Source**: `lib/api.ts:534 createIntro`
- **Body**: none. (`post()` always sets `Content-Type: application/json`, but attaches a body only
  when one is passed; this call passes none.)
- **Response**: `CreateIntroResponse` → `{ success: boolean, message?: Message }`
- **Notes**: called after a chat profile is chosen to generate the opening message; the client then
  reloads the latest messages and closes the sheet.

### 5.7 Messages

#### GET `/v1/rooms/{roomId}/messages?limit=<n>`
- **Source**: `lib/api.ts:548 getMessages` (default 30)
- **Query**: `limit` (chat page uses 50, history 30, export 50).
- **Response**: `ApiMessagesResponse` → `{ messages?: RuntimeMessage[] }`
- **Notes**: returns the **latest** page (the UI treats `messages[0]` as the oldest in the window).
  A full page (`length === limit`) means more history may exist.

#### GET `/v1/rooms/{roomId}/messages?limit=<n>&cursor=<roomId>:<oldestMessageId>`
- **Source**: `lib/api.ts:557 getMessagesByCursor`
- **Query**: `limit` (default 30); `cursor` = `encodeURIComponent(`${roomId}:${oldestMessageId}`)`.
- **Response**: same as above.
- **Notes**: the cursor is the oldest message id currently loaded, prefixed with the room id and a
  colon. Returns messages older than the cursor. The client de-duplicates by id and stops when a
  page has no new messages or fewer than `limit` items (`use-chat-messages.ts:112-123`). Export loops
  up to 400 pages of 50 (`message-export.ts:87-96`).

#### POST `/v1/rooms/{roomId}/messages/stream`
- **Source**: `lib/api.ts:568 sendMessageStream`
- **Headers**: common + `accept: text/event-stream` + `Content-Type: application/json` + Bearer.
- **Body**: `{ "type": "TEXT", "text": "string" }` (the UI does not disable sending an empty
  input; an empty `text` is sent and handled as a continuation — inferred from the code path)
- **Response**: SSE stream (§6). No JSON response.
- **Notes**: aborted by the page-level `AbortController` when leaving the room; abort is not treated
  as an error.

#### POST `/v1/rooms/{roomId}/messages/{messageId}/candidates/stream`
- **Source**: `lib/api.ts:584 regenMessageStream`
- **Body**: none (`undefined`).
- **Response**: SSE stream with the same event shape as send (§6).
- **Notes**: generates a new candidate for an existing BOT message. After the stream, the UI fetches
  candidates, selects the newest, and applies its contents.

#### GET `/v1/rooms/{roomId}/messages/{messageId}/candidates?limit=<n>`
- **Source**: `lib/api.ts:600 getCandidates` (default 100)
- **Response**: `CandidatesResponse` → `{ candidates?: Candidate[] }`
- **Notes**: candidate order is oldest→newest; the current one is identified by the message's
  `candidateId`; when not found the client assumes the last index.

#### PUT `/v1/rooms/{roomId}/messages/{messageId}`
- **Source**: `lib/api.ts:610 selectCandidate`
- **Body**: `{ "type": "CANDIDATE", "candidateId": "string" }`
- **Response**: `SelectCandidateResponse` → `{ success: boolean, message?: Message }`
- **Notes**: marks a candidate as the message's selected content. Called after regen and on every
  candidate swipe (swipe call is fire-and-forget).

#### PUT `/v1/rooms/{roomId}/messages/{messageId}/candidates/{candidateId}`
- **Source**: `lib/api.ts:622 editMessage`
- **Body**: `{ "requestId": crypto.randomUUID(), "text": "string" }`
- **Response**: `EditMessageResponse` → `{ success: boolean, message?: Message }`
- **Notes**: edits the text of a specific candidate. After success the UI invalidates cached
  candidates for that message, reloads the latest page, clears recommendations and scrolls down.

#### DELETE `/v1/rooms/{roomId}/room-messages`
- **Source**: `lib/api.ts:636 deleteMessages`
- **Body**: `{ "messagePointer": { "messageId": "string", "roomId": "string" } }`
- **Response**: `DeleteMessagesResponse` → `{ success: boolean, deletedCount?: number }`
- **Notes**: deletes the pointed message **and everything after it** (delete-mode UI says messages
  from that point are removed). The client then reloads the latest page.

### 5.8 Recommended replies

#### GET `/v1/rooms/{roomId}/recommended-messages`
- **Source**: `lib/api.ts:646 getRecommended`
- **Response**: `RecommendedResponse` → `{ isAbusing?: boolean, recommendedMessages?: RecommendedMessageEntry[], messages?: RecommendedMessageEntry[] }`
  where `RecommendedMessageEntry = { replies?: { id?, text?, content?, type? }[], text?, content? }`.
- **Notes**: the UI flattens `replies` arrays, otherwise takes the entry itself; a reply's text is
  `text || content || message`. Empty results trigger one automatic `refreshRecommended` call
  (`use-chat-recommend.ts:19-29`). Results are de-duplicated by text and paginated 3 per page.

#### POST `/v1/rooms/{roomId}/recommended-messages/multiple`
- **Source**: `lib/api.ts:650 refreshRecommended`
- **Body**: none.
- **Response**: `RefreshRecommendedResponse` → `{ success: boolean, count?: number }`
- **Notes**: generates a new batch; the UI immediately re-fetches the GET endpoint.

#### GET `/v1/recommended-messages/quota`
- **Source**: `lib/api.ts:658 getRecommendQuota`
- **Response**: `RecommendQuotaResponse` → `{ remainCount?, remainingCount?, totalCount?, resetAt? }`
- **Notes**: failures are ignored; displayed in the recommendation panel.

### 5.9 Chat profiles (user profiles, room plot profiles, personas)

#### GET `/v1/user-chat-profiles?limit[&plotId][&roomId]`
- **Source**: `lib/api.ts:721 getUserChatProfiles` (default `limit=20`)
- **Query**: `limit` only when truthy; `plotId` and `roomId` only when non-empty.
- **Response**: `UserChatProfilesResponse` → `{ userChatProfiles?: UserChatProfile[], profiles?: UserChatProfile[], cursor?, nextCursor? }`
- **Notes**: settings uses `limit=50`; chat uses 20 with both ids. The client reads
  `userChatProfiles` and falls back to `profiles` only in settings.

#### POST `/v1/user-chat-profiles`
- **Source**: `lib/api.ts:755 createUserChatProfile`
- **Body**: `{ name: string, description?: string, profileImageUrl?: string }` — optional fields are
  omitted when falsy (empty string is omitted).
- **Response**: `UserChatProfile` (`{ id, name, description?, isDefault?, profileImageUrl?, selected? }`),
  validated by `UserChatProfileSchema`.
- **Notes**: `profileImageUrl` must be the signed URL returned by the upload endpoint.

#### POST `/v1/user-chat-profiles/abusing`
- **Source**: `lib/api.ts:773 checkUserChatProfileAbuse`
- **Body**: `{ name: string, description?: string }`
- **Response**: `AbuseCheckResponse` → `{ isAbusing: boolean, reason?: string }`
- **Notes**: called before create/update; `isAbusing` blocks the save with
  `不適切な内容が含まれています`.

#### PATCH `/v1/user-chat-profiles/{profileId}`
- **Source**: `lib/api.ts:786 updateUserChatProfile`
- **Body**: `{ name: string, description?: string, profileImageUrl?: string }`.
  `description: ""` clears it; `undefined` omits it. For `profileImageUrl`: `undefined` leaves it,
  `""` clears it, a signed upload URL replaces it (`api.ts:790-796`).
- **Response**: `unknown` (no schema).
- **Notes**: re-sending a stored, secret-less URL is rejected (403 "Invalid image url"), so callers
  only send the field when the image changed.

#### DELETE `/v1/user-chat-profiles/{profileId}`
- **Source**: `lib/api.ts:799 deleteUserChatProfile`
- **Response**: `unknown`.
- **Notes**: UI confirms with a native `confirm()`.

#### PUT `/v1/user-chat-profiles/{profileId}/selected`
- **Source**: `lib/api.ts:803 selectUserChatProfile`
- **Body**: `{ plotId?: string, roomId?: string }` — both keys are always present from this function
  (possibly `undefined`, which `JSON.stringify` drops).
- **Response**: `SelectProfileResponse` → `{ success: boolean, profile?: UserChatProfile }`
- **Notes**: attaches the user profile to a room/plot; in a new room it is followed by `createIntro`.

#### PUT `/v1/user-chat-profiles/{profileId}/default`
- **Source**: `lib/api.ts:813 setDefaultUserChatProfile`
- **Body**: `{}`.
- **Response**: `unknown`.
- **Notes**: settings “選択” button.

#### POST `/v1/user-chat-profiles/images`
- **Source**: `lib/api.ts:735 uploadUserChatProfileImage`
- **Body**: `multipart/form-data` with `image` (file/blob) and optional `cropCoordinates`
  (a JSON string, see below).
- **Response**: `ImageUploadResponse` → `{ imageUrl: string }`.
- **Notes**: no `Content-Type` header (browser boundary). `cropCoordinates` is
  `JSON.stringify({ minX, minY, maxX, maxY })` with integer pixels of the cropped source
  (`image-crop-dialog.tsx:119-132`). Minimum cropped size 224×224; user plot chat profiles use 256.

#### POST `/v1/rooms/{roomId}/user-plot-chat-profiles/selected`
- **Source**: `lib/api.ts:819 selectPlotChatProfile`
- **Body**:
  ```json
  {
    "plotChatProfileId": "string",
    "plotId": "string",
    "name": "string",
    "profileImageUrl": "string",
    "summary": "string",
    "description": "string"
  }
  ```
  Empty strings are sent when unknown (`name`, `profileImageUrl`, `summary`, `description` required).
- **Response**: `SelectPlotChatProfileResponse` → `{ success: boolean }`
- **Notes**: creates (or replaces) the room-scoped `/me` record from a creator preset. Followed by
  `createIntro` to start the chat.

#### GET `/v1/rooms/{roomId}/user-plot-chat-profiles/me`
- **Source**: `lib/api.ts:842 getMyPlotChatProfile`
- **Response**: `MyPlotChatProfileResponse` →
  `{ id, userId, roomId, plotChatProfileId?, name, imageUrl?, summary?, description?, selected? }`,
  validated by `MyPlotChatProfileResponseSchema`.
- **Notes**: once this record exists it is the only plot profile shown by the UI.

#### PATCH `/v1/rooms/{roomId}/user-plot-chat-profiles/me`
- **Source**: `lib/api.ts:902 updateMyPlotChatProfile`
- **Body**: `{ name?: string, description?: string, imageUrl?: string }` — only provided keys are
  sent; an omitted `imageUrl` keeps the current image.
- **Response**: `unknown`.
- **Notes**: profile editor PATCHes only changed fields.

#### PUT `/v1/rooms/{roomId}/user-plot-chat-profiles/{plotChatProfileId}/selected`
- **Source**: `lib/api.ts:887 selectMyPlotChatProfile`
- **Body**: `{ "plotId": "string" }`
- **Response**: `SelectPlotChatProfileResponse`.
- **Notes**: switches the room's selection to an existing `/me` record (no new record).

#### POST `/v1/user-plot-chat-profiles/images`
- **Source**: `lib/api.ts:858 uploadUserPlotChatProfileImage`
- **Body**: multipart `image` + optional `cropCoordinates` (JSON string).
- **Response**: `ImageUploadResponse`.
- **Notes**: same as user-profile upload but the UI enforces a 256 px minimum
  (`profile-select-sheet.tsx:61`).

#### GET `/v1/plots/{plotId}/rooms/{roomId}/user-personas/selected`
- **Source**: `lib/api.ts:920 getSelectedUserPersona`
- **Response**: `SelectedUserPersonaResponse` → `{ name, profileImageUrl?, description? }`,
  validated by `SelectedUserPersonaResponseSchema`.
- **Notes**: legacy/fallback user persona used by message export when `/me` is unavailable.

Same path, second wrapper:
- **Source**: `lib/api.ts:538 getSelectedPersona`
- **Response**: `SelectedPersonaResponse` → `{ profile?: UserChatProfile }` (no schema).
- **Notes**: declared but not called by any UI in this build. Whether the server actually returns
  `profile` for the same request is unverified.

### 5.10 Quiz

#### GET `/v1/daily-quizzes`
- **Source**: `lib/api.ts:937 getQuiz`
- **Response**: `QuizData` →
  `{ id: number, type: string, question?: QuizQuestion, selection?: QuizSelection, availableAt?: string, rewardUntil?: string, claimed?: boolean, rewardClaimed?: boolean }`
- **Notes**: `type` values observed by the client: `"Selected"`, `"Claimed"` (plus question states).
  `id` is the quiz id used in the paths below.

#### POST `/v1/daily-quizzes/{quizId}/selection`
- **Source**: `lib/api.ts:941 joinQuiz`
- **Body**: `{ "selection": { "type": "SinglePlotSelection", "plotId": "string" } }`
- **Response**: `JoinQuizResponse` → `{ success: boolean, selection?: QuizSelection }`
- **Notes**: joins the quiz with one plot choice. The automation picks the plot with the highest
  `interactionCount` among `question.plots` (see §9.10).

#### POST `/v1/daily-quizzes/{quizId}/claim-reward`
- **Source**: `lib/api.ts:950 claimQuiz`
- **Body**: none.
- **Response**: `ClaimQuizResponse` → `{ success: boolean, reward?: { type, amount, currency? } }`
- **Notes**: retried once after 2 s if the user just joined and the first claim fails.

### 5.11 Creator: plot list, drafts and publishing

#### GET `/v1/plots/creator?limit&orderBy.property=UPDATED_AT&orderBy.direction=DESC&status&modes=STORY_CHAT,VISUAL_NOVEL[&isPrivate][&cursor]`
- **Source**: `lib/api.ts:1029 listCreatorPlots` (default `limit=15`)
- **Query**:
  - `limit` (number)
  - `orderBy.property=UPDATED_AT`, `orderBy.direction=DESC` (constants)
  - `status` = `PRERELEASE` | `RELEASE`
  - `modes=STORY_CHAT,VISUAL_NOVEL` (constant `CREATOR_MODES`; `URLSearchParams` serializes the comma
    as `%2C`)
  - `isPrivate` = `"true"` | `"false"` when the caller sets it
  - `cursor` when present
- **Response**: `CreatorPlotListResponse` → `{ plots: CreatorPlot[], nextCursor: string | null }`,
  validated by `CreatorPlotListSchema`.
- **Notes**: the create page uses three lists: draft (`PRERELEASE`, any privacy),
  public (`RELEASE`, `isPrivate=false`), private (`RELEASE`, `isPrivate=true`).

#### POST `/v1/plots`
- **Source**: `lib/api.ts:1056 createCreatorPlot`
- **Body**: none.
- **Response**: `CreatorPlot`, validated by `CreatorPlotSchema`. The server creates an empty
  `PRERELEASE` plot with a `draft`.
- **Notes**: immediately navigates to `/create/plots/{id}`.

#### GET `/v1/plots/{plotId}/creator`
- **Source**: `lib/api.ts:1062 getCreatorPlot`
- **Response**: `CreatorPlot` (validated).
- **Notes**: loads the editor; also used to confirm deletion and to refresh selected fields.

#### GET `/v1/creators/dashboard/plots/{plotId}/stats?duration=WEEK|MONTH`
- **Source**: official Android app `getPlotStatsApi` (HAR #1516); not present in the `zeta/`
  reference client.
- **Query**: `duration` = `WEEK` (last 7 days, the app's default) or `MONTH` (last 30 days).
- **Response**: `CreatorPlotStatsResponse` (§7): top-level `interactionCount`,
  `showUserCount`, `showToPress`, `pressToPlay`, `playToSuccess`, daily arrays, `total`
  (all languages) and `byLanguage[]`.
- **Notes**: `showUserCount` is the dashboard's "impressions" metric (unique users reached,
  not raw views). `showToPress` is the click rate from impressions, `pressToPlay` is the talk
  conversion rate, and `playToSuccess` is the 10-minute talk conversion rate. Metric objects
  are `{ value, average, level }` with `level` ∈ `EXCELLENT`, `ABOVE_AVERAGE`, `AVERAGE`,
  `BELOW_AVERAGE`, `POOR`; they are `null` until data exists. Metrics update twice a day.
  A missing plot/stats answers `CREATOR_DASHBOARD_PLOT_STATS_NOT_FOUND`.

#### PATCH `/v1/plots/{plotId}`
- **Source**: `lib/api.ts:1069 patchCreatorPlot`
- **Body**: partial section object from `buildSectionBody` (§8.3), e.g.
  `{ "name": ..., "longDescription": ..., "narrator": ... }` or `{ "characters": [...] }`, etc.
- **Response**: `CreatorPlot` (validated); the response's `draft` is the new server state.
- **Notes**: autosave sends all dirty sections in one PATCH, debounced 700 ms, serialized;
  each sent section whose version did not change while the request was in flight is replaced from
  the response's `draft` (character ids are adopted either way). `isPrivate` is **not** part of a
  section.

#### PUT `/v1/plots/{plotId}`
- **Source**: `lib/api.ts:1079 putCreatorPlot`
- **Body**: full publish body from `buildPublishBody` (§8.3):
  `{ plotId, name, longDescription, narrator, imageUrl, shortDescription, hashtags, isAboutPublic,
  about, isCreatorCommentPublic, creatorComment, isExampleConversationPublic, lorebookIds,
  stylePreset, infoBoxSetting, cyoaSetting, plugins, characters, intros, exampleConversations,
  chatProfiles }`.
- **Response**: `CreatorPlot` (validated).
- **Notes**: sent right before publishing; `shortDescription`, `longDescription`, `creatorComment`
  are always strings (fallback `""`); `isLongDescriptionPublic`, `initialRoomImageUrl` and
  `updatedAt` are deliberately not sent.

#### PATCH `/v1/plots/{plotId}/private`
- **Source**: `lib/api.ts:1088 setCreatorPlotPrivate`
- **Body**: `{ "isPrivate": boolean }`
- **Response**: `CreatorPlot` (validated).
- **Notes**: immediate, not autosaved; the UI reverts on failure. Public→private is forbidden after
  release by the UI.

#### PATCH `/v1/plots/{plotId}/status`
- **Source**: `lib/api.ts:1098 setCreatorPlotStatus`; wrappers `publishCreatorPlot` (`api.ts:1104`,
  status `RELEASE`) and `deleteCreatorPlot` (`api.ts:1108`, status `DELETE`).
- **Body**: `{ "status": "RELEASE" | "DELETE" }`
- **Response**: `CreatorPlot` (validated).
- **Notes**: `RELEASE` publishes or re-publishes. `DELETE` is immediate deletion; the client
  verifies with GETs afterwards (§8.8).

#### GET `/v1/plots/check-name?name=<name>`
- **Source**: `lib/api.ts:1113 checkPlotName`
- **Response**: `{ warnKeywords?: string[] | null }` (validated `CheckPlotNameSchema`); returns `[]`
  when clean.
- **Notes**: called on blur of plot name and character name; the UI displays
  `[警告ワード: a、b]`. Failures show `名前の確認に失敗しました`.

#### POST `/v1/keywords/test`
- **Source**: `lib/api.ts:1121 testKeywords`
- **Body**: `{ "type": "ABUSING_PLOT_PROMPT" | "ABUSING_PLOT_HASHTAG", "text": "string" }`
- **Response**: `{ hasAbusingKeyword: boolean }` (validated `KeywordTestSchema`); the function returns
  the boolean.
- **Notes**: called on blur for plot description/narrator, before adding a hashtag, and for every
  publish keyword target; failures do not block editing (only a hint).

### 5.12 Creator: profile-image generation

#### GET `/v1/plots/profile-image/styles`
- **Source**: `lib/api.ts:1140 getProfileImageStyles`
- **Response**: `{ styles: ProfileImageStyle[] }` (validated `ProfileImageStyleListSchema`).
- **Notes**: the UI disables styles with `enabled === false`, shows `price` as “N pieces” or “無料”,
  and warns when `isZetaModel === false` (PixAI-provided).

#### POST `/v1/plots/profile-image/{plotId}/job/register`
- **Source**: `lib/api.ts:1149 registerProfileImageJobs`
- **Body**:
  ```json
  {
    "prompt": "string",
    "quantity": 1 | 2 | 4,
    "styleId": "string",
    "defaultPrompt": "string",
    "negativePrompt": "string"
  }
  ```
- **Response**: `{ jobIds: string[] }` (validated `ProfileImageJobIdsSchema`).
- **Notes**: registers `quantity` jobs and returns one id per image.

#### GET `/v1/plots/profile-image/job/{jobId}`
- **Source**: `lib/api.ts:1167 getProfileImageJob`
- **Response**: `ProfileImageJobStatus` →
  `{ status: string, userStatus?: string | null, blockDays?: number | null, profileImageResultId?: string | null }`
- **Notes**: polled after an initial 1 s delay, then every 5 s, up to 120 attempts.
  `status === "COMPLETE"` + `profileImageResultId`
  → fetch the result; `status !== "IN_PROGRESS"` (and not COMPLETE) → failure. A `userStatus`
  other than `"NORMAL"` means generation is restricted (message includes `blockDays`).

#### GET `/v1/plots/profile-image/{plotId}/history?limit=<n>[&cursor]`
- **Source**: `lib/api.ts:1174 getProfileImageHistory` (default limit 10)
- **Response**: `ProfileImageHistoryResponse` → `{ profileImages: ProfileImageResult[], nextCursor: string | null }`
- **Notes**: merge pages by result `id`.

#### GET `/v1/plots/saved-profile-image/list?limit=<n>[&cursor]`
- **Source**: `lib/api.ts:1187 getSavedProfileImages` (default limit 20)
- **Response**: `ProfileImageHistoryResponse`.
- **Notes**: “保存済み” tab of the profile-image picker.

#### GET `/v1/plots/profile-image/{resultId}`
- **Source**: `lib/api.ts:1200 getProfileImageResult`
- **Path param**: `resultId` — the generation result id (same as history item id).
- **Response**: `ProfileImageResult`.
- **Notes**: `imageUrl` is a signed URL and must be stored/sent exactly as returned.

### 5.13 Creator: galleries, cover and chat-profile images

Multipart uploads never set `Content-Type`; the helper `requestForm` (`api.ts:1207-1212`) only
ensures the token and passes the `FormData`.

#### POST `/v2/plots/{plotId}/characters/{characterId}/images`
- **Sources**: `lib/api.ts:1215 addCharacterImage` (generated image by URL) and
  `lib/api.ts:1463 uploadCharacterImage` (local file).
- **Body** (one of):
  - generated: `multipart/form-data` with `imageUrls=<imageUrl>` (repeated field supported by
    FormData; this client sends one).
  - local upload: `images=<blob>` (filename), `widths=<int>`, `heights=<int>`,
    `aspectRatios=<number>` — one value per image; this client sends one image with matching
    singular values.
- **Response**: `{ results: ImageSetResult[] }` (validated `ImageSetResultsSchema`), function returns
  `results`.
- **Notes**: `ImageSetResult = { type: string, imageUrl: string | null }`. Success is detected by
  `type === "Success" && imageUrl`; the returned URL is then cropped/set.

#### PUT `/v2/plots/{plotId}/characters/{characterId}/images`
- **Source**: `lib/api.ts:1477 replaceCharacterImage`
- **Body**: multipart `image` (blob), `width`, `height`, `aspectRatio`, `sequence` (0-based).
- **Response**: `{ imageUrl: string }` (validated `ImageUrlResponseSchema`); function returns the URL.
- **Notes**: replaces the gallery item at `sequence` (required).

#### DELETE `/v2/plots/{plotId}/characters/{characterId}/images`
- **Source**: `lib/api.ts:1492 deleteCharacterImage`
- **Body**: `{ "sequence": number }` (JSON body on DELETE).
- **Response**: `unknown`.
- **Notes**: `sequence` is 0-based gallery order.

#### POST `/v2/plots/{plotId}/characters/{characterId}/images/crop`
- **Source**: `lib/api.ts:1233 cropCharacterImage`
- **Body**:
  ```json
  { "imageUrl": "string", "cropCoordinates": { "minX": 0, "minY": 0, "maxX": 0, "maxY": 0 } }
  ```
- **Response**: `{ imageUrl: string }`; function returns the URL.
- **Notes**: server-side crop (image already on the server). The client crops gallery images this way.

#### GET `/v2/plots/{plotId}/characters/{characterId}/images/creator`
- **Source**: `lib/api.ts:1438 listCharacterGallery`
- **Response**: `{ images: { imageUrl: string, aspectRatio?: number | null }[] }` (validated
  `GalleryListSchema`); function maps to `GalleryImage[]` with `aspectRatio ?? 1`.
- **Notes**: creator gallery list (distinct from the public character image endpoint).

#### POST `/v2/plots/{plotId}/images`
- **Sources**: `lib/api.ts:1271 addPlotCoverImage` (generated URL) and
  `lib/api.ts:1496 uploadCoverImage` (local file).
- **Body**: same two multipart shapes as character images: `imageUrls=<url>`, or
  `images` + `widths` + `heights` + `aspectRatios`.
- **Response**: `{ results: ImageSetResult[] }`.
- **Notes**: the server stores the cover on the draft; the client updates `draft.imageUrl` locally
  via `ctrl.setLocal` (no autosave section).

#### DELETE `/v2/plots/{plotId}/images`
- **Source**: `lib/api.ts:1505 deleteCoverImage`
- **Body**: `{ "sequence": number }`.
- **Response**: `unknown`.
- **Notes**: removes a cover-gallery item by 0-based sequence.

#### GET `/v2/plots/{plotId}/images/creator`
- **Source**: `lib/api.ts:1444 listCoverGallery`
- **Response**: gallery list (`images[]`), mapped like the character gallery.

#### PUT `/v2/plots/{plotId}/chat-profiles/{chatProfileId}/images`
- **Sources**: `lib/api.ts:1250 setChatProfileImage` (generated image) and
  `lib/api.ts:1510 uploadChatProfileImage` (local file).
- **Body** (one of):
  - generated: multipart `imageUrl=<url>` and optional `profileImageResultId=<id>`.
  - local file: multipart `image` (blob), `width`, `height`, `aspectRatio` (no result id; LIVE D9).
- **Response**: `{ imageUrl: string }`; function returns the URL.
- **Notes**: the returned URL is written into the draft chat profile (`imageUrl`).

### 5.14 Creator: example chat (SSE)

#### POST `/v1/plots/{plotId}/example-chat`
- **Source**: `lib/api.ts:1296 streamExampleChat`
- **Headers**: common + `accept: text/event-stream` + `Content-Type: application/json` + Bearer.
- **Body**:
  ```json
  {
    "messages": [
      {
        "senderType": "BOT" | "USER",
        "contents": [
          { "type": "TEXT", "speakerName": "optional for BOT", "position": "LEFT" | "RIGHT", "text": "string" }
        ],
        "messageTime": "ISO-8601 string"
      }
    ]
  }
  ```
- **Response**: SSE stream of `ExampleChatStreamEvent` (§6, §7).
- **Notes**: `senderType` is `"USER"` when a draft message's `sender === "USER"`, otherwise `"BOT"`;
  `position` is `RIGHT` for the user, `LEFT` otherwise; `speakerName` is included only for non-user
  messages that have one; `messageTime` is the current time (`new Date().toISOString()`).
  The UI appends each completed reply part (per content item) as a separate draft BOT message.

### 5.15 Creator: lorebooks

#### GET `/v1/lorebooks/discovery/recommend?limit=<n>[&cursor]`
- **Source**: `lib/api.ts:1312 getLorebookRecommendations` (default 20)
- **Response**: `LorebookListResponse` → `{ lorebooks: { lorebook: LorebookSummary, coverImageUrl?: string | null }[], nextCursor: string | null }`
- **Notes**: “もっと見る” appends pages.

#### GET `/v1/lorebooks/{lorebookId}`
- **Source**: `lib/api.ts:1518 getLorebookDetail`
- **Response**: `LorebookSummary` → `{ id, title, description?, ... }` (validated
  `LorebookDetailSchema`).
- **Notes**: used to resolve titles of selected lorebooks that are not in the loaded list.

### 5.16 Creator: plugins, dice, phone, comment window

#### GET `/v1/plugins`
- **Source**: `lib/api.ts:1326 getPluginCatalog`
- **Response**: `{ plugins: { id, displayName?, paid? }[] }` (validated `PluginCatalogSchema`);
  function returns `PluginCatalogItem[]` with `displayName ?? id` and `paid === true`.
- **Notes**: not called by any UI in this build.

#### GET `/v1/plots/{plotId}/plugins`
- **Source**: `lib/api.ts:1340 getPlotPlugins`
- **Response**: `{ plugins: { pluginId, displayName?, state?, paid?, value?, draftValue?, constraints? }[] }`
  (validated `PlotPluginsSchema`); the function normalizes to `PlotPluginState[]` with defaults
  `displayName ?? pluginId`, `state ?? "AVAILABLE"`, `paid === true`, `value ?? null`,
  `draftValue ?? null`, `constraints ?? null`.
- **Notes**: `value` is the published value, `draftValue` the draft value.

#### PUT `/v1/plots/{plotId}/plugins`
- **Source**: `lib/api.ts:1394 putPlotPlugin`
- **Body**: `{ "pluginId": "bgm" | "event-cut", "value": <plugin-specific JSON> }`
- **Response**: `{ pluginId: string, value?: unknown }` (validated `PluginPutResponseSchema`); the
  function returns the **server's stored value**, which callers must mirror.
- **Notes**: only dedicated editors (`bgm`, `event-cut`) may use this endpoint; any other plugin id
  is documented to answer 400 `PLUGIN_ID_INVALID` (`api.ts:1390-1393`).

#### GET `/v1/dice-themes`
- **Source**: `lib/api.ts:1366 getDiceThemes`
- **Response**: `{ items: { id, name? }[] }` (validated `DiceThemesSchema`); mapped to
  `DiceTheme[]` with `name ?? id`.

#### GET `/v1/plugins/phone-peek/manifest`
- **Source**: `lib/api.ts:1375 getPhoneWallpaperPresets`
- **Response**: `{ manifest?: { wallpaperPresets?: { id, name?, imageUrl? }[] | null } | null }`
  (validated `PhoneManifestSchema`); mapped to `WallpaperPreset[]`.

#### GET `/v1/creator/plots/{plotId}/comment-setting`
- **Source**: `lib/api.ts:1410 getCommentWindowStatus`
- **Response**: `{ windowStatus: string }` (validated `CommentSettingSchema`); the function returns
  `"OFF"` only when the value is exactly `"OFF"`, otherwise `"ON"`.
- **Notes**: immediate setting, not part of the draft/autosave.

#### PATCH `/v1/creator/plots/{plotId}/comment-setting`
- **Source**: `lib/api.ts:1420 setCommentWindowStatus`
- **Body**: `{ "status": "ON" | "OFF" }` (request key is `status`; response key is `windowStatus`).
- **Response**: `{ windowStatus: string }`; normalized the same way.

### 5.17 Endpoint checklist (all 97 distinct method+path pairs)

| # | Method | Path | Source function(s) |
|---|---|---|---|
| 1 | POST | `/v1/auth/tokens` | `auth.ts:refreshSession` |
| 2 | GET | `/v1/users/me` | `api.ts:getMyProfile` |
| 3 | GET | `/v1/coin/balance` | `api.ts:getCoinBalance` |
| 4 | GET | `/v1/coin/auto-payment/settings` | `api.ts:getCoinAutoPaymentSettings` |
| 5 | GET | `/v1/creators/me/stats` | `api.ts:getCreatorStats` |
| 6 | GET | `/v1/zeta-pass/subscription` | `api.ts:getZetaPassSubscription` |
| 7 | GET | `/v1/zeta-pass/promotion/eligibility` | `api.ts:getZetaPassPromotionEligibility` |
| 8 | GET | `/v1/zeta-pass/pro-conversion/status` | `api.ts:getZetaPassProConversionStatus` |
| 9 | GET | `/v1/notifications/latest-updated-at` | `api.ts:getLatestNotificationTime` |
| 10 | GET | `/v1/app-push/settings/{type}` | `api.ts:getAppPushSetting` |
| 11 | GET | `/v1/open-stores/ZETA_STORE/products` | `api.ts:getStoreProducts` |
| 12 | GET | `/v1/infinite-plots` | `api.ts:getHomePlots` |
| 13 | GET | `/v1/special-curation` | `api.ts:getSpecialCuration` |
| 14 | GET | `/v1/banners` | `api.ts:getBanners` |
| 15 | GET | `/v1/popups` | `api.ts:getPopups` |
| 16 | GET | `/v1/feature-flags/{name}` | `api.ts:getFeatureFlag` |
| 17 | GET | `/v1/genres/ranking` | `api.ts:getGenresRanking` |
| 18 | GET | `/v1/plots/ranking` | `api.ts:getRanking` |
| 19 | GET | `/v1/plots/liked` | `api.ts:getLikedPlots` |
| 20 | GET | `/v1/plots/{plotId}/similar-plots` | `api.ts:getSimilarPlots` |
| 21 | GET | `/v2/plots/search` | `api.ts:searchPlots` |
| 22 | GET | `/v2/plots/search/plot-count` | `api.ts:getPlotSearchCount` |
| 23 | GET | `/v1/plots/search/autocomplete` | `api.ts:getSearchSuggestions`, `api.ts:searchHashtagSuggestions` |
| 24 | GET | `/v1/plots/{plotId}` | `api.ts:getPlot` |
| 25 | GET | `/v2/plots/{plotId}/images` | `api.ts:getPlotImages` |
| 26 | GET | `/v2/plots/{plotId}/characters/{characterId}/images` | `api.ts:getCharacterImages` |
| 27 | GET | `/v1/rooms/active-room-id` | `api.ts:getActiveRoomId` |
| 28 | POST | `/v1/rooms` | `api.ts:createRoom` |
| 29 | GET | `/v1/rooms` | `api.ts:getRooms` |
| 30 | GET | `/v1/rooms/{roomId}` | `api.ts:getRoom` |
| 31 | DELETE | `/v1/rooms/{roomId}` | `api.ts:deleteRoom` |
| 32 | GET | `/v1/rooms/{roomId}/model-setting` | `api.ts:getRoomModelSetting` |
| 33 | GET | `/v1/rooms/{roomId}/settings/cyoa` | `api.ts:getRoomCyoaSetting` |
| 34 | GET | `/v1/rooms/{roomId}/intros/before-selection` | `api.ts:getIntroBeforeSelection` |
| 35 | POST | `/v1/rooms/{roomId}/intros` | `api.ts:createIntro` |
| 36 | GET | `/v1/rooms/{roomId}/messages` | `api.ts:getMessages`, `api.ts:getMessagesByCursor` |
| 37 | POST | `/v1/rooms/{roomId}/messages/stream` | `api.ts:sendMessageStream` |
| 38 | PUT | `/v1/rooms/{roomId}/messages/{messageId}` | `api.ts:selectCandidate` |
| 39 | PUT | `/v1/rooms/{roomId}/messages/{messageId}/candidates/{candidateId}` | `api.ts:editMessage` |
| 40 | DELETE | `/v1/rooms/{roomId}/room-messages` | `api.ts:deleteMessages` |
| 41 | GET | `/v1/rooms/{roomId}/messages/{messageId}/candidates` | `api.ts:getCandidates` |
| 42 | POST | `/v1/rooms/{roomId}/messages/{messageId}/candidates/stream` | `api.ts:regenMessageStream` |
| 43 | GET | `/v1/rooms/{roomId}/recommended-messages` | `api.ts:getRecommended` |
| 44 | POST | `/v1/rooms/{roomId}/recommended-messages/multiple` | `api.ts:refreshRecommended` |
| 45 | GET | `/v1/recommended-messages/quota` | `api.ts:getRecommendQuota` |
| 46 | GET | `/v1/user-chat-profiles` | `api.ts:getUserChatProfiles` |
| 47 | POST | `/v1/user-chat-profiles` | `api.ts:createUserChatProfile` |
| 48 | POST | `/v1/user-chat-profiles/abusing` | `api.ts:checkUserChatProfileAbuse` |
| 49 | PATCH | `/v1/user-chat-profiles/{profileId}` | `api.ts:updateUserChatProfile` |
| 50 | DELETE | `/v1/user-chat-profiles/{profileId}` | `api.ts:deleteUserChatProfile` |
| 51 | PUT | `/v1/user-chat-profiles/{profileId}/selected` | `api.ts:selectUserChatProfile` |
| 52 | PUT | `/v1/user-chat-profiles/{profileId}/default` | `api.ts:setDefaultUserChatProfile` |
| 53 | POST | `/v1/user-chat-profiles/images` | `api.ts:uploadUserChatProfileImage` |
| 54 | POST | `/v1/rooms/{roomId}/user-plot-chat-profiles/selected` | `api.ts:selectPlotChatProfile` |
| 55 | GET | `/v1/rooms/{roomId}/user-plot-chat-profiles/me` | `api.ts:getMyPlotChatProfile` |
| 56 | PATCH | `/v1/rooms/{roomId}/user-plot-chat-profiles/me` | `api.ts:updateMyPlotChatProfile` |
| 57 | PUT | `/v1/rooms/{roomId}/user-plot-chat-profiles/{plotChatProfileId}/selected` | `api.ts:selectMyPlotChatProfile` |
| 58 | POST | `/v1/user-plot-chat-profiles/images` | `api.ts:uploadUserPlotChatProfileImage` |
| 59 | GET | `/v1/plots/{plotId}/rooms/{roomId}/user-personas/selected` | `api.ts:getSelectedUserPersona`, `api.ts:getSelectedPersona` |
| 60 | GET | `/v1/daily-quizzes` | `api.ts:getQuiz` |
| 61 | POST | `/v1/daily-quizzes/{quizId}/selection` | `api.ts:joinQuiz` |
| 62 | POST | `/v1/daily-quizzes/{quizId}/claim-reward` | `api.ts:claimQuiz` |
| 63 | GET | `/v1/plots/creator` | `api.ts:listCreatorPlots` |
| 64 | POST | `/v1/plots` | `api.ts:createCreatorPlot` |
| 65 | GET | `/v1/plots/{plotId}/creator` | `api.ts:getCreatorPlot` |
| 66 | PATCH | `/v1/plots/{plotId}` | `api.ts:patchCreatorPlot` |
| 67 | PUT | `/v1/plots/{plotId}` | `api.ts:putCreatorPlot` |
| 68 | PATCH | `/v1/plots/{plotId}/private` | `api.ts:setCreatorPlotPrivate` |
| 69 | PATCH | `/v1/plots/{plotId}/status` | `api.ts:setCreatorPlotStatus`, `publishCreatorPlot`, `deleteCreatorPlot` |
| 70 | GET | `/v1/plots/check-name` | `api.ts:checkPlotName` |
| 71 | POST | `/v1/keywords/test` | `api.ts:testKeywords` |
| 72 | GET | `/v1/plots/profile-image/styles` | `api.ts:getProfileImageStyles` |
| 73 | POST | `/v1/plots/profile-image/{plotId}/job/register` | `api.ts:registerProfileImageJobs` |
| 74 | GET | `/v1/plots/profile-image/job/{jobId}` | `api.ts:getProfileImageJob` |
| 75 | GET | `/v1/plots/profile-image/{plotId}/history` | `api.ts:getProfileImageHistory` |
| 76 | GET | `/v1/plots/saved-profile-image/list` | `api.ts:getSavedProfileImages` |
| 77 | GET | `/v1/plots/profile-image/{resultId}` | `api.ts:getProfileImageResult` |
| 78 | POST | `/v2/plots/{plotId}/characters/{characterId}/images` | `api.ts:addCharacterImage`, `api.ts:uploadCharacterImage` |
| 79 | PUT | `/v2/plots/{plotId}/characters/{characterId}/images` | `api.ts:replaceCharacterImage` |
| 80 | DELETE | `/v2/plots/{plotId}/characters/{characterId}/images` | `api.ts:deleteCharacterImage` |
| 81 | POST | `/v2/plots/{plotId}/characters/{characterId}/images/crop` | `api.ts:cropCharacterImage` |
| 82 | GET | `/v2/plots/{plotId}/characters/{characterId}/images/creator` | `api.ts:listCharacterGallery` |
| 83 | POST | `/v2/plots/{plotId}/images` | `api.ts:addPlotCoverImage`, `api.ts:uploadCoverImage` |
| 84 | DELETE | `/v2/plots/{plotId}/images` | `api.ts:deleteCoverImage` |
| 85 | GET | `/v2/plots/{plotId}/images/creator` | `api.ts:listCoverGallery` |
| 86 | PUT | `/v2/plots/{plotId}/chat-profiles/{chatProfileId}/images` | `api.ts:setChatProfileImage`, `api.ts:uploadChatProfileImage` |
| 87 | POST | `/v1/plots/{plotId}/example-chat` | `api.ts:streamExampleChat` |
| 88 | GET | `/v1/lorebooks/discovery/recommend` | `api.ts:getLorebookRecommendations` |
| 89 | GET | `/v1/lorebooks/{lorebookId}` | `api.ts:getLorebookDetail` |
| 90 | GET | `/v1/plugins` | `api.ts:getPluginCatalog` |
| 91 | GET | `/v1/plots/{plotId}/plugins` | `api.ts:getPlotPlugins` |
| 92 | PUT | `/v1/plots/{plotId}/plugins` | `api.ts:putPlotPlugin` |
| 93 | GET | `/v1/dice-themes` | `api.ts:getDiceThemes` |
| 94 | GET | `/v1/plugins/phone-peek/manifest` | `api.ts:getPhoneWallpaperPresets` |
| 95 | GET | `/v1/creator/plots/{plotId}/comment-setting` | `api.ts:getCommentWindowStatus` |
| 96 | PATCH | `/v1/creator/plots/{plotId}/comment-setting` | `api.ts:setCommentWindowStatus` |
| 97 | GET | `/v1/creators/dashboard/plots/{plotId}/stats` | official app `getPlotStatsApi` (HAR #1516) |

Counting notes: 105 exported functions exist in `api.ts`; `getNextRoomsCursor` and
`getSessionOverview` perform no HTTP call, and `publishCreatorPlot` / `deleteCreatorPlot` delegate to
`setCreatorPlotStatus`, `getMessagesByCursor` shares `getMessages`' path (different cursor),
`getSearchSuggestions`/`searchHashtagSuggestions` share one path, and three multipart pairs share
paths — leaving 96 distinct method+path endpoints in the reference client. The creator plot
dashboard stats endpoint (#97) comes from the official Android app and is not present in `zeta/`.

---

## 6. Streaming (SSE)

Two SSE endpoints exist: `POST /v1/rooms/{roomId}/messages/stream` (send),
`POST /v1/rooms/{roomId}/messages/{messageId}/candidates/stream` (regenerate), and
`POST /v1/plots/{plotId}/example-chat` (creator example chat). All use `fetchEventStream()`.

### 6.1 Request

```
POST https://api.zeta-ai.io<path>
accept: text/event-stream
Content-Type: application/json
Authorization: Bearer <accessToken>
<all common headers from §2>
[body: JSON, or absent for regen]
```

- `fetchEventStream(path, body, signal, retry = true, versionRetry = true)`:
  - calls `ensureAccessToken()` first;
  - on 401: `refreshSession(true)` then recursively retries once (`retry=false`);
  - on 400: reads the body, checks `APP_UPDATE_REQUIRED` exactly like `request()`, bumps the version
    and retries once (`versionRetry=false`); otherwise throws
    `POST <path> -> 400: <text[0..160]>`;
  - on any other non-2xx: throws `POST <path> -> <status>`;
  - returns the `Response` without reading it (`api.ts:143-183`).
- No `Accept-Encoding`/buffer overrides. The response must stream (the code assumes
  `res.body !== null`; a null body would throw).

### 6.2 Parsing algorithm (`readSSE`, `api.ts:955-1017`)

1. `reader = res.body.getReader()`; `TextDecoder`; `buffer = ""`.
2. Loop `reader.read()`:
   - read errors: if the caller's `signal` is aborted → return silently (leaving the room is not an
     error); otherwise rethrow.
   - `buffer += decoder.decode(value, { stream: true })`.
   - split on `/\r?\n/`; the last element stays in `buffer`.
   - for each complete line:
     - trim; skip empty lines and lines starting with `:` (SSE comments/keep-alives);
     - skip any line not starting with `data:` (so `event:`, `id:`, `retry:` lines are ignored);
     - `jsonText = trimmed.slice(5).trim()`;
     - skip empty and `[DONE]`;
     - `JSON.parse(jsonText)` → `onEvent(parsed)`; parse failures are only `console.warn`ed
       (`[SSE] Failed to parse: <first 200 chars>`).
3. After the reader ends, process a remaining non-empty buffer the same way (one `data:` line only).
4. Call `onDone()` if provided; `await` it (async completion handlers are supported).

Consequences to preserve in an SDK:

- SSE `event:` names are **not** used for dispatch; the event name is carried inside the JSON as an
  `event` field.
- Each `data:` line must be a complete JSON document.
- `[DONE]` is ignored entirely (no termination callback; termination is end-of-stream).
- Comments/blank lines are keep-alives.
- No reconnection, no `Last-Event-ID`, no retry logic.

### 6.3 Chat stream payload shapes

Events are JSON objects with this shape (observed by the client in
`use-chat-messages.ts:214-233` and `use-chat-candidates.ts:98-114`):

```ts
type ChatStreamEvent = {
  event?: string          // "ERROR" seen; other names ignored by the chat code
  type?: string           // "CHAT_ERROR" seen
  chunkMessage?: {
    contents?: {
      type?: string         // e.g. "TEXT", "INFO_BOX"
      position?: string     // "LEFT" | "RIGHT"
      speakerName?: string
      text?: string
      scenes?: unknown[]
      characters?: InfoBoxCharacter[]
    }[]
  }
  replyMessage?: {          // final message; a full RuntimeMessage is used by the UI
    id: string
    roomId: string
    senderId: string
    text: string
    contents?: ContentItem[]
    cyoa?: { choices?: { title?: string | null; text: string }[] } | null
    candidateId?: string
    sender?: { type: string }
    [key: string]: unknown
  }
}
```

Assembly:

- `chunkMessage.contents` **replaces** the accumulated contents array (chunks are cumulative
  snapshots of the reply so far, not deltas — the typewriter then reveals text character by
  character for display only).
- `replyMessage` (when present) supplies the final message and its `contents` becomes the
  accumulated array.
- `event === "ERROR"` or `type === "CHAT_ERROR"` marks the stream failed; the final message is not
  applied and the user gets `送信に失敗しました` / `再生成に失敗しました`.
- On a successful stream with a `replyMessage`, the UI appends it to the message list. Without one,
  it re-fetches `GET /v1/rooms/{roomId}/messages?limit=50`.
- After a successful send, recommendations are cleared; after a successful regen, the client fetches
  candidates, selects the last one, and locally applies its `contents` (or `content`, wrapped as
  `[{ text, position: "LEFT" }]`).
- The UI applies an optimistic user message before the stream and removes it on failure.

### 6.4 Example-chat stream payload shape

`ExampleChatStreamEvent` (`types.ts:896-901`):

```ts
{
  event: string                       // "IN_PROGRESS" | "EXAMPLE_CHAT_COMPLETE" used
  chunkMessage?: { contents?: { type?, speakerName?, position?, text? }[] } | null
  replyMessage?: { senderType?: string; contents?: { type?, speakerName?, position?, text? }[] } | null
  index?: number | null
}
```

- `IN_PROGRESS`: `chunkMessage.contents` is a cumulative snapshot (the UI joins `text` values and
  replaces the preview).
- `EXAMPLE_CHAT_COMPLETE`: iterate `replyMessage.contents`, trim-end each `text`, skip empty ones,
  and append each as a draft BOT message with `senderName = part.speakerName ?? null`
  (`example-chat-section.tsx:94-108`).

### 6.5 Cancellation

- The chat page owns one `AbortController` per mounted room; it aborts on unmount
  (`chat.tsx:76-83`).
- Aborting is silent: `readSSE` returns without calling `onDone` when the read throws while aborted;
  the caller also ignores errors when `signal.aborted`.
- The example-chat editor aborts the previous stream when a new generation starts and on unmount.

## 7. Data types

All exported interfaces/types from `zeta/src/lib/types.ts` are reproduced below (request vs response
noted in comments; the server's wire names are used for creator types). They are followed by the zod
schemas from `zeta/src/lib/schemas.ts` and the extra public types declared in `api.ts`.

### 7.1 `types.ts` (part 1: discovery, rooms, messages)

```ts
export interface Plot {
  id: string
  name: string
  imageUrl?: string
  coverImageUrl?: string
  shortDescription?: string
  interactionCount?: number
  hashtags?: string[]
  rank?: number
  rankDiff?: number
  isNew?: boolean
  characters?: Character[]
  /**
   * Preset chat profiles defined by the plot creator. The android client reads
   * these from `room.plot.chatProfiles` (the room response embeds the plot)
   * rather than fetching `/v1/plots/:id` separately.
   */
  chatProfiles?: PlotChatProfile[]
}

export interface Character {
  id: string
  name: string
  imageUrl?: string
  description?: string
}

export interface CharacterImageResponse {
  images: Array<{
    imageUrl: string
    aspectRatio: number
  }>
}

export interface CharacterDetail {
  id: string
  name: string
  description: string
  imageUrl: string
}

export interface Room {
  id: string
  lastMessageTime?: string
  plot?: Plot
  title?: string
  name?: string
  unreadCount?: number
  lastMessage?: Message
  [key: string]: unknown
}

export interface Message {
  id: string
  roomId: string
  senderId: string
  text: string
  createdAt?: string
  candidates?: Candidate[]
  contents?: ContentItem[]
  /**
   * Per-message Choose-Your-Own-Adventure choices. Newer API builds attach this
   * directly to the BOT message (previously only a room-level flag existed via
   * `/v1/rooms/{roomId}/settings/cyoa`). `title` is usually empty/null; `text`
   * is what gets sent back as the user's message.
   */
  cyoa?: CyoaPayload | null
}

export interface CyoaChoice {
  title?: string | null
  text: string
}

export interface CyoaPayload {
  choices?: CyoaChoice[] | null
}

export interface Candidate {
  id: string
  text: string
  isFinalized?: boolean
  contents?: ContentItem[]
  content?: string
}

export interface InfoBoxItem {
  label: string
  value: string
}

export interface InfoBoxCharacter {
  name: string
  items: InfoBoxItem[]
}

export interface InfoBoxContent {
  type: "INFO_BOX"
  scenes: unknown[]
  characters: InfoBoxCharacter[]
}

export interface UserChatProfile {
  id: string
  name: string
  description?: string
  isDefault?: boolean
  profileImageUrl?: string
  selected?: boolean
}

export interface PlotChatProfile {
  id: string
  plotId: string
  name: string
  imageUrl?: string
  summary?: string
  description?: string
  isUsingDefaultName?: boolean
}

export interface SessionOverview {
  coin: CoinBalanceResponse | null
  creatorStats: CreatorStatsResponse | null
  subscription: SubscriptionResponse | null
  promotion: PromotionEligibilityResponse | null
  notifications: NotificationTimeResponse | null
  profiles: UserChatProfilesResponse | null
}

export interface ApiListResponse<T> {
  cursor?: string | null
  nextCursor?: string | null
  [key: string]: T[] | string | number | null | undefined | unknown
}

export interface ApiHomeResponse {
  plots?: Plot[]
  cursor?: string
  nextCursor?: string
  roomId?: string
}

export interface ApiRankingResponse {
  rankings?: Plot[]
  roomId?: string
}

export interface PlotSearchItem {
  type: string
  plot: Plot
}

export interface PlotSearchResponse {
  items?: PlotSearchItem[]
  nextCursor?: string | null
  requestId?: string
}

export interface ApiRoomsResponse {
  rooms?: Room[]
  /** Cursor for the next page; the exact field name is unverified, so both are accepted. */
  nextCursor?: string | null
  cursor?: string | null
}

export interface ApiMessagesResponse {
  messages?: RuntimeMessage[]
}

export interface QuizPlot {
  id: string
  name: string
  description?: string
  imageUrl?: string
  interactionCount?: number
}

export interface QuizQuestion {
  type: string
  countType: string
  plots: QuizPlot[]
  ageGroup?: string | null
  gender: string
  period: string
}

export interface QuizSelection {
  type: string
  plotId: string
}

export interface QuizData {
  id: number
  type: string
  question?: QuizQuestion
  selection?: QuizSelection
  availableAt?: string
  rewardUntil?: string
  claimed?: boolean
  rewardClaimed?: boolean
}

// Home/Discovery
export interface SpecialCurationResponse {
  plots?: Plot[]
  banners?: Banner[]
  specialPlots?: Plot[]
}

export interface Banner {
  id: string
  imageUrl: string
  linkUrl?: string
  title?: string
  description?: string
}

export interface Popup {
  id: string
  title: string
  message: string
  imageUrl?: string
  actionUrl?: string
  actionText?: string
}

export interface FeatureFlagResponse {
  enabled: boolean
  name: string
  config?: Record<string, unknown>
}

// Ranking
export interface GenreRankingResponse {
  genres?: Array<{
    id: string
    name: string
    rank: number
    plotCount: number
  }>
}

export interface TextIntroMessage {
  type?: "text"
  senderId: string | null
  content: string
  position?: string
}

export interface ImageIntroMessage {
  type: "image"
  id: string
  url: string
  caption?: string
  aspectRatio?: number
  fileName?: string
}

export interface InfoBoxIntroMessage {
  type: "infoBox"
  infoBox?: {
    scenes?: Array<{ type?: string; value?: string }>
    characters?: Array<{
      characterId?: string
      items?: Array<{ type?: string; value?: string }>
    }>
  }
}

export type IntroMessage = TextIntroMessage | ImageIntroMessage | InfoBoxIntroMessage

export interface IntroConversation {
  messages: IntroMessage[]
}

export interface IntroItem {
  conversation?: IntroConversation
}

// Plot/Room
export interface PlotDetailResponse extends Plot {
  longDescription?: string
  initialRoomImageUrl?: string
  creator?: {
    id: string
    nickname: string
    username: string
  }
  intros?: IntroItem[]
  isAboutPublic?: boolean
  about?: {
    contents: Array<{
      content?: string
      text?: string
    }>
    characters: Array<{
      characterId: string
      description: string
    }>
  }
  chatProfiles?: PlotChatProfile[]
}

export interface PlotImage {
  id: string
  url: string
  type: string
  order: number
}

export interface CharacterImage {
  id: string
  url: string
  characterId: string
  order: number
}

export interface SimilarPlotsResponse {
  plots?: Plot[]
}

export interface LikedPlotsResponse {
  plots?: Plot[]
  cursor?: string
  nextCursor?: string
}

export interface ActiveRoomIdResponse {
  roomId?: string
}

export interface CreateRoomResponse {
  id: string
  createdAt: string
  lastMessage: {
    id: string
    sender: { id: string; type: string }
    contents: unknown[]
    messageTime: string
  }
  isActive: boolean
  title: string | null
  unreadCount: number
  plot: PlotDetailResponse
}

export interface RoomDetailResponse extends Room {
  plot?: PlotDetailResponse
  unreadCount?: number
}

export interface DeleteRoomResponse {
  success: boolean
}

export interface ModelSettingResponse {
  model?: string
  type?: string
  temperature?: number
  maxTokens?: number
}

export interface CyoaSettingResponse {
  enabled: boolean
  settings?: Record<string, unknown>
}

export interface IntroBeforeSelectionResponse {
  introMessages?: Message[]
}

export interface CreateIntroResponse {
  success: boolean
  message?: Message
}

export interface SelectedPersonaResponse {
  profile?: UserChatProfile
}

// Messages
export interface CandidatesResponse {
  candidates?: Candidate[]
}

export interface SelectCandidateResponse {
  success: boolean
  message?: Message
}

export interface EditMessageResponse {
  success: boolean
  message?: Message
}

export interface DeleteMessagesResponse {
  success: boolean
  deletedCount?: number
}

// Recommend
export interface RecommendedMessageEntry {
  replies?: Array<{
    id?: string
    text?: string
    content?: string
    type?: string
  }>
  text?: string
  content?: string
}

export interface RecommendedResponse {
  isAbusing?: boolean
  recommendedMessages?: RecommendedMessageEntry[]
  messages?: RecommendedMessageEntry[]
}

export interface RefreshRecommendedResponse {
  success: boolean
  count?: number
}

export interface RecommendQuotaResponse {
  remainCount?: number
  remainingCount?: number
  totalCount?: number
  resetAt?: string
}

// Account
export interface CoinBalanceResponse {
  balance: number
  freeBalance?: number
  paidBalance?: number
}

export interface AutoPaymentSettingsResponse {
  enabled: boolean
  threshold?: number
  amount?: number
}

export interface CreatorStatsResponse {
  followingCount: number
  followerCount: number
  plotCount: number
  totalInteractions?: number
}

export interface SubscriptionResponse {
  type: string
  status: string
  expiresAt?: string
  autoRenew?: boolean
}

export interface PromotionEligibilityResponse {
  eligible: boolean
  reason?: string
  promotionType?: string
}

export interface ProConversionStatusResponse {
  status: string
  progress?: number
  requiredInteractions?: number
}

export interface NotificationTimeResponse {
  latestUpdatedAt: string
}

export interface PushSettingResponse {
  enabled: boolean
  types?: string[]
}

export interface StoreProductsResponse {
  products?: Array<{
    id: string
    name: string
    price: number
    currency: string
    description?: string
    imageUrl?: string
  }>
}

export interface MyProfileResponse {
  id: string
  name: string
  email?: string
  nickname?: string
  username?: string
  profileImageUrl?: string | null
  description?: string
  gender: string
  timeZone?: string
  birthdate?: string
  language?: string
  isAnonymous?: boolean
  marketingOptIn?: boolean
  sexualContentsAllowed?: boolean
  isUnlimited?: boolean
  isAuthenticatedByAdditionalAuth?: boolean
  isBackgroundEnabled?: boolean
  isUserCharacterProfileImageEnabled?: boolean
  createdAt?: string
  tier?: {
    type: string
    isTrial?: boolean
    expiredAt?: string | null
  }
}

// Profiles
export interface UserChatProfilesResponse {
  userChatProfiles?: UserChatProfile[]
  profiles?: UserChatProfile[]
  cursor?: string
  nextCursor?: string
}

export interface ContentItem {
  type?: string
  position?: string
  speakerName?: string
  text?: string
  scenes?: unknown[]
  characters?: InfoBoxCharacter[]
}

export interface RuntimeMessage extends Message {
  contents?: ContentItem[]
  candidateId?: string
  isIntro?: boolean
  sender?: { type: string }
}

export interface AbuseCheckResponse {
  isAbusing: boolean
  reason?: string
}

export interface SelectProfileResponse {
  success: boolean
  profile?: UserChatProfile
}

export interface SelectPlotChatProfileResponse {
  success: boolean
}
```

### 7.2 `types.ts` (part 2: quiz results, room profiles, creator, images, plugins)

```ts
// Quiz
export interface JoinQuizResponse {
  success: boolean
  selection?: QuizSelection
}

export interface ClaimQuizResponse {
  success: boolean
  reward?: {
    type: string
    amount: number
    currency?: string
  }
}

// My profile (user-plot-chat-profiles/me)
export interface MyPlotChatProfileResponse {
  id: string
  userId: string
  roomId: string
  plotChatProfileId?: string
  name: string
  imageUrl?: string
  summary?: string
  description?: string
  selected?: boolean
}

export interface SelectedUserPersonaResponse {
  name: string
  profileImageUrl?: string
  description?: string
}

export interface ImageUploadResponse {
  imageUrl: string
}

// ---------------------------------------------------------------------------
// Creator (plot authoring). Wire shapes are taken from the official app's HAR.
// Most objects are open-ended (`[key: string]: unknown`) so that fields the UI
// does not edit survive a round trip through PATCH/PUT. The story settings
// (`stylePreset`, `infoBoxSetting`, `cyoaSetting`) are the exception: their key
// sets and enum values are fully known from the app bundle, so the SDK models
// them exactly and validates them before a write.
// ---------------------------------------------------------------------------

export type CreatorPlotStatus =
  | "RELEASE"
  | "PRERELEASE"
  | "FILTERED"
  | "DELETED"
  | "HARD_DELETED"

/** Character entry. A newly added character is sent as `{}` and gets its id from the server. */
export interface DraftCharacter {
  id?: string
  name?: string | null
  description?: string | null
  imageUrl?: string | null
  [key: string]: unknown
}

export interface DraftChatProfile {
  id: string
  name?: string | null
  imageUrl?: string | null
  summary?: string | null
  description?: string | null
  isUsingDefaultName?: boolean
  [key: string]: unknown
}

export interface DraftExampleMessage {
  content?: string | null
  sender?: string | null
  senderName?: string | null
  [key: string]: unknown
}

export interface DraftExampleConversation {
  messages: DraftExampleMessage[]
  randomUsername?: string | null
  [key: string]: unknown
}

export interface DraftCyoaChoice {
  title?: string
  text?: string
  [key: string]: unknown
}

export interface DraftIntroConversation {
  /** Text, infoBox and image messages. Only text messages are edited in the UI. */
  messages: DraftIntroMessage[]
  cyoaChoices?: { choices: DraftCyoaChoice[] } | null
  [key: string]: unknown
}

export interface DraftIntro {
  conversation: DraftIntroConversation
  publicConversationMessageCount?: number | null
  playerCharacterSelectionIndex?: number | null
  backgroundAudioUrl?: string | null
  backgroundAudioDurationSeconds?: number | null
  [key: string]: unknown
}

export interface DraftIntroTextMessage {
  type: "text"
  content: string
  /** "BOT" or "USER" */
  senderType: string
  /** "_NARRATOR_" for the narrator, a character id for a character, null for the user. */
  senderId: string | null
  tempId?: string
  [key: string]: unknown
}

export interface DraftIntroMessage {
  type?: string
  [key: string]: unknown
}

export interface DraftAboutBlock {
  type?: string
  content?: string | null
  [key: string]: unknown
}

export interface DraftAboutCharacter {
  characterId?: string
  name?: string | null
  description?: string | null
  [key: string]: unknown
}

export interface DraftAbout {
  contents: DraftAboutBlock[]
  characters: DraftAboutCharacter[]
  [key: string]: unknown
}

export interface DraftStylePreset {
  difficulty?: "EASY" | "NORMAL" | "HARD" | "NIGHTMARE"
  pacing?: "FAST" | "NATURAL" | "SLOW"
  pov?: "FIRST_PERSON" | "SECOND_PERSON" | "THIRD_PERSON"
  tense?: "PAST" | "PRESENT"
  responseLength?: "SHORT" | "MEDIUM" | "LONG" | "DYNAMIC"
  developmentStyle?: "DIALOGUE_FOCUSED" | "DEFAULT" | "ACTION_FOCUSED"
  moods?: (
    | "ROMANCE"
    | "HEALING"
    | "ANGST"
    | "YANDERE"
    | "FANTASY"
    | "ACTION"
    | "MYSTERY"
    | "HORROR"
  )[]
  storytellingStyle?:
    | "JANE_AUSTEN"
    | "DON_WINSLOW"
    | "HENRY_MILLER"
    | "LOUISA_MAY_ALCOTT"
    | "QUENTIN_TARANTINO"
    | "JK_ROWLING"
    | "NISIO_ISIN"
    | "STEPHEN_KING"
    | null
}

export interface DraftInfoBoxScene {
  type: "DATE" | "TIME" | "LOCATION" | "WEATHER" | "SITUATION"
  enabled: boolean
  format?: "DATE" | "DAY_COUNT" | null
}

export interface DraftInfoBoxItem {
  type:
    | "MOOD"
    | "CONDITION"
    | "OUTFIT"
    | "POSE"
    | "GOAL"
    | "RELATIONSHIP"
    | "INNER_THOUGHT"
    | "INVENTORY"
  enabled: boolean
}

export interface DraftInfoBoxSetting {
  scenes: DraftInfoBoxScene[]
  characters: DraftInfoBoxItem[]
}

export interface DraftCyoaSetting {
  enabled: boolean
  type: "DIALOGUE" | "KEYWORD"
}

export interface DraftPluginEntry {
  pluginId: string
  value: unknown
  [key: string]: unknown
}

/** Editable draft of a plot. Unknown keys are kept in the index signature. */
export interface PlotDraft {
  name: string | null
  imageUrl: string | null
  shortDescription: string | null
  longDescription: string | null
  narrator: string | null
  characters: DraftCharacter[]
  chatProfiles: DraftChatProfile[]
  exampleConversations: DraftExampleConversation[]
  intros: DraftIntro[]
  about: DraftAbout | null
  hashtags: string[]
  lorebookIds: string[]
  creatorComment: string | null
  isCreatorCommentPublic: boolean
  isAboutPublic: boolean
  isExampleConversationPublic: boolean
  stylePreset: DraftStylePreset | null
  infoBoxSetting: DraftInfoBoxSetting | null
  cyoaSetting: DraftCyoaSetting | null
  plugins: DraftPluginEntry[] | null
  [key: string]: unknown
}

/** Plot as returned by GET /v1/plots/:id/creator (and by POST/PATCH/PUT). */
export interface CreatorPlot {
  id: string
  status: CreatorPlotStatus
  isPrivate: boolean
  name: string | null
  imageUrl: string | null
  updatedAt: string | null
  releasedAt: string | null
  /** Non-null while the plot can still be edited; may also be returned after publishing. */
  draft: Record<string, unknown> | null
  [key: string]: unknown
}

export interface CreatorPlotListResponse {
  plots: CreatorPlot[]
  nextCursor: string | null
}

/** StatDuration enum of the official app. WEEK = 7 days, MONTH = 30 days. */
export type CreatorPlotStatsDuration = 'WEEK' | 'MONTH'

/** EvaluationLevel enum of the official app. */
export type CreatorPlotStatsLevel =
  | 'EXCELLENT'
  | 'ABOVE_AVERAGE'
  | 'AVERAGE'
  | 'BELOW_AVERAGE'
  | 'POOR'

export interface CreatorPlotStatsMetric {
  value: number
  average: number
  level: CreatorPlotStatsLevel
}

export interface CreatorPlotStatsDailyPoint {
  date: string
  count: number
}

/** Shared by the top level, `total` and every `byLanguage[].stats`. */
export interface CreatorPlotStatsScope {
  interactionCount: number
  /** Null in total/byLanguage blocks for some periods (e.g. MONTH). */
  interactionCountIncrease: number | null
  interactionCountPercentRank: number | null
  interactionCountDaily: CreatorPlotStatsDailyPoint[]
  /** Impressions: unique users who saw the plot. */
  showUserCount: CreatorPlotStatsMetric | null
  showUserCountPercentRank: number | null
  /** Null in a per-language block without impression data. */
  showUserCountDaily: CreatorPlotStatsDailyPoint[] | null
  /** Click conversion from impressions. */
  showToPress: CreatorPlotStatsMetric | null
  /** Talk conversion from the detail page. */
  pressToPlay: CreatorPlotStatsMetric | null
  /** Conversion to a talk of 10+ minutes. */
  playToSuccess: CreatorPlotStatsMetric | null
}

export interface CreatorPlotStatsLanguageScope {
  language: string
  stats: CreatorPlotStatsScope
}

export interface CreatorPlotStatsResponse extends CreatorPlotStatsScope {
  plotId: string
  total: CreatorPlotStatsScope
  byLanguage: CreatorPlotStatsLanguageScope[]
}

export interface ProfileImageStyle {
  id: string
  model: string
  name: string
  /** Pieces per generation (observed values: 0 and 4). */
  price: number
  hasDiscount: boolean
  thumbnail: string
  isZetaModel: boolean
  defaultPrompt: string | null
  negativePrompt: string | null
  enabled: boolean
  [key: string]: unknown
}

export interface ProfileImageResult {
  id: string
  prompt: string | null
  defaultPrompt: string | null
  negativePrompt: string | null
  seed: number | null
  style: ProfileImageStyle | null
  /** Signed URL. Store and send it exactly as returned. */
  imageUrl: string
  saved?: boolean | null
  createdAt?: string | null
  expiredAt?: string | null
  [key: string]: unknown
}

export interface ProfileImageHistoryResponse {
  profileImages: ProfileImageResult[]
  nextCursor: string | null
}

export interface ProfileImageJobStatus {
  status: string
  userStatus?: string | null
  blockDays?: number | null
  profileImageResultId?: string | null
}

export interface ImageSetResult {
  type: string
  imageUrl: string | null
  [key: string]: unknown
}

export interface CropCoordinates {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export type KeywordTestType = "ABUSING_PLOT_PROMPT" | "ABUSING_PLOT_HASHTAG"

export interface LorebookSummary {
  id: string
  title: string
  description?: string | null
  [key: string]: unknown
}

export interface LorebookListItem {
  lorebook: LorebookSummary
  coverImageUrl?: string | null
}

export interface LorebookListResponse {
  lorebooks: LorebookListItem[]
  nextCursor: string | null
}

export interface PluginCatalogItem {
  id: string
  displayName: string
  paid: boolean
}

/** One entry of GET /v1/plots/:id/plugins. `value` is published, `draftValue` is the draft. */
export interface PlotPluginState {
  pluginId: string
  displayName: string
  state: string
  paid: boolean
  value: unknown
  draftValue: unknown
  constraints: Record<string, unknown> | null
}

/** One dice theme from GET /v1/dice-themes. */
export interface DiceTheme {
  id: string
  name: string
}

export interface GalleryImage {
  imageUrl: string
  aspectRatio: number
}

export type CommentWindowStatus = "ON" | "OFF"

export interface WallpaperPreset {
  id: string
  name: string | null
  imageUrl: string | null
}

export type ReviewState = "NONE" | "REVIEWING" | "REJECTED"

export interface ExampleChatStreamEvent {
  event: string
  chunkMessage?: { contents?: { type?: string; speakerName?: string | null; position?: string; text?: string }[] } | null
  replyMessage?: { senderType?: string; contents?: { type?: string; speakerName?: string | null; position?: string; text?: string }[] } | null
  index?: number | null
}
```

### 7.3 `schemas.ts` (all exported zod schemas, verbatim)

```ts
/**
 * Validation schemas for API response shapes.
 *
 * Mirrors the narrowed interfaces in `src/lib/types.ts` so that the
 * narrowing assertions added in Cycles 5–8 are backed by runtime checks.
 * Source of truth for the wire shape; if a server response drifts from
 * the schema, the caller's `.catch()` chain fires and the user sees a
 * toast via `sonner`.
 */
import { z } from "zod"

// `CharacterImageResponse` — used by `<CharacterDetailSheet>`.
export const CharacterImageResponseSchema = z.object({
  images: z.array(
    z.object({
      imageUrl: z.string(),
      aspectRatio: z.number(),
    })
  ),
})

// `UserChatProfile` — used by `<ProfileSelectSheet>` after creation.
export const UserChatProfileSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullish(),
  isDefault: z.boolean().optional(),
  profileImageUrl: z.string().nullish(),
  selected: z.boolean().optional(),
})

// `MyPlotChatProfileResponse` — used by `<MyProfileSheet>` (primary path).
export const MyPlotChatProfileResponseSchema = z.object({
  id: z.string(),
  userId: z.string(),
  roomId: z.string(),
  plotChatProfileId: z.string().nullish(),
  name: z.string(),
  imageUrl: z.string().nullish(),
  summary: z.string().nullish(),
  description: z.string().nullish(),
  selected: z.boolean().optional(),
})

// `SelectedUserPersonaResponse` — used by `<MyProfileSheet>` (fallback path).
export const SelectedUserPersonaResponseSchema = z.object({
  name: z.string(),
  profileImageUrl: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
})

/**
 * `ImageUploadResponse` — used after uploading a chat profile image.
 */
export const ImageUploadResponseSchema = z.object({
  imageUrl: z.string(),
})

/**
 * `PlotDetailResponse` — used by `<PlotDetailDialog>`.
 *
 * Includes the loose fallback fields that the dialog reads via `dExtra`
 * (the `Record<string, unknown>` intersection), which would otherwise
 * be lost if we used `.strip()` semantics — every field the consumer
 * actually reads is declared optional above, so call sites stay green.
 */
export const PlotDetailResponseSchema = z.object({
  // Plot base fields
  id: z.string(),
  name: z.string(),
  imageUrl: z.string().nullish(),
  shortDescription: z.string().nullish(),
  interactionCount: z.number().optional(),
  hashtags: z.array(z.string()).optional(),
  rank: z.number().optional(),
  rankDiff: z.number().optional(),
  isNew: z.boolean().optional(),
  characters: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        imageUrl: z.string().nullish(),
        description: z.string().nullish(),
      })
    )
    .optional(),
  // PlotDetailResponse-specific fields
  longDescription: z.string().nullish(),
  initialRoomImageUrl: z.string().nullish(),
  creator: z
    .object({
      id: z.string(),
      nickname: z.string(),
      username: z.string(),
    })
    .optional(),
  isAboutPublic: z.boolean().optional(),
  about: z
    .object({
      contents: z.array(
        z.object({
          content: z.string().nullish(),
          text: z.string().nullish(),
        })
      ),
      characters: z.array(
        z.object({
          characterId: z.string().nullish(),
          description: z.string().nullish(),
        })
      ),
    })
    .nullish(),
  intros: z
    .array(
      z.object({
        conversation: z
          .object({
            messages: z
              .array(
                z.union([
                  z.object({
                    senderId: z.string().nullable(),
                    content: z.string(),
                    position: z.string().nullish(),
                    type: z.string().optional(),
                  }),
                  z.object({
                    type: z.literal("image"),
                    id: z.string(),
                    url: z.string(),
                    caption: z.string().nullish(),
                    aspectRatio: z.number().optional(),
                    fileName: z.string().nullish(),
                  }),
                  z.object({
                    type: z.literal("infoBox"),
                    infoBox: z
                      .object({
                        scenes: z
                          .array(
                            z.object({
                              type: z.string().nullish(),
                              value: z.string().nullish(),
                            })
                          )
                          .optional(),
                        characters: z
                          .array(
                            z.object({
                              characterId: z.string().nullish(),
                              items: z
                                .array(
                                  z.object({
                                    type: z.string().nullish(),
                                    value: z.string().nullish(),
                                  })
                                )
                                .optional(),
                            })
                          )
                          .optional(),
                      })
                      .optional(),
                  }),
                ])
              ),
          })
          .optional(),
      })
    )
    .optional(),
  chatProfiles: z
    .array(
      z.object({
        id: z.string(),
        plotId: z.string(),
        name: z.string(),
        imageUrl: z.string().nullish(),
        summary: z.string().nullish(),
        description: z.string().nullish(),
        isUsingDefaultName: z.boolean().optional(),
      })
    )
    .optional(),
  // Loose fallback fields consumed via `dExtra` in plot-detail-dialog
  title: z.string().nullish(),
  description: z.string().nullish(),
  synopsis: z.string().nullish(),
  summary: z.string().nullish(),
  hashTags: z.array(z.string()).optional(),
  tags: z.array(z.string()).optional(),
  chatCount: z.number().optional(),
  viewCount: z.number().optional(),
})

// ---------------------------------------------------------------------------
// Creator (plot authoring). `looseObject` keeps unknown keys: the editor sends
// the draft back, so nothing it does not edit may be dropped during parsing.
// ---------------------------------------------------------------------------

export const CreatorPlotSchema = z.looseObject({
  id: z.string(),
  status: z.string(),
  isPrivate: z.boolean().nullish(),
  name: z.string().nullish(),
  imageUrl: z.string().nullish(),
  updatedAt: z.string().nullish(),
  releasedAt: z.string().nullish(),
  draft: z.looseObject({}).nullish(),
})

export const CreatorPlotListSchema = z.looseObject({
  plots: z.array(CreatorPlotSchema),
  nextCursor: z.string().nullish(),
})

export const ImageSetResultsSchema = z.looseObject({
  results: z.array(
    z.looseObject({
      type: z.string(),
      imageUrl: z.string().nullish(),
    })
  ),
})

export const ImageUrlResponseSchema = z.looseObject({
  imageUrl: z.string(),
})

export const ProfileImageStyleListSchema = z.looseObject({
  styles: z.array(
    z.looseObject({
      id: z.string(),
      model: z.string(),
      name: z.string(),
      price: z.number(),
      hasDiscount: z.boolean().nullish(),
      thumbnail: z.string(),
      isZetaModel: z.boolean(),
      defaultPrompt: z.string().nullish(),
      negativePrompt: z.string().nullish(),
      enabled: z.boolean().nullish(),
    })
  ),
})

export const ProfileImageJobIdsSchema = z.looseObject({
  jobIds: z.array(z.string()),
})

export const ProfileImageJobStatusSchema = z.looseObject({
  status: z.string(),
  userStatus: z.string().nullish(),
  blockDays: z.number().nullish(),
  profileImageResultId: z.string().nullish(),
})

export const ProfileImageResultSchema = z.looseObject({
  id: z.string(),
  prompt: z.string().nullish(),
  defaultPrompt: z.string().nullish(),
  negativePrompt: z.string().nullish(),
  seed: z.number().nullish(),
  style: z.looseObject({}).nullish(),
  imageUrl: z.string(),
  saved: z.boolean().nullish(),
  createdAt: z.string().nullish(),
  expiredAt: z.string().nullish(),
})

export const ProfileImageHistorySchema = z.looseObject({
  profileImages: z.array(ProfileImageResultSchema),
  nextCursor: z.string().nullish(),
})

export const KeywordTestSchema = z.looseObject({
  hasAbusingKeyword: z.boolean(),
})

export const CheckPlotNameSchema = z.looseObject({
  warnKeywords: z.array(z.string()).nullish(),
})

export const HashtagAutocompleteSchema = z.looseObject({
  hashtags: z.array(
    z.looseObject({
      hashtag: z.string(),
      count: z.number().nullish(),
    })
  ),
})

export const LorebookListSchema = z.looseObject({
  lorebooks: z.array(
    z.looseObject({
      lorebook: z.looseObject({
        id: z.string(),
        title: z.string(),
        description: z.string().nullish(),
      }),
      coverImageUrl: z.string().nullish(),
    })
  ),
  nextCursor: z.string().nullish(),
})

export const LorebookDetailSchema = z.looseObject({
  id: z.string(),
  title: z.string(),
  description: z.string().nullish(),
})

export const PluginCatalogSchema = z.looseObject({
  plugins: z.array(
    z.looseObject({
      id: z.string(),
      displayName: z.string().nullish(),
      paid: z.boolean().nullish(),
    })
  ),
})

export const PlotPluginsSchema = z.looseObject({
  plugins: z.array(
    z.looseObject({
      pluginId: z.string(),
      displayName: z.string().nullish(),
      state: z.string().nullish(),
      paid: z.boolean().nullish(),
      value: z.unknown().nullish(),
      draftValue: z.unknown().nullish(),
      constraints: z.looseObject({}).nullish(),
    })
  ),
})

/** GET /v1/dice-themes → `{items:[{id,name}]}` (LIVE: glm-max PHASE4-RESULTS §2-6). */
export const DiceThemesSchema = z.looseObject({
  items: z.array(
    z.looseObject({
      id: z.string(),
      name: z.string().nullish(),
    })
  ),
})

/** PUT /v1/plots/:id/plugins → `{pluginId, value}`; `value` is the server's stored value (LIVE C2). */
export const PluginPutResponseSchema = z.looseObject({
  pluginId: z.string(),
  value: z.unknown().nullish(),
})

export const PhoneManifestSchema = z.looseObject({
  manifest: z
    .looseObject({
      wallpaperPresets: z
        .array(
          z.looseObject({
            id: z.string(),
            name: z.string().nullish(),
            imageUrl: z.string().nullish(),
          })
        )
        .nullish(),
    })
    .nullish(),
})

export const CommentSettingSchema = z.looseObject({
  windowStatus: z.string(),
})

export const GalleryListSchema = z.looseObject({
  images: z.array(
    z.looseObject({
      imageUrl: z.string(),
      aspectRatio: z.number().nullish(),
    })
  ),
})

export const CreatedRoomSchema = z.looseObject({
  id: z.string(),
})
```

`CreatedRoomSchema` is declared but not imported by `api.ts` (unused in this build).

### 7.4 Additional exported types from `api.ts`

```ts
export type PlotSearchOrder =
  | "RECOMMENDED"
  | "LATEST"
  | "MALE_RECOMMENDED"
  | "FEMALE_RECOMMENDED"

export interface PlotSearchOptions {
  order?: PlotSearchOrder
  limit?: number
  cursor?: string
  /** Tracking hint the web client sends for keyword chips: RECOMMEND / RELATED */
  source?: string
}

export interface SearchSuggestion {
  hashtag: string
  count?: number
}

export interface ExampleChatRequestMessage {
  senderType: "BOT" | "USER"
  contents: {
    type: "TEXT"
    speakerName?: string
    position: "LEFT" | "RIGHT"
    text: string
  }[]
  messageTime: string
}
```

### 7.5 Request vs response summary

| Request-only | Response-only |
|---|---|
| `PlotSearchOptions`, `ExampleChatRequestMessage`, `PlotDraft` (editor shape), `Draft*` types (also accepted back by the server), `CropCoordinates`, `KeywordTestType`, `SectionKey`, `LimitIssue`, `PublishFailure` | `*Response` interfaces, `ApiHomeResponse`, `ApiRankingResponse`, `PlotSearchResponse`, `ApiRoomsResponse`, `ApiMessagesResponse`, `CreatorPlot`, `CreatorPlotListResponse`, `ProfileImage*`, `Lorebook*`, `PlotPluginState`, `ExampleChatStreamEvent` |
| `PlotDraft` is the client-side editor shape; `CreatorPlot` is the server envelope with `draft: Record<string, unknown>` | `RuntimeMessage` is the client-normalized message (server sends `Message` + extra fields) |

## 8. Business rules and client-side logic

### 8.1 Per-language plot limits (`lib/plot-limits.ts`)

Language comes from the creator plot's `language` field; anything other than `KOREAN` or `ENGLISH`
is treated as `JAPANESE` (`plotLanguageOf`, lines 112-114). Values are `[KOREAN, JAPANESE, ENGLISH]`.
Character counts use code points (`Array.from(text).length`), not UTF-16 units (`countChars`).

| Field | KO | JA | EN |
|---|---|---|---|
| `name` | 20 | 20 | 45 |
| `characterName` | 10 | 10 | 25 |
| `chatProfileName` | 20 | 20 | 50 |
| `chatProfileSummary` | 50 | 50 | 100 |
| `chatProfileDescription` | 1000 | 1000 | 2000 |
| `shortDescription` | 40 | 40 | 85 |
| `longDescription` | 2400 | 2400 | 5400 |
| `creatorComment` | 150 | 150 | 330 |
| `exampleTotal` (sum of all example text) | 2000 | 2000 | 4500 |
| `introTotal` (sum of text messages) | 1500 | 1500 | 3300 |
| `hashtagLength` | 20 | 20 | 45 |
| `rankName` | 12 | 12 | 24 |
| `liveChatName` | 10 | 10 | 20 |
| `liveChatText` | 30 | 30 | 60 |

Language-independent (`FIXED`):

| Limit | Value |
|---|---|
| `characters` | 10 |
| `chatProfiles` | 5 |
| `hashtags` | 10 |
| `introMessages` (per intro) | 30 |
| `about` (total content chars) | 10000 |
| `lorebooks` | 5 |
| `introImages` | 5 |
| `coverImages` | 10 |
| `cyoaChoices` | 5 |
| `cyoaTitle` | 20 |
| `cyoaPreview` | 60 |
| `bgmTracks` | 12 |
| `questCount` | 8 |
| `questTitle` | 80 |
| `anonymousBoardName` | 30 |
| `rankCount` | 5 |
| `rankMinCount` | 2 |
| `rankDescription` | 200 |
| `rankTitle` | 100 |
| `rankMembers` | 5 |
| `relationships` | 20 |
| `relationshipParticipants` | 15 |
| `relationshipNameMax` | 50 |
| `suddenEventCount` | 5 |
| `suddenEventChars` | 100 |
| `liveChatEntries` | 5 |
| `phoneTargets` | 10 |
| `imageMinEdge` | 224 |

Input-time checks (`collectLimitIssues`, `plot-draft.ts:305-389`) and their DOM targets:

| Check | Section | Target | Message builder |
|---|---|---|---|
| name over limit | basic | `plot-name` | `LIMIT_TEXT.name` |
| longDescription over | basic | `plot-description` | `LIMIT_TEXT.longDescription` |
| narrator over `longDescription` | basic | `plot-narrator` | `LIMIT_TEXT.longDescription` |
| characters count over | characters | `char-add` | `LIMIT_TEXT.characters` |
| each character name over | characters | `char-name-<i>` | `LIMIT_TEXT.characterName` |
| chat profiles count over | chatProfiles | `cp-add` | `LIMIT_TEXT.chatProfiles` |
| cp name / summary / description over | chatProfiles | `cp-name-<i>` / `cp-summary-<i>` / `cp-desc-<i>` | respective |
| example total over | examples | `ex-total` | `LIMIT_TEXT.exampleTotal` |
| any intro > 30 messages | intros | `intro-add` | `LIMIT_TEXT.introMessages` |
| intro total over | intros | `intro-total` | `LIMIT_TEXT.introTotal` |
| CYOA choices > 5, title > 20, text > 60 | intros | `intro-cyoa` | respective |
| shortDescription over | publicity | `pub-short-input` | `LIMIT_TEXT.shortDescription` |
| creatorComment over | publicity | `pub-comment-input` | `LIMIT_TEXT.creatorComment` |
| about contents total over | publicity | `pub-about-input` | `LIMIT_TEXT.about` |
| hashtags > 10 or a tag over length | publicity | `pub-tag-input` | `LIMIT_TEXT.hashtags` / `hashtagLength` |
| lorebookIds > 5 | lorebooks | `lb-open` | `LIMIT_TEXT.lorebooks` |
| plugin-specific invalid value | plugins | `plugin-<id>` | plugin rule message |
| HUD slots > 4 | plugins | `plugins-hud` | `HUD_FULL_MESSAGE` |

`LIMIT_TEXT` strings (used verbatim in the UI):

```ts
name:                `タイトルは${max}文字以内で入力してください`
characterName:       `キャラ名は${max}文字まで入力可能です`
characters:          `キャラクターは最大${max}体まで追加可能です`
chatProfiles:        `トークプロフィールは最大${max}件まで追加できます`
chatProfileName:     `トークプロフィール名は${max}文字以内で入力してください`
chatProfileSummary:  `概要は${max}文字以内で入力してください`
chatProfileDescription: `説明は${max}文字以内で入力してください`
shortDescription:    `簡単な説明文は${max}文字以内で入力してください`
longDescription:     `説明は${max}文字以内で入力してください`
creatorComment:      `クリエイターコメントは${max}文字以内で入力してください`
exampleTotal:        `会話例は全${max}字以内で作成してください`
introTotal:          `イントロは${max}文字以内で入力してください`
introMessages:       `イントロの項目は最大${max}件までです`
about:               `紹介文は${max}文字以内で入力してください`
hashtags:            `ハッシュタグは最大${max}つまで選択可能です`
hashtagLength:       `ハッシュタグは${max}文字以内で入力してください`
lorebooks:           `設定集は1つのプロットに最大${max}つまで連動できます`
cyoaChoices:         `選択肢は最大${max}個までです`
cyoaTitle:           `選択肢のタイトルは${max}文字以内で入力してください`
cyoaPreview:         `選択肢の本文は${max}文字以内で入力してください`
nameChars:           "使用できない文字が含まれています"
```

### 8.2 Name character rules

`NAME_CHARS_RE` (`plot-draft.ts:80-81`) permits spaces, `-`, `.`, digits, ASCII letters, `_`, and
the following Unicode ranges (Hangul Jamo, Japanese punctuation/kana, CJK, Hangul syllables, CJK
compatibility ideographs, full-width digits, half-width katakana):

```
/^[ \-.0-9A-Z_a-zᄀ-ᇿ\u3000。々぀-ヿ㄰-㆏ㇰ-㋿㐀-䶿一-鿿ꥠ-꥿가-퟿豈-﫿０-９ｦ-ﾟ]+$/
```

Checked at publish time only (not while typing) for the plot name and every character name;
failure message is `LIMIT_TEXT.nameChars`. Duplicate character/chat-profile names are rejected by
the server and mapped by `publish-errors.ts`.

Profile editor (user plot chat profile) uses a separate regex and limits
(`profile-select-sheet.tsx:59-66`): name ≤ 20 code units, description ≤ 1000, forbidden characters
outside the same CJK/Latin range; image minimum 256 px (user profile image minimum 224 px).

### 8.3 Draft ↔ API payload conversion (`lib/plot-draft.ts`)

#### Draft normalization

`normalizeDraft(raw)` (lines 114-142):

- takes `raw.draft` from the server (or `null`);
- converts singular `exampleConversation` (server draft) to plural `exampleConversations`; accepts an
  already-plural array too;
- coerces `name`, `imageUrl`, `shortDescription`, `longDescription`, `narrator`, `creatorComment` to
  `string | null`; arrays via `asArray`; `about/stylePreset/infoBoxSetting/cyoaSetting` via
  `asObject`; `plugins` is an array or `null`; all unknown keys are kept by spreading `rest`.

#### Section ownership (`SECTION_FIELDS`)

| Section | Draft keys |
|---|---|
| `basic` | `name`, `longDescription`, `narrator` |
| `characters` | `characters` |
| `chatProfiles` | `chatProfiles` |
| `examples` | `exampleConversations` |
| `lorebooks` | `lorebookIds` |
| `intros` | `intros` |
| `settings` | `stylePreset`, `infoBoxSetting`, `cyoaSetting` |
| `publicity` | `shortDescription`, `hashtags`, `isCreatorCommentPublic`, `creatorComment`, `about`, `isAboutPublic`, `isExampleConversationPublic` |
| `plugins` | `plugins` |

`ALL_SECTIONS` order: basic, characters, chatProfiles, examples, lorebooks, intros, settings,
publicity, plugins.

#### PATCH body (`buildSectionBody`)

- `basic`: `{ name, longDescription, narrator }` (may be `null`).
- `characters`: `characters.map(c => c.id ? clone(c) : {})` — a character without an id is sent as
  `{}` so the server assigns one.
- `chatProfiles`: `{ chatProfiles: clone(list) }`.
- `examples`: `{ exampleConversations: clone(list) }`.
- `lorebooks`: `{ lorebookIds: [...ids] }`.
- `intros`: `{ intros: toWireIntros(list) }`.
- `settings`: `{ stylePreset, infoBoxSetting, cyoaSetting }`.
- `publicity`: `{ shortDescription, hashtags, isCreatorCommentPublic, creatorComment, about: buildAbout(d), isAboutPublic, isExampleConversationPublic }`.
- `plugins`: `{ plugins: clone(plugins ?? []) }` — dedicated plugin values are sent exactly as the
  server last stored them.

`buildSectionsBody(d, sections)` = `Object.assign({}, ...sections.map(buildSectionBody))` (sections
own disjoint keys).

`buildAbout(d)` (145-164) keeps unknown `about` keys, clones `contents`, and rebuilds
`about.characters` from `d.characters` that have an id:
`{ ...previous, characterId, name: c.name ?? null, description: c.description ?? null }`.

`toWireIntros` (171-190) deep-clones each intro, drops every message's `speakerName`, adds a
`tempId` to messages lacking one (`newTempId()` = `` `${Date.now()}-${Math.random()}` ``), and forces
`backgroundAudioUrl` / `backgroundAudioDurationSeconds` to `null` when unset.

#### PUT publish body (`buildPublishBody`, 241-265)

```ts
{
  plotId,
  name: d.name,
  longDescription: d.longDescription ?? "",
  narrator: d.narrator,
  imageUrl: d.imageUrl,
  shortDescription: d.shortDescription ?? "",
  hashtags: [...d.hashtags],
  isAboutPublic: d.isAboutPublic,
  about: buildAbout(d),
  isCreatorCommentPublic: d.isCreatorCommentPublic,
  creatorComment: d.creatorComment ?? "",
  isExampleConversationPublic: d.isExampleConversationPublic,
  lorebookIds: [...d.lorebookIds],
  stylePreset, infoBoxSetting, cyoaSetting,
  plugins: clone(d.plugins ?? []),
  characters: d.characters.filter(c => c.id).map(clone),
  intros: toWireIntros(d.intros),
  exampleConversations: clone(d.exampleConversations),
  chatProfiles: clone(d.chatProfiles),
}
```

Not sent: `initialRoomImageUrl`, `isLongDescriptionPublic`, `updatedAt`, `language`.

#### Autosave state machine (`hooks/use-plot-draft.ts`)

- `DEBOUNCE_MS = 700`; edits mark a section dirty and bump its version.
- One pump at a time; when the debounce expires it takes all dirty sections, filters out sections
  with current limit issues (phase `invalid`, message set, nothing sent), and sends one
  `PATCH /v1/plots/{id}` with `buildSectionsBody` for the rest.
- Response handling: for each sent section whose version did not change while in flight, replace
  its fields from the response's normalized `draft`; for `characters`, adopt server ids for
  placeholders sent as `{}` when list lengths match. If a character sent without an id still has no
  id, throw `UserError("キャラクターのIDを取得できませんでした")`.
- On failure: re-mark sent sections pending, keep all local text, set phase `error` with
  `"保存できませんでした。入力内容は保持されています。"` (`SAVE_ERROR_TEXT`).
- `flush()` forces immediate sending until nothing is pending; throws on error/blocked.
- `refreshFields(fields)` re-reads the creator plot and copies only fields whose section has neither
  pending nor in-flight edits.
- Unmount flushes pending sections without awaiting.

### 8.4 Plugin rules (`lib/plugin-rules.ts`)

Constants:

```ts
DEDICATED_PLUGIN_IDS = ["bgm", "event-cut"]          // PUT /v1/plots/:id/plugins only
NO_CONFIG_PLUGIN_IDS = ["character-diary", "ending", "zetagram", "cartoonify", "dream"] // value {}
NO_EDITOR_PLUGIN_IDS = ["ghost-chat", "dating-show"] // toggle only, value preserved
HUD_SLOTS = { clock: 1, quest: 2, "idol-survival": 4, "dating-show": 1 }
HUD_CAPACITY = 4
HUD_FULL_MESSAGE = "画面上部の枠は最大4つです。ほかのプラグインをオフにするとオンにできます。"
BGM_MAX_TRACKS = 12
BGM_USAGE_MAX = 120
FORBIDDEN_NAME_CHARS = /["<>]/
FORBIDDEN_NAME_MESSAGE = "ダブルクォーテーションと不等号(\", <, >)は使用できません"
RELATIONSHIP_VALUES = ["LOVERS", "UNREQUITED_LOVE"]
```

Default values when a plugin is switched on (`pluginDefaultValue`):

```ts
dice:               { frequency: "DECISIVE", themeId: "default" }
message:            { initialContactCharacterIds: [] }
rank-chart:         { title: "", ranks: [{ name: "", description: "", members: [] }, { name: "", description: "", members: [] }] }
live-chat:          { entries: [] }
clock:              { showYear: true, showMonthDay: true, showWeekday: true, showTime: true, initialDate: "2026-01-01", initialTime: "09:00" }
quest:              { initialQuests: [] }
anonymous-board:    { boardName: "" }
phone-peek:         { targetCharacterIds: [], wallpaperByCharacterId: {} }
sudden_event:       { triggerSituations: [] }
relationship-chart: { relationships: [] }
default:            {}
// dedicated plugins: undefined
```

Validation (`validatePluginValue(pluginId, value, ctx)`; unknown ids are never rejected):

| Plugin | Rules |
|---|---|
| `dice` | object; `frequency` must be `ALWAYS` or `DECISIVE` (`頻度を選択してください`) |
| `message` | object; `initialContactCharacterIds` array with ≥1 id; each must be an existing character id (`基本の連絡先を1人以上指定してください`, `存在しないキャラクターが含まれています`) |
| `rank-chart` | object; `ranks` array with 2..5 entries; `title` non-empty, ≤ `rankTitle`, no `"<>` characters; each rank `name` non-empty ≤ `rankName`, unique, no forbidden chars; `description` ≤ 200; at most 5 `PLOT_PROFILE` members per rank; `CHARACTER` members must match an existing character name; `PLOT_PROFILE` members need integer `seq` in `[0, chatProfileCount)` |
| `live-chat` | object; `entries` ≤ 5; each `name` non-empty ≤ 10/10/20, `text` non-empty ≤ 30/30/60; `amount`, if present, integer 0..9999999; `viewers`, if present, integer ≥ 0 |
| `clock` | object; at least one of `showYear/showMonthDay/showWeekday/showTime` true; `initialDate` `YYYY-MM-DD` and a real date; `initialTime` `HH:MM` 24h (`^([01]\d|2[0-3]):[0-5]\d$`) |
| `quest` | object; `initialQuests` ≤ 8; each `title` non-empty ≤ 80, must start with an emoji (`/^\p{Extended_Pictographic}️?/u`), remainder non-empty, titles unique (`同じ内容のクエストがあります`) |
| `anonymous-board` | object; `boardName` non-empty ≤ 30 |
| `phone-peek` | object; `targetCharacterIds` ≤ 10, each an existing character id or chat-profile id; each target must have a wallpaper: `{ type:"PRESET", presetId }` or `{ type:"UPLOAD", assetId }` |
| `sudden_event` | object; `triggerSituations` ≤ 5; each non-empty string ≤ 100 |
| `relationship-chart` | object; `relationships` ≤ 20; each has non-empty `from`/`to`, different, each ≤ 50 chars; `relationship` non-empty; `UNREQUITED_LOVE` cannot be bidirectional; distinct non-`"user"` participants ≤ 15 |

BGM (`validateBgmValue` / `validateBgmTracks`): `enabled !== true` is always valid. When enabled:
tracks array with 1..12 entries; each entry must have a non-empty string `assetId`;
`usageInstruction` ≤ 120 code points. At publish time `requireIntro=true` also requires an entry with
`isStarting === true` (`イントロBGMを指定してください。`).

HUD usage sums `HUD_SLOTS[pluginId]` over all entries; > 4 adds the `plugins-hud` issue.

### 8.5 CYOA (`lib/cyoa.ts`)

- `getActiveCyoaChoices(messages)`:
  1. find the last message whose `sender.type === "USER"` (index `lastUserIndex`, or -1);
  2. scan backward from the end down to `lastUserIndex + 1`;
  3. return the first non-empty `cyoa.choices` found, normalized to
     `{ title: choice.title ?? null, text: choice.text.trim() }`, dropping entries with empty text;
  4. otherwise `[]`.
- Choices from older turns (before the last user message) are stale and ignored.
- `getCyoaSignature(choices)` joins texts with `"\u0000"`, used to reset recommendation paging.
- UI: CYOA choices occupy page 1 of the recommendation panel and are sent back as a normal user
  message when tapped. When CYOA exists, recommendations are not fetched until page 2 is shown.

### 8.6 Info boxes (`lib/info-box.tsx`, `types.ts`)

- `isInfoBoxContent(item)` = `item.type === "INFO_BOX" && Array.isArray(item.characters)`.
- An info box is rendered per character as a wiki-style card (`<InfoBox>`), interleaved with normal
  bubbles inside a message's `contents[]`.
- Normal content items: `position` drives alignment; `speakerName` drives the avatar.
  During streaming, avatars are shown whenever `speakerName` exists; after streaming only for
  items whose `position !== "RIGHT"`.
- `ContentItem` carries `type`, `position`, `speakerName`, `text`, `scenes`, `characters`.

### 8.7 Image URL construction (`lib/image-url.ts`)

`optimizeImageUrl(src, width, quality = 75)`:

- `undefined` → `undefined`; invalid URL → returned unchanged; a host other than exactly
  `image.zeta-ai.io` → returned unchanged.
- For that host, add (only when absent): `w=<width>`, `q=<quality>`, `f=webp`, preserving existing
  parameters. Ranking preloads use width 384 and quality 75; cards request the same URL so the
  browser cache is shared.

### 8.8 Image preparation for upload (`lib/image-upload.ts`)

- Accepted MIME: `image/jpeg`, `image/png`, `image/webp` (`accept` attribute is
  `image/jpeg,image/png,image/webp`).
- Max picked size: 10 MB (`10 * 1024 * 1024`).
- Min edge: 224 px (both width and height).
- Long edge scaled down to 2048 px (preserving aspect ratio, rounded).
- Re-encoded as JPEG, quality 0.9, white background painted first (JPEG has no alpha).
- Output `PreparedImage = { blob, fileName: "<base>.jpg", width, height, aspectRatio: width/height }`.
- Errors: `ImageRejectedError extends UserError` with Japanese messages
  (`JPG・PNG・WEBP の画像を選んでください`, `10MB以下の画像を選んでください`,
  `画像は224px以上のものを選んでください`, `この画像は読み込めませんでした。別の画像を選んでください`,
  `画像を変換できませんでした`).

### 8.9 New-chat helper (`lib/new-chat.ts`)

1. Fire-and-forget `GET /v1/plots/{plotId}`: cache `plot.name` in `sessionStorage.chat_plot_name`
   and `plot.imageUrl || plot.initialRoomImageUrl` in `chat_plot_img`; preload those images.
2. `GET /v1/rooms/active-room-id?plotId=...`; ignore errors.
3. If no `roomId`, show `ルームを作成中…` and `POST /v1/rooms { plotId }`, take `data.id`.
4. Navigate to `/chat/{roomId}`. Any failure shows a toast with the error message.

### 8.10 Plot deletion with verification (`lib/plot-delete.ts`)

Constants: `DELETE_BACKOFF_MS = [2000, 4000]`, `DELETE_CONFIRM_MS = 2000`,
deleted statuses = `{ "DELETED", "HARD_DELETED" }`.

`isPlotGone(plotId)`: `GET /v1/plots/{plotId}/creator`; returns true when the status is deleted;
on error, true only for `ApiRequestError.status === 404`.

`deletePlotVerified(plotId)`:

1. for attempt 0..2 (3 total):
   - `PATCH /v1/plots/{plotId}/status { status: "DELETE" }`; a 404 is ignored, other errors only
     logged;
   - if `isPlotGone` → wait 2000 ms → if `isPlotGone` again → resolve;
   - if not the last attempt, wait `DELETE_BACKOFF_MS[attempt]` (2 s then 4 s);
2. otherwise throw `UserError("プロットを削除できませんでした。もう一度お試しください。")`.

The UI reports success only after this resolves (~10 s worst case).

### 8.11 Daily quiz automation (`lib/quiz-client.ts`)

Helpers: joined = `type === "Selected" || Boolean(selection)`; claimed =
`type === "Claimed" || claimed === true || rewardClaimed === true`.

`runQuizAutomation()`:

1. `GET /v1/daily-quizzes`; no `id` → `クイズが見つかりません`.
2. Already claimed → `報酬は既に受取済みです`.
3. If not joined:
   - options = `question.plots`; empty → `クイズに選択肢がありません`;
   - for each option, `GET /v1/plots/{id}` (errors ignored); among results with a numeric
     `interactionCount`, pick the maximum; otherwise use the first option;
   - `POST /v1/daily-quizzes/{id}/selection` with
     `{ selection: { type: "SinglePlotSelection", plotId } }`;
   - wait 500 ms, re-fetch the quiz.
4. If `availableAt` is in the future → report “参加しました/済み。報酬開始: …”.
5. If `rewardUntil` is in the past → report “報酬期間終了”.
6. `POST /v1/daily-quizzes/{id}/claim-reward`; on failure, if just joined, wait 2000 ms and retry
   once. Returns a Japanese status string used as a toast.
7. Automation runs on mount and whenever `zeta-auth-updated` fires with a new token
   (`hooks/use-quiz-automation.ts`).

`getQuizStatus()` produces the settings-page status string (no quiz / claimed / joined-waiting /
claimable / not joined + option names), formatting dates with `ja-JP` locale.

### 8.12 Publish pre-checks (`publishIssues`, `plot-draft.ts:398-434`)

In addition to `collectLimitIssues`:

1. name required; must match `NAME_CHARS_RE`.
2. at least one character; every character name required and matching `NAME_CHARS_RE`.
3. `characters[0].imageUrl` required (only the first is checked by the server).
4. for every chat profile: `imageUrl` required; `summary` required; `name` required unless
   `isUsingDefaultName` is true.
5. `intros[0]` must exist and its first conversation must have ≥1 message.
6. if a `bgm` plugin entry exists, `validateBgmValue(value, true)` must pass.

Messages: `タイトルを入力してください`, `キャラクターを追加してください`,
`キャラクターの名前を入力してください`, `プロフィール画像を設定してください`,
`トークプロフィール名を入力してください`, `トークプロフィール紹介を入力してください`,
`イントロを入力してください`.

### 8.13 Keyword re-checks before publishing (`publishKeywordTargets`)

Every non-empty text below is checked with `POST /v1/keywords/test`; type
`ABUSING_PLOT_PROMPT` for all but hashtags:

- plot: `name`, `shortDescription`, `longDescription`, `narrator`, `creatorComment`,
  every `about.contents[].content`;
- each character: `name`, `description`;
- each chat profile: `name`, `summary`, `description`;
- each hashtag with type `ABUSING_PLOT_HASHTAG`.

All checks run in parallel (`Promise.all`); if any returns true, publishing stops **before** the
status change with `ABUSE_TEXT`. The PUT has already been sent at that point, so the plot stays
unpublished (the draft update from that PUT is presumably persisted; inferred).

### 8.14 Profile editor rules (`components/profile-select-sheet.tsx`)

- Plot profile mode: name ≤ 20 (code units), description ≤ 1000, regex above, image ≥ 256 px.
- New preset selection posts `selectPlotChatProfile` with the edited preset name, image, summary and
  description; an existing `/me` record PATCHes only changed fields.
- User profile mode: name required (no client max), description trimmed; abuse check before save;
  create sends `profileImageUrl` only when set; update omits an unchanged image URL and sends `""`
  to clear.

## 9. Multi-step flows

### 9.1 Login, refresh, logout

**Startup** (`auth-context.tsx` → `initAuth`):

1. `loadLocalAuth()`: read `zeta_device_id` / `zeta_refresh_token`; create and persist a device id if
   missing.
2. If `sessionStorage.zeta_access_token` has >30 s left → use it, schedule refresh, authenticated.
3. Else if a refresh token exists → `POST /v1/auth/tokens` (refresh) → authenticated.
4. Else unauthenticated (the app still renders; API calls will fail until credentials are entered).

**Manual login** (settings):

1. User enters device id + refresh token.
2. `setDeviceId(deviceId)`; `updateRefreshToken(token)` (or `importTokens` for cookie/JSON input).
3. `refreshSession(true)` → `POST /v1/auth/tokens`.
4. Store the access token (memory + sessionStorage) and any rotated refresh token.
5. `GET /v1/users/me` → `setGender(profile.gender)`.
6. Toast `セッションを更新しました`.

**Automatic refresh**:

- Proactive timer at `expiry - 10 min` (min 10 s), and `ensureAccessToken()` before every request
  when <30 s remain.
- Any 401 → forced refresh + one retry of the same request.

**Logout**: `clearSession()` removes access token, refresh token and gender, keeps the device id, and
dispatches `zeta-auth-updated`.

### 9.2 Start a new chat in a plot

1. User taps a plot card → `GET /v1/plots/{plotId}` for the detail dialog.
2. “チャットを始める” → `startNewChat(plotId, navigate)`:
   1. fire-and-forget `GET /v1/plots/{plotId}` to cache name/image and preload images;
   2. `GET /v1/rooms/active-room-id?plotId=...`;
   3. if no room: `POST /v1/rooms { plotId }` → `id`;
   4. navigate to `/chat/{roomId}`.
3. Chat page mounts: `GET /v1/rooms/{roomId}` (header, characters/avatars, plot id) and
   `GET /v1/rooms/{roomId}/model-setting` (subtitle) in parallel with
   `GET /v1/rooms/{roomId}/messages?limit=50`.
4. If the message page is empty → initialization:
   1. `GET /v1/rooms/{roomId}/intros/before-selection` → show `introMessages`;
   2. `GET /v1/rooms/{roomId}` → plot id, characters, avatars, chat presets;
   3. parallel `GET /v1/user-chat-profiles?limit=20&plotId=...&roomId=...` and
      `GET /v1/rooms/{roomId}/user-plot-chat-profiles/me` (failure → null);
   4. build the selectable plot profiles: the `/me` record if it exists, otherwise the plot's
      `chatProfiles` presets (a preset whose `isUsingDefaultName` or name `{{user}}` is shown with
      the default user profile's name);
   5. open the profile sheet.
5. User chooses:
   - a user chat profile → `PUT /v1/user-chat-profiles/{id}/selected { plotId, roomId }`;
   - a preset → `POST /v1/rooms/{roomId}/user-plot-chat-profiles/selected` with the six fields;
   - an existing `/me` record → `PUT /v1/rooms/{roomId}/user-plot-chat-profiles/{id}/selected { plotId }`;
   - or edits/creates a profile first (see 9.8), then the above.
6. `POST /v1/rooms/{roomId}/intros` (no body) generates the opening message.
7. `GET /v1/rooms/{roomId}/messages?limit=50` reloads; close the sheet and scroll to bottom.

**After publishing**, “チャットを始める” uses `POST /v1/rooms { plotId, intent: "AUTO" }` and navigates
directly (no profile sheet is opened by that path; the chat page handles an empty room as above).

**Room reset**: `POST /v1/rooms { plotId }` → navigate to the new room.
**Room exit**: `DELETE /v1/rooms/{roomId}` → navigate to `/rooms`.

### 9.3 Send a message and stream the reply

1. Input is trimmed; sending is not disabled for empty text, and the client has an explicit
   “empty message” path (no optimistic user bubble), so an empty send presumably continues the turn
   (inferred).
2. If editing, see 9.5.
3. Optimistically append a temporary user message
   `{ id: "temp-user-<Date.now()>", sender: { type: "USER" }, contents: [{ position: "RIGHT", text }] }`.
4. `POST /v1/rooms/{roomId}/messages/stream` with `{ type: "TEXT", text }`, `Accept: text/event-stream`.
5. For each SSE event:
   - `event === "ERROR"` or `type === "CHAT_ERROR"` → mark failed;
   - `chunkMessage.contents` → replace the accumulated contents and re-render (typewriter reveals
     new characters at 40 ms/char for display only);
   - `replyMessage` → remember the final message and use its contents.
6. On stream end:
   - failed → toast `送信に失敗しました`, remove the temporary message;
   - final message present → append it;
   - otherwise → `GET /v1/rooms/{roomId}/messages?limit=50` and replace the list;
   - clear recommendations, scroll to bottom, clear the streaming state.
7. On transport error: remove the temporary message, ignore if the abort signal fired, otherwise
   toast `送信失敗: ...`.
8. Abort on leaving the room.

### 9.4 Regenerate, swipe candidates, select a candidate

**Swipe next/prev** (`use-chat-candidates.handleSwitchCandidate`):

1. Lazily load candidates: `GET /v1/rooms/{roomId}/messages/{messageId}/candidates?limit=100`.
2. Current index = index of the message's `candidateId`, else the last candidate.
3. If ≤1 candidate: “next” triggers regeneration; “prev” shows `候補がありません`.
4. “next” at the last index → regeneration. “prev” at index 0 → `最初の候補です`.
5. Otherwise apply the target candidate locally (`contents`, or `content` wrapped as
   `[{ text, position: "LEFT" }]`), update `candidateId`, then fire-and-forget
   `PUT /v1/rooms/{roomId}/messages/{messageId} { type: "CANDIDATE", candidateId }`.

**Regenerate**:

1. Guard against concurrent sends/regens.
2. `POST /v1/rooms/{roomId}/messages/{messageId}/candidates/stream` (no body).
3. Stream assembly as in 9.3 (inline, replacing the message's displayed contents).
4. On success:
   1. `GET .../candidates?limit=100`;
   2. pick the last candidate;
   3. `PUT /v1/rooms/{roomId}/messages/{messageId} { type: "CANDIDATE", candidateId }`;
   4. cache the list, apply the newest candidate's contents locally (fallback: streamed contents);
   5. if steps 1-3 fail → `GET /v1/rooms/{roomId}/messages?limit=50` (full reload);
   6. toast `再生成しました`.
5. On stream error → toast `再生成に失敗しました`; abort is silent.

### 9.5 Edit a message

1. The edit action reconstructs the text from the message's `contents`: each item becomes
   `@: <text>` when its `position === "NARRATOR"` or `speakerName === "ナレーター"`, `@<speakerName>: <text>`
   when it has a speaker, and `@: <text>` otherwise; items are joined with a blank line. It then calls
   `onEditMessage(msg.id, msg.candidateId || "", text)`.
2. The UI stores `{ id: messageId, candidateId }` and puts that text in the input.
3. On submit: `PUT /v1/rooms/{roomId}/messages/{messageId}/candidates/{candidateId}` with
   `{ requestId: crypto.randomUUID(), text }`. The candidate id comes from the message as-is; a
   message without one would produce an empty final path segment (no client-side guard).
4. On success: invalidate cached candidates for that message, `GET .../messages?limit=50` (replace
   list), clear recommendations, toast `メッセージを編集しました`, scroll to bottom.
5. On failure: toast `編集失敗: ...`, editing state is kept so the user can retry.

### 9.6 Delete messages from a point

1. Enter delete mode; the UI first reloads the latest page (`GET .../messages?limit=50`).
2. Select a message; confirm.
3. `DELETE /v1/rooms/{roomId}/room-messages` with
   `{ messagePointer: { messageId, roomId } }`.
4. Reload the latest page, exit delete mode, toast `メッセージを削除しました`.
5. Failure → toast `削除失敗: ...` and stay in delete mode.

### 9.7 Recommended replies (and CYOA)

1. Open the recommendation panel. If there are no cached items and page 1 is not CYOA, call
   `GET /v1/rooms/{roomId}/recommended-messages`.
2. Flatten `recommendedMessages || messages`; for each entry use `replies` if present, else the entry.
3. If the result is empty and this was not already a refresh:
   `POST /v1/rooms/{roomId}/recommended-messages/multiple` then GET again.
4. De-duplicate by `text || content || message`, append to the list, and fetch
   `GET /v1/recommended-messages/quota` (errors ignored).
5. Panel shows 3 items per page; tapping an item fills the input.
6. CYOA choices from the newest BOT turn replace page 1; the star gets a badge. Choice text is sent
   as a normal message (9.3). When CYOA exists, recommendations are only fetched on page ≥ 2.
7. After any successful send/edit, recommendations are cleared.

### 9.8 Create and manage chat profiles

**Settings (global user profiles)**:

1. `GET /v1/user-chat-profiles?limit=50` → list (fallback field `profiles`).
2. Create/edit form:
   - optional image pick: validate ≥224×224, crop in a 1:1 dialog, upload via
     `POST /v1/user-chat-profiles/images` (`image` + `cropCoordinates` JSON) → `imageUrl`;
   - `POST /v1/user-chat-profiles/abusing { name, description }`; abort if `isAbusing`;
   - create → `POST /v1/user-chat-profiles { name, description, profileImageUrl? }`;
   - update → `PATCH /v1/user-chat-profiles/{id}` with `name`, `description`, and `profileImageUrl`
     only when changed (omit when unchanged, `""` to clear).
3. “選択” → `PUT /v1/user-chat-profiles/{id}/default {}`.
4. Delete → confirm → `DELETE /v1/user-chat-profiles/{id}`.

**In-room plot profile**:

1. On an empty room, presets come from `room.plot.chatProfiles`; if `/me` exists it is the only one.
2. Editing a preset: validate name/description, then `POST /v1/rooms/{roomId}/user-plot-chat-profiles/selected`
   with the preset id, plot id, edited name, image, preset summary and edited description.
3. Editing `/me`: `PATCH /v1/rooms/{roomId}/user-plot-chat-profiles/me` with only changed fields
   (`name`, `description`, `imageUrl`). Image upload goes to
   `POST /v1/user-plot-chat-profiles/images` (256 px minimum) and the returned URL is sent as
   `imageUrl`.
4. After saving, re-fetch `/me`; if the room was still initializing, finish with `createIntro`.

**Change profile mid-chat**:

1. `GET /v1/rooms/{roomId}` + `GET /v1/user-chat-profiles?limit=20&plotId&roomId` in parallel, then
   `GET /v1/rooms/{roomId}/user-plot-chat-profiles/me`.
2. User selects a global profile → `PUT /v1/user-chat-profiles/{id}/selected { plotId, roomId }`;
   a plot profile as in 9.2 step 5. No new intro is generated when changing an existing chat.

### 9.9 Upload an image (local file)

1. Pick a file; `prepareImageForUpload` validates MIME/size/edges and re-encodes to JPEG
   (max long edge 2048, min edge 224, quality 0.9).
2. Destination decides the endpoint:
   - user chat profile → `POST /v1/user-chat-profiles/images` (`image`, optional `cropCoordinates`);
   - plot chat profile → `POST /v1/user-plot-chat-profiles/images` (`image`, optional
     `cropCoordinates`);
   - character gallery → `POST /v2/plots/{plotId}/characters/{characterId}/images`
     (`images`, `widths`, `heights`, `aspectRatios`), after `flush()` so the character exists;
   - cover gallery → `POST /v2/plots/{plotId}/images` (same multipart shape);
   - chat profile image (creator) → `PUT /v2/plots/{plotId}/chat-profiles/{id}/images`
     (`image`, `width`, `height`, `aspectRatio`), after `flush()`.
3. For crop dialogs: coordinates are integer `{minX,minY,maxX,maxY}` in source pixels, sent as a JSON
   string for the two user-profile endpoints, or as an object body to
   `POST /v2/plots/{plotId}/characters/{characterId}/images/crop` for an already-uploaded gallery
   image.
4. Use the returned `imageUrl` exactly as given (signed URL) in subsequent draft/profile updates.

### 9.10 Generate a profile image (creator)

1. On sheet open: `GET /v1/plots/profile-image/styles` and
   `GET /v1/plots/profile-image/{plotId}/history?limit=10` in parallel (errors shown inline).
2. User picks an enabled style, enters prompt (required), optional style prompt, optional negative
   prompt, quantity 1/2/4.
3. `POST /v1/plots/profile-image/{plotId}/job/register` with
   `{ prompt, quantity, styleId, defaultPrompt, negativePrompt }` → `jobIds`.
4. Poll after an initial 1 s delay, then every 5 s, up to 120 attempts:
   `GET /v1/plots/profile-image/job/{jobId}`.
   - `userStatus` not `"NORMAL"` → failure (“生成が制限されています（N日）”);
   - `status === "COMPLETE"` → require `profileImageResultId` → `GET /v1/plots/profile-image/{resultId}`
     → prepend result to history, mark job done;
   - any other status → failure;
   - network error → failure with the mapped message.
5. Polling stops when the sheet unmounts; unfinished results appear in history later.
6. Applying a result:
   - cover → `POST /v2/plots/{plotId}/images` with `imageUrls=<result.imageUrl>`, then set
     `draft.imageUrl` locally;
   - character → `POST /v2/plots/{plotId}/characters/{characterId}/images` with `imageUrls=...`, then
     crop via `POST .../images/crop` and set the character image;
   - chat profile → `PUT /v2/plots/{plotId}/chat-profiles/{chatProfileId}/images` with
     `imageUrl` + `profileImageResultId`, then set `draft.chatProfiles[i].imageUrl`.
   - saved gallery: `GET /v1/plots/saved-profile-image/list?limit=20[&cursor]`.

### 9.11 Create and publish a plot

1. Create page: `GET /v1/plots/creator?...&status=PRERELEASE` (draft), `RELEASE&isPrivate=false`
   (public), `RELEASE&isPrivate=true` (private); pagination with `cursor` + “もっと見る”.
2. “新規作成” → `POST /v1/plots` → navigate to `/create/plots/{plot.id}`.
3. Editor load: `GET /v1/plots/{plotId}/creator`; `usePlotDraft` normalizes `plot.draft`; language
   from `plot.language` selects the limit table.
4. Editing autosaves per section (700 ms debounce, serialized PATCH; §8.3).
5. Cover: generate/upload via §9.10/9.9; cover gallery via `GET /v2/plots/{plotId}/images/creator`,
   deletion via `DELETE /v2/plots/{plotId}/images {sequence}`.
6. Character images: gallery list `GET /v2/plots/{plotId}/characters/{characterId}/images/creator`,
   add/replace/delete/crop as in §9.9/9.10.
7. Publish dialog:
   1. `ctrl.flush()` — save all pending sections (a blocked section shows field issues and stops);
   2. `publishIssues(draft, limits)` — client pre-checks; any issue is shown on its field and stops;
   3. `PUT /v1/plots/{plotId}` with `buildPublishBody`;
   4. keyword re-checks (`POST /v1/keywords/test` for every target); any hit stops with
      `ABUSE_TEXT` (plot remains unpublished);
   5. `PATCH /v1/plots/{plotId}/status { status: "RELEASE" }`;
   6. `GET /v1/plots/{plotId}/creator` → `ctrl.applyPlot(fresh)`;
   7. success screen; for a first release, “チャットを始める” → `POST /v1/rooms { plotId, intent: "AUTO" }`.
8. Any server failure is mapped by `mapPublishError` (§4.4) to field issues or a message; “もう一度試す”
   reruns the whole sequence.
9. Re-publishing a released plot is the same without the chat-start button.
10. Delete: §8.10 (three DELETE attempts + double GET verification).

### 9.12 Daily quiz participation

1. On app start and on every new token: `GET /v1/daily-quizzes`.
2. If unclaimed and not joined: fetch details for all `question.plots` with `GET /v1/plots/{id}`,
   choose the plot with the highest `interactionCount` (fallback: first), then
   `POST /v1/daily-quizzes/{id}/selection` with
   `{ selection: { type: "SinglePlotSelection", plotId } }`.
3. Wait 500 ms; `GET /v1/daily-quizzes` again.
4. If the reward window has not opened or has closed, report the times and stop.
5. Otherwise `POST /v1/daily-quizzes/{id}/claim-reward`; retry once after 2 s if the user just joined.
6. Status strings are shown as toasts; the settings page also offers manual status refresh/run.

---

## 10. Open questions / uncertainties

1. **Initial access token minting.** The client never logs in with a password; it only exchanges a
   refresh token (`type: "refresh"`). Whether `/v1/auth/tokens` supports other `type` values
   (e.g. `device`, `anonymous`) is not visible.
2. **`intent: "AUTO"` on room creation.** Only the string is visible; its server semantics
   (auto-start intro? auto-profile?) are unknown.
3. **`APP_UPDATE_REQUIRED` payload.** The code accepts `data` as either an object or a JSON string
   and reads `minimumRequiredVersion`. Whether other fields exist and whether the server also
   enforces a maximum version is unknown.
4. **Cursor formats.** Home (`/v1/infinite-plots`) and rooms (`/v1/rooms`) cursors are opaque and
   both `cursor` and `nextCursor` are accepted. Messages use `"<roomId>:<messageId>"` explicitly.
   Whether the server accepts a bare message id for messages is not tested.
5. **Rooms cursor field name.** The type comment says the exact field name is unverified; the client
   tries `nextCursor` then `cursor`.
6. **`RecommendedResponse` alternatives.** The UI accepts `recommendedMessages` or `messages`, and
   entries with either `replies[]` or flat `text`/`content`. `isAbusing` is never read by this client.
7. **Unused endpoints.** `/v1/special-curation`, `/v1/banners`, `/v1/popups`,
   `/v1/feature-flags/{name}`, `/v1/genres/ranking`, `/v1/plots/liked`,
   `/v2/plots/{plotId}/images`, `/v1/rooms/{roomId}/settings/cyoa`, `/v1/people`-style persona
   (`/v1/plots/{plotId}/rooms/{roomId}/user-personas/selected` is only an export fallback),
   `/v1/coin/auto-payment/settings`, `/v1/zeta-pass/pro-conversion/status`,
   `/v1/app-push/settings/{type}`, `/v1/open-stores/ZETA_STORE/products`, and `/v1/plugins` are
   declared but not exercised by the UI; their response shapes are only the declared TypeScript
   types, not observed payloads.
8. **`x-sticky` semantics.** It is set to the device id, but the server's expected format/length
   is not documented in the code.
9. **`x-user-language` values.** Only `JAPANESE`, `ENGLISH`, `KOREAN` are produced; the accepted
   server-side enum and the behavior for other locales (client defaults to `ENGLISH`) are unknown.
10. **Message deletion semantics.** The UI copy says messages from the selected point are deleted;
    the request only carries `messagePointer`. Server behavior (inclusive/exclusive) is inferred
    from the UI.
11. **Delete status verification.** The client observed a plot reappearing as `RELEASE` seconds
    after a 200 `DELETED`; the exact eventual-consistency window is unknown (the client allows ~10 s).
12. **Multipart array semantics.** For character/cover uploads the client sends singular values
    (`images`, `widths`, `heights`, `aspectRatios`, one each) and a single `imageUrls`. Whether the
    server accepts multiple repeated fields and how it pairs them is inferred from the plural names.
13. **`imageUrls` vs `imageUrl`.** Generated character/cover registration uses plural `imageUrls`
    even for one image; chat-profile set uses singular `imageUrl`. This asymmetry is verbatim from
    the client and may be server-specific.
14. **Profile image generation limits.** Quantity choices are 1/2/4 and `price` is “pieces per
    generation”; server-side quantity bounds, refund behavior and `userStatus` values other than
    `"NORMAL"` are not enumerated.
15. **Plugin `state` values.** Only the default `"AVAILABLE"` is known; the full enum
    (e.g. enabled/disabled/paid-locked) is not visible.
16. **PATCH section semantics.** The client assumes omitted keys are preserved and that the response
    `draft` is authoritative. Server merge behavior for nested unknown keys is assumed lossless
    (the code deep-clones and sends them back).
17. **Character id adoption.** The client assumes server-assigned ids appear at the same array
    indices and in the same order as sent; if not, it cannot match placeholders.
18. **Streaming event names.** Only `ERROR` / `CHAT_ERROR` (chat), `IN_PROGRESS` /
    `EXAMPLE_CHAT_COMPLETE` (example chat) are handled. Other event names (e.g. `DONE`, metadata)
    are ignored without being interpreted; the full server event vocabulary is unknown.
19. **`[DONE]` handling.** It is skipped but not required for termination; a stream without it ends
    normally at EOF.
20. **Timeouts.** None are configured in the client, so expected server/idle timeouts are unknown.
21. **Error body shape.** Only top-level `{ code, message }` is parsed. Nested error details,
    validation field lists, and localized messages are not used.
22. **Auth on image CDN.** Image downloads (`fetch` in the cache/preloader) send no Authorization
    header, implying signed/public URLs; whether some images require auth is unknown.
23. **`sentry-trace` sampling.** The client always sends `sampled=0` with `sample_rate=0.001`,
    which looks intentional but inconsistent; server-side effect is unknown.
24. **Rate limits / quotas.** `/v1/recommended-messages/quota` exists, but no client-side handling of
    429 or quota-exhausted errors is implemented beyond generic toasts.

