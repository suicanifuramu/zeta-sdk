import { describe, expect, it } from "vitest";
import { RecommendationsResource } from "../../src/resources/recommendations.js";
import { makeAccessToken } from "../helpers/jwt.js";
import { TEST_BASE_URL, createTestHttp } from "../helpers/client.js";
import { createMockFetch } from "../helpers/mock-fetch.js";
import type { ScriptedResponse } from "../helpers/mock-fetch.js";

const TOKEN = makeAccessToken(60 * 60 * 1000);

function setup(responses: ScriptedResponse[]) {
  const mock = createMockFetch(responses);
  const { http } = createTestHttp({ mock, accessToken: TOKEN });
  return { mock, recommendations: new RecommendationsResource(http) };
}

function url(path: string): string {
  return `${TEST_BASE_URL}${path}`;
}

describe("RecommendationsResource", () => {
  it("gets recommended replies", async () => {
    const body = {
      isAbusing: false,
      recommendedMessages: [{ replies: [{ text: "hello" }] }],
    };
    const { mock, recommendations } = setup([{ body: JSON.stringify(body) }]);

    const result = await recommendations.get("room-1");

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(
      url("/v1/rooms/room-1/recommended-messages"),
    );
    expect(mock.calls[0]!.body).toBeNull();
  });

  it("refreshes the recommendations with no body", async () => {
    const body = { success: true, count: 3 };
    const { mock, recommendations } = setup([{ body: JSON.stringify(body) }]);

    const result = await recommendations.refresh("room-1");

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(
      url("/v1/rooms/room-1/recommended-messages/multiple"),
    );
    expect(mock.calls[0]!.body).toBeNull();
    expect(mock.calls[0]!.headers["Content-Type"]).toBe("application/json");
  });

  it("gets the recommendation quota", async () => {
    const body = { remainCount: 8, totalCount: 10, resetAt: "2026-01-01" };
    const { mock, recommendations } = setup([{ body: JSON.stringify(body) }]);

    const result = await recommendations.quota();

    expect(result).toEqual(body);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(url("/v1/recommended-messages/quota"));
  });
});
