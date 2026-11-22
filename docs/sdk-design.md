# zeta-sdk — Design

Source of truth for API behavior: `docs/api-spec.md`. The reference implementation lives in
`zeta/` (read-only, git-ignored). This document fixes the SDK architecture so that several
contributors can work in parallel without conflicts.

## Goals

- TypeScript SDK for `https://api.zeta-ai.io`, covering **all 96 endpoints** in api-spec §5.17,
  the auth lifecycle (§3), error handling (§4) and SSE streaming (§6).
- Zero runtime dependencies. Runs on Node.js >= 18 and modern browsers (global `fetch`,
  `ReadableStream`, `TextDecoder`, `FormData`, `Blob`, `crypto.getRandomValues`).
- ESM only. `strict` TypeScript. No `any` in public API (use `unknown` where the server shape is
  unknown, exactly as the reference does).
- No global/module-level state: everything lives on a `ZetaClient` instance (the reference uses
  module globals + localStorage; the SDK replaces those with instance state + pluggable storage).
- No DOM/React/localStorage usage. No `console.*` unless a `logger` option is given.

## Tooling

- pnpm, TypeScript ~5.9, `tsc` build to `dist/` (ESM + `.d.ts`), `vitest` for tests.
- `tsconfig.json`: `target ES2022`, `module NodeNext`, `moduleResolution NodeNext`, `strict`,
  `declaration`, `verbatimModuleSyntax`, `lib ["ES2022", "DOM", "DOM.Iterable"]`.
  Relative imports use the `.js` extension.
- Scripts: `build`, `typecheck` (`tsc --noEmit`), `typecheck:examples`, `test` (`vitest run`).
- `package.json`: `"name": "zeta-sdk"`, `"type": "module"`, `"private": true`, `exports` map with
  `"."` -> `dist/index.js` (+ types), `"engines": { "node": ">=18" }`.

## Layout

```
src/
  index.ts                 public exports (client, errors, types, helpers)
  client.ts                ZetaClient: options, owns HttpClient + TokenManager, exposes resources
  core/
    errors.ts              ZetaError (base), ZetaApiError, ZetaAuthError, ZetaStreamError
    headers.ts             buildCommonHeaders(), language mapping, sentry trace/baggage
    jwt.ts                 decodeJwtPayload(), getTokenExpiry()
    tokens.ts              TokenManager (single-flight refresh, expiry, rotation, import parsing)
    storage.ts             TokenStore interface + MemoryTokenStore
    http.ts                HttpClient: request<T>(), stream(), multipart(); 401 + APP_UPDATE retry
    sse.ts                 parseSSE(ReadableStream) -> AsyncIterable<unknown>; ZetaStream<T>
    multipart.ts           FileInput type + toFormData helpers
    version.ts             DEFAULT_APP_VERSION = "3.51.94"
    sleep.ts               sleep(ms, signal?) used as the default flow delay
  resources/
    base.ts                abstract class Resource { constructor(protected http: HttpClient) }
    account.ts             AccountResource       (§5.2: users/me, coin, zeta-pass, notifications,
                                                  app-push, store, sessionOverview)
    discovery.ts           DiscoveryResource     (§5.3)
    search.ts              SearchResource        (§5.4)
    plots.ts               PlotsResource         (§5.5)
    rooms.ts               RoomsResource         (§5.6)
    messages.ts            MessagesResource      (§5.7 incl. send/regen streams)
    recommendations.ts     RecommendationsResource (§5.8)
    chat-profiles.ts       ChatProfilesResource  (§5.9)
    quiz.ts                QuizResource          (§5.10)
    creator/
      index.ts             CreatorResource aggregating the sub-resources below
      plots.ts             CreatorPlotsResource      (§5.11)
      profile-images.ts    CreatorProfileImagesResource (§5.12)
      images.ts            CreatorImagesResource     (§5.13)
      example-chat.ts      CreatorExampleChatResource (§5.14)
      lorebooks.ts         CreatorLorebooksResource  (§5.15)
      plugins.ts           CreatorPluginsResource    (§5.16)
  types/
    index.ts               re-exports
    *.ts                   all types from api-spec §7 (types.ts, schemas.ts as plain TS types —
                           no zod at runtime, api.ts extra types), split by domain
  helpers/
    image-url.ts, cyoa.ts, info-box.ts, plot-limits.ts, story-style.ts, ...
                           (pure functions from api-spec §8; story-style.ts holds the
                            label lookups, draft reader and write validator of the
                            story settings keys)
test/
  helpers/mock-fetch.ts    scripted fetch mock recording requests
  core/*.test.ts
  resources/*.test.ts
```

## Client API

```ts
const zeta = new ZetaClient({
  deviceId: "…",                 // required (x-sticky + refresh body)
  refreshToken: "…",             // optional if accessToken given
  accessToken: "…",              // optional
  tokenStore?: TokenStore,       // default MemoryTokenStore seeded from the options above
  onTokens?: (t: { accessToken: string; refreshToken: string | null }) => void | Promise<void>,
                                 // fired after every successful refresh (persist rotated token!)
  language?: "JAPANESE" | "ENGLISH" | "KOREAN",  // default: from Intl locale, spec §2 mapping
  gender?: string,               // stored account gender (uppercased); ranking default
  appVersion?: string,           // default DEFAULT_APP_VERSION; auto-bumped on APP_UPDATE_REQUIRED
  onAppVersionChange?: (v: string) => void,
  baseUrl?: string,              // default "https://api.zeta-ai.io"
  fetch?: typeof fetch,          // default globalThis.fetch
  sentryHeaders?: boolean,       // default true (mimic reference: sentry-trace + baggage)
  headers?: Record<string, string>, // extra headers merged last (before Authorization)
  logger?: { debug?(...a: unknown[]): void; warn?(...a: unknown[]): void },
})

zeta.account.getMe()
zeta.rooms.create(...)
zeta.messages.stream(roomId, body, { signal })   // -> ZetaStream<ChatStreamEvent>
zeta.messages.send(roomId, body, { signal, onEvent }) // consumes stream -> ChatStreamResult
zeta.creator.plots.list(...)
zeta.auth.refresh({ force?: boolean })           // exposes TokenManager operations
zeta.auth.getState()
zeta.gender                                      // stored account gender ("" when unknown)
zeta.setGender("FEMALE")
zeta.startSentryTransaction("Chat")              // new trace id + transaction name
ZetaClient.parseCredentials(input: string)       // cookie string / JSON / bare token (spec §3.1)
```

Method naming: short, verb-first, resource-scoped (`rooms.get`, `rooms.list`, `rooms.delete`,
`messages.list`, `messages.edit`, `chatProfiles.user.create`, …). Every method's JSDoc states
`METHOD /path` and the reference function name (e.g. `@see api.ts:getRooms`). Keep parameter
semantics/defaults identical to the reference (same default `limit`s, same query names), but take
an options object when there are more than two optional parameters.

## Core behavior (must match api-spec §2–§4, §6)

- `HttpClient.request<T>(method, path, { query?, body?, headers?, signal?, auth? = true })`
  - query: skip `undefined`/`null`; arrays repeated as `key=a&key=b` unless the spec says otherwise;
    keys and values are encoded with `encodeURIComponent` (see Deviations).
  - JSON body -> `Content-Type: application/json`. POST/PUT/PATCH/DELETE always send
    `Content-Type: application/json`, with or without a body (like the reference
    `post`/`put`/`patch`/`del` helpers); GET never does.
  - Before the call: `await tokens.ensureAccessToken()` when `auth` is true (refresh if <= 30 s left).
  - 401 (and `auth`): `tokens.refresh({ force: true })` then retry exactly once.
  - 400 with `code === "APP_UPDATE_REQUIRED"`: parse `data` (string -> JSON.parse again), read
    `minimumRequiredVersion`; if present and different, update the instance app version, fire
    `onAppVersionChange`, retry exactly once.
  - Non-2xx -> `ZetaApiError { status, code, serverMessage, body (raw text), method, path }`.
  - 2xx -> `text ? JSON.parse(text) : {}` (the reference treats empty as `{}`), typed `T`.
- `HttpClient.multipart<T>(method, path, form: FormData, opts)` — same pipeline, no Content-Type.
- `HttpClient.stream(path, body | undefined, { signal })` — POST with `accept: text/event-stream`,
  `Content-Type: application/json`, same 401/version retry; returns `Response`.
- `parseSSE`: implements spec §6.2 exactly (line split on `\r?\n`, ignore comments/non-`data:`
  lines, skip `[DONE]`, JSON parse per `data:` line, flush remaining buffer). Parse failures are
  reported via `logger.warn` and skipped. Abort -> iteration ends silently.
- `ZetaStream<T>`: `AsyncIterable<T>` + `abort()`; consumes the body once.
- `TokenManager`:
  - refresh: `POST /v1/auth/tokens` body `{ deviceId, type: "refresh", refreshToken }`, no
    Authorization; single-flight; when not forced and the current token has > 10 min left, return it.
  - 401/403 from refresh -> clear access + refresh tokens in the store, throw `ZetaAuthError`.
  - missing `accessToken` in response -> `ZetaAuthError`.
  - rotation: store `refreshToken` when present; call `onTokens`.
  - No background timers (no `scheduleRefresh`); refresh is lazy via `ensureAccessToken`.
- Headers: exactly spec §2 (lowercase `accept`, `x-client-version`, `x-client-native-version`,
  `x-client-type: app`, `x-device-type: android`, `x-user-language`, `x-sticky: <deviceId>`,
  `sentry-trace`, `baggage`). Per-call overrides allowed (search autocomplete uses
  `x-client-type: web`, `x-device-type: pc_web`). Use the same Sentry public key constant as the
  reference `headers.ts`. Each client keeps one trace id (generated at construction, reset by
  `zeta.startSentryTransaction(name)`), with a fresh span id per request.

## Testing

- Every endpoint: at least one test asserting method, URL (path + query) and JSON/multipart body,
  using `test/helpers/mock-fetch.ts`.
- Core: refresh single-flight, 401 retry once, APP_UPDATE_REQUIRED retry once, error parsing,
  SSE parsing across chunk boundaries / CRLF / comments / `[DONE]` / trailing buffer, abort.
- No real network in tests.

## Deviations

- `AuthState.gender` comes from per-client state, not `localStorage`. `ZetaClientOptions.gender`
  seeds it, `account.getMe()` stores `profile.gender` (uppercased) after the call (the reference
  does this in `use-settings-session.ts`), and `zeta.setGender()` / `zeta.gender` mirror the
  reference accessors. `""` means unknown.
- Sentry trace ids are kept for the lifetime of one client instance (generated at construction)
  and a fresh span id is generated per request, matching the reference module globals. The SDK has
  no router, so `startSentryTransaction(name)` is the explicit way to start a new trace; the
  transaction name defaults to `"Splash"` like the reference.
- `discovery.getRanking` defaults `gender` to the explicit option, then the gender stored on the
  client, then `"MALE"` (the reference's `getGender() || "MALE"`).
- Every dynamic path segment is encoded with `encodeURIComponent` in every resource (via the
  `path` tagged template in `src/core/path.ts`). The reference interpolates ids without encoding
  in most helpers; normal ids produce identical URLs. The only observable difference is an id
  containing `/`, `?`, `#`, a space or similar.
- `rooms.startNewChat` returns the fetched plot (`StartNewChatResult.plot`) instead of writing the
  plot name/image to `sessionStorage` and preloading images, which the reference UI does. Pass
  `includePlot: false` to skip the parallel plot fetch. The plot fetch is awaited before the
  result resolves, and a missing room id after creation throws a `ZetaError`; the reference
  returns silently after showing a toast (`new-chat.ts:43-46`).
- Query strings are serialized with `encodeURIComponent` for every key and value, like the
  reference (`space -> %20`, `, -> %2C`, `: -> %3A`), not with `URLSearchParams` (`space -> +`).
  `null`/`undefined` are still skipped and arrays are still repeated as `key=a&key=b`.
- The validation helpers return every issue instead of the first one:
  `collectLimitIssues` / `publishIssues` return all `LimitIssue[]`, and
  `validatePlotChatProfileInput` returns all `ProfileInputIssue[]`. The reference helpers stop at
  the first problem.
- `formatMessageText("")` returns `[]`; the reference returns `null` for empty input.
- `quiz.autoParticipate`, `creator.plots.deleteAndVerify` and
  `creator.profileImages.waitForJob` default to a real `sleep` (500/2000 ms, 2/4 s backoff and
  5 s polling). The reference always waits for these server-side state changes; tests inject a
  fake `wait`/`sleep`. `sleep(ms, signal)` clears its timer and rejects with the signal reason when
  aborted.
- `creator.profileImages.waitForJob` matches the reference poll count: 120 job checks with a
  5000 ms sleep after each check, including the last one (plus the initial 1000 ms). A failing
  poll GET rejects with a `ZetaError` whose `cause` is the transport error; the reference marks
  the job failed and returns instead of throwing.
- A throwing/rejecting `onTokens` callback is logged with `logger.warn` and does not fail the
  refresh: the rotated tokens are already stored, and failing the request would leave the caller
  with a stale auth state.
- `ZetaStreamError` exposes `code` and `serverMessage` parsed from the response body for every
  non-2xx status (the message format stays `POST <path> -> <status>`, with the body only on 400).
- `creator.plots.updateSettings` always sends exactly `{ stylePreset, infoBoxSetting, cyoaSetting }`,
  like `buildSectionBody("settings")`. The server's PATCH merge semantics for these keys are
  unverified (api-spec §10 open question 16), so a partial `settings` object is completed from
  `options.current` or one extra `GET /v1/plots/{plotId}/creator`; `setStylePreset` may therefore
  issue that GET too (pass `current` to avoid it). The typed values (`StoryDifficulty`, `StoryMood`,
  `StorytellingStyle`, `CyoaType`, ...) with their Japanese labels live in
  `src/types/story-style.ts` and `src/helpers/story-style.ts`. The complete value sets come from
  the official Android app's GraphQL enum map in `index.android.decompiled.js`
  (`r4['Difficulty']`, `r4['ResponseLength']`, `r4['StorytellingStyle']`, `r4['CyoaType']`,
  `r4['PlotStatus']`, ...) and its ja/en/ko label table; they are closed unions, not
  `(string & {})`. `DraftStylePreset`, `DraftInfoBoxScene`, `DraftInfoBoxItem`,
  `DraftInfoBoxSetting` and `DraftCyoaSetting` are exact interfaces (no index signature).
  `updateSettings` / `setStylePreset` call `assertPlotStorySettings` before any request (including
  the supplementary GET): an unknown key or enum value throws `ZetaValidationError` (a
  `ZetaError` subclass exposing `issues: string[]`) and nothing is sent. `getSettings` returns
  server data unchanged and is only typed with the closed unions. `CreatorPlot.draft` is typed as
  `CreatorPlotDraft` (`Partial<PlotDraft>` plus the server's singular `exampleConversation` key);
  the draft is returned raw, not normalized.

