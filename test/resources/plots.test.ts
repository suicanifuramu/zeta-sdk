import { describe, expect, it } from "vitest";
import { PlotsResource } from "../../src/resources/plots.js";
import { TEST_BASE_URL, createTestHttp } from "../helpers/client.js";
import { makeAccessToken } from "../helpers/jwt.js";
import { createMockFetch } from "../helpers/mock-fetch.js";

const TOKEN = makeAccessToken(60 * 60 * 1000);

function setup(body: unknown) {
  const mock = createMockFetch([{ body: JSON.stringify(body) }]);
  const { http } = createTestHttp({ mock, accessToken: TOKEN });
  return { mock, plots: new PlotsResource(http) };
}

function expectGet(
  mock: ReturnType<typeof createMockFetch>,
  url: string,
): void {
  const call = mock.calls[0]!;
  expect(call.method).toBe("GET");
  expect(call.url).toBe(`${TEST_BASE_URL}${url}`);
  expect(call.body).toBeNull();
  expect(call.headers.Authorization).toBe(`Bearer ${TOKEN}`);
}

describe("PlotsResource", () => {
  it("get requests the plot detail", async () => {
    const plot = {
      id: "plot-1",
      name: "Story",
      longDescription: "Long",
      characters: [{ id: "char-1", name: "A" }],
    };
    const { mock, plots } = setup(plot);

    await expect(plots.get("plot-1")).resolves.toEqual(plot);
    expectGet(mock, "/v1/plots/plot-1");
  });

  it("getImages returns the raw gallery body", async () => {
    const images = [{ id: "img-1", url: "https://img.invalid/1", type: "COVER", order: 0 }];
    const { mock, plots } = setup(images);

    await expect(plots.getImages("plot-1")).resolves.toEqual(images);
    expectGet(mock, "/v2/plots/plot-1/images");
  });

  it("getCharacterImages returns the image list", async () => {
    const images = {
      images: [{ imageUrl: "https://img.invalid/1", aspectRatio: 0.75 }],
    };
    const { mock, plots } = setup(images);

    await expect(plots.getCharacterImages("plot-1", "char-1")).resolves.toEqual(
      images,
    );
    expectGet(mock, "/v2/plots/plot-1/characters/char-1/images");
  });
});
