import type {
  Candidate,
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

/** The final `replyMessage` carried by a chat stream event. */
export type ChatStreamReplyMessage = NonNullable<ChatStreamEvent["replyMessage"]>;

/** Per-call options of `messages.stream` / `messages.regenerateStream`. */
export interface ChatStreamRequestOptions {
  signal?: AbortSignal;
}

/** Options of the high-level `messages.send` / `messages.regenerate` helpers. */
export interface ChatStreamRunOptions extends ChatStreamRequestOptions {
  /** Called for every parsed SSE event, in order. */
  onEvent?: (event: ChatStreamEvent) => void;
}

/**
 * Result of consuming a chat stream.
 *
 * `contents` is the last cumulative `chunkMessage.contents` snapshot (or the
 * final `replyMessage.contents`), `error` is the first `ERROR` / `CHAT_ERROR`
 * event, and `events` counts every event handed to `onEvent`.
 */
export interface ChatStreamResult {
  /** Final `replyMessage`, or null when the stream never sent one. */
  message: ChatStreamReplyMessage | null;
  contents: ContentItem[];
  /** First `event === "ERROR"` / `type === "CHAT_ERROR"` event, or null. */
  error: ChatStreamEvent | null;
  /** Number of parsed SSE events. */
  events: number;
}

export interface ChatRegenerateOptions extends ChatStreamRunOptions {
  /**
   * Fetch the candidates and select the newest one after the stream, like the
   * reference regenerate flow (default true).
   */
  selectNewest?: boolean;
}

/** Result of `messages.regenerate`: the stream result plus the selected candidate. */
export interface ChatRegenerateResult extends ChatStreamResult {
  /** Newest candidate selected after the stream, or null. */
  candidate: Candidate | null;
  /** Failure while fetching/selecting the newest candidate (the stream itself succeeded). */
  postProcessError: unknown;
}

/** One SSE event from `POST /v1/plots/{plotId}/example-chat` (api-spec §6.4). */export interface ExampleChatStreamEvent {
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
