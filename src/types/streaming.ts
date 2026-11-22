import type {
  ContentItem,
  CyoaPayload,
  InfoBoxCharacter,
} from "./messages.js";

/**
 * One SSE event from `POST /v1/rooms/{roomId}/messages/stream` and the
 * regenerate stream (api-spec §6.3).
 *
 * `chunkMessage.contents` is a cumulative snapshot, not a delta. `replyMessage`
 * carries the final message. `event === "ERROR"` / `type === "CHAT_ERROR"` marks
 * the stream as failed.
 */
export interface ChatStreamEvent {
  /** "ERROR" has been observed; other names are ignored by the chat client. */
  event?: string;
  /** "CHAT_ERROR" has been observed. */
  type?: string;
  chunkMessage?: {
    contents?: Array<{
      type?: string;
      /** "LEFT" | "RIGHT" */
      position?: string;
      speakerName?: string;
      text?: string;
      scenes?: unknown[];
      characters?: InfoBoxCharacter[];
    }>;
  };
  replyMessage?: {
    id: string;
    roomId: string;
    senderId: string;
    text: string;
    contents?: ContentItem[];
    cyoa?: CyoaPayload | null;
    candidateId?: string;
    sender?: { type: string };
    [key: string]: unknown;
  };
}

/** One SSE event from `POST /v1/plots/{plotId}/example-chat` (api-spec §6.4). */
export interface ExampleChatStreamEvent {
  /** "IN_PROGRESS" | "EXAMPLE_CHAT_COMPLETE" are used by the client. */
  event: string;
  chunkMessage?: {
    contents?: Array<{
      type?: string;
      speakerName?: string | null;
      position?: string;
      text?: string;
    }>;
  } | null;
  replyMessage?: {
    senderType?: string;
    contents?: Array<{
      type?: string;
      speakerName?: string | null;
      position?: string;
      text?: string;
    }>;
  } | null;
  index?: number | null;
}

export interface ExampleChatRequestMessage {
  senderType: "BOT" | "USER";
  contents: Array<{
    type: "TEXT";
    speakerName?: string;
    position: "LEFT" | "RIGHT";
    text: string;
  }>;
  messageTime: string;
}
