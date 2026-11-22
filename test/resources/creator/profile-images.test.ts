import { describe, expect, it, vi } from "vitest";
import { ZetaApiError, ZetaError } from "../../../src/core/errors.js";
import { CreatorProfileImagesResource } from "../../../src/resources/creator/profile-images.js";
import { createTestHttp, TEST_BASE_URL } from "../../helpers/client.js";
import { makeAccessToken } from "../../helpers/jwt.js";
import { createMockFetch } from "../../helpers/mock-fetch.js";
import type { ScriptedResponse } from "../../helpers/mock-fetch.js";

const STYLE = {
  id: "style-1",
  model: "zeta",
  name: "Anime",
  price: 4,
  hasDiscount: false,
  thumbnail: "https://img/style.png",
  isZetaModel: true,
  defaultPrompt: null,
  negativePrompt: null,
  enabled: true,
};

const RESULT = {
  id: "result-1",
  prompt: "a cat",
  defaultPrompt: null,
  negativePrompt: null,
  seed: 42,
  style: STYLE,
  imageUrl: "https://img/result.png",
};

function setup(responses: ScriptedResponse[] = []) {
  const mock = createMockFetch(responses);
  const { http } = createTestHttp({
    mock,
    accessToken: makeAccessToken(60 * 60 * 1000),
  });
  return { mock, resource: new CreatorProfileImagesResource(http) };
}

describe("CreatorProfileImagesResource", () => {
  it("lists styles", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ styles: [STYLE] }) },
    ]);

    const result = await resource.styles();

    expect(result).toEqual([STYLE]);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/profile-image/styles`,
    );
  });

  it("registers jobs and returns jobIds", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ jobIds: ["job-1", "job-2"] }) },
    ]);

    const result = await resource.registerJobs("plot-1", {
      prompt: "a cat",
      quantity: 2,
      styleId: "style-1",
      defaultPrompt: "default",
      negativePrompt: "blurry",
    });

    expect(result).toEqual(["job-1", "job-2"]);
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/plot-1/profile-image/job/register`,
    );
    expect(mock.json(0)).toEqual({
      prompt: "a cat",
      quantity: 2,
      styleId: "style-1",
      defaultPrompt: "default",
      negativePrompt: "blurry",
    });
  });

  it("gets a job status", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ status: "IN_PROGRESS" }) },
    ]);

    const result = await resource.getJob("job-1");

    expect(result).toEqual({ status: "IN_PROGRESS" });
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/profile-image/job/job-1`,
    );
  });

  it("lists history with the default limit", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ profileImages: [RESULT], nextCursor: null }) },
    ]);

    const result = await resource.history("plot-1");

    expect(result).toEqual({ profileImages: [RESULT], nextCursor: null });
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/plot-1/profile-image/history?limit=10`,
    );
  });

  it("lists history with a custom limit and cursor", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ profileImages: [], nextCursor: "c2" }) },
    ]);

    await resource.history("plot-1", { limit: 5, cursor: "c1" });

    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/plot-1/profile-image/history?limit=5&cursor=c1`,
    );
  });

  it("lists saved images with the default limit", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ profileImages: [RESULT], nextCursor: null }) },
    ]);

    const result = await resource.saved();

    expect(result.profileImages).toEqual([RESULT]);
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/saved-profile-image/list?limit=20`,
    );
  });

  it("gets one result", async () => {
    const { mock, resource } = setup([{ body: JSON.stringify(RESULT) }]);

    const result = await resource.getResult("result-1");

    expect(result).toEqual(RESULT);
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/plots/profile-image/result-1`,
    );
  });

  it("waitForJob polls until COMPLETE and returns the result", async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const { mock, resource } = setup([
      { body: JSON.stringify({ status: "IN_PROGRESS" }) },
      { body: JSON.stringify({ status: "IN_PROGRESS" }) },
      {
        body: JSON.stringify({
          status: "COMPLETE",
          profileImageResultId: "result-1",
        }),
      },
      { body: JSON.stringify(RESULT) },
    ]);

    const result = await resource.waitForJob("job-1", { sleep });

    expect(result).toEqual(RESULT);
    expect(mock.calls.map((call) => call.url)).toEqual([
      `${TEST_BASE_URL}/v1/plots/profile-image/job/job-1`,
      `${TEST_BASE_URL}/v1/plots/profile-image/job/job-1`,
      `${TEST_BASE_URL}/v1/plots/profile-image/job/job-1`,
      `${TEST_BASE_URL}/v1/plots/profile-image/result-1`,
    ]);
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([1000, 5000, 5000]);
  });

  it("waitForJob fails when generation is restricted", async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const { resource } = setup([
      {
        body: JSON.stringify({
          status: "IN_PROGRESS",
          userStatus: "BLOCKED",
          blockDays: 3,
        }),
      },
    ]);

    await expect(resource.waitForJob("job-1", { sleep })).rejects.toThrow(
      "生成が制限されています（3日）",
    );
  });

  it("waitForJob fails when COMPLETE has no result id", async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const { resource } = setup([
      { body: JSON.stringify({ status: "COMPLETE" }) },
    ]);

    await expect(resource.waitForJob("job-1", { sleep })).rejects.toThrow(
      "生成結果を取得できませんでした",
    );
  });

  it("waitForJob times out after the attempt budget, sleeping after the last check", async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const { mock, resource } = setup([
      { body: JSON.stringify({ status: "IN_PROGRESS" }) },
      { body: JSON.stringify({ status: "IN_PROGRESS" }) },
      { body: JSON.stringify({ status: "IN_PROGRESS" }) },
    ]);

    await expect(
      resource.waitForJob("job-1", { sleep, intervalMs: 10, timeoutMs: 25 }),
    ).rejects.toThrow("生成に時間がかかっています。履歴から後で確認できます");

    expect(mock.calls).toHaveLength(3);
    expect(sleep.mock.calls.map(([ms]) => ms)).toEqual([1000, 10, 10, 10]);
  });

  it("waitForJob wraps a failing poll in a ZetaError with the cause", async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const { resource } = setup([{ status: 500, body: "boom" }]);

    const error = (await resource
      .waitForJob("job-1", { sleep })
      .catch((caught: unknown) => caught)) as ZetaError;

    expect(error).toBeInstanceOf(ZetaError);
    expect(error.message).toBe("生成ジョブの状態を取得できませんでした");
    expect(error.cause).toBeInstanceOf(ZetaApiError);
  });

  it("waitForJob stops immediately when the signal is aborted", async () => {
    const sleep = vi.fn(async (_ms: number) => {});
    const controller = new AbortController();
    controller.abort();
    const { mock, resource } = setup();

    await expect(
      resource.waitForJob("job-1", { sleep, signal: controller.signal }),
    ).rejects.toBeInstanceOf(ZetaError);

    expect(mock.calls).toHaveLength(0);
    expect(sleep).not.toHaveBeenCalled();
  });
});
