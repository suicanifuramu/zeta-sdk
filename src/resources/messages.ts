import { path } from "../core/path.js";
import { ZetaStream } from "../core/sse.js";
import type {
  ApiMessagesResponse,
  CandidatesListOptions,
  CandidatesResponse,
  ContentItem,
  DeleteMessagesResponse,
  EditMessageOptions,
  EditMessageResponse,
  MessageRequestOptions,
  MessagesListOptions,
  SelectCandidateResponse,
  SendMessageBody,
} from "../types/messages.js";
import type {
  ChatRegenerateOptions,
  ChatRegenerateResult,
  ChatStreamEvent,
  ChatStreamReplyMessage,
  ChatStreamRequestOptions,
  ChatStreamResult,
  ChatStreamRunOptions,
} from "../types/streaming.js";
import { Resource } from "./base.js";

function emptyResult(): ChatStreamResult {
  return { message: null, contents: [], error: null, events: 0 };
}

/** Messages, candidates and the two chat SSE streams (api-spec §5.7). */
export class MessagesResource extends Resource {
  /**
   * Latest message page, or older messages when `cursor` is set.
   *
   * Without a cursor: `GET /v1/rooms/{roomId}/messages?limit=<n>` (default 30).
   * With a cursor: `GET /v1/rooms/{roomId}/messages?limit=<n>&cursor=<roomId>:<oldestMessageId>`.
   *
   * @see api.ts:getMessages
   * @see api.ts:getMessagesByCursor
   */
  list(
    roomId: string,
    options: MessagesListOptions = {},
  ): Promise<ApiMessagesResponse> {
    const cursor = options.cursor
      ? `${roomId}:${options.cursor}`
      : undefined;
    return this.http.request<ApiMessagesResponse>(
      "GET",
      path`/v1/rooms/${roomId}/messages`,
      {
        query: { limit: options.limit ?? 30, cursor },
        signal: options.signal,
      },
    );
  }

  /**
   * Opens the send-message stream (always `{ type: "TEXT", text }`).
   *
   * `POST /v1/rooms/{roomId}/messages/stream`
   *
   * @see api.ts:sendMessageStream
   */
  async stream(
    roomId: string,
    body: SendMessageBody,
    options: ChatStreamRequestOptions = {},
  ): Promise<ZetaStream<ChatStreamEvent>> {
    const response = await this.http.stream(
      path`/v1/rooms/${roomId}/messages/stream`,
      { type: "TEXT", text: body.text },
      { signal: options.signal },
    );
    return new ZetaStream<ChatStreamEvent>(response, {
      signal: options.signal,
      logger: this.http.logger,
    });
  }

  /**
   * Opens the regenerate stream for a bot message (no body).
   *
   * `POST /v1/rooms/{roomId}/messages/{messageId}/candidates/stream`
   *
   * @see api.ts:regenMessageStream
   */
  async regenerateStream(
    roomId: string,
    messageId: string,
    options: ChatStreamRequestOptions = {},
  ): Promise<ZetaStream<ChatStreamEvent>> {
    const response = await this.http.stream(
      path`/v1/rooms/${roomId}/messages/${messageId}/candidates/stream`,
      undefined,
      { signal: options.signal },
    );
    return new ZetaStream<ChatStreamEvent>(response, {
      signal: options.signal,
      logger: this.http.logger,
    });
  }

  /**
   * Consumes the send stream and resolves once it ends.
   *
   * `chunkMessage.contents` replaces the accumulator (cumulative snapshots);
   * `replyMessage.contents` overrides it; an `ERROR` event or `CHAT_ERROR` type
   * is reported in `error`. Aborting ends silently with the partial result.
   *
   * `POST /v1/rooms/{roomId}/messages/stream`
   *
   * @see api.ts:sendMessageStream
   * @see use-chat-messages.ts:sendMessage
   */
  async send(
    roomId: string,
    body: SendMessageBody,
    options: ChatStreamRunOptions = {},
  ): Promise<ChatStreamResult> {
    let stream: ZetaStream<ChatStreamEvent>;
    try {
      stream = await this.stream(roomId, body, {
        signal: options.signal,
      });
    } catch (error) {
      if (options.signal?.aborted) return emptyResult();
      throw error;
    }
    return this.consume(stream, options);
  }

  /**
   * Consumes the regenerate stream, then (by default) fetches the candidates,
   * selects the newest one and applies its contents, like the reference.
   *
   * `POST /v1/rooms/{roomId}/messages/{messageId}/candidates/stream`
   *
   * @see api.ts:regenMessageStream
   * @see use-chat-candidates.ts:handleRegen
   */
  async regenerate(
    roomId: string,
    messageId: string,
    options: ChatRegenerateOptions = {},
  ): Promise<ChatRegenerateResult> {
    let stream: ZetaStream<ChatStreamEvent>;
    try {
      stream = await this.regenerateStream(roomId, messageId, {
        signal: options.signal,
      });
    } catch (error) {
      if (options.signal?.aborted) {
        return { ...emptyResult(), candidate: null, postProcessError: null };
      }
      throw error;
    }
    const base = await this.consume(stream, options);
    const result: ChatRegenerateResult = {
      ...base,
      candidate: null,
      postProcessError: null,
    };

    if (
      base.error ||
      options.signal?.aborted ||
      options.selectNewest === false
    ) {
      return result;
    }

    try {
      const data = await this.getCandidates(roomId, messageId, {
        signal: options.signal,
      });
      const candidates = data.candidates ?? [];
      const newest = candidates[candidates.length - 1];
      if (!newest) return result;

      await this.selectCandidate(roomId, messageId, newest.id, {
        signal: options.signal,
      });
      result.candidate = newest;

      const candidateContents = newest.contents ?? newest.content;
      if (Array.isArray(candidateContents)) {
        result.contents = candidateContents;
      } else if (typeof candidateContents === "string") {
        result.contents = [{ text: candidateContents, position: "LEFT" }];
      }
    } catch (error) {
      if (options.signal?.aborted) return result;
      result.postProcessError = error;
    }

    return result;
  }

  /**
   * Candidates of a message, oldest to newest (`limit` defaults to 100).
   *
   * `GET /v1/rooms/{roomId}/messages/{messageId}/candidates?limit=<n>`
   *
   * @see api.ts:getCandidates
   */
  getCandidates(
    roomId: string,
    messageId: string,
    options: CandidatesListOptions = {},
  ): Promise<CandidatesResponse> {
    return this.http.request<CandidatesResponse>(
      "GET",
      path`/v1/rooms/${roomId}/messages/${messageId}/candidates`,
      {
        query: { limit: options.limit ?? 100 },
        signal: options.signal,
      },
    );
  }

  /**
   * Marks one candidate as the message's selected content.
   *
   * `PUT /v1/rooms/{roomId}/messages/{messageId}`
   *
   * @see api.ts:selectCandidate
   */
  selectCandidate(
    roomId: string,
    messageId: string,
    candidateId: string,
    options: MessageRequestOptions = {},
  ): Promise<SelectCandidateResponse> {
    return this.http.request<SelectCandidateResponse>(
      "PUT",
      path`/v1/rooms/${roomId}/messages/${messageId}`,
      {
        body: { type: "CANDIDATE", candidateId },
        signal: options.signal,
      },
    );
  }

  /**
   * Edits the text of one candidate (`requestId` defaults to `crypto.randomUUID()`).
   *
   * `PUT /v1/rooms/{roomId}/messages/{messageId}/candidates/{candidateId}`
   *
   * @see api.ts:editMessage
   */
  edit(
    roomId: string,
    messageId: string,
    candidateId: string,
    text: string,
    options: EditMessageOptions = {},
  ): Promise<EditMessageResponse> {
    const requestId = options.requestId ?? globalThis.crypto.randomUUID();
    return this.http.request<EditMessageResponse>(
      "PUT",
      path`/v1/rooms/${roomId}/messages/${messageId}/candidates/${candidateId}`,
      {
        body: { requestId, text },
        signal: options.signal,
      },
    );
  }

  /**
   * Deletes the pointed message and everything after it.
   *
   * `DELETE /v1/rooms/{roomId}/room-messages` with
   * `{ messagePointer: { messageId, roomId } }`.
   *
   * @see api.ts:deleteMessages
   */
  delete(
    roomId: string,
    messageId: string,
    options: MessageRequestOptions = {},
  ): Promise<DeleteMessagesResponse> {
    return this.http.request<DeleteMessagesResponse>(
      "DELETE",
      path`/v1/rooms/${roomId}/room-messages`,
      {
        body: { messagePointer: { messageId, roomId } },
        signal: options.signal,
      },
    );
  }

  private async consume(
    stream: ZetaStream<ChatStreamEvent>,
    options: ChatStreamRunOptions,
  ): Promise<ChatStreamResult> {
    let message: ChatStreamReplyMessage | null = null;
    let contents: ContentItem[] = [];
    let error: ChatStreamEvent | null = null;
    let events = 0;

    try {
      for await (const event of stream) {
        events += 1;
        options.onEvent?.(event);

        if (event.event === "ERROR" || event.type === "CHAT_ERROR") {
          error ??= event;
          continue;
        }
        if (event.chunkMessage?.contents) {
          contents = event.chunkMessage.contents;
        }
        if (event.replyMessage) {
          message = event.replyMessage;
          if (event.replyMessage.contents) {
            contents = event.replyMessage.contents;
          }
        }
      }
    } catch (streamError) {
      if (options.signal?.aborted) {
        return { message, contents, error, events };
      }
      throw streamError;
    }

    return { message, contents, error, events };
  }
}
