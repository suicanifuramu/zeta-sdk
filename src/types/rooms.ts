import type { Message } from "./messages.js";
import type { Plot, PlotDetailResponse } from "./plots.js";

/** Per-call options shared by the room endpoints. */
export interface RoomRequestOptions {
  signal?: AbortSignal;
}

export interface CreateRoomOptions extends RoomRequestOptions {
  /** Only `"AUTO"` is used by the reference (start a chat right after publishing). */
  intent?: string;
}

export interface RoomsListOptions extends RoomRequestOptions {
  /** Defaults to 30. */
  limit?: number;
  /** Opaque cursor returned by the previous page; omit for the first page. */
  cursor?: string;
}

export interface StartNewChatOptions extends RoomRequestOptions {
  /** Forwarded to `POST /v1/rooms` when a new room has to be created. */
  intent?: string;
  /** Fetch and return the plot detail (default true). */
  includePlot?: boolean;
}

export interface StartNewChatResult {
  roomId: string;
  /** true when a room was created, false when an active room was reused. */
  created: boolean;
  /** Plot detail fetched in parallel, or null when the fetch failed/was skipped. */
  plot: PlotDetailResponse | null;
}

export interface Room {
  id: string;
  lastMessageTime?: string;
  plot?: Plot;
  title?: string;
  name?: string;
  unreadCount?: number;
  lastMessage?: Message;
  [key: string]: unknown;
}

export interface ApiRoomsResponse {
  rooms?: Room[];
  /** Cursor for the next page; the exact field name is unverified, so both are accepted. */
  nextCursor?: string | null;
  cursor?: string | null;
}

export interface RoomDetailResponse extends Room {
  plot?: PlotDetailResponse;
  unreadCount?: number;
}

export interface ActiveRoomIdResponse {
  roomId?: string;
}

export interface CreateRoomResponse {
  id: string;
  createdAt: string;
  lastMessage: {
    id: string;
    sender: { id: string; type: string };
    contents: unknown[];
    messageTime: string;
  };
  isActive: boolean;
  title: string | null;
  unreadCount: number;
  plot: PlotDetailResponse;
}

export interface DeleteRoomResponse {
  success: boolean;
}

export interface ModelSettingResponse {
  model?: string;
  type?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface CyoaSettingResponse {
  enabled: boolean;
  settings?: Record<string, unknown>;
}

export interface IntroBeforeSelectionResponse {
  introMessages?: Message[];
}

export interface CreateIntroResponse {
  success: boolean;
  message?: Message;
}
