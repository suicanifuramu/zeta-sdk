import { describe, expect, it, vi } from "vitest";
import { CreatorExampleChatResource } from "../../../src/resources/creator/example-chat.js";
import type { ExampleChatStreamEvent } from "../../../src/types/streaming.js";
import { createTestHttp, TEST_BASE_URL } from "../../helpers/client.js";
import { makeAccessToken } from "../../helpers/jwt.js";
import { createMockFetch } from "../../helpers/mock-fetch.js";
import type { ScriptedResponse } from "../../helpers/mock-fetch.js";

const MESSAGE = {
  senderType: "USER" as const,
  contents: [
    { type: "TEXT" as const, position: "RIGHT" as const, text: "Hello" },
  ],
  messageTime: "2026-01-01T00:00:00.000Z",
};

function setup(responses: ScriptedResponse[] = []) {
  const mock = createMockFetch(responses);
  const { http } = createTestHttp({
    mock,
    accessToken: makeAccessToken(60 * 60 * 1000),
  });
  return { mock, resource: new CreatorExampleChatResource(http) };
}

function sse(event: unknown): string {
  return `data: ${JSON.stringify(event)}\n\n`;
}

describe("CreatorExampleChatResource", () => {
  it("streams typed events with the expected headers and body", async () => {
    const inProgress: ExampleChatStreamEvent = {
      event: "IN_PROGRESS",
      chunkMessage: { contents: [{ type: "TEXT", text: "Hel" }] },
    };
    const complete: ExampleChatStreamEvent = {
      event: "EXAMPLE_CHAT_COMPLETE",
      replyMessage: {
        senderType: "BOT",
        contents: [{ type: "TEXT", text: "Hello" }],
      },
    };
    const { mock, resource } = setup([
      { chunks: [sse(inProgress), sse(complete)] },
    ]);

    const stream = await resource.stream("plot-1", { messages: [MESSAGE] });
    const events: ExampleChatStreamEvent[] = [];
    for await (const event of stream) events.push(event);

    expect(events).toEqual([inProgress, complete]);
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/plot-1/example-chat`,
    );
    expect(mock.calls[0]!.headers.accept).toBe("text/event-stream");
    expect(mock.calls[0]!.headers["Content-Type"]).toBe("application/json");
    expect(mock.json(0)).toEqual({ messages: [MESSAGE] });
  });

  it("accepts a bare messages array", async () => {
    const { mock, resource } = setup([{ chunks: [] }]);

    const stream = await resource.stream("plot-1", [MESSAGE]);
    for await (const _event of stream) {
      // drain
    }

    expect(mock.json(0)).toEqual({ messages: [MESSAGE] });
  });

  it("generate collects trimmed reply parts and the latest preview", async () => {
    const events: ExampleChatStreamEvent[] = [
      {
        event: "IN_PROGRESS",
        chunkMessage: { contents: [{ text: "Hel" }] },
      },
      {
        event: "IN_PROGRESS",
        chunkMessage: { contents: [{ text: "Hello " }, { text: "world" }] },
      },
      {
        event: "EXAMPLE_CHAT_COMPLETE",
        replyMessage: {
          senderType: "BOT",
          contents: [
            {
              type: "TEXT",
              speakerName: "Alice",
              position: "LEFT",
              text: "  Hi there  ",
            },
            { type: "TEXT", speakerName: null, text: "   " },
            { type: "TEXT", position: "LEFT", text: "Bye" },
          ],
        },
      },
    ];
    const { mock, resource } = setup([
      { chunks: events.map((event) => sse(event)) },
    ]);
    const onEvent = vi.fn();

    const result = await resource.generate("plot-1", [MESSAGE], { onEvent });

    expect(result.preview).toBe("Hello world");
    expect(result.parts).toEqual([
      {
        type: "TEXT",
        speakerName: "Alice",
        position: "LEFT",
        text: "  Hi there",
      },
      { type: "TEXT", speakerName: null, position: "LEFT", text: "Bye" },
    ]);
    expect(result.complete).toEqual(events[2]);
    expect(onEvent).toHaveBeenCalledTimes(3);
    expect(mock.json(0)).toEqual({ messages: [MESSAGE] });
  });

  it("generate returns an empty result when only snapshots arrive", async () => {
    const { resource } = setup([
      {
        chunks: [
          sse({
            event: "IN_PROGRESS",
            chunkMessage: { contents: [{ text: "partial" }] },
          }),
        ],
      },
    ]);

    const result = await resource.generate("plot-1", { messages: [MESSAGE] });

    expect(result).toEqual({
      parts: [],
      preview: "partial",
      complete: null,
    });
  });
});
