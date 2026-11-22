import { describe, expect, it } from "vitest";
import { ZetaError } from "../../src/core/errors.js";
import { getNextCursor, RoomsResource } from "../../src/resources/rooms.js";
import { makeAccessToken } from "../helpers/jwt.js";
import { TEST_BASE_URL, createTestHttp } from "../helpers/client.js";
import { createMockFetch } from "../helpers/mock-fetch.js";
import type { ScriptedResponse } from "../helpers/mock-fetch.js";

const TOKEN = makeAccessToken(60 * 60 * 1000);

function setup(responses: ScriptedResponse[]) {
  const mock = createMockFetch(responses);
  const { http } = createTestHttp({ mock, accessToken: TOKEN });
  return { mock, rooms: new RoomsResource(http) };
}

function url(path: string): string {
  return `${TEST_BASE_URL}${path}`;
}

describe("RoomsResource", () => {
  it("gets the active room id with an encoded plotId", async () => {
    const { mock, rooms } = setup([{ body: JSON.stringify({ roomId: "room 1" }) }]);

    const result = await rooms.getActiveRoomId("plot 1");

    expect(result).toEqual({ roomId: "room 1" });
    expect(mock.calls).toHaveLength(1);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(
      url("/v1/rooms/active-room-id?plotId=plot%201"),
    );
    expect(mock.calls[0]!.body).toBeNull();
  });

  it("creates a room with { plotId } when no intent is given", async () => {
    const { mock, rooms } = setup([
      { body: JSON.stringify({ id: "room-1", title: null }) },
    ]);

    const result = await rooms.create("plot-1");

    expect(result).toEqual({ id: "room-1", title: null });
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(url("/v1/rooms"));
    expect(mock.calls[0]!.headers["Content-Type"]).toBe("application/json");
    expect(mock.json(0)).toEqual({ plotId: "plot-1" });
  });

  it("creates a room with an intent when one is given", async () => {
    const { mock, rooms } = setup([{ body: JSON.stringify({ id: "room-2" }) }]);

    await rooms.create("plot-2", { intent: "AUTO" });

    expect(mock.calls[0]!.url).toBe(url("/v1/rooms"));
    expect(mock.json(0)).toEqual({ plotId: "plot-2", intent: "AUTO" });
  });

  it("lists rooms with the fixed ordering and default limit", async () => {
    const body = { rooms: [{ id: "r1" }], nextCursor: "next-1" };
    const { mock, rooms } = setup([{ body: JSON.stringify(body) }]);

    const result = await rooms.list();

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(
      url(
        "/v1/rooms?limit=30&orderBy.property=LAST_MESSAGE_TIME&orderBy.direction=DESC",
      ),
    );
  });

  it("lists rooms with an encoded cursor and a custom limit", async () => {
    const { mock, rooms } = setup([{ body: "{}" }]);

    await rooms.list({ limit: 5, cursor: "abc/def" });

    expect(mock.calls[0]!.url).toBe(
      url(
        "/v1/rooms?limit=5&orderBy.property=LAST_MESSAGE_TIME&orderBy.direction=DESC&cursor=abc%2Fdef",
      ),
    );
  });

  it("derives the next cursor from nextCursor, cursor or null", () => {
    expect(getNextCursor({ nextCursor: "a", cursor: "b" })).toBe("a");
    expect(getNextCursor({ cursor: "b" })).toBe("b");
    expect(getNextCursor({})).toBeNull();
  });

  it("gets a room detail", async () => {
    const body = { id: "room-1", unreadCount: 2 };
    const { mock, rooms } = setup([{ body: JSON.stringify(body) }]);

    const result = await rooms.get("room-1");

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(url("/v1/rooms/room-1"));
  });

  it("encodes every dynamic path segment", async () => {
    const { mock, rooms } = setup([{ body: "{}" }, { body: "{}" }]);

    await rooms.get("room/1 a");
    await rooms.getSelectedUserPersona("plot/1 a", "room/1 a");

    expect(mock.calls[0]!.url).toBe(url("/v1/rooms/room%2F1%20a"));
    expect(mock.calls[1]!.url).toBe(
      url("/v1/plots/plot%2F1%20a/rooms/room%2F1%20a/user-personas/selected"),
    );
  });

  it("deletes a room", async () => {
    const { mock, rooms } = setup([{ body: JSON.stringify({ success: true }) }]);

    const result = await rooms.delete("room-1");

    expect(result).toEqual({ success: true });
    expect(mock.calls[0]!.method).toBe("DELETE");
    expect(mock.calls[0]!.url).toBe(url("/v1/rooms/room-1"));
  });

  it("gets the model setting", async () => {
    const body = { model: "ruby", type: "chat", temperature: 0.7 };
    const { mock, rooms } = setup([{ body: JSON.stringify(body) }]);

    const result = await rooms.getModelSetting("room-1");

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(url("/v1/rooms/room-1/model-setting"));
  });

  it("gets the CYOA setting", async () => {
    const body = { enabled: true, settings: { max: 3 } };
    const { mock, rooms } = setup([{ body: JSON.stringify(body) }]);

    const result = await rooms.getCyoaSetting("room-1");

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(url("/v1/rooms/room-1/settings/cyoa"));
  });

  it("gets the intro shown before profile selection", async () => {
    const body = { introMessages: [{ id: "m1", text: "hi" }] };
    const { mock, rooms } = setup([{ body: JSON.stringify(body) }]);

    const result = await rooms.getIntroBeforeSelection("room-1");

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(
      url("/v1/rooms/room-1/intros/before-selection"),
    );
  });

  it("creates an intro with no body", async () => {
    const body = { success: true, message: { id: "m1" } };
    const { mock, rooms } = setup([{ body: JSON.stringify(body) }]);

    const result = await rooms.createIntro("room-1");

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(url("/v1/rooms/room-1/intros"));
    expect(mock.calls[0]!.body).toBeNull();
    expect(mock.calls[0]!.headers["Content-Type"]).toBe("application/json");
  });

  it("gets both selected-persona wrappers from the same path", async () => {
    const persona = { name: "Aoi", profileImageUrl: "https://img/aoi" };
    const profile = { profile: { id: "up1", name: "Aoi" } };
    const { mock, rooms } = setup([
      { body: JSON.stringify(persona) },
      { body: JSON.stringify(profile) },
    ]);

    const userPersona = await rooms.getSelectedUserPersona("plot-1", "room-1");
    const wrapped = await rooms.getSelectedPersona("plot-1", "room-1");

    expect(userPersona).toEqual(persona);
    expect(wrapped).toEqual(profile);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(
      url("/v1/plots/plot-1/rooms/room-1/user-personas/selected"),
    );
    expect(mock.calls[1]!.url).toBe(mock.calls[0]!.url);
  });

  it("startNewChat reuses the active room and returns the prefetched plot", async () => {
    const plot = { id: "plot-1", name: "Plot One", imageUrl: "https://img/p1" };
    const { mock, rooms } = setup([
      { body: JSON.stringify(plot) },
      { body: JSON.stringify({ roomId: "room-active" }) },
    ]);

    const result = await rooms.startNewChat("plot-1");

    expect(result).toEqual({
      roomId: "room-active",
      created: false,
      plot,
    });
    expect(mock.calls).toHaveLength(2);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(url("/v1/plots/plot-1"));
    expect(mock.calls[1]!.method).toBe("GET");
    expect(mock.calls[1]!.url).toBe(
      url("/v1/rooms/active-room-id?plotId=plot-1"),
    );
  });

  it("startNewChat creates a room with the intent when none is active", async () => {
    const { mock, rooms } = setup([
      { body: JSON.stringify({ id: "plot-1", name: "Plot One" }) },
      { status: 500, body: "boom" },
      { body: JSON.stringify({ id: "room-new" }) },
    ]);

    const result = await rooms.startNewChat("plot-1", { intent: "AUTO" });

    expect(result).toEqual({
      roomId: "room-new",
      created: true,
      plot: { id: "plot-1", name: "Plot One" },
    });
    expect(mock.calls).toHaveLength(3);
    expect(mock.calls[2]!.method).toBe("POST");
    expect(mock.calls[2]!.url).toBe(url("/v1/rooms"));
    expect(mock.json(2)).toEqual({ plotId: "plot-1", intent: "AUTO" });
  });

  it("startNewChat creates a room when the active lookup returns no roomId", async () => {
    const { mock, rooms } = setup([
      { status: 500, body: "no plot" },
      { body: "{}" },
      { body: JSON.stringify({ id: "room-new" }) },
    ]);

    const result = await rooms.startNewChat("plot-1");

    expect(result).toEqual({ roomId: "room-new", created: true, plot: null });
    expect(mock.json(2)).toEqual({ plotId: "plot-1" });
  });

  it("startNewChat throws when the created room has no id", async () => {
    const { rooms } = setup([
      { status: 500, body: "no plot" },
      { body: "{}" },
      { body: "{}" },
    ]);

    await expect(rooms.startNewChat("plot-1")).rejects.toBeInstanceOf(
      ZetaError,
    );
  });

  it("startNewChat skips the plot fetch when includePlot is false", async () => {
    const { mock, rooms } = setup([
      { body: JSON.stringify({ roomId: "room-active" }) },
    ]);

    const result = await rooms.startNewChat("plot-1", { includePlot: false });

    expect(result).toEqual({ roomId: "room-active", created: false, plot: null });
    expect(mock.calls).toHaveLength(1);
    expect(mock.calls[0]!.url).toBe(
      url("/v1/rooms/active-room-id?plotId=plot-1"),
    );
  });
});
