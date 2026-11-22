import type { ContentItem } from "../types/index.js";

/**
 * Pure formatting for room exports.
 *
 * The reference file also fetches every message batch, fetches the plot and the
 * user profile, then triggers a browser download. Those parts are I/O and DOM, so
 * only the classification/serialization logic is ported here.
 *
 * @see zeta/src/lib/message-export.ts
 */

/**
 * Who sent a message, as far as the export is concerned.
 *
 * @see zeta/src/lib/message-export.ts:ExportRole
 */
export type ExportRole = "user" | "bot";

/**
 * Export format version written to the JSON file.
 *
 * @see zeta/src/lib/message-export.ts:ExportRoomJson
 */
export const ROOM_EXPORT_VERSION = 1;

/**
 * The parts of a message the export reads. `RuntimeMessage` satisfies this shape.
 *
 * @see zeta/src/lib/message-export.ts:toExportMessage
 */
export interface ExportableMessage {
  id: string;
  createdAt?: string;
  sender?: { type?: string } | null;
  text?: string;
  contents?: ContentItem[];
}

/**
 * One message in the exported JSON.
 *
 * @see zeta/src/lib/message-export.ts:ExportMessage
 */
export interface ExportMessage {
  id: string;
  createdAt?: string;
  senderType?: string;
  role: ExportRole;
  speakerName?: string;
  speakerPosition?: string;
  text: string;
  contents: ContentItem[];
}

/**
 * Shape of the exported room JSON (same fields as the reference).
 *
 * @see zeta/src/lib/message-export.ts:ExportRoomJson
 */
export interface ExportRoomJson {
  version: typeof ROOM_EXPORT_VERSION;
  exportedAt: string;
  roomId: string;
  roomTitle?: string;
  totalMessages: number;
  /** `GET /v1/plots/{plotId}` response, stored as-is. */
  plot: unknown;
  /** The selected user profile, with the endpoint it came from. */
  userProfile: { source: string; data: unknown } | null;
  messages: {
    all: ExportMessage[];
    user: ExportMessage[];
    bot: ExportMessage[];
  };
}

/**
 * Everything {@link buildRoomExport} needs; the caller does the API calls.
 *
 * @see zeta/src/lib/message-export.ts:buildExportRoomJson
 */
export interface RoomExportInput {
  roomId: string;
  /** Room title; falls back to the plot name when empty. */
  roomTitle?: string | null;
  messages: readonly ExportableMessage[];
  /** Plot detail to embed (or `null`). */
  plot?: unknown;
  userProfile?: { source: string; data: unknown } | null;
  /** Defaults to the current time. Pass a fixed value for reproducible output. */
  exportedAt?: string;
}

/**
 * Classifies a message as `user` or `bot`.
 *
 * `sender.type` wins. Without a hint, a message whose contents are all
 * RIGHT-positioned counts as the user's; anything else (including an empty
 * `contents[]`) counts as the bot's.
 *
 * @see zeta/src/lib/message-export.ts:classifyMessage
 */
export function classifyMessage(message: ExportableMessage): ExportRole {
  const senderType = message.sender?.type?.toUpperCase();
  if (senderType === "USER") return "user";
  if (senderType === "BOT") return "bot";
  const positions = (message.contents ?? []).map((content) => content.position);
  if (positions.length > 0 && positions.every((p) => p === "RIGHT")) {
    return "user";
  }
  return "bot";
}

/**
 * Normalizes one message for export.
 *
 * `text` joins the non-empty trimmed texts of every content item with a blank line,
 * and falls back to the message's own `text` when no content has text. The first
 * content item supplies `speakerName`/`speakerPosition`.
 *
 * @see zeta/src/lib/message-export.ts:toExportMessage
 */
export function toExportMessage(message: ExportableMessage): ExportMessage {
  const contents = message.contents ?? [];
  const first = contents[0];
  const text = contents
    .map((content) => (content.text ?? "").trim())
    .filter(Boolean)
    .join("\n\n");
  return {
    id: message.id,
    createdAt: message.createdAt,
    senderType: message.sender?.type,
    role: classifyMessage(message),
    speakerName: first?.speakerName,
    speakerPosition: first?.position,
    text: text || message.text || "",
    contents: [...contents],
  };
}

/** Reads `plot.name` when the plot looks like an object with a string name. */
function plotNameOf(plot: unknown): string | undefined {
  if (plot === null || typeof plot !== "object") return undefined;
  const name = (plot as { name?: unknown }).name;
  return typeof name === "string" ? name : undefined;
}

/**
 * Builds the export document from already-fetched data.
 *
 * `messages.all` keeps the input order, `user` and `bot` are the same records
 * filtered by {@link classifyMessage}.
 *
 * @see zeta/src/lib/message-export.ts:buildExportRoomJson
 */
export function buildRoomExport(input: RoomExportInput): ExportRoomJson {
  const all = input.messages.map(toExportMessage);
  const user = all.filter((message) => message.role === "user");
  const bot = all.filter((message) => message.role === "bot");
  return {
    version: ROOM_EXPORT_VERSION,
    exportedAt: input.exportedAt ?? new Date().toISOString(),
    roomId: input.roomId,
    roomTitle: input.roomTitle || plotNameOf(input.plot),
    totalMessages: all.length,
    plot: input.plot ?? null,
    userProfile: input.userProfile ?? null,
    messages: { all, user, bot },
  };
}

/**
 * Pretty-prints an export document as JSON (2-space indentation), which is exactly
 * what the reference writes into the downloaded file.
 *
 * @see zeta/src/lib/message-export.ts:downloadRoomJson
 */
export function formatRoomExportJson(data: ExportRoomJson): string {
  return JSON.stringify(data, null, 2);
}
