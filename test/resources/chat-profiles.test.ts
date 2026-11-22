import { describe, expect, it } from "vitest";
import {
  ChatProfilesResource,
  RoomPlotChatProfilesResource,
  UserChatProfilesResource,
} from "../../src/resources/chat-profiles.js";
import { makeAccessToken } from "../helpers/jwt.js";
import { TEST_BASE_URL, createTestHttp } from "../helpers/client.js";
import { createMockFetch } from "../helpers/mock-fetch.js";
import type { ScriptedResponse } from "../helpers/mock-fetch.js";

const TOKEN = makeAccessToken(60 * 60 * 1000);

function setup(responses: ScriptedResponse[]) {
  const mock = createMockFetch(responses);
  const { http } = createTestHttp({ mock, accessToken: TOKEN });
  const profiles = new ChatProfilesResource(http);
  return { mock, profiles };
}

function url(path: string): string {
  return `${TEST_BASE_URL}${path}`;
}

describe("ChatProfilesResource", () => {
  it("exposes user and room sub-resources", () => {
    const { profiles } = setup([]);
    expect(profiles.user).toBeInstanceOf(UserChatProfilesResource);
    expect(profiles.room).toBeInstanceOf(RoomPlotChatProfilesResource);
  });

  it("lists user profiles with the default limit only", async () => {
    const body = { userChatProfiles: [{ id: "p1", name: "Aoi" }] };
    const { mock, profiles } = setup([{ body: JSON.stringify(body) }]);

    const result = await profiles.user.list();

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(url("/v1/user-chat-profiles?limit=20"));
  });

  it("lists user profiles filtered by plot and room", async () => {
    const { mock, profiles } = setup([{ body: "{}" }]);

    await profiles.user.list({ limit: 50, plotId: "plot-1", roomId: "room-1" });

    expect(mock.calls[0]!.url).toBe(
      url("/v1/user-chat-profiles?limit=50&plotId=plot-1&roomId=room-1"),
    );
  });

  it("creates a user profile with optional fields", async () => {
    const body = { id: "p1", name: "Aoi" };
    const { mock, profiles } = setup([{ body: JSON.stringify(body) }]);

    const result = await profiles.user.create({
      name: "Aoi",
      description: "desc",
      profileImageUrl: "https://img/aoi",
    });

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(url("/v1/user-chat-profiles"));
    expect(mock.json(0)).toEqual({
      name: "Aoi",
      description: "desc",
      profileImageUrl: "https://img/aoi",
    });
  });

  it("omits falsy optional fields when creating a user profile", async () => {
    const { mock, profiles } = setup([{ body: "{}" }]);

    await profiles.user.create({ name: "Aoi", description: "", profileImageUrl: "" });

    expect(mock.json(0)).toEqual({ name: "Aoi" });
  });

  it("checks a user profile for abuse", async () => {
    const body = { isAbusing: true, reason: "bad" };
    const { mock, profiles } = setup([{ body: JSON.stringify(body) }]);

    const result = await profiles.user.checkAbuse({
      name: "Aoi",
      description: "bad words",
    });

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(url("/v1/user-chat-profiles/abusing"));
    expect(mock.json(0)).toEqual({ name: "Aoi", description: "bad words" });
  });

  it("updates a user profile with only the provided optional fields", async () => {
    const { mock, profiles } = setup([{ body: "{}" }]);

    await profiles.user.update("p1", { name: "Aoi", description: "" });

    expect(mock.calls[0]!.method).toBe("PATCH");
    expect(mock.calls[0]!.url).toBe(url("/v1/user-chat-profiles/p1"));
    expect(mock.json(0)).toEqual({ name: "Aoi", description: "" });
  });

  it("deletes a user profile", async () => {
    const { mock, profiles } = setup([{ body: "{}" }]);

    await profiles.user.delete("p1");

    expect(mock.calls[0]!.method).toBe("DELETE");
    expect(mock.calls[0]!.url).toBe(url("/v1/user-chat-profiles/p1"));
    expect(mock.calls[0]!.body).toBeNull();
  });

  it("selects a user profile for a room and plot", async () => {
    const body = { success: true, profile: { id: "p1", name: "Aoi" } };
    const { mock, profiles } = setup([{ body: JSON.stringify(body) }]);

    const result = await profiles.user.select("p1", {
      plotId: "plot-1",
      roomId: "room-1",
    });

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("PUT");
    expect(mock.calls[0]!.url).toBe(url("/v1/user-chat-profiles/p1/selected"));
    expect(mock.json(0)).toEqual({ plotId: "plot-1", roomId: "room-1" });
  });

  it("drops an undefined roomId when selecting a user profile", async () => {
    const { mock, profiles } = setup([{ body: "{}" }]);

    await profiles.user.select("p1", { plotId: "plot-1" });

    expect(mock.json(0)).toEqual({ plotId: "plot-1" });
  });

  it("sets the default user profile with an empty body", async () => {
    const { mock, profiles } = setup([{ body: "{}" }]);

    await profiles.user.setDefault("p1");

    expect(mock.calls[0]!.method).toBe("PUT");
    expect(mock.calls[0]!.url).toBe(url("/v1/user-chat-profiles/p1/default"));
    expect(mock.json(0)).toEqual({});
  });

  it("uploads a user profile image as multipart", async () => {
    const body = { imageUrl: "https://img/uploaded" };
    const { mock, profiles } = setup([{ body: JSON.stringify(body) }]);

    const result = await profiles.user.uploadImage(
      {
        data: new Blob(["fake-bytes"], { type: "image/png" }),
        fileName: "avatar.png",
      },
      { cropCoordinates: { minX: 1, minY: 2, maxX: 300, maxY: 301 } },
    );

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(url("/v1/user-chat-profiles/images"));
    expect(mock.calls[0]!.headers["content-type"]).toBeUndefined();
    const form = mock.formData(0);
    const file = form.get("image") as File;
    expect(file).toBeInstanceOf(Blob);
    expect(file.name).toBe("avatar.png");
    expect(form.get("cropCoordinates")).toBe(
      JSON.stringify({ minX: 1, minY: 2, maxX: 300, maxY: 301 }),
    );
  });

  it("forwards cropCoordinates strings verbatim and omits empty values", async () => {
    const { mock, profiles } = setup([
      { body: "{}" },
      { body: "{}" },
      { body: "{}" },
      { body: "{}" },
    ]);

    await profiles.user.uploadImage(new Blob(["a"]), {
      cropCoordinates: '{"minX":0,"minY":0,"maxX":10,"maxY":10}',
    });
    await profiles.room.uploadImage(new Blob(["b"]));
    await profiles.room.uploadImage(new Blob(["c"]), { cropCoordinates: "" });
    await profiles.user.uploadImage(new Blob(["d"]), { cropCoordinates: null });

    expect(mock.formData(0).get("cropCoordinates")).toBe(
      '{"minX":0,"minY":0,"maxX":10,"maxY":10}',
    );
    expect(mock.formData(1).get("cropCoordinates")).toBeNull();
    expect(mock.formData(2).get("cropCoordinates")).toBeNull();
    expect(mock.formData(3).get("cropCoordinates")).toBeNull();
  });

  it("selects a plot chat profile preset with all six fields", async () => {
    const body = { success: true };
    const { mock, profiles } = setup([{ body: JSON.stringify(body) }]);

    const result = await profiles.room.selectPlotChatProfile({
      roomId: "room-1",
      plotChatProfileId: "cp1",
      plotId: "plot-1",
      name: "Aoi",
      profileImageUrl: "https://img/aoi",
      summary: "summary",
      description: "description",
    });

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(
      url("/v1/rooms/room-1/user-plot-chat-profiles/selected"),
    );
    expect(mock.json(0)).toEqual({
      plotChatProfileId: "cp1",
      plotId: "plot-1",
      name: "Aoi",
      profileImageUrl: "https://img/aoi",
      summary: "summary",
      description: "description",
    });
  });

  it("gets the room /me plot chat profile", async () => {
    const body = { id: "me1", userId: "u1", roomId: "room-1", name: "Aoi" };
    const { mock, profiles } = setup([{ body: JSON.stringify(body) }]);

    const result = await profiles.room.getMine("room-1");

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(
      url("/v1/rooms/room-1/user-plot-chat-profiles/me"),
    );
  });

  it("patches only the changed /me fields", async () => {
    const { mock, profiles } = setup([{ body: "{}" }]);

    await profiles.room.updateMine("room-1", { name: "Aoi", imageUrl: "" });

    expect(mock.calls[0]!.method).toBe("PATCH");
    expect(mock.calls[0]!.url).toBe(
      url("/v1/rooms/room-1/user-plot-chat-profiles/me"),
    );
    expect(mock.json(0)).toEqual({ name: "Aoi", imageUrl: "" });
  });

  it("selects an existing /me plot chat profile", async () => {
    const body = { success: true };
    const { mock, profiles } = setup([{ body: JSON.stringify(body) }]);

    const result = await profiles.room.selectMine("room-1", "me1", "plot-1");

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("PUT");
    expect(mock.calls[0]!.url).toBe(
      url("/v1/rooms/room-1/user-plot-chat-profiles/me1/selected"),
    );
    expect(mock.json(0)).toEqual({ plotId: "plot-1" });
  });

  it("uploads a room plot profile image to its own endpoint", async () => {
    const body = { imageUrl: "https://img/plot-profile" };
    const { mock, profiles } = setup([{ body: JSON.stringify(body) }]);

    const result = await profiles.room.uploadImage({
      data: new Blob(["fake-bytes"], { type: "image/jpeg" }),
      fileName: "me.jpg",
    });

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(url("/v1/user-plot-chat-profiles/images"));
    expect(mock.calls[0]!.headers["content-type"]).toBeUndefined();
    const form = mock.formData(0);
    expect((form.get("image") as File).name).toBe("me.jpg");
  });
});
