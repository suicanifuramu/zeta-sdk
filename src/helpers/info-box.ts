import type { ContentItem, InfoBoxContent } from "../types/index.js";

/**
 * Pure parsing helpers for message contents. The reference file also renders React
 * components; only the data logic is ported here.
 *
 * @see zeta/src/lib/info-box.tsx
 */

/**
 * Type guard narrowing a {@link ContentItem} to {@link InfoBoxContent}.
 *
 * An info box item is a wiki-style card summarizing a character. It lives inside a
 * message's `contents[]` next to normal bubbles and is drawn by the reference app
 * interleaved with them.
 *
 * @see zeta/src/lib/info-box.tsx:isInfoBoxContent
 */
export function isInfoBoxContent(item: ContentItem): item is InfoBoxContent {
  return item.type === "INFO_BOX" && Array.isArray(item.characters);
}

/**
 * Avatar policy of the reference renderer.
 *
 * - While streaming (`streamMode: true`) an avatar is shown whenever `speakerName`
 *   is set, even for RIGHT-positioned items, so the typing output stays
 *   continuous.
 * - Once settled (`streamMode: false`) RIGHT-positioned items (the user's own
 *   bubble) get no avatar.
 *
 * Info box items are not bubbles; check {@link isInfoBoxContent} first.
 *
 * @see zeta/src/lib/info-box.tsx:renderContentItem
 */
export function shouldShowSpeakerAvatar(
  item: Pick<ContentItem, "position" | "speakerName">,
  streamMode: boolean,
): boolean {
  if (!item.speakerName) return false;
  return streamMode ? true : item.position !== "RIGHT";
}

/**
 * Japanese labels for the info box scene types (values are the official app's
 * enums).
 *
 * @see zeta/src/lib/plot-draft.ts:SCENE_LABELS
 */
export const SCENE_LABELS: Readonly<Record<string, string>> = {
  DATE: "日付",
  TIME: "時間",
  LOCATION: "場所",
  WEATHER: "天気",
  SITUATION: "状況",
};

/**
 * Japanese labels for the info box character item types (values are the official
 * app's enums).
 *
 * @see zeta/src/lib/plot-draft.ts:CHARACTER_ITEM_LABELS
 */
export const CHARACTER_ITEM_LABELS: Readonly<Record<string, string>> = {
  MOOD: "気分",
  CONDITION: "状態",
  OUTFIT: "服装",
  POSE: "ポーズ",
  GOAL: "目標",
  RELATIONSHIP: "関係性",
  INNER_THOUGHT: "本音",
  INVENTORY: "所持品",
};
