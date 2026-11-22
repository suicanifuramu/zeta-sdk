import type { Message } from "./messages.js";
import type { Plot, PlotDetailResponse } from "./plots.js";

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
