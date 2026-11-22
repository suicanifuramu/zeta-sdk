import { describe, expect, it, vi } from "vitest";
import { ZetaAuthError } from "../../src/core/errors.js";
import { TokenManager } from "../../src/core/tokens.js";
import { MemoryTokenStore } from "../../src/core/storage.js";
import { makeAccessToken } from "../helpers/jwt.js";
import { createMockFetch } from "../helpers/mock-fetch.js";
import {
  createTestHttp,
  TEST_BASE_URL,
  TEST_DEVICE_ID,
} from "../helpers/client.js";

describe("TokenManager", () => {
  it("returns an access token with more than 30 seconds left without refreshing", async () => {
    const mock = createMockFetch();
    const { tokens } = createTestHttp({
      mock,
      accessToken: makeAccessToken(5 * 60 * 1000),
      refreshToken: "refresh-fake",
    });

    const token = await tokens.ensureAccessToken();

    expect(token).toContain(".");
    expect(mock.calls).toHaveLength(0);
  });

  it("refreshes when the access token expires within 30 seconds", async () => {
    const next = makeAccessToken(60 * 60 * 1000);
    const mock = createMockFetch([{ body: JSON.stringify({ accessToken: next }) }]);
    const { tokens } = createTestHttp({
      mock,
      accessToken: makeAccessToken(20 * 1000),
      refreshToken: "refresh-fake",
    });

    expect(await tokens.ensureAccessToken()).toBe(next);
    expect(mock.calls).toHaveLength(1);
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(`${TEST_BASE_URL}/v1/auth/tokens`);
  });

  it("posts the documented refresh body and headers without Authorization", async () => {
    const mock = createMockFetch([
      { body: JSON.stringify({ accessToken: makeAccessToken(60 * 60 * 1000) }) },
    ]);
    const { tokens } = createTestHttp({
      mock,
      refreshToken: "refresh-fake-secret",
    });

    await tokens.refresh({ force: true });

    const call = mock.calls[0]!;
    expect(call.method).toBe("POST");
    expect(call.url).toBe(`${TEST_BASE_URL}/v1/auth/tokens`);
    expect(call.headers.Authorization).toBeUndefined();
    expect(call.headers["Content-Type"]).toBe("application/json");
    expect(call.headers["x-sticky"]).toBe(TEST_DEVICE_ID);
    expect(mock.json(0)).toEqual({
      deviceId: TEST_DEVICE_ID,
      type: "refresh",
      refreshToken: "refresh-fake-secret",
    });
  });

  it("single-flights N concurrent refreshes into one request", async () => {
    const mock = createMockFetch([
      { body: JSON.stringify({ accessToken: makeAccessToken(60 * 60 * 1000) }) },
    ]);
    const { tokens } = createTestHttp({
      mock,
      refreshToken: "refresh-fake",
    });

    const results = await Promise.all(
      Array.from({ length: 8 }, () => tokens.refresh({ force: true })),
    );

    expect(new Set(results).size).toBe(1);
    expect(mock.calls).toHaveLength(1);
  });

  it("does not refresh when not forced and more than 10 minutes remain", async () => {
    const current = makeAccessToken(20 * 60 * 1000);
    const mock = createMockFetch();
    const { tokens } = createTestHttp({
      mock,
      accessToken: current,
      refreshToken: "refresh-fake",
    });

    expect(await tokens.refresh()).toBe(current);
    expect(mock.calls).toHaveLength(0);
  });

  it("does refresh when not forced and less than 10 minutes remain", async () => {
    const next = makeAccessToken(60 * 60 * 1000);
    const mock = createMockFetch([{ body: JSON.stringify({ accessToken: next }) }]);
    const { tokens } = createTestHttp({
      mock,
      accessToken: makeAccessToken(5 * 60 * 1000),
      refreshToken: "refresh-fake",
    });

    expect(await tokens.refresh()).toBe(next);
    expect(mock.calls).toHaveLength(1);
  });

  it("stores a rotated refresh token and calls onTokens", async () => {
    const next = makeAccessToken(60 * 60 * 1000);
    const onTokens = vi.fn();
    const mock = createMockFetch([
      {
        body: JSON.stringify({
          accessToken: next,
          refreshToken: "refresh-rotated-fake",
        }),
      },
    ]);
    const { tokens } = createTestHttp({
      mock,
      refreshToken: "refresh-old-fake",
      onTokens,
    });

    await tokens.refresh({ force: true });

    expect(tokens.getAccessToken()).toBe(next);
    expect(tokens.getRefreshToken()).toBe("refresh-rotated-fake");
    expect(onTokens).toHaveBeenCalledWith({
      accessToken: next,
      refreshToken: "refresh-rotated-fake",
    });
  });

  it("keeps the old refresh token when the response does not rotate it", async () => {
    const next = makeAccessToken(60 * 60 * 1000);
    const onTokens = vi.fn();
    const mock = createMockFetch([{ body: JSON.stringify({ accessToken: next }) }]);
    const { tokens } = createTestHttp({
      mock,
      refreshToken: "refresh-keep-fake",
      onTokens,
    });

    await tokens.refresh({ force: true });

    expect(tokens.getRefreshToken()).toBe("refresh-keep-fake");
    expect(onTokens).toHaveBeenCalledWith({
      accessToken: next,
      refreshToken: "refresh-keep-fake",
    });
  });

  it.each([
    [
      "throws",
      (): void => {
        throw new Error("disk full");
      },
    ],
    ["rejects", (): Promise<void> => Promise.reject(new Error("disk full"))],
  ])(
    "keeps the refresh successful when onTokens %s",
    async (_label, handler) => {
      const next = makeAccessToken(60 * 60 * 1000);
      const warn = vi.fn();
      const onTokens = vi.fn(handler);
      const mock = createMockFetch([
        {
          body: JSON.stringify({
            accessToken: next,
            refreshToken: "refresh-rotated-fake",
          }),
        },
      ]);
      const { tokens } = createTestHttp({
        mock,
        refreshToken: "refresh-old-fake",
        onTokens,
        logger: { warn },
      });

      await expect(tokens.refresh({ force: true })).resolves.toBe(next);

      expect(onTokens).toHaveBeenCalledTimes(1);
      expect(tokens.getAccessToken()).toBe(next);
      expect(tokens.getRefreshToken()).toBe("refresh-rotated-fake");
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]![0])).toContain("onTokens");
    },
  );

  it.each([401, 403])(
    "clears both tokens and throws ZetaAuthError on %i",
    async (status) => {
      const mock = createMockFetch([
        { status, body: JSON.stringify({ code: "UNAUTHORIZED" }) },
      ]);
      const { tokens } = createTestHttp({
        mock,
        accessToken: makeAccessToken(60 * 60 * 1000),
        refreshToken: "refresh-fake",
      });

      await expect(tokens.refresh({ force: true })).rejects.toBeInstanceOf(
        ZetaAuthError,
      );
      expect(tokens.getAccessToken()).toBeNull();
      expect(tokens.getRefreshToken()).toBeNull();
    },
  );

  it("throws ZetaAuthError but keeps tokens on a 500 refresh response", async () => {
    const mock = createMockFetch([{ status: 500, body: "boom" }]);
    const { tokens } = createTestHttp({
      mock,
      accessToken: makeAccessToken(60 * 60 * 1000),
      refreshToken: "refresh-fake",
    });

    await expect(tokens.refresh({ force: true })).rejects.toBeInstanceOf(
      ZetaAuthError,
    );
    expect(tokens.getRefreshToken()).toBe("refresh-fake");
  });

  it("throws ZetaAuthError when accessToken is missing from the response", async () => {
    const mock = createMockFetch([{ body: JSON.stringify({ ok: true }) }]);
    const { tokens } = createTestHttp({
      mock,
      refreshToken: "refresh-fake",
    });

    await expect(tokens.refresh({ force: true })).rejects.toThrow(
      "accessToken is missing in response",
    );
  });

  it("throws ZetaAuthError without a network call when no refresh token exists", async () => {
    const mock = createMockFetch();
    const { tokens } = createTestHttp({ mock });

    await expect(tokens.refresh()).rejects.toBeInstanceOf(ZetaAuthError);
    expect(mock.calls).toHaveLength(0);
  });

  it("reports auth state from the JWT claims", () => {    const accessToken = makeAccessToken(60 * 60 * 1000, {
      uid: "user-fake",
      tz: "Asia/Tokyo",
      cty: "JP",
    });
    const manager = new TokenManager({
      deviceId: "device-fake-0001",
      store: new MemoryTokenStore({
        accessToken,
        refreshToken: "refresh-fake",
      }),
      fetch: createMockFetch().fetch,
      baseUrl: TEST_BASE_URL,
      commonHeaders: () => ({}),
    });

    const state = manager.getState();
    expect(state.hasAccessToken).toBe(true);
    expect(state.hasRefreshToken).toBe(true);
    expect(state.deviceId).toBe("device-fake-0001");
    expect(state.userId).toBe("user-fake");
    expect(state.timezone).toBe("Asia/Tokyo");
    expect(state.country).toBe("JP");
    expect(state.expiresAt).toBeGreaterThan(Date.now());
    expect(state.expiresInSeconds).toBeGreaterThan(3500);
    expect(state.gender).toBe("");
  });
});
