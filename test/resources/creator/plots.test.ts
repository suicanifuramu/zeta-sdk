import { describe, expect, it, vi } from "vitest";
import { ZetaError, ZetaValidationError } from "../../../src/core/errors.js";
import { CreatorPlotsResource } from "../../../src/resources/creator/plots.js";
import type {
  CreatorPlotStatsResponse,
  CreatorPlotStatsScope,
  DraftStylePreset,
  PlotStorySettings,
} from "../../../src/types/creator.js";
import { createTestHttp, TEST_BASE_URL } from "../../helpers/client.js";
import { makeAccessToken } from "../../helpers/jwt.js";
import { createMockFetch } from "../../helpers/mock-fetch.js";
import type { ScriptedResponse } from "../../helpers/mock-fetch.js";

const PLOT = {
  id: "plot-1",
  status: "PRERELEASE",
  isPrivate: false,
  name: "My plot",
  imageUrl: null,
  updatedAt: "2026-01-01T00:00:00.000Z",
  releasedAt: null,
  draft: { name: "My plot" },
};

const DELETED_PLOT = { ...PLOT, status: "DELETED" };

const STORY_SETTINGS = {
  stylePreset: { difficulty: "HARD", moods: ["ROMANCE"] },
  infoBoxSetting: {
    scenes: [{ type: "DATE", enabled: true, format: "DATE" }],
    characters: [{ type: "MOOD", enabled: true }],
  },
  cyoaSetting: { enabled: true, type: "DIALOGUE" },
} satisfies PlotStorySettings;

const PLOT_WITH_SETTINGS = {
  ...PLOT,
  draft: { ...PLOT.draft, ...STORY_SETTINGS },
};

const PLOT_STATS_SCOPE = {
  interactionCount: 120,
  interactionCountIncrease: 5,
  interactionCountPercentRank: 0.42,
  interactionCountDaily: [{ date: "2026-11-15", count: 10 }],
  showUserCount: { value: 1000, average: 800, level: "ABOVE_AVERAGE" },
  showUserCountPercentRank: 0.7,
  showUserCountDaily: [{ date: "2026-11-15", count: 120 }],
  showToPress: { value: 0.12, average: 0.1, level: "ABOVE_AVERAGE" },
  pressToPlay: { value: 0.08, average: 0.07, level: "AVERAGE" },
  playToSuccess: { value: 0.03, average: 0.02, level: "BELOW_AVERAGE" },
} satisfies CreatorPlotStatsScope;

const PLOT_STATS = {
  plotId: "plot-1",
  ...PLOT_STATS_SCOPE,
  total: PLOT_STATS_SCOPE,
  byLanguage: [
    {
      language: "JAPANESE",
      stats: {
        ...PLOT_STATS_SCOPE,
        interactionCountIncrease: null,
        showUserCountDaily: null,
      },
    },
  ],
} satisfies CreatorPlotStatsResponse;

function setup(responses: ScriptedResponse[] = []) {
  const mock = createMockFetch(responses);
  const { http } = createTestHttp({
    mock,
    accessToken: makeAccessToken(60 * 60 * 1000),
  });
  return { mock, resource: new CreatorPlotsResource(http) };
}

describe("CreatorPlotsResource", () => {
  it("lists plots with the reference defaults", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ plots: [PLOT], nextCursor: null }) },
    ]);

    const result = await resource.list({
      status: "RELEASE",
      isPrivate: false,
      cursor: "c1",
    });

    expect(result).toEqual({ plots: [PLOT], nextCursor: null });
    expect(mock.calls).toHaveLength(1);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/creator?limit=15` +
        "&orderBy.property=UPDATED_AT&orderBy.direction=DESC" +
        "&status=RELEASE&modes=STORY_CHAT%2CVISUAL_NOVEL" +
        "&isPrivate=false&cursor=c1",
    );
    expect(mock.calls[0]!.body).toBeNull();
  });

  it("omits isPrivate and honors a custom limit", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ plots: [], nextCursor: "next" }) },
    ]);

    const result = await resource.list({
      status: "PRERELEASE",
      limit: 30,
    });

    expect(result.nextCursor).toBe("next");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/creator?limit=30` +
        "&orderBy.property=UPDATED_AT&orderBy.direction=DESC" +
        "&status=PRERELEASE&modes=STORY_CHAT%2CVISUAL_NOVEL",
    );
  });

  it("creates a plot with no body", async () => {
    const { mock, resource } = setup([{ body: JSON.stringify(PLOT) }]);

    const result = await resource.create();

    expect(result).toEqual(PLOT);
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(`${TEST_BASE_URL}/v1/plots`);
    expect(mock.calls[0]!.body).toBeNull();
    expect(mock.calls[0]!.headers["Content-Type"]).toBe("application/json");
  });

  it("gets a creator plot", async () => {
    const { mock, resource } = setup([{ body: JSON.stringify(PLOT) }]);

    const result = await resource.get("plot-1");

    expect(result).toEqual(PLOT);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/plot-1/creator`,
    );
  });

  it("gets plot dashboard stats with the default WEEK duration", async () => {
    const { mock, resource } = setup([{ body: JSON.stringify(PLOT_STATS) }]);

    const result = await resource.getStats("plot-1");

    expect(result).toEqual(PLOT_STATS);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/creators/dashboard/plots/plot-1/stats?duration=WEEK`,
    );
    expect(mock.calls[0]!.body).toBeNull();
    expect(mock.calls[0]!.headers["Content-Type"]).toBeUndefined();
  });

  it("requests MONTH stats and encodes the plot id", async () => {
    const { mock, resource } = setup([{ body: JSON.stringify(PLOT_STATS) }]);

    await resource.getStats("plot/1", { duration: "MONTH" });

    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/creators/dashboard/plots/plot%2F1/stats?duration=MONTH`,
    );
  });

  it("gets the story settings from the draft", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify(PLOT_WITH_SETTINGS) },
    ]);

    const result = await resource.getSettings("plot-1");

    expect(result).toEqual(STORY_SETTINGS);
    expect(mock.calls).toHaveLength(1);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/plot-1/creator`,
    );
    expect(mock.calls[0]!.body).toBeNull();
  });

  it("gets nulls when the draft has no settings", async () => {
    const { resource } = setup([
      { body: JSON.stringify(PLOT) },
      { body: JSON.stringify({ ...PLOT, draft: null }) },
    ]);

    await expect(resource.getSettings("plot-1")).resolves.toEqual({
      stylePreset: null,
      infoBoxSetting: null,
      cyoaSetting: null,
    });
    await expect(resource.getSettings("plot-1")).resolves.toEqual({
      stylePreset: null,
      infoBoxSetting: null,
      cyoaSetting: null,
    });
  });

  it("updates all three settings in one PATCH without a GET", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify(PLOT_WITH_SETTINGS) },
    ]);

    const result = await resource.updateSettings("plot-1", STORY_SETTINGS);

    expect(result).toEqual(PLOT_WITH_SETTINGS);
    expect(mock.calls.map((call) => call.method)).toEqual(["PATCH"]);
    expect(mock.calls[0]!.url).toBe(`${TEST_BASE_URL}/v1/plots/plot-1`);
    expect(mock.json(0)).toEqual(STORY_SETTINGS);
  });

  it("fills missing settings from a GET when the update is partial", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify(PLOT_WITH_SETTINGS) },
      { body: JSON.stringify(PLOT_WITH_SETTINGS) },
    ]);

    await resource.updateSettings("plot-1", { stylePreset: null });

    expect(mock.calls.map((call) => call.method)).toEqual(["GET", "PATCH"]);
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/plot-1/creator`,
    );
    expect(mock.json(1)).toEqual({
      stylePreset: null,
      infoBoxSetting: STORY_SETTINGS.infoBoxSetting,
      cyoaSetting: STORY_SETTINGS.cyoaSetting,
    });
  });

  it("uses current settings instead of a GET", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify(PLOT_WITH_SETTINGS) },
    ]);

    await resource.updateSettings(
      "plot-1",
      { infoBoxSetting: null },
      { current: STORY_SETTINGS },
    );

    expect(mock.calls.map((call) => call.method)).toEqual(["PATCH"]);
    expect(mock.json(0)).toEqual({
      stylePreset: STORY_SETTINGS.stylePreset,
      infoBoxSetting: null,
      cyoaSetting: STORY_SETTINGS.cyoaSetting,
    });
  });

  it("setStylePreset(null) sends all three keys", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify(PLOT_WITH_SETTINGS) },
    ]);

    await resource.setStylePreset("plot-1", null, {
      current: STORY_SETTINGS,
    });

    expect(mock.calls.map((call) => call.method)).toEqual(["PATCH"]);
    expect(mock.calls[0]!.url).toBe(`${TEST_BASE_URL}/v1/plots/plot-1`);
    expect(mock.json(0)).toEqual({ ...STORY_SETTINGS, stylePreset: null });
  });

  it("setStylePreset strips undefined keys", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify(PLOT_WITH_SETTINGS) },
    ]);
    const preset: DraftStylePreset = {
      difficulty: "NIGHTMARE",
      pacing: undefined,
      moods: ["HORROR"],
    };

    await resource.setStylePreset("plot-1", preset, {
      current: STORY_SETTINGS,
    });

    expect(mock.calls.map((call) => call.method)).toEqual(["PATCH"]);
    expect(mock.json(0)).toEqual({
      stylePreset: {
        difficulty: "NIGHTMARE",
        moods: ["HORROR"],
      },
      infoBoxSetting: STORY_SETTINGS.infoBoxSetting,
      cyoaSetting: STORY_SETTINGS.cyoaSetting,
    });
  });

  it("updateSettings rejects an unknown enum value without a request", async () => {
    const { mock, resource } = setup();

    await expect(
      resource.updateSettings("plot-1", {
        stylePreset: {
          // @ts-expect-error "EXPERT" is not a StoryDifficulty
          difficulty: "EXPERT",
        },
      }),
    ).rejects.toBeInstanceOf(ZetaValidationError);

    expect(mock.calls).toHaveLength(0);
  });

  it("updateSettings rejects an unknown key without a request", async () => {
    const { mock, resource } = setup();
    const preset = { customFlag: true } as unknown as DraftStylePreset;

    await expect(
      resource.updateSettings("plot-1", { stylePreset: preset }),
    ).rejects.toThrow(/stylePreset\.customFlag: unknown key/);

    expect(mock.calls).toHaveLength(0);
  });

  it("setStylePreset rejects an unknown value without a GET", async () => {
    const { mock, resource } = setup();
    const preset = {
      storytellingStyle: "SOME_FUTURE_STYLE",
    } as unknown as DraftStylePreset;

    await expect(
      resource.setStylePreset("plot-1", preset),
    ).rejects.toThrow(/stylePreset\.storytellingStyle/);

    expect(mock.calls).toHaveLength(0);
  });

  it("updateSettings rejects an unknown CYOA type without a request", async () => {
    const { mock, resource } = setup();
    const cyoaSetting = {
      enabled: true,
      type: "FREETEXT",
    } as unknown as PlotStorySettings["cyoaSetting"];

    await expect(
      resource.updateSettings("plot-1", { cyoaSetting }),
    ).rejects.toThrow(/cyoaSetting\.type/);

    expect(mock.calls).toHaveLength(0);
  });

  it("setStylePreset reads the settings first without current", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ ...PLOT, draft: null }) },
      { body: JSON.stringify(PLOT_WITH_SETTINGS) },
    ]);

    await resource.setStylePreset("plot-1", { difficulty: "EASY" });

    expect(mock.calls.map((call) => call.method)).toEqual(["GET", "PATCH"]);
    expect(mock.json(1)).toEqual({
      stylePreset: { difficulty: "EASY" },
      infoBoxSetting: null,
      cyoaSetting: null,
    });
  });

  it("patches a section", async () => {
    const { mock, resource } = setup([{ body: JSON.stringify(PLOT) }]);

    await resource.patch("plot-1", { name: "Renamed" });

    expect(mock.calls[0]!.method).toBe("PATCH");
    expect(mock.calls[0]!.url).toBe(`${TEST_BASE_URL}/v1/plots/plot-1`);
    expect(mock.json(0)).toEqual({ name: "Renamed" });
    expect(mock.calls[0]!.headers["Content-Type"]).toBe("application/json");
  });

  it("puts the full publish body", async () => {
    const { mock, resource } = setup([{ body: JSON.stringify(PLOT) }]);
    const body = { plotId: "plot-1", name: "My plot", hashtags: [] };

    await resource.put("plot-1", body);

    expect(mock.calls[0]!.method).toBe("PUT");
    expect(mock.calls[0]!.url).toBe(`${TEST_BASE_URL}/v1/plots/plot-1`);
    expect(mock.json(0)).toEqual(body);
  });

  it("updates the private flag", async () => {
    const { mock, resource } = setup([{ body: JSON.stringify(PLOT) }]);

    await resource.setPrivate("plot-1", true);

    expect(mock.calls[0]!.method).toBe("PATCH");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/plot-1/private`,
    );
    expect(mock.json(0)).toEqual({ isPrivate: true });
  });

  it("sets the plot status", async () => {
    const { mock, resource } = setup([{ body: JSON.stringify(PLOT) }]);

    await resource.setStatus("plot-1", "DELETE");

    expect(mock.calls[0]!.method).toBe("PATCH");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/plot-1/status`,
    );
    expect(mock.json(0)).toEqual({ status: "DELETE" });
  });

  it("publishes with RELEASE", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ ...PLOT, status: "RELEASE" }) },
    ]);

    const result = await resource.publish("plot-1");

    expect(result.status).toBe("RELEASE");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/plot-1/status`,
    );
    expect(mock.json(0)).toEqual({ status: "RELEASE" });
  });

  it("deletes with DELETE status", async () => {
    const { mock, resource } = setup([{ body: JSON.stringify(DELETED_PLOT) }]);

    const result = await resource.delete("plot-1");

    expect(result.status).toBe("DELETED");
    expect(mock.calls[0]!.method).toBe("PATCH");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/plot-1/status`,
    );
    expect(mock.json(0)).toEqual({ status: "DELETE" });
  });

  it("checks a plot name and unwraps warnKeywords", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ warnKeywords: ["bad", "worse"] }) },
    ]);

    const result = await resource.checkName("hello world");

    expect(result).toEqual(["bad", "worse"]);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/check-name?name=hello%20world`,
    );
  });

  it("returns [] for a clean plot name", async () => {
    const { resource } = setup([
      { body: JSON.stringify({ warnKeywords: null }) },
    ]);

    await expect(resource.checkName("clean")).resolves.toEqual([]);
  });

  it("tests keywords and returns the boolean", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ hasAbusingKeyword: true }) },
    ]);

    const result = await resource.testKeywords(
      "ABUSING_PLOT_PROMPT",
      "some text",
    );

    expect(result).toBe(true);
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(`${TEST_BASE_URL}/v1/keywords/test`);
    expect(mock.json(0)).toEqual({
      type: "ABUSING_PLOT_PROMPT",
      text: "some text",
    });
  });

  it("deleteAndVerify resolves after two confirming GETs", async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const { mock, resource } = setup([
      { body: JSON.stringify(DELETED_PLOT) },
      { body: JSON.stringify(DELETED_PLOT) },
      { body: JSON.stringify(DELETED_PLOT) },
    ]);

    await resource.deleteAndVerify("plot-1", { sleep });

    expect(mock.calls.map((call) => call.method)).toEqual([
      "PATCH",
      "GET",
      "GET",
    ]);
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/plot-1/status`,
    );
    expect(mock.calls[1]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/plot-1/creator`,
    );
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep).toHaveBeenCalledWith(2000);
  });

  it("deleteAndVerify treats a 404 DELETE/GET as already gone", async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const notFound = {
      status: 404,
      body: JSON.stringify({ code: "NOT_FOUND", message: "gone" }),
    };
    const { mock, resource } = setup([notFound, notFound, notFound]);

    await resource.deleteAndVerify("plot-1", { sleep });

    expect(mock.calls).toHaveLength(3);
    expect(mock.calls[0]!.method).toBe("PATCH");
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(sleep).toHaveBeenCalledWith(2000);
  });

  it("deleteAndVerify retries with backoff and throws when still present", async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const released = { ...PLOT, status: "RELEASE" };
    const { mock, resource } = setup([
      { body: JSON.stringify(released) },
      { body: JSON.stringify(released) },
      { body: JSON.stringify(released) },
      { body: JSON.stringify(released) },
      { body: JSON.stringify(released) },
      { body: JSON.stringify(released) },
    ]);

    await expect(
      resource.deleteAndVerify("plot-1", { sleep }),
    ).rejects.toBeInstanceOf(ZetaError);

    expect(mock.calls).toHaveLength(6);
    expect(mock.calls.filter((call) => call.method === "PATCH")).toHaveLength(3);
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([2000, 4000]);
  });
});
