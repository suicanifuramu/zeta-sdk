import { countChars } from "./text.js";
import type { PlotLimits } from "./plot-limits.js";

/**
 * Client-side mirror of the plugin value rules (APK constants, ds-max PHASE3 §1.3).
 * The server validates again at publish time (`PLUGIN_VALUE_INVALID`). The draft
 * autosave PATCH does not validate, so these checks run on input.
 *
 * Everything here is pure: no I/O, no React, no DOM ids. Messages are the Japanese
 * strings the reference app shows, kept verbatim.
 */

/**
 * Plugins with a dedicated endpoint: `PUT /v1/plots/:id/plugins {pluginId, value}`.
 *
 * @see zeta/src/lib/plugin-rules.ts:DEDICATED_PLUGIN_IDS
 */
export const DEDICATED_PLUGIN_IDS: readonly string[] = ["bgm", "event-cut"];

/**
 * Plugins whose value is always `{}` (toggle only).
 *
 * @see zeta/src/lib/plugin-rules.ts:NO_CONFIG_PLUGIN_IDS
 */
export const NO_CONFIG_PLUGIN_IDS: readonly string[] = [
  "character-diary",
  "ending",
  "zetagram",
  "cartoonify",
  "dream",
];

/**
 * Plugins with no editor in this build (ds-max): toggle only, value preserved.
 *
 * @see zeta/src/lib/plugin-rules.ts:NO_EDITOR_PLUGIN_IDS
 */
export const NO_EDITOR_PLUGIN_IDS: readonly string[] = [
  "ghost-chat",
  "dating-show",
];

/**
 * HUD slots each plugin uses (top of screen, capacity 4; ds-max PHASE3 §1.2).
 *
 * @see zeta/src/lib/plugin-rules.ts:HUD_SLOTS
 */
export const HUD_SLOTS: Readonly<Record<string, number>> = {
  clock: 1,
  quest: 2,
  "idol-survival": 4,
  "dating-show": 1,
};

/**
 * Maximum number of HUD slots that can be on at the same time.
 *
 * @see zeta/src/lib/plugin-rules.ts:HUD_CAPACITY
 */
export const HUD_CAPACITY = 4;

/**
 * Shown when the enabled plugins need more than {@link HUD_CAPACITY} slots.
 *
 * @see zeta/src/lib/plugin-rules.ts:HUD_FULL_MESSAGE
 */
export const HUD_FULL_MESSAGE =
  "画面上部の枠は最大4つです。ほかのプラグインをオフにするとオンにできます。";

/**
 * BGM limits (ds-max PHASE3 §1.3: maxTrackCount 12, usageInstruction 120 chars).
 *
 * @see zeta/src/lib/plugin-rules.ts:BGM_MAX_TRACKS
 */
export const BGM_MAX_TRACKS = 12;

/**
 * Maximum length of a BGM `usageInstruction`, in code points.
 *
 * @see zeta/src/lib/plugin-rules.ts:BGM_USAGE_MAX
 */
export const BGM_USAGE_MAX = 120;

/**
 * Characters rejected in rank / rank-title names (double quote and angle brackets).
 *
 * @see zeta/src/lib/plugin-rules.ts:FORBIDDEN_NAME_CHARS
 */
export const FORBIDDEN_NAME_CHARS = /["<>]/;

/**
 * Message for {@link FORBIDDEN_NAME_CHARS}.
 *
 * @see zeta/src/lib/plugin-rules.ts:FORBIDDEN_NAME_MESSAGE
 */
export const FORBIDDEN_NAME_MESSAGE =
  'ダブルクォーテーションと不等号(", <, >)は使用できません';

/**
 * Values accepted for `relationship-chart` rows.
 *
 * @see zeta/src/lib/plugin-rules.ts:RELATIONSHIP_VALUES
 */
export const RELATIONSHIP_VALUES = ["LOVERS", "UNREQUITED_LOVE"] as const;

/**
 * One plugin entry of a plot draft.
 *
 * @see zeta/src/lib/plugin-rules.ts:PluginEntry
 */
export interface PluginEntry {
  pluginId: string;
  value: unknown;
}

/**
 * Everything {@link validatePluginValue} needs to know about the rest of the draft.
 *
 * @see zeta/src/lib/plugin-rules.ts:PluginRuleContext
 */
export interface PluginRuleContext {
  limits: PlotLimits;
  /** Characters of the draft; `id` and `name` are what the rules look up. */
  characters: { id?: string; name?: string | null }[];
  /** Ids of the draft's chat profiles, used by `phone-peek` and `rank-chart`. */
  chatProfileIds: string[];
}

const EMOJI_LEAD = /^\p{Extended_Pictographic}\uFE0F?/u;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** True for a non-null, non-array object. */
function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** True for an integer `number`. */
function isInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

/** True for `YYYY-MM-DD` strings that name a real calendar day. */
function isRealDate(text: string): boolean {
  if (!DATE_RE.test(text)) return false;
  const [y, m, d] = text.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

/**
 * Default value used when a plugin is switched on. `undefined` for dedicated
 * plugins (`bgm`, `event-cut`), whose value is only ever written through their own
 * endpoint.
 *
 * @see zeta/src/lib/plugin-rules.ts:pluginDefaultValue
 */
export function pluginDefaultValue(pluginId: string): unknown | undefined {
  if (DEDICATED_PLUGIN_IDS.includes(pluginId)) return undefined;
  switch (pluginId) {
    case "dice":
      return { frequency: "DECISIVE", themeId: "default" };
    case "message":
      return { initialContactCharacterIds: [] };
    case "rank-chart":
      return {
        title: "",
        ranks: [
          { name: "", description: "", members: [] },
          { name: "", description: "", members: [] },
        ],
      };
    case "live-chat":
      return { entries: [] };
    case "clock":
      return {
        showYear: true,
        showMonthDay: true,
        showWeekday: true,
        showTime: true,
        initialDate: "2026-01-01",
        initialTime: "09:00",
      };
    case "quest":
      return { initialQuests: [] };
    case "anonymous-board":
      return { boardName: "" };
    case "phone-peek":
      return { targetCharacterIds: [], wallpaperByCharacterId: {} };
    case "sudden_event":
      return { triggerSituations: [] };
    case "relationship-chart":
      return { relationships: [] };
    default:
      return {};
  }
}

/**
 * Validates one plugin value.
 *
 * Returns the Japanese error message the reference app shows, or `null` when the
 * value is valid. Unknown plugin ids, and plugins without a config editor, are
 * never rejected (the server value is preserved as-is).
 *
 * @see zeta/src/lib/plugin-rules.ts:validatePluginValue
 */
export function validatePluginValue(
  pluginId: string,
  value: unknown,
  ctx: PluginRuleContext,
): string | null {
  const limits = ctx.limits;
  const characterNames = new Set(
    ctx.characters.map((c) => c.name?.trim()).filter(Boolean) as string[],
  );
  const characterIds = new Set(
    ctx.characters.map((c) => c.id).filter(Boolean) as string[],
  );
  const profileCount = ctx.chatProfileIds.length;

  switch (pluginId) {
    case "dice": {
      if (!isObject(value)) return "設定が正しくありません";
      if (value.frequency !== "ALWAYS" && value.frequency !== "DECISIVE") {
        return "頻度を選択してください";
      }
      return null;
    }
    case "message": {
      if (!isObject(value) || !Array.isArray(value.initialContactCharacterIds)) {
        return "設定が正しくありません";
      }
      const ids = value.initialContactCharacterIds as unknown[];
      if (ids.length < 1) return "基本の連絡先を1人以上指定してください";
      if (ids.some((id) => typeof id !== "string" || !characterIds.has(id))) {
        return "存在しないキャラクターが含まれています";
      }
      return null;
    }
    case "rank-chart": {
      if (!isObject(value) || !Array.isArray(value.ranks)) {
        return "設定が正しくありません";
      }
      const title = typeof value.title === "string" ? value.title : "";
      if (!title.trim()) return "リスト名を入力してください";
      if (countChars(title) > limits.rankTitle) {
        return `リスト名は${limits.rankTitle}文字以内で入力してください`;
      }
      if (FORBIDDEN_NAME_CHARS.test(title)) return FORBIDDEN_NAME_MESSAGE;
      const ranks = value.ranks as unknown[];
      if (ranks.length < limits.rankMinCount || ranks.length > limits.rankCount) {
        return `ティアは${limits.rankMinCount}〜${limits.rankCount}個まで作成できます`;
      }
      const names = new Set<string>();
      for (const raw of ranks) {
        if (!isObject(raw)) return "ティアの設定が正しくありません";
        const name = typeof raw.name === "string" ? raw.name.trim() : "";
        if (!name) return "ティア名を入力してください";
        if (countChars(name) > limits.rankName) {
          return `ティア名は${limits.rankName}文字まで入力可能です`;
        }
        if (FORBIDDEN_NAME_CHARS.test(name)) return FORBIDDEN_NAME_MESSAGE;
        if (names.has(name)) return "同じ名前のティアがあります";
        names.add(name);
        const description =
          typeof raw.description === "string" ? raw.description : "";
        if (countChars(description) > limits.rankDescription) {
          return `ティアの説明は${limits.rankDescription}文字以内で入力してください`;
        }
        const members = Array.isArray(raw.members)
          ? (raw.members as unknown[])
          : [];
        const profiles = members.filter(
          (m) => isObject(m) && m.type === "PLOT_PROFILE",
        );
        if (profiles.length > limits.rankMembers) {
          return `1つのティアに入れるトークプロフィールは${limits.rankMembers}つまでです`;
        }
        for (const member of members) {
          if (!isObject(member)) return "ティアの設定が正しくありません";
          if (
            member.type === "CHARACTER" &&
            !characterNames.has(String(member.name ?? ""))
          ) {
            return "存在しないキャラクターが含まれています";
          }
          if (
            member.type === "PLOT_PROFILE" &&
            (!isInt(member.seq) || member.seq < 0 || member.seq >= profileCount)
          ) {
            return "存在しないトークプロフィールが含まれています";
          }
        }
      }
      return null;
    }
    case "live-chat": {
      if (!isObject(value) || !Array.isArray(value.entries)) {
        return "設定が正しくありません";
      }
      const entries = value.entries as unknown[];
      if (entries.length > limits.liveChatEntries) {
        return `チャットは最大${limits.liveChatEntries}件までです`;
      }
      for (const raw of entries) {
        if (!isObject(raw)) return "チャットの設定が正しくありません";
        const name = typeof raw.name === "string" ? raw.name.trim() : "";
        const text = typeof raw.text === "string" ? raw.text.trim() : "";
        if (!name) return "ニックネームを入力してください";
        if (countChars(name) > limits.liveChatName) {
          return `ニックネームは${limits.liveChatName}文字以内で入力してください`;
        }
        if (!text) return "チャットの内容を入力してください";
        if (countChars(text) > limits.liveChatText) {
          return `チャットの内容は${limits.liveChatText}文字以内で入力してください`;
        }
        if (
          raw.amount !== undefined &&
          (!isInt(raw.amount) || raw.amount < 0 || raw.amount > 9999999)
        ) {
          return "ドネーション額は0以上の整数で入力してください";
        }
      }
      if (
        value.viewers !== undefined &&
        (!isInt(value.viewers) || value.viewers < 0)
      ) {
        return "視聴者数は0以上の整数で入力してください";
      }
      return null;
    }
    case "clock": {
      if (!isObject(value)) return "設定が正しくありません";
      const flags = [
        value.showYear,
        value.showMonthDay,
        value.showWeekday,
        value.showTime,
      ];
      if (!flags.some((flag) => flag === true)) {
        return "表示する項目を1つ以上選んでください";
      }
      if (
        typeof value.initialDate !== "string" ||
        !isRealDate(value.initialDate)
      ) {
        return "初期日付を2026-01-01の形式で入力してください";
      }
      if (
        typeof value.initialTime !== "string" ||
        !TIME_RE.test(value.initialTime)
      ) {
        return "初期時刻を24時間制の09:00の形式で入力してください";
      }
      return null;
    }
    case "quest": {
      if (!isObject(value) || !Array.isArray(value.initialQuests)) {
        return "設定が正しくありません";
      }
      const quests = value.initialQuests as unknown[];
      if (quests.length > limits.questCount) {
        return `初期クエストは最大${limits.questCount}件までです`;
      }
      const titles = new Set<string>();
      for (const raw of quests) {
        if (!isObject(raw)) return "クエストの設定が正しくありません";
        const title = typeof raw.title === "string" ? raw.title.trim() : "";
        if (!title) return "クエストのタイトルを入力してください";
        if (countChars(title) > limits.questTitle) {
          return `クエストのタイトルは${limits.questTitle}文字まで入力可能です`;
        }
        if (!EMOJI_LEAD.test(title)) {
          return "目標の先頭にふさわしい絵文字を1つ付けてください";
        }
        const body = title.replace(EMOJI_LEAD, "").trim();
        if (!body) return "クエストの本文を入力してください";
        if (titles.has(title)) return "同じ内容のクエストがあります";
        titles.add(title);
      }
      return null;
    }
    case "anonymous-board": {
      if (!isObject(value)) return "設定が正しくありません";
      const name = typeof value.boardName === "string" ? value.boardName.trim() : "";
      if (!name) return "掲示板の名前を入力してください";
      if (countChars(name) > limits.anonymousBoardName) {
        return `掲示板の名前は${limits.anonymousBoardName}文字以内で入力してください`;
      }
      return null;
    }
    case "phone-peek": {
      if (!isObject(value) || !Array.isArray(value.targetCharacterIds)) {
        return "設定が正しくありません";
      }
      const targets = value.targetCharacterIds as unknown[];
      if (targets.length > limits.phoneTargets) {
        return `対象は最大${limits.phoneTargets}人までです`;
      }
      const known = new Set([...characterIds, ...ctx.chatProfileIds]);
      if (targets.some((id) => typeof id !== "string" || !known.has(id))) {
        return "存在しないキャラクターが含まれています";
      }
      // Every target needs a wallpaper: the server rejects PATCH/PUT otherwise (LIVE B2).
      const wallpapers: Record<string, unknown> = isObject(
        value.wallpaperByCharacterId,
      )
        ? value.wallpaperByCharacterId
        : {};
      if (targets.some((id) => !hasPhoneWallpaper(wallpapers[id as string]))) {
        return "壁紙を設定してください";
      }
      return null;
    }
    case "sudden_event": {
      if (!isObject(value) || !Array.isArray(value.triggerSituations)) {
        return "設定が正しくありません";
      }
      const list = value.triggerSituations as unknown[];
      if (list.length > limits.suddenEventCount) {
        return `イベントが始まる状況は最大${limits.suddenEventCount}つまで入力可能です。`;
      }
      for (const raw of list) {
        const text = typeof raw === "string" ? raw.trim() : "";
        if (!text) return "イベントが始まる状況を入力してください。";
        if (countChars(text) > limits.suddenEventChars) {
          return `状況は${limits.suddenEventChars}文字以内で入力してください`;
        }
      }
      return null;
    }
    case "relationship-chart": {
      if (!isObject(value) || !Array.isArray(value.relationships)) {
        return "設定が正しくありません";
      }
      const rows = value.relationships as unknown[];
      if (rows.length > limits.relationships) {
        return `ラブラインは最大${limits.relationships}個までです`;
      }
      const participants = new Set<string>();
      for (const raw of rows) {
        if (!isObject(raw)) return "ラブラインの設定が正しくありません";
        const from = typeof raw.from === "string" ? raw.from.trim() : "";
        const to = typeof raw.to === "string" ? raw.to.trim() : "";
        if (!from || !to) return "ラブラインの相手を選んでください";
        if (from === to) return "同じ相手どうしは設定できません";
        if (
          countChars(from) > limits.relationshipNameMax ||
          countChars(to) > limits.relationshipNameMax
        ) {
          return `名前は${limits.relationshipNameMax}文字以内で入力してください`;
        }
        if (typeof raw.relationship !== "string" || !raw.relationship) {
          return "関係を選んでください";
        }
        if (
          raw.relationship === "UNREQUITED_LOVE" &&
          raw.bidirectional === true
        ) {
          return "片思いは一方向のみ設定できます";
        }
        if (from !== "user") participants.add(from);
        if (to !== "user") participants.add(to);
      }
      if (participants.size > limits.relationshipParticipants) {
        return `参加者は最大${limits.relationshipParticipants}人までです`;
      }
      return null;
    }
    default:
      // Unknown and no-config plugins: keep whatever the server holds.
      return null;
  }
}

/**
 * Checks a BGM value. `enabled: false` (or a value without `enabled`) is always
 * valid. With `enabled: true` the server requires 1..12 tracks (LIVE B1: 0 tracks
 * → 400 "enabled BGM requires 1..12 tracks").
 *
 * `requireIntro` is for publishing only: an intro track (`isStarting: true`) is
 * required then.
 *
 * @see zeta/src/lib/plugin-rules.ts:validateBgmValue
 */
export function validateBgmValue(
  value: unknown,
  requireIntro: boolean,
): string | null {
  if (!isObject(value) || value.enabled !== true) return null;
  return validateBgmTracks(value.tracks, requireIntro);
}

/**
 * Checks the track list of a BGM value that is about to be saved (or was saved).
 *
 * @see zeta/src/lib/plugin-rules.ts:validateBgmTracks
 */
export function validateBgmTracks(
  tracks: unknown,
  requireIntro: boolean,
): string | null {
  if (!Array.isArray(tracks)) return "設定が正しくありません";
  if (tracks.length < 1) return "曲を1曲以上選んでください";
  if (tracks.length > BGM_MAX_TRACKS) {
    return `BGMは最大${BGM_MAX_TRACKS}曲までです`;
  }
  for (const raw of tracks) {
    if (
      !isObject(raw) ||
      typeof raw.assetId !== "string" ||
      raw.assetId.length === 0
    ) {
      return "曲の設定が正しくありません";
    }
    const usage =
      typeof raw.usageInstruction === "string" ? raw.usageInstruction : "";
    if (countChars(usage) > BGM_USAGE_MAX) {
      return `再生指示は${BGM_USAGE_MAX}文字以内で入力してください`;
    }
  }
  if (
    requireIntro &&
    !tracks.some((track) => isObject(track) && track.isStarting === true)
  ) {
    return "イントロBGMを指定してください。";
  }
  return null;
}

/**
 * A phone-peek wallpaper entry is usable when it names a preset or an uploaded
 * asset.
 *
 * @see zeta/src/lib/plugin-rules.ts:hasPhoneWallpaper
 */
export function hasPhoneWallpaper(raw: unknown): boolean {
  if (!isObject(raw)) return false;
  if (raw.type === "PRESET") {
    return typeof raw.presetId === "string" && raw.presetId.length > 0;
  }
  if (raw.type === "UPLOAD") {
    return typeof raw.assetId === "string" && raw.assetId.length > 0;
  }
  return false;
}

/**
 * HUD slot usage of the given plugin entries (sum of {@link HUD_SLOTS}; plugins
 * without a HUD slot count as 0).
 *
 * @see zeta/src/lib/plugin-rules.ts:hudSlotsUsed
 */
export function hudSlotsUsed(entries: readonly PluginEntry[]): number {
  return entries.reduce(
    (sum, entry) => sum + (HUD_SLOTS[entry.pluginId] ?? 0),
    0,
  );
}

/**
 * Adds or replaces (`value` given) or removes (`value` undefined) one plugin entry.
 * The returned array is new; the input is not changed.
 *
 * @see zeta/src/lib/plot-draft.ts:withPluginEntry
 */
export function withPluginEntry(
  list: readonly PluginEntry[],
  pluginId: string,
  value: unknown | undefined,
): PluginEntry[] {
  const rest = list.filter((entry) => entry.pluginId !== pluginId);
  return value === undefined ? rest : [...rest, { pluginId, value }];
}
