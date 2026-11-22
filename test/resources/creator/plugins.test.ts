import { describe, expect, it } from "vitest";
import { CreatorPluginsResource } from "../../../src/resources/creator/plugins.js";
import { createTestHttp, TEST_BASE_URL } from "../../helpers/client.js";
import { makeAccessToken } from "../../helpers/jwt.js";
import { createMockFetch } from "../../helpers/mock-fetch.js";
import type { ScriptedResponse } from "../../helpers/mock-fetch.js";

function setup(responses: ScriptedResponse[] = []) {
  const mock = createMockFetch(responses);
  const { http } = createTestHttp({
    mock,
    accessToken: makeAccessToken(60 * 60 * 1000),
  });
  return { mock, resource: new CreatorPluginsResource(http) };
}

describe("CreatorPluginsResource", () => {
  it("lists the catalog with defaults applied", async () => {
    const { mock, resource } = setup([
      {
        body: JSON.stringify({
          plugins: [
            { id: "bgm", displayName: "BGM", paid: true },
            { id: "dice", paid: false },
            { id: "plain" },
          ],
        }),
      },
    ]);

    const result = await resource.catalog();

    expect(result).toEqual([
      { id: "bgm", displayName: "BGM", paid: true },
      { id: "dice", displayName: "dice", paid: false },
      { id: "plain", displayName: "plain", paid: false },
    ]);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(`${TEST_BASE_URL}/v1/plugins`);
  });

  it("lists plot plugins with normalized defaults", async () => {
    const { mock, resource } = setup([
      {
        body: JSON.stringify({
          plugins: [
            {
              pluginId: "bgm",
              displayName: "BGM",
              state: "ENABLED",
              paid: true,
              value: { tracks: [1] },
              draftValue: { tracks: [2] },
              constraints: { max: 3 },
            },
            { pluginId: "dice" },
          ],
        }),
      },
    ]);

    const result = await resource.plotPlugins("plot-1");

    expect(result).toEqual([
      {
        pluginId: "bgm",
        displayName: "BGM",
        state: "ENABLED",
        paid: true,
        value: { tracks: [1] },
        draftValue: { tracks: [2] },
        constraints: { max: 3 },
      },
      {
        pluginId: "dice",
        displayName: "dice",
        state: "AVAILABLE",
        paid: false,
        value: null,
        draftValue: null,
        constraints: null,
      },
    ]);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/plot-1/plugins`,
    );
  });

  it("puts a plugin value and returns the stored value", async () => {
    const { mock, resource } = setup([
      {
        body: JSON.stringify({
          pluginId: "bgm",
          value: { tracks: ["server-value"] },
        }),
      },
    ]);

    const result = await resource.putPlugin("plot-1", "bgm", {
      tracks: ["sent-value"],
    });

    expect(result).toEqual({
      pluginId: "bgm",
      value: { tracks: ["server-value"] },
    });
    expect(mock.calls[0]!.method).toBe("PUT");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/plot-1/plugins`,
    );
    expect(mock.json(0)).toEqual({
      pluginId: "bgm",
      value: { tracks: ["sent-value"] },
    });
  });

  it("returns null when the put response has no value", async () => {
    const { resource } = setup([
      { body: JSON.stringify({ pluginId: "event-cut" }) },
    ]);

    const result = await resource.putPlugin("plot-1", "event-cut", 1);

    expect(result).toEqual({ pluginId: "event-cut", value: null });
  });

  it("lists dice themes with name falling back to id", async () => {
    const { mock, resource } = setup([
      {
        body: JSON.stringify({
          items: [
            { id: "d6", name: "D6" },
            { id: "d20" },
          ],
        }),
      },
    ]);

    const result = await resource.diceThemes();

    expect(result).toEqual([
      { id: "d6", name: "D6" },
      { id: "d20", name: "d20" },
    ]);
    expect(mock.calls[0]!.url).toBe(`${TEST_BASE_URL}/v1/dice-themes`);
  });

  it("lists phone wallpaper presets", async () => {
    const { mock, resource } = setup([
      {
        body: JSON.stringify({
          manifest: {
            wallpaperPresets: [
              { id: "w1", name: "Wall", imageUrl: "https://img/w1.jpg" },
              { id: "w2" },
            ],
          },
        }),
      },
    ]);

    const result = await resource.wallpaperPresets();

    expect(result).toEqual([
      { id: "w1", name: "Wall", imageUrl: "https://img/w1.jpg" },
      { id: "w2", name: null, imageUrl: null },
    ]);
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plugins/phone-peek/manifest`,
    );
  });

  it("returns [] when the phone manifest is missing", async () => {
    const { resource } = setup([
      { body: JSON.stringify({ manifest: null }) },
    ]);

    await expect(resource.wallpaperPresets()).resolves.toEqual([]);
  });

  it("reads the comment window status", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ windowStatus: "OFF" }) },
    ]);

    const result = await resource.commentWindow("plot-1");

    expect(result).toBe("OFF");
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/creator/plots/plot-1/comment-setting`,
    );
  });

  it("normalizes unknown comment window values to ON", async () => {
    const { resource } = setup([
      { body: JSON.stringify({ windowStatus: "off" }) },
    ]);

    await expect(resource.commentWindow("plot-1")).resolves.toBe("ON");
  });

  it("sets the comment window status with the status request key", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ windowStatus: "ON" }) },
    ]);

    const result = await resource.setCommentWindow("plot-1", "ON");

    expect(result).toBe("ON");
    expect(mock.calls[0]!.method).toBe("PATCH");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/creator/plots/plot-1/comment-setting`,
    );
    expect(mock.json(0)).toEqual({ status: "ON" });
  });
});
