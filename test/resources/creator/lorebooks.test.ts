import { describe, expect, it } from "vitest";
import { CreatorLorebooksResource } from "../../../src/resources/creator/lorebooks.js";
import { createTestHttp, TEST_BASE_URL } from "../../helpers/client.js";
import { makeAccessToken } from "../../helpers/jwt.js";
import { createMockFetch } from "../../helpers/mock-fetch.js";
import type { ScriptedResponse } from "../../helpers/mock-fetch.js";

const LIST_ITEM = {
  lorebook: { id: "lb-1", title: "World", description: "lore" },
  coverImageUrl: "https://img/cover.jpg",
};

function setup(responses: ScriptedResponse[] = []) {
  const mock = createMockFetch(responses);
  const { http } = createTestHttp({
    mock,
    accessToken: makeAccessToken(60 * 60 * 1000),
  });
  return { mock, resource: new CreatorLorebooksResource(http) };
}

describe("CreatorLorebooksResource", () => {
  it("lists recommendations with the default limit", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ lorebooks: [LIST_ITEM], nextCursor: null }) },
    ]);

    const result = await resource.recommendations();

    expect(result).toEqual({ lorebooks: [LIST_ITEM], nextCursor: null });
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/lorebooks/discovery/recommend?limit=20`,
    );
  });

  it("passes a custom limit and cursor", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ lorebooks: [], nextCursor: "next" }) },
    ]);

    const result = await resource.recommendations({
      limit: 5,
      cursor: "c1",
    });

    expect(result.nextCursor).toBe("next");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v1/lorebooks/discovery/recommend?limit=5&cursor=c1`,
    );
  });

  it("gets one lorebook", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ id: "lb-1", title: "World" }) },
    ]);

    const result = await resource.detail("lb-1");

    expect(result).toEqual({ id: "lb-1", title: "World" });
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(`${TEST_BASE_URL}/v1/lorebooks/lb-1`);
  });
});
