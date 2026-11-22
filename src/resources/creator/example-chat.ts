import { path } from "../../core/path.js";
import { ZetaStream } from "../../core/sse.js";
import type {
  ExampleChatRequestMessage,
  ExampleChatStreamEvent,
} from "../../types/streaming.js";
import { Resource } from "../base.js";

/** Request body of `POST /v1/plots/{plotId}/example-chat`. */
export interface ExampleChatStreamRequest {
  messages: ExampleChatRequestMessage[];
}

/** Body accepted by {@link CreatorExampleChatResource.stream}. */
export type ExampleChatBody =
  | ExampleChatStreamRequest
  | ExampleChatRequestMessage[];

/** Options accepted by the example-chat stream. */
export interface ExampleChatStreamOptions {
  signal?: AbortSignal;
}

/** Options of {@link CreatorExampleChatResource.generate}. */
export interface GenerateExampleChatOptions extends ExampleChatStreamOptions {
  /** Called for every raw SSE event, including `IN_PROGRESS` snapshots. */
  onEvent?: (event: ExampleChatStreamEvent) => void;
}

/** One completed reply part (api-spec §6.4). */
export interface ExampleChatReplyPart {
  type?: string;
  /** `part.speakerName ?? null`. */
  speakerName: string | null;
  position?: string;
  /** Trimmed-end text; empty parts are skipped. */
  text: string;
}

/** Result of {@link CreatorExampleChatResource.generate}. */
export interface ExampleChatResult {
  /** Completed reply parts from `EXAMPLE_CHAT_COMPLETE`. */
  parts: ExampleChatReplyPart[];
  /** Joined text of the latest `IN_PROGRESS` cumulative snapshot. */
  preview: string;
  /** The raw `EXAMPLE_CHAT_COMPLETE` event, when one was received. */
  complete: ExampleChatStreamEvent | null;
}

function toPayload(body: ExampleChatBody): ExampleChatStreamRequest {
  return Array.isArray(body) ? { messages: body } : body;
}

/** Example-conversation generation over SSE (§5.14). */
export class CreatorExampleChatResource extends Resource {
  /**
   * Opens the example-chat SSE stream.
   *
   * `POST /v1/plots/{plotId}/example-chat`
   *
   * @see api.ts:streamExampleChat
   */
  async stream(
    plotId: string,
    body: ExampleChatBody,
    options: ExampleChatStreamOptions = {},
  ): Promise<ZetaStream<ExampleChatStreamEvent>> {
    const res = await this.http.stream(
      path`/v1/plots/${plotId}/example-chat`,
      toPayload(body),
      { signal: options.signal },
    );
    return new ZetaStream<ExampleChatStreamEvent>(res, {
      signal: options.signal,
      logger: this.http.logger,
    });
  }

  /**
   * Consumes the example-chat stream and returns the completed reply parts.
   *
   * High-level flow: `POST /v1/plots/{plotId}/example-chat`
   *
   * @see api.ts:streamExampleChat
   */
  async generate(
    plotId: string,
    body: ExampleChatBody,
    options: GenerateExampleChatOptions = {},
  ): Promise<ExampleChatResult> {
    const stream = await this.stream(plotId, body, {
      signal: options.signal,
    });

    const parts: ExampleChatReplyPart[] = [];
    let preview = "";
    let complete: ExampleChatStreamEvent | null = null;

    for await (const event of stream) {
      options.onEvent?.(event);

      if (event.event === "IN_PROGRESS") {
        preview = (event.chunkMessage?.contents ?? [])
          .map((content) => content.text ?? "")
          .join("");
        continue;
      }

      if (event.event === "EXAMPLE_CHAT_COMPLETE") {
        complete = event;
        for (const content of event.replyMessage?.contents ?? []) {
          const text = (content.text ?? "").trimEnd();
          if (!text) continue;
          parts.push({
            type: content.type,
            speakerName: content.speakerName ?? null,
            position: content.position,
            text,
          });
        }
      }
    }

    return { parts, preview, complete };
  }
}
