import { describe, expect, it } from "vitest";
import { DiscoveryResource } from "../../src/resources/discovery.js";
import { TEST_BASE_URL, createTestHttp } from "../helpers/client.js";
import { makeAccessToken } from "../helpers/jwt.js";
import { createMockFetch } from "../helpers/mock-fetch.js";

const TOKEN = makeAccessToken(60 * 60 * 1000);

function setup(body: unknown) {
  const mock = createMockFetch([{ body: JSON.stringify(body) }]);
  const { http } = createTestHttp({ mock, accessToken: TOKEN });
  return { mock, discovery: new DiscoveryResource(http) };
}

function setupWithGender(body: unknown, gender: string) {
  const mock = createMockFetch([{ body: JSON.stringify(body) }]);
  const { http } = createTestHttp({ mock, accessToken: TOKEN, gender });
  return { mock, discovery: new DiscoveryResource(http) };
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

describe("DiscoveryResource", () => {
  it("getHome defaults to limit 16 and no cursor", async () => {
    const home = { plots: [{ id: "plot-1", name: "P" }], nextCursor: "next" };
    const { mock, discovery } = setup(home);

    await expect(discovery.getHome()).resolves.toEqual(home);
    expectGet(mock, "/v1/infinite-plots?limit=16");
  });

  it("getHome passes limit and an encoded cursor", async () => {
    const { mock, discovery } = setup({ plots: [] });

    await discovery.getHome({ limit: 20, cursor: "a b:c" });

    expectGet(mock, "/v1/infinite-plots?limit=20&cursor=a%20b%3Ac");
  });

  it("getSpecialCuration returns the curation", async () => {
    const curation = { plots: [], banners: [{ id: "b1", imageUrl: "x" }] };
    const { mock, discovery } = setup(curation);

    await expect(discovery.getSpecialCuration()).resolves.toEqual(curation);
    expectGet(mock, "/v1/special-curation");
  });

  it("getBanners returns the raw body", async () => {
    const { mock, discovery } = setup([{ id: "b1", imageUrl: "x" }]);

    await expect(discovery.getBanners()).resolves.toEqual([
      { id: "b1", imageUrl: "x" },
    ]);
    expectGet(mock, "/v1/banners");
  });

  it("getPopups returns the raw body", async () => {
    const { mock, discovery } = setup({ popups: [] });

    await expect(discovery.getPopups()).resolves.toEqual({ popups: [] });
    expectGet(mock, "/v1/popups");
  });

  it("getFeatureFlag URL-encodes the name", async () => {
    const flag = { enabled: true, name: "new home" };
    const { mock, discovery } = setup(flag);

    await expect(discovery.getFeatureFlag("new home")).resolves.toEqual(flag);
    expectGet(mock, "/v1/feature-flags/new%20home");
  });

  it("getGenreRanking returns the genres", async () => {
    const ranking = { genres: [{ id: "g1", name: "Fantasy", rank: 1, plotCount: 10 }] };
    const { mock, discovery } = setup(ranking);

    await expect(discovery.getGenreRanking()).resolves.toEqual(ranking);
    expectGet(mock, "/v1/genres/ranking");
  });

  it("getRanking uses the reference defaults", async () => {
    const ranking = { rankings: [{ id: "plot-1", name: "P" }], roomId: "room-1" };
    const { mock, discovery } = setup(ranking);

    await expect(discovery.getRanking()).resolves.toEqual(ranking);
    expectGet(
      mock,
      "/v1/plots/ranking?limit=20&gender=MALE&type=BEST&filterType=GENRE&filterValues=all",
    );
  });

  it("getRanking uses the stored gender before falling back to MALE", async () => {
    const { mock, discovery } = setupWithGender({ rankings: [] }, "female");

    await discovery.getRanking();

    expectGet(
      mock,
      "/v1/plots/ranking?limit=20&gender=FEMALE&type=BEST&filterType=GENRE&filterValues=all",
    );
  });

  it("getRanking prefers an explicit gender over the stored one", async () => {
    const { mock, discovery } = setupWithGender({ rankings: [] }, "FEMALE");

    await discovery.getRanking({ gender: "MALE" });

    expectGet(
      mock,
      "/v1/plots/ranking?limit=20&gender=MALE&type=BEST&filterType=GENRE&filterValues=all",
    );
  });

  it("getRanking translates TREND and passes the filters", async () => {
    const { mock, discovery } = setup({ rankings: [] });

    await discovery.getRanking({
      type: "TREND",
      limit: 100,
      gender: "FEMALE",
      filterValues: "fantasy,romance",
    });

    expectGet(
      mock,
      "/v1/plots/ranking?limit=100&gender=FEMALE&type=TRENDING&filterType=GENRE&filterValues=fantasy%2Cromance",
    );
  });

  it("getLikedPlots defaults to limit 30", async () => {
    const liked = { plots: [{ id: "plot-1", name: "P" }], nextCursor: "n" };
    const { mock, discovery } = setup(liked);

    await expect(discovery.getLikedPlots()).resolves.toEqual(liked);
    expectGet(mock, "/v1/plots/liked?limit=30");
  });

  it("getLikedPlots accepts an explicit limit", async () => {
    const { mock, discovery } = setup({ plots: [] });

    await discovery.getLikedPlots(5);

    expectGet(mock, "/v1/plots/liked?limit=5");
  });

  it("getSimilarPlots defaults to limit 12", async () => {
    const similar = { plots: [{ id: "plot-2", name: "Q" }] };
    const { mock, discovery } = setup(similar);

    await expect(discovery.getSimilarPlots("plot-1")).resolves.toEqual(similar);
    expectGet(mock, "/v1/plots/plot-1/similar-plots?limit=12");
  });
});
