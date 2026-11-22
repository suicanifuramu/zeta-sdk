import { describe, expect, it } from "vitest";
import { SearchResource } from "../../src/resources/search.js";
import { TEST_BASE_URL, createTestHttp } from "../helpers/client.js";
import { makeAccessToken } from "../helpers/jwt.js";
import { createMockFetch } from "../helpers/mock-fetch.js";

const TOKEN = makeAccessToken(60 * 60 * 1000);

function setup(body: unknown) {
  const mock = createMockFetch([{ body: JSON.stringify(body) }]);
  const { http } = createTestHttp({ mock, accessToken: TOKEN });
  return { mock, search: new SearchResource(http) };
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

describe("SearchResource", () => {
  it("plots uses the reference defaults", async () => {
    const response = {
      items: [{ type: "PLOT", plot: { id: "plot-1", name: "P" } }],
      nextCursor: "next",
      requestId: "req-1",
    };
    const { mock, search } = setup(response);

    await expect(search.plots("cat")).resolves.toEqual(response);
    expectGet(mock, "/v2/plots/search?keyword=cat&order=RECOMMENDED&limit=18");
  });

  it("plots passes order, limit, cursor and source", async () => {
    const { mock, search } = setup({ items: [] });

    await search.plots("cat", {
      order: "LATEST",
      limit: 5,
      cursor: "c1",
      source: "RELATED",
    });

    expectGet(
      mock,
      "/v2/plots/search?keyword=cat&order=LATEST&limit=5&cursor=c1&source=RELATED",
    );
  });

  it("count returns the count", async () => {
    const { mock, search } = setup({ count: 42 });

    await expect(search.count("cat")).resolves.toBe(42);
    expectGet(mock, "/v2/plots/search/plot-count?keyword=cat");
  });

  it("count returns 0 when the response has no count", async () => {
    const { mock, search } = setup({});

    await expect(search.count("cat")).resolves.toBe(0);
    expectGet(mock, "/v2/plots/search/plot-count?keyword=cat");
  });

  it("suggestions uses the web client headers and drops empty hashtags", async () => {
    const { mock, search } = setup({
      hashtags: [{ hashtag: "cat", count: 3 }, { hashtag: "" }, {}],
    });

    await expect(search.suggestions("ca")).resolves.toEqual([
      { hashtag: "cat", count: 3 },
    ]);
    expectGet(mock, "/v1/plots/search/autocomplete?keyword=ca");
    expect(mock.calls[0]!.headers["x-client-type"]).toBe("web");
    expect(mock.calls[0]!.headers["x-device-type"]).toBe("pc_web");
  });

  it("hashtags keeps the app headers and returns the strings", async () => {
    const { mock, search } = setup({
      hashtags: [{ hashtag: "cat", count: 3 }, { hashtag: "cafe" }],
    });

    await expect(search.hashtags("ca")).resolves.toEqual(["cat", "cafe"]);
    expectGet(mock, "/v1/plots/search/autocomplete?keyword=ca");
    expect(mock.calls[0]!.headers["x-client-type"]).toBe("app");
    expect(mock.calls[0]!.headers["x-device-type"]).toBe("android");
  });
});
