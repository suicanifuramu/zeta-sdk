# zeta-sdk

Zeta Chat（`https://api.zeta-ai.io`）の非公式 TypeScript SDK。REST と SSE ストリーミング、
トークンの自動更新、画像アップロード、プロット検証用のヘルパーを含みます。

- ESM のみ、実行時依存ゼロ
- Node.js 18 以上、または `fetch` / `ReadableStream` / `TextDecoder` / `FormData` / `Blob` /
  `crypto.getRandomValues` が使えるモダンブラウザ
- 型は API 仕様から起こしたものを同梱（読み取りは実行時のスキーマ検証をせず、
  ストーリー演出の書き込みは送信前に検証します）

非公式実装です。利用条件とリスクは末尾の「注意」を読んでください。

## インストール

npm には公開していません（`private: true`）。ローカルパスか git から入れます。

```bash
# このリポジトリでビルドしてから、利用側でパス指定
pnpm install
pnpm build

# 利用側
pnpm add /absolute/path/to/zeta-sdk
# または
pnpm add file:../zeta-sdk
```

git から入れる場合（`prepare` がビルドを実行します）:

```bash
pnpm add git+https://<host>/<owner>/zeta-sdk.git
# SSH の例
pnpm add git+ssh://git@<host>/<owner>/zeta-sdk.git
```

`exports` は `dist/` を指すため、パス指定・コピーで入れる場合は先に `pnpm build` して
ください。プライベートリポジトリなので、git からの取得には読み取り権限が必要です。

## 認証情報（DEVICE_ID / REFRESH_TOKEN）の取得

1. ブラウザで `https://zeta-ai.io/` を開き、通常の方法でログインする。
2. `F12`（または `Ctrl+Shift+I`）で開発者ツールを開く。
3. `Application` タブ → `Cookies` → `https://zeta-ai.io/` を開く。
4. 一覧から `DEVICE_ID` と `REFRESH_TOKEN` の値をコピーする。

この 2 つを `ZetaClient` に渡します（refresh token は `FileTokenStore` の `seed` として
渡すのが推奨です。「トークンの保存」を参照）。Cookie 文字列や JSON をそのまま渡したい場合は
`ZetaClient.parseCredentials` を使えます。

コピーした refresh token はブラウザのセッションと同じものです。ブラウザ側がそのトークンで
更新すると SDK 側のトークンが無効になる可能性があるため（未検証）、コピーした後は
そのブラウザセッションを使わないでください。

```ts
import { ZetaClient } from "zeta-sdk";

// Cookie 文字列
const fromCookie = ZetaClient.parseCredentials(
  "REFRESH_TOKEN=<refresh-token>; DEVICE_ID=<device-id>",
);

// JSON（camelCase / snake_case の両方）
const fromJson = ZetaClient.parseCredentials(
  '{"refreshToken":"<refresh-token>","deviceId":"<device-id>"}',
);

// 単体トークン。ドット区切り 3 要素なら accessToken、それ以外は refreshToken 扱い
const fromToken = ZetaClient.parseCredentials("<refresh-token>");
```

`parseCredentials` は値を返すだけで、`deviceId` が空ならクライアント生成時に
`TypeError` になります。

## クイックスタート

```ts
import { ZetaClient } from "zeta-sdk";
import { FileTokenStore } from "zeta-sdk/node";

const client = new ZetaClient({
  deviceId: process.env.ZETA_DEVICE_ID!,
  // refresh token は使い捨て。ローテーション後の値をファイルに保存し続ける。
  // seed はファイルがまだ無い初回だけ使われる
  tokenStore: new FileTokenStore("./.zeta-tokens.json", {
    seed: { refreshToken: process.env.ZETA_REFRESH_TOKEN },
  }),
});

const me = await client.account.getMe();
console.log(me.name);

const { rooms } = await client.rooms.list({ limit: 30 });
console.log(rooms?.map((room) => room.id));

const plot = await client.plots.get("<plot-id>");
console.log(plot.name);
```

access token はリクエスト前に自動更新されます（残り 30 秒未満で更新、強制更新は
`client.auth.refresh({ force: true })`）。401 のときは一度だけ再取得して再試行します。
更新は refresh token を消費するので、保存先の設定は必須です（次節）。

### レスポンスの検証について

レスポンスは実行時に検証しません。参照実装は一部のレスポンスを zod で検証しますが、この
SDK はパースした JSON をそのまま宣言した型として返します（参照実装が `?? []` で
フォールバックする箇所は同じようにフォールバックします）。型と実際のレスポンスがずれる
可能性は利用側で考慮してください。

## トークンの保存（refresh token は使い捨て）

Zeta の refresh token は**使い捨て**です。`POST /v1/auth/tokens` を呼ぶたびに新しい
refresh token が返り、使った方はその場で無効になります。新しい値を保存せずにプロセスが
終わると、手元に残るのは無効なトークンだけになり、ブラウザから取り直すしかありません。

そのため SDK は、ローテーション後のトークンの保存先がない状態では更新しません
（fail-closed）。

| 状況 | 挙動 |
|---|---|
| `refreshToken` を渡したのに、永続ストアも `onTokens` もない | `new ZetaClient()` が `TypeError` |
| 永続でない `tokenStore`（`MemoryTokenStore` など）を `onTokens` なしで渡した | 同上 |
| `tokenStore` と `accessToken` / `refreshToken` を同時に渡した | 同上（初期値はストア側の `seed` で渡す） |
| 保存（`store.save` / `onTokens`）が失敗した | 新トークンはメモリに保持したまま `ZetaTokenPersistError`。保存できるまで認証付きリクエストはすべて止まる |
| 更新 API が 401/403 を返した | メモリ上のトークンだけ破棄して `ZetaAuthError`。保存先のトークンは**消さない**。同じトークンは二度と送らない |

### FileTokenStore（Node.js、推奨）

```ts
import { FileTokenStore } from "zeta-sdk/node";

const tokenStore = new FileTokenStore("./secrets/account-a.tokens.json", {
  // ファイルがまだ無いときだけ書き込まれる。既存ファイルがあれば無視（ファイル側が新しい）
  seed: { refreshToken: process.env.ZETA_REFRESH_TOKEN },
});

const client = new ZetaClient({ deviceId, tokenStore });
```

- 書き込みはアトミックです。同じディレクトリに一時ファイルを書いて fsync してから
  rename するので、途中で落ちても壊れたファイルが残りません。ファイルは mode 0600 で作られます。
- `<file>.lock` による排他ロックで、同じファイルを使う複数プロセスのうち更新するのは
  1 つだけになります。待っていた側はロック取得後にファイルを読み直し、更新済みの access
  token をそのまま使います。古い refresh token をもう一度使うことはありません。
- 死んだプロセスが残したロック（pid で判定）や、heartbeat が `staleLockMs`（既定 60 秒）
  途絶えたロックは自動で外れます。
- `seed` は排他的に作成するので、並行起動しても既存ファイルを上書きしません。
- ファイル内の未知のキー（`deviceId` など）は保存時にそのまま残ります。
- ファイルの中身は秘密情報です。リポジトリに入れないでください（`.gitignore` に
  `.zeta-tokens*` と `*.tokens.json` を入れてあります）。

再ログインするときは、ファイルを消して `seed` で作り直すか、
`await tokenStore.save({ accessToken: null, refreshToken: "<新しい値>" })` で上書きします。

### 調査用・読み取り専用のスクリプト（refreshPolicy: "never"）

本体と同じトークンファイルを読むだけで、refresh token を絶対に使わないクライアントを
作れます。access token が切れていれば、ファイルを読み直して本体が更新した値を借ります。
それも切れていれば `ZetaAuthError` になり、更新は行いません。

```ts
const probe = new ZetaClient({
  deviceId,
  tokenStore: new FileTokenStore("./secrets/account-a.tokens.json"),
  refreshPolicy: "never",
});
```

### onTokens

`onTokens` は更新が成功するたびに `{ accessToken, refreshToken }` を受け取ります。これも
保存先として扱われるので、throw / reject すると `ZetaTokenPersistError` になり、
リクエストが止まります。`MemoryTokenStore` と組み合わせる場合は `onTokens` が必須です。

```ts
const client = new ZetaClient({
  deviceId,
  refreshToken,
  onTokens: async (tokens) => {
    await saveSomewhereDurable(tokens); // 失敗したら throw する
  },
});
```

### 保存に失敗したとき

```ts
import { ZetaTokenPersistError } from "zeta-sdk";

try {
  await client.account.getMe();
} catch (error) {
  if (error instanceof ZetaTokenPersistError) {
    // error.tokens に新しいペアがある（列挙不可なのでログには出ない）
    // 保存先を直してから再試行する:
    await client.auth.flush();
    // または自分で保存した後に:
    // await saveSomewhere(error.tokens); client.auth.markPersisted();
  }
}
```

`ZetaTokenPersistError` は `ZetaAuthError` のサブクラスではありません。「再ログインが
必要」として扱う汎用のハンドラに飲み込まれないよう、別のクラスにしています。

### TokenStore を自作する

```ts
import type { StoredTokens, TokenStore } from "zeta-sdk";

const store: TokenStore = {
  persistent: true,                       // save() がプロセス終了後も残るなら true
  async load(): Promise<StoredTokens> {   // 最後に save() された値を返す（他プロセス分も含む）
    return readFromDb();
  },
  async save(tokens) {                    // 2 つまとめて保存。永続化が終わってから resolve
    await writeToDb(tokens);
  },
  async withLock(fn) {                    // 任意。複数プロセスで共有するなら実装する
    return runWithDistributedLock(fn);
  },
};
```

`load()` は起動時と、毎回の更新直前（ロック内）に呼ばれます。`load()` が常に初期値
（環境変数など）を返す実装にすると、無効なトークンで更新し続けることになるので注意して
ください。

## オプション

| オプション | 型 | 既定値 | 説明 |
|---|---|---|---|
| `deviceId` | `string` | 必須 | `x-sticky` と更新リクエストに使う端末 ID |
| `refreshToken` | `string` | - | 既定の `MemoryTokenStore` の初期値。`tokenStore` とは併用不可。`onTokens` などの保存先が必須 |
| `accessToken` | `string` | - | 既定の `MemoryTokenStore` の初期値。`tokenStore` とは併用不可 |
| `tokenStore` | `TokenStore` | `MemoryTokenStore` | トークンの保存先。Node.js では `FileTokenStore`（`zeta-sdk/node`）を推奨 |
| `onTokens` | `(tokens) => void \| Promise<void>` | - | 更新成功ごとに呼ばれる保存先。失敗すると `ZetaTokenPersistError` |
| `refreshPolicy` | `"auto" \| "never"` | `"auto"` | `"never"` は refresh token を使わない（調査・読み取り専用向け） |
| `unsafeEphemeralRefresh` | `boolean` | `false` | 保存先なしでの更新を許可する。使い捨ての認証情報専用 |
| `language` | `"JAPANESE" \| "ENGLISH" \| "KOREAN"` | `Intl` のロケールから判定 | `x-user-language` |
| `gender` | `string` | - | 大文字の `"MALE"` / `"FEMALE"`。ランキングの既定値に使う |
| `appVersion` | `string` | `DEFAULT_APP_VERSION` | `x-client-version`。`APP_UPDATE_REQUIRED` で自動更新 |
| `onAppVersionChange` | `(version: string) => void` | - | バージョン自動更新時の通知 |
| `baseUrl` | `string` | `https://api.zeta-ai.io` | API のベース URL |
| `fetch` | `typeof fetch` | `globalThis.fetch` | 差し替え用 |
| `sentryHeaders` | `boolean` | `true` | `sentry-trace` / `baggage` を送る |
| `headers` | `Record<string, string>` | - | 共通ヘッダに追加（Authorization より前） |
| `logger` | `{ debug?, warn? }` | - | SDK 内のログ出力先。`console` は直接使わない |

## 性別（ランキングの既定値）と Sentry トランザクション

`discovery.getRanking` の `gender` は、明示指定 → クライアントに保存された性別 → `"MALE"` の
順で決まります。`account.getMe()` はレスポンスの `gender` を大文字にして保存します。参照実装
の `setGender` と同じく、明示的に設定・消去できます。

```ts
await client.account.getMe(); // gender があれば保存される
console.log(client.gender);   // "MALE" / "FEMALE" / ""
client.setGender("female");   // "FEMALE" として保存
client.setGender("");         // 消去
client.auth.getState().gender; // 保存値（"" は不明）
```

Sentry の trace id はクライアント生成時に 1 つ作られ、以降のリクエストで共有されます
（span id はリクエストごとに新規）。参照実装の `startSentryTransaction` に相当する
`startSentryTransaction(name)` で trace を切り替えられます。`sentry-transaction` の既定値は
`"Splash"` です。

```ts
client.startSentryTransaction("Chat");
```

## リソース一覧

`client.<resource>.<method>()` の形で呼びます。全メソッドは `signal?: AbortSignal` を
受け取れます（一部の高レベルメソッドはオプション経由）。

| リソース | クラス | メソッド |
|---|---|---|
| `account` | `AccountResource` | `getMe`, `getCoinBalance`, `getAutoPaymentSettings`, `getCreatorStats`, `getSubscription`, `getPromotionEligibility`, `getProConversionStatus`, `getLatestNotificationTime`, `getAppPushSetting`, `getStoreProducts`, `getSessionOverview` |
| `discovery` | `DiscoveryResource` | `getHome`, `getSpecialCuration`, `getBanners`, `getPopups`, `getFeatureFlag`, `getGenreRanking`, `getRanking`, `getLikedPlots`, `getSimilarPlots` |
| `search` | `SearchResource` | `plots`, `count`, `suggestions`, `hashtags` |
| `plots` | `PlotsResource` | `get`, `getImages`, `getCharacterImages` |
| `rooms` | `RoomsResource` | `getActiveRoomId`, `create`, `list`, `get`, `delete`, `getModelSetting`, `getCyoaSetting`, `getIntroBeforeSelection`, `createIntro`, `getSelectedPersona`, `getSelectedUserPersona`, `startNewChat` |
| `messages` | `MessagesResource` | `list`, `stream`, `regenerateStream`, `send`, `regenerate`, `getCandidates`, `selectCandidate`, `edit`, `delete` |
| `recommendations` | `RecommendationsResource` | `get`, `refresh`, `quota` |
| `chatProfiles` | `ChatProfilesResource` | `user` / `room` を持つ |
| `chatProfiles.user` | `UserChatProfilesResource` | `list`, `create`, `checkAbuse`, `update`, `delete`, `select`, `setDefault`, `uploadImage` |
| `chatProfiles.room` | `RoomPlotChatProfilesResource` | `selectPlotChatProfile`, `getMine`, `updateMine`, `selectMine`, `uploadImage` |
| `quiz` | `QuizResource` | `get`, `join`, `claim`, `autoParticipate` |
| `creator` | `CreatorResource` | 以下のサブリソースを持つ |
| `creator.plots` | `CreatorPlotsResource` | `list`, `create`, `get`, `getStats`, `getSettings`, `updateSettings`, `setStylePreset`, `patch`, `put`, `setPrivate`, `setStatus`, `publish`, `delete`, `checkName`, `testKeywords`, `deleteAndVerify` |
| `creator.profileImages` | `CreatorProfileImagesResource` | `styles`, `registerJobs`, `getJob`, `history`, `saved`, `getResult`, `waitForJob` |
| `creator.images` | `CreatorImagesResource` | `addCharacterImage`, `uploadCharacterImage`, `replaceCharacterImage`, `deleteCharacterImage`, `cropCharacterImage`, `characterGallery`, `addCoverImage`, `uploadCoverImage`, `deleteCoverImage`, `coverGallery`, `setChatProfileImage`, `uploadChatProfileImage` |
| `creator.exampleChat` | `CreatorExampleChatResource` | `stream`, `generate` |
| `creator.lorebooks` | `CreatorLorebooksResource` | `recommendations`, `detail` |
| `creator.plugins` | `CreatorPluginsResource` | `catalog`, `plotPlugins`, `putPlugin`, `diceThemes`, `wallpaperPresets`, `commentWindow`, `setCommentWindow` |

トークン操作は `client.auth`（`TokenManager`）にあります: `getState`, `load`,
`ensureAccessToken`, `refresh`, `flush`, `markPersisted`, `getAccessToken`,
`getRefreshToken`, `clear`（非同期。保存先のトークンも消す明示的なログアウト）。
`getAccessToken` / `getState` はメモリ上の値を返すので、非同期ストアの場合は最初の
リクエストか `await client.auth.load()` の後に値が入ります。

## プロットのダッシュボード統計（インプレッション・トーク転換率）

`creator.plots.getStats` で、公式アプリのプロットダッシュボードと同じ指標を取得できます。
`duration` は `WEEK`（過去7日、既定）または `MONTH`（過去30日）です。

```ts
const stats = await client.creator.plots.getStats(plotId, { duration: "WEEK" });

stats.interactionCount;      // トーク数（全体）
stats.showUserCount?.value;  // インプレッション（表示ユーザー数）
stats.showToPress?.value;    // インプレッションに対するクリック率
stats.pressToPlay?.value;    // トーク転換率（詳細画面→トーク）
stats.playToSuccess?.value;  // 10分以上トークへの転換率
stats.interactionCountDaily; // [{ date, count }]
stats.byLanguage[0]?.stats;  // 言語別の同じ形
```

各指標は `{ value, average, level }` で、`level` は `EXCELLENT` / `ABOVE_AVERAGE` /
`AVERAGE` / `BELOW_AVERAGE` / `POOR` の5段階です。データがない指標は `null` です
（例: `stats.showUserCount === null`）。`showUserCount` は延べ表示回数ではなく
ユニークユーザー数で、日別の `showUserCountDaily` の合計とは一致しないことがあります。
サーバー側の更新は1日2回です。

## ストーリー演出（stylePreset）

`creator.plots` の `getSettings` / `updateSettings` / `setStylePreset` で、プロット編集画面の
「ストーリー演出」タブ（`stylePreset`）、インフォボックス（`infoBoxSetting`）、ユーザーターンの
選択肢（`cyoaSetting`）を読み書きできます。3 つとも未設定は `null` です
（`stylePreset: null` が「設定しない」）。

参照実装はこの 3 キーを常にまとめて PATCH します。サーバの PATCH マージ仕様が未検証なため、
`updateSettings` は不足しているキーを `options.current`、なければ
`GET /v1/plots/{plotId}/creator` 1 回で補ってから送ります（`current` を渡せば余分な GET は
発生しません）。

```ts
// 現在値を読む（3 キーとも null のことがある）
const settings = await client.creator.plots.getSettings(plotId);

// 一部だけ変更。渡さなかったキーは current から補われる
await client.creator.plots.updateSettings(
  plotId,
  { stylePreset: { difficulty: "HARD", moods: ["ROMANCE"] } },
  { current: settings },
);

// stylePreset だけ設定する。null は「設定しない」
await client.creator.plots.setStylePreset(
  plotId,
  { difficulty: "NIGHTMARE", moods: ["HORROR"] },
  { current: settings },
);
await client.creator.plots.setStylePreset(plotId, null, { current: settings });
```

値と日本語ラベルは定数として公開しています。UI のピッカーはこれをそのまま使えます。

```ts
import {
  CYOA_TYPE_OPTIONS,
  STORY_MOOD_OPTIONS,
  STORYTELLING_STYLE_OPTIONS,
  STYLE_PRESET_GROUPS,
  stylePresetLabel,
} from "zeta-sdk";

for (const group of STYLE_PRESET_GROUPS) {
  // group.key: "difficulty" | "pacing" | ... / group.label: "難易度" など
  console.log(group.label, group.options.map((option) => option.label));
}

console.log(stylePresetLabel("difficulty", "HARD")); // "難しい"
console.log(STORY_MOOD_OPTIONS.map((option) => option.label));
console.log(STORYTELLING_STYLE_OPTIONS.map((option) => option.label));
console.log(CYOA_TYPE_OPTIONS.map((option) => option.label));
```

値の一覧は公式 Android アプリの GraphQL enum（`index.android.decompiled.js` の
`Difficulty` / `Pacing` / `PointOfView` / `Tense` / `ResponseLength` /
`DevelopmentStyle` / `Mood` / `StorytellingStyle` / `SceneInfoBoxItemType` /
`InfoBoxDateFormat` / `CharacterInfoBoxItemType` / `CyoaType` / `PlotStatus` /
`CreatorPlotReviewState`）と、その ja ラベル表から確認した完全な集合です。
`storytellingStyle` は 8 種類（`JK_ROWLING` を含む）、`responseLength` は 4 種類
（`MEDIUM` を含む）あります。`DraftStylePreset`、`DraftInfoBoxSetting`、
`DraftCyoaSetting` は確定したキーだけを持つ exact な interface で、インデックス
シグネチャはありません。

`stylePreset` / `infoBoxSetting` / `cyoaSetting` のスカラーは `StoryDifficulty` などの
閉じたリテラル型です。`updateSettings` と `setStylePreset` は送信前（追加 GET より前）に
`validatePlotStorySettings` と同じ検証を行い、未知のキーや enum 値があれば
`ZetaValidationError`（`ZetaError` のサブクラス、`issues: string[]` 付き）を投げます。
リクエストは送られません。`getSettings` はサーバーの値をそのまま返し、実行時の検証は
しません（型は閉じた union です）。

```ts
import { validatePlotStorySettings } from "zeta-sdk";

validatePlotStorySettings({
  stylePreset: { difficulty: "EXPERT" },
});
// ['stylePreset.difficulty: unknown value "EXPERT" (expected EASY, NORMAL, HARD, NIGHTMARE)']
```

## ストリーミング

### `messages.stream` を `for await` で読む

`chunkMessage.contents` は差分ではなく累積スナップショットです。

```ts
const stream = await client.messages.stream(roomId, {
  text: "こんにちは",
});

for await (const event of stream) {
  const text = (event.chunkMessage?.contents ?? [])
    .map((content) => content.text ?? "")
    .join("");
  if (text) console.log(text);
}
```

### `messages.send` + `onEvent`

ストリームを最後まで消費し、最終メッセージと累積 contents を返します。

```ts
const result = await client.messages.send(
  roomId,
  { text: "続きをどうぞ" },
  {
    onEvent: (event) => {
      if (event.chunkMessage) console.log(event.chunkMessage.contents);
    },
  },
);

console.log(result.message?.id, result.contents, result.error);
```

### 中断

```ts
const controller = new AbortController();
setTimeout(() => controller.abort(), 30_000);

try {
  const stream = await client.messages.stream(
    roomId,
    { text: "..." },
    { signal: controller.signal },
  );
  for await (const event of stream) {
    // ...
  }
} catch (error) {
  if (!controller.signal.aborted) throw error;
}
```

中断時、`ZetaStream` のイテレーションは静かに終了し、`messages.send` / `regenerate` は
そこまでに得た部分結果を返します。

### 再生成

```ts
const result = await client.messages.regenerate(roomId, messageId, {
  onEvent: (event) => console.log(event.event),
  // selectNewest: false にすると候補の取得・選択を行わない
});

console.log(result.candidate, result.contents);
```

### プロットの例会話を生成

```ts
const { parts, preview } = await client.creator.exampleChat.generate(
  plotId,
  {
    messages: [
      {
        senderType: "USER",
        contents: [
          { type: "TEXT", position: "RIGHT", text: "こんにちは" },
        ],
        messageTime: new Date().toISOString(),
      },
    ],
  },
  { onEvent: (event) => console.log(event.event) },
);

console.log(parts, preview);
```

生のイベントが必要な場合は `creator.exampleChat.stream(plotId, body, { signal })` を使います。

## マルチパートアップロード

画像系メソッドは `FormData` を内部で構築します。受け付けるファイル指定は次の形です。

```ts
// FileInput
{ data: Blob | ArrayBuffer | ArrayBufferView, fileName: string, type?: string }

// PreparedImage（クリエイター画像用。幅・高さ・アスペクト比が必要）
{ blob: Blob, fileName: string, width: number, height: number, aspectRatio: number }
```

```ts
import { readFile } from "node:fs/promises";

const data = await readFile("./avatar.jpg");

const upload = await client.chatProfiles.user.uploadImage(
  { data, fileName: "avatar.jpg", type: "image/jpeg" },
  {
    cropCoordinates: { minX: 0, minY: 0, maxX: 512, maxY: 512 },
  },
);

console.log(upload.imageUrl);
```

`toFormData` / `appendFile` は公開ヘルパーです。任意のフィールド（配列は繰り返し、
`undefined`/`null` はスキップ）から `FormData` を組み立てられます。`Content-Type` は
ブラウザ / Node が boundary 付きで設定するため、SDK は付けません。

## エラー処理

```ts
import { ZetaApiError, ZetaAuthError, ZetaStreamError } from "zeta-sdk";

try {
  await client.plots.get("<plot-id>");
} catch (error) {
  if (error instanceof ZetaApiError) {
    console.error(error.status, error.code, error.serverMessage);
    console.error(error.method, error.path, error.body);
  } else if (error instanceof ZetaAuthError) {
    console.error("auth failed", error.status, error.cause);
  } else if (error instanceof ZetaStreamError) {
    console.error(error.status, error.code, error.serverMessage, error.path);
  }
}
```

| クラス | フィールド | 発生条件 |
|---|---|---|
| `ZetaApiError` | `status`, `code`, `serverMessage`, `body`, `method`, `path` | JSON / multipart の非 2xx |
| `ZetaAuthError` | `status?`, `cause?` | 更新失敗、refresh token なし、保存先なしでの更新拒否、`refreshPolicy: "never"` で期限切れ、ストアの読み込み・ロック失敗 |
| `ZetaTokenPersistError` | `tokens`（列挙不可）, `failed`, `storeError?`, `callbackError?` | 更新は成功したがローテーション後のトークンを保存できなかった |
| `ZetaStreamError` | `status?`, `code`, `serverMessage`, `body?`, `path?` | SSE 開始前の非 2xx |
| `ZetaValidationError` | `issues: readonly string[]` | 書き込み前のクライアント側検証（ストーリー演出） |

`code` と `serverMessage` はレスポンス JSON のトップレベル `code` / `message` から取ります
（文字列でない場合は `null`）。ストリームのメッセージ形式は
`POST <path> -> <status>`、400 のときだけ `POST <path> -> 400: <body 先頭 160 文字>` です。

### APP_UPDATE_REQUIRED

400 の本文が `{"code":"APP_UPDATE_REQUIRED","data":{"minimumRequiredVersion":"..."}}`
（`data` が JSON 文字列の場合も可）なら、SDK は `x-client-version` /
`x-client-native-version` をその値に更新し、同じリクエストを一度だけ再試行します。
`onAppVersionChange` を渡すと更新を検知できます。`client.appVersion` で現在値を参照できます。

## ヘルパー

すべて純粋関数・定数で、ネットワークアクセスはありません。

| 分類 | 主なエクスポート |
|---|---|
| 画像 URL | `optimizeImageUrl`, `ZETA_IMAGE_HOST`, `DEFAULT_IMAGE_QUALITY`, `RANKING_IMAGE_WIDTH` |
| メッセージ整形 | `formatMessageText`（空文字は `[]`）, `MessageTextToken` |
| CYOA | `getActiveCyoaChoices`, `getCyoaSignature` |
| インフォボックス | `isInfoBoxContent`, `shouldShowSpeakerAvatar`, `SCENE_LABELS`, `CHARACTER_ITEM_LABELS` |
| ストーリー演出 | `STYLE_PRESET_GROUPS`, `STORY_DIFFICULTY_OPTIONS` ほか `STORY_*_OPTIONS`, `STORY_MOOD_OPTIONS`, `STORYTELLING_STYLE_OPTIONS`, `CYOA_TYPE_OPTIONS`, `INFO_BOX_SCENE_OPTIONS`, `INFO_BOX_CHARACTER_ITEM_OPTIONS`, `INFO_BOX_DATE_FORMAT_OPTIONS`, `stylePresetLabel`, `storyMoodLabel`, `storytellingStyleLabel`, `infoBoxSceneLabel`, `infoBoxCharacterItemLabel`, `infoBoxDateFormatLabel`, `cyoaTypeLabel`, `storySettingsFromDraft`, `compactStylePreset`, `validatePlotStorySettings`, `assertPlotStorySettings` |
| プロット制限 | `getPlotLimits`, `plotLanguageOf`, `collectLimitIssues`, `publishIssues`, `publishKeywordTargets`, `validatePlotChatProfileInput`, `meetsImageMinEdge`, `countChars`, `exampleTotalChars`, `introTotalChars`, `PER_LANGUAGE_LIMITS`, `FIXED_LIMITS`, `LIMIT_TEXT`, `PROFILE_LIMITS`, `NAME_CHARS_RE`, `PROFILE_NAME_CHARS_RE` |
| プラグイン | `validatePluginValue`, `pluginDefaultValue`, `withPluginEntry`, `validateBgmValue`, `validateBgmTracks`, `hudSlotsUsed`, `hasPhoneWallpaper`, `HUD_*`, `BGM_*`, `DEDICATED_PLUGIN_IDS`, `NO_CONFIG_PLUGIN_IDS`, `NO_EDITOR_PLUGIN_IDS`, `RELATIONSHIP_VALUES` |
| エクスポート | `buildRoomExport`, `toExportMessage`, `classifyMessage`, `formatRoomExportJson`, `ROOM_EXPORT_VERSION` |
| その他 | `getNextCursor`（rooms の次ページカーソル）, `sleep(ms, signal?)` |

検証系ヘルパーは最初の 1 件ではなく、見つかった問題をすべて配列で返します。

## 開発

| コマンド | 内容 |
|---|---|
| `pnpm install` | 依存関係のインストール |
| `pnpm typecheck` | `src` / `test` の型チェック |
| `pnpm test` | Vitest（ネットワークなし） |
| `pnpm build` | `dist/` に ESM + `.d.ts` を出力 |
| `pnpm typecheck:examples` | `examples/` の型チェック（`pnpm build` 後） |

`examples/` は Node.js 24 の型ストリッピングで直接実行できます。認証情報は環境変数から
読み、`.env.example` を雛形にしてください（`.env` は git 管理外）。ローテーション後の
トークンは `ZETA_TOKEN_FILE`（既定 `.zeta-tokens.json`、git 管理外）に保存され、
`ZETA_REFRESH_TOKEN` はそのファイルが無い初回だけ使われます。

```bash
pnpm build

# 読み取りのみ: ユーザー情報、ルーム一覧、ランキング
ZETA_DEVICE_ID=... ZETA_REFRESH_TOKEN=... node examples/basic.ts

# チャットストリーム（Ctrl+C で中断）
ZETA_DEVICE_ID=... ZETA_REFRESH_TOKEN=... \
  node examples/chat-stream.ts <roomId> "こんにちは"
```

PowerShell の場合は `$env:ZETA_DEVICE_ID="..."` のように設定してください。認証情報が
ない場合、サンプルはメッセージを出して非ゼロで終了します。2 回目以降は
`ZETA_REFRESH_TOKEN` が不要です（設定したままでも、ファイルがあれば無視されます）。

## 注意

- この SDK は Zeta の公式 SDK ではありません。Web クライアント / Android アプリが使う
  内部 API を、Android アプリに合わせたヘッダ（`x-client-type: app` など）で呼び出します。
- 規約外の利用になる可能性があり、アカウントが BAN される可能性があります。自己責任で
  使ってください。レート制限や仕様変更は予告なく起こります。
- `DEVICE_ID` / `REFRESH_TOKEN` / access token は認証情報です。ソース、ログ、Issue、
  コミットに含めないでください。例では必ずプレースホルダを使ってください。
- refresh token は使い捨てです。SDK を通さずに `POST /v1/auth/tokens` を叩いたり、
  同じトークンを別の保存先にコピーして別々に使ったりすると、どちらかが無効になります。
  同じアカウントを使うスクリプトは、同じ `FileTokenStore` のファイルを共有してください。
- 更新リクエストの送信後、レスポンスが届く前に通信が切れたりプロセスが落ちたりすると、
  サーバ側だけでローテーションが済んで新しいトークンを受け取れないことがあります。
  これはクライアント側では回復できません（SDK は更新リクエストを中断しません）。
- この実装は非公式であり、API の挙動・型は予告なく変わります。
