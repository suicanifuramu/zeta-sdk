import { describe, expect, it } from "vitest";
import {
  ROOM_EXPORT_VERSION,
  buildRoomExport,
  classifyMessage,
  formatRoomExportJson,
  toExportMessage,
  type ExportableMessage,
} from "../../../src/helpers/message-export.js";

describe("classifyMessage", () => {
  it("uses the sender type first", () => {
    expect(classifyMessage({ id: "1", sender: { type: "USER" } })).toBe("user");
    expect(classifyMessage({ id: "2", sender: { type: "user" } })).toBe("user");
    expect(classifyMessage({ id: "3", sender: { type: "BOT" } })).toBe("bot");
  });

  it("falls back to RIGHT-positioned contents", () => {
    expect(
      classifyMessage({
        id: "1",
        contents: [{ position: "RIGHT" }, { position: "RIGHT" }],
      }),
    ).toBe("user");
    expect(
      classifyMessage({
        id: "2",
        contents: [{ position: "RIGHT" }, { position: "LEFT" }],
      }),
    ).toBe("bot");
    expect(classifyMessage({ id: "3" })).toBe("bot");
    expect(classifyMessage({ id: "4", contents: [] })).toBe("bot");
  });
});

describe("toExportMessage", () => {
  const input: ExportableMessage = {
    id: "m1",
    createdAt: "2026-01-01T00:00:00.000Z",
    sender: { type: "BOT" },
    text: "fallback text",
    contents: [
      {
        type: "TEXT",
        position: "LEFT",
        speakerName: "アリス",
        text: "  こんにちは  ",
      },
      { text: "二つ目" },
      { text: "   " },
    ],
  };

  it("joins the trimmed content texts", () => {
    const message = toExportMessage(input);
    expect(message).toEqual({
      id: "m1",
      createdAt: "2026-01-01T00:00:00.000Z",
      senderType: "BOT",
      role: "bot",
      speakerName: "アリス",
      speakerPosition: "LEFT",
      text: "こんにちは\n\n二つ目",
      contents: input.contents,
    });
  });

  it("does not reuse the contents array", () => {
    expect(toExportMessage(input).contents).not.toBe(input.contents);
  });

  it("falls back to the message text, then to an empty string", () => {
    expect(
      toExportMessage({ id: "m2", text: "plain", contents: [{ text: " " }] }).text,
    ).toBe("plain");
    expect(toExportMessage({ id: "m3" }).text).toBe("");
  });

  it("omits speaker fields when there are no contents", () => {
    const message = toExportMessage({ id: "m4", sender: { type: "USER" } });
    expect(message.speakerName).toBeUndefined();
    expect(message.speakerPosition).toBeUndefined();
    expect(message.role).toBe("user");
  });
});

describe("buildRoomExport", () => {
  const messages: ExportableMessage[] = [
    { id: "m1", sender: { type: "BOT" }, text: "a" },
    { id: "m2", sender: { type: "USER" }, text: "b" },
    { id: "m3", sender: { type: "BOT" }, text: "c" },
  ];

  it("writes the reference document shape", () => {
    const exported = buildRoomExport({
      roomId: "room-1",
      messages,
      plot: { id: "plot-1", name: "プロット名" },
      exportedAt: "2026-11-22T00:00:00.000Z",
    });
    expect(exported.version).toBe(ROOM_EXPORT_VERSION);
    expect(exported.version).toBe(1);
    expect(exported.exportedAt).toBe("2026-11-22T00:00:00.000Z");
    expect(exported.roomId).toBe("room-1");
    expect(exported.roomTitle).toBe("プロット名");
    expect(exported.totalMessages).toBe(3);
    expect(exported.plot).toEqual({ id: "plot-1", name: "プロット名" });
    expect(exported.userProfile).toBeNull();
    expect(exported.messages.all.map((m) => m.id)).toEqual(["m1", "m2", "m3"]);
    expect(exported.messages.user.map((m) => m.id)).toEqual(["m2"]);
    expect(exported.messages.bot.map((m) => m.id)).toEqual(["m1", "m3"]);
  });

  it("prefers an explicit room title", () => {
    const exported = buildRoomExport({
      roomId: "room-1",
      roomTitle: "ルーム名",
      messages: [],
      plot: { name: "プロット名" },
      exportedAt: "2026-11-22T00:00:00.000Z",
    });
    expect(exported.roomTitle).toBe("ルーム名");
  });

  it("defaults the plot and user profile", () => {
    const exported = buildRoomExport({
      roomId: "room-2",
      messages: [],
      exportedAt: "2026-11-22T00:00:00.000Z",
    });
    expect(exported.plot).toBeNull();
    expect(exported.roomTitle).toBeUndefined();
    expect(exported.userProfile).toBeNull();
    expect(exported.totalMessages).toBe(0);
  });

  it("keeps a provided user profile", () => {
    const exported = buildRoomExport({
      roomId: "room-3",
      messages: [],
      userProfile: { source: "myPlotChatProfile", data: { name: "アリス" } },
      exportedAt: "2026-11-22T00:00:00.000Z",
    });
    expect(exported.userProfile).toEqual({
      source: "myPlotChatProfile",
      data: { name: "アリス" },
    });
  });
});

describe("formatRoomExportJson", () => {
  it("pretty-prints with two-space indentation", () => {
    const exported = buildRoomExport({
      roomId: "room-1",
      messages: [],
      exportedAt: "2026-11-22T00:00:00.000Z",
    });
    const json = formatRoomExportJson(exported);
    expect(json).toContain('\n  "version": 1,');
    expect(JSON.parse(json)).toEqual(exported);
  });
});
