import { describe, expect, it, vi } from "vitest";
import {
  ZetaAuthError,
  ZetaTokenPersistError,
} from "../../src/core/errors.js";
import { TokenManager } from "../../src/core/tokens.js";
import { MemoryTokenStore } from "../../src/core/storage.js";
import { makeAccessToken } from "../helpers/jwt.js";
import { createMockFetch } from "../helpers/mock-fetch.js";
import {
  createTestHttp,
  TEST_BASE_URL,
  TEST_DEVICE_ID,
} from "../helpers/client.js";
import { TestTokenStore } from "../helpers/token-store.js";

const HOUR = 60 * 60 * 1000;

function tokenResponse(accessToken: string, refreshToken?: string): {
  body: string;
} {
  return {
    body: JSON.stringify(
      refreshToken === undefined ? { accessToken } : { accessToken, refreshToken },
    ),
  };
}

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
    const next = makeAccessToken(HOUR);
    const mock = createMockFetch([tokenResponse(next, "refresh-next")]);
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
    const mock = createMockFetch([tokenResponse(makeAccessToken(HOUR), "refresh-next")]);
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
    const mock = createMockFetch([tokenResponse(makeAccessToken(HOUR), "refresh-next")]);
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
    const next = makeAccessToken(HOUR);
    const mock = createMockFetch([tokenResponse(next, "refresh-next")]);
    const { tokens } = createTestHttp({
      mock,
      accessToken: makeAccessToken(5 * 60 * 1000),
      refreshToken: "refresh-fake",
    });

    expect(await tokens.refresh()).toBe(next);
    expect(mock.calls).toHaveLength(1);
  });

  it("stores a rotated refresh token and calls onTokens", async () => {
    const next = makeAccessToken(HOUR);
    const onTokens = vi.fn();
    const mock = createMockFetch([tokenResponse(next, "refresh-rotated-fake")]);
    const { tokens } = createTestHttp({
      mock,
      refreshToken: "refresh-old-fake",
      onTokens,
      unsafeEphemeralRefresh: false,
    });

    await tokens.refresh({ force: true });

    expect(tokens.getAccessToken()).toBe(next);
    expect(tokens.getRefreshToken()).toBe("refresh-rotated-fake");
    expect(onTokens).toHaveBeenCalledWith({
      accessToken: next,
      refreshToken: "refresh-rotated-fake",
    });
  });

  it("keeps the old refresh token and warns when the response does not rotate it", async () => {
    const next = makeAccessToken(HOUR);
    const onTokens = vi.fn();
    const warn = vi.fn();
    const mock = createMockFetch([tokenResponse(next)]);
    const { tokens } = createTestHttp({
      mock,
      refreshToken: "refresh-keep-fake",
      onTokens,
      logger: { warn },
    });

    await tokens.refresh({ force: true });

    expect(tokens.getRefreshToken()).toBe("refresh-keep-fake");
    expect(onTokens).toHaveBeenCalledWith({
      accessToken: next,
      refreshToken: "refresh-keep-fake",
    });
    expect(String(warn.mock.calls[0]![0])).toContain("did not include a new refresh token");
  });

  it("throws ZetaAuthError but keeps tokens on a 500 refresh response", async () => {
    const mock = createMockFetch([{ status: 500, body: "boom" }]);
    const { tokens } = createTestHttp({
      mock,
      accessToken: makeAccessToken(HOUR),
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

  it("persists a rotated refresh token even when the access token is missing", async () => {
    const store = new TestTokenStore({ refreshToken: "refresh-old" });
    const mock = createMockFetch([
      { body: JSON.stringify({ refreshToken: "refresh-successor" }) },
    ]);
    const { tokens } = createTestHttp({ mock, store, unsafeEphemeralRefresh: false });

    await expect(tokens.refresh({ force: true })).rejects.toThrow(
      "accessToken is missing in response",
    );
    expect(store.current).toEqual({
      accessToken: null,
      refreshToken: "refresh-successor",
    });
  });

  it("throws ZetaAuthError without a network call when no refresh token exists", async () => {
    const mock = createMockFetch();
    const { tokens } = createTestHttp({ mock });

    await expect(tokens.refresh()).rejects.toBeInstanceOf(ZetaAuthError);
    expect(mock.calls).toHaveLength(0);
  });

  it("reports auth state from the JWT claims", () => {
    const accessToken = makeAccessToken(HOUR, {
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
    expect(state.refreshPolicy).toBe("auto");
    expect(state.persistPending).toBe(false);
  });
});

describe("TokenManager persistence guard", () => {
  it("refuses to refresh with a non-persistent store and no onTokens", async () => {
    const mock = createMockFetch();
    const { tokens } = createTestHttp({
      mock,
      refreshToken: "refresh-fake",
      unsafeEphemeralRefresh: false,
    });

    await expect(tokens.refresh({ force: true })).rejects.toThrow(/single-use/);
    expect(mock.calls).toHaveLength(0);
    expect(tokens.getRefreshToken()).toBe("refresh-fake");
  });

  it("allows the memory store when onTokens persists the rotation", async () => {
    const next = makeAccessToken(HOUR);
    const mock = createMockFetch([tokenResponse(next, "refresh-next")]);
    const { tokens } = createTestHttp({
      mock,
      refreshToken: "refresh-fake",
      onTokens: () => undefined,
      unsafeEphemeralRefresh: false,
    });

    await expect(tokens.refresh({ force: true })).resolves.toBe(next);
  });

  it("allows a persistent store without onTokens", async () => {
    const next = makeAccessToken(HOUR);
    const store = new TestTokenStore({ refreshToken: "refresh-fake" });
    const mock = createMockFetch([tokenResponse(next, "refresh-next")]);
    const { tokens } = createTestHttp({ mock, store, unsafeEphemeralRefresh: false });

    await expect(tokens.refresh({ force: true })).resolves.toBe(next);
    expect(store.current).toEqual({ accessToken: next, refreshToken: "refresh-next" });
  });

  it("does not resolve the refresh before the store save completes", async () => {
    const next = makeAccessToken(HOUR);
    const store = new TestTokenStore({ refreshToken: "refresh-fake" });
    const mock = createMockFetch([tokenResponse(next, "refresh-next")]);
    const { tokens } = createTestHttp({ mock, store, unsafeEphemeralRefresh: false });

    await tokens.refresh({ force: true }).then(() => store.events.push("resolved"));

    expect(store.events.slice(-3)).toEqual(["save:start", "save:end", "resolved"]);
  });
});

describe("TokenManager persist failures", () => {
  it("keeps the rotated tokens in memory and throws ZetaTokenPersistError when save fails", async () => {
    const next = makeAccessToken(HOUR);
    const store = new TestTokenStore({ refreshToken: "refresh-old" });
    store.failSave = new Error("disk full");
    const warn = vi.fn();
    const mock = createMockFetch([tokenResponse(next, "refresh-rotated")]);
    const { tokens } = createTestHttp({
      mock,
      store,
      unsafeEphemeralRefresh: false,
      logger: { warn },
    });

    const error: unknown = await tokens.refresh({ force: true }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ZetaTokenPersistError);
    expect(error).not.toBeInstanceOf(ZetaAuthError);
    const persistError = error as ZetaTokenPersistError;
    expect(persistError.failed).toEqual(["store"]);
    expect(persistError.cause).toBe(store.failSave);
    expect(persistError.tokens).toEqual({
      accessToken: next,
      refreshToken: "refresh-rotated",
    });
    // The secret is reachable but not enumerable / serialized.
    expect(Object.keys(persistError)).not.toContain("tokens");
    expect(JSON.stringify(persistError)).not.toContain("refresh-rotated");

    expect(tokens.getAccessToken()).toBe(next);
    expect(tokens.getRefreshToken()).toBe("refresh-rotated");
    expect(tokens.getState().persistPending).toBe(true);
    expect(store.current.refreshToken).toBe("refresh-old");
    expect(String(warn.mock.calls.at(-1)![0])).toContain("failed to persist");
  });

  it("blocks requests until flush succeeds, without refreshing again", async () => {
    const next = makeAccessToken(HOUR);
    const store = new TestTokenStore({ refreshToken: "refresh-old" });
    store.failSave = new Error("disk full");
    const mock = createMockFetch([tokenResponse(next, "refresh-rotated")]);
    const { tokens, http } = createTestHttp({ mock, store, unsafeEphemeralRefresh: false });

    await expect(tokens.refresh({ force: true })).rejects.toBeInstanceOf(
      ZetaTokenPersistError,
    );

    // Still failing: the API request is not sent.
    await expect(http.request("GET", "/v1/users/me")).rejects.toBeInstanceOf(
      ZetaTokenPersistError,
    );
    await expect(tokens.refresh({ force: true })).rejects.toBeInstanceOf(
      ZetaTokenPersistError,
    );
    expect(mock.calls).toHaveLength(1);

    // Storage recovers: the pending pair is written, then the request runs.
    store.failSave = null;
    mock.queue({ body: JSON.stringify({ ok: true }) });
    await expect(http.request("GET", "/v1/users/me")).resolves.toEqual({ ok: true });
    expect(store.current).toEqual({ accessToken: next, refreshToken: "refresh-rotated" });
    expect(tokens.getState().persistPending).toBe(false);
    expect(mock.calls).toHaveLength(2);
    expect(mock.calls[1]!.headers.Authorization).toBe(`Bearer ${next}`);
  });

  it.each([
    [
      "throws",
      (): void => {
        throw new Error("disk full");
      },
    ],
    ["rejects", (): Promise<void> => Promise.reject(new Error("disk full"))],
  ])("treats an onTokens that %s as a persist failure", async (_label, handler) => {
    const next = makeAccessToken(HOUR);
    const store = new TestTokenStore({ refreshToken: "refresh-old" });
    const onTokens = vi.fn(handler);
    const mock = createMockFetch([tokenResponse(next, "refresh-rotated")]);
    const { tokens } = createTestHttp({
      mock,
      store,
      onTokens,
      unsafeEphemeralRefresh: false,
    });

    const error = await tokens.refresh({ force: true }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ZetaTokenPersistError);
    expect((error as ZetaTokenPersistError).failed).toEqual(["onTokens"]);
    expect(store.saved).toHaveLength(1);

    // flush retries only the failed sink.
    onTokens.mockImplementation(() => undefined);
    await tokens.flush();
    expect(onTokens).toHaveBeenCalledTimes(2);
    expect(onTokens).toHaveBeenLastCalledWith({
      accessToken: next,
      refreshToken: "refresh-rotated",
    });
    expect(store.saved).toHaveLength(1);
    expect(tokens.getState().persistPending).toBe(false);
  });

  it("unblocks after markPersisted", async () => {
    const next = makeAccessToken(HOUR);
    const store = new TestTokenStore({ refreshToken: "refresh-old" });
    store.failSave = new Error("read-only");
    const mock = createMockFetch([tokenResponse(next, "refresh-rotated")]);
    const { tokens } = createTestHttp({ mock, store, unsafeEphemeralRefresh: false });

    await expect(tokens.refresh({ force: true })).rejects.toBeInstanceOf(
      ZetaTokenPersistError,
    );
    tokens.markPersisted();

    await expect(tokens.ensureAccessToken()).resolves.toBe(next);
    expect(mock.calls).toHaveLength(1);
  });
});

describe("TokenManager rejected refresh tokens", () => {
  it.each([401, 403])(
    "forgets the tokens in memory on %i but never deletes them from the store",
    async (status) => {
      const store = new TestTokenStore({
        accessToken: makeAccessToken(HOUR),
        refreshToken: "refresh-dead",
      });
      const mock = createMockFetch([
        { status, body: JSON.stringify({ code: "UNAUTHORIZED" }) },
      ]);
      const { tokens } = createTestHttp({ mock, store, unsafeEphemeralRefresh: false });

      const error = await tokens.refresh({ force: true }).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ZetaAuthError);
      expect((error as ZetaAuthError).status).toBe(status);

      expect(tokens.getAccessToken()).toBeNull();
      expect(tokens.getRefreshToken()).toBeNull();
      expect(store.saved).toHaveLength(0);
      expect(store.current.refreshToken).toBe("refresh-dead");

      // The dead token is not sent again.
      await expect(tokens.refresh({ force: true })).rejects.toThrow(/rejected/);
      expect(mock.calls).toHaveLength(1);
    },
  );

  it("resumes when a new refresh token is stored after a rejection", async () => {
    const next = makeAccessToken(HOUR);
    const store = new TestTokenStore({ refreshToken: "refresh-dead" });
    const mock = createMockFetch([
      { status: 401, body: "{}" },
      tokenResponse(next, "refresh-next"),
    ]);
    const { tokens } = createTestHttp({ mock, store, unsafeEphemeralRefresh: false });

    await expect(tokens.refresh({ force: true })).rejects.toBeInstanceOf(ZetaAuthError);
    store.externalWrite({ refreshToken: "refresh-relogin" });

    await expect(tokens.refresh({ force: true })).resolves.toBe(next);
    expect(mock.json(1)).toMatchObject({ refreshToken: "refresh-relogin" });
  });

  it("retries once with the successor when another client rotated the token without the lock", async () => {
    const next = makeAccessToken(HOUR);
    const store = new TestTokenStore({ refreshToken: "refresh-r1" });
    const mock = createMockFetch([
      { status: 401, body: "{}" },
      tokenResponse(next, "refresh-r3"),
    ]);
    const fetchImpl: typeof fetch = async (input, init) => {
      if (mock.calls.length === 0) {
        // Another process spent r1 and stored r2 while our request was in flight.
        store.externalWrite({ refreshToken: "refresh-r2" });
      }
      return mock.fetch(input, init);
    };
    const tokens = new TokenManager({
      deviceId: TEST_DEVICE_ID,
      store,
      fetch: fetchImpl,
      baseUrl: TEST_BASE_URL,
      commonHeaders: () => ({}),
    });

    await expect(tokens.refresh({ force: true })).resolves.toBe(next);
    expect(mock.json(0)).toMatchObject({ refreshToken: "refresh-r1" });
    expect(mock.json(1)).toMatchObject({ refreshToken: "refresh-r2" });
    expect(store.current.refreshToken).toBe("refresh-r3");
  });
});

describe("TokenManager store coordination", () => {
  it("reloads the store before refreshing and reuses a token stored by another client", async () => {
    const fresh = makeAccessToken(HOUR, { uid: "fresh" });
    const store = new TestTokenStore({
      accessToken: makeAccessToken(10 * 1000),
      refreshToken: "refresh-r1",
    });
    const mock = createMockFetch();
    const { tokens } = createTestHttp({ mock, store, unsafeEphemeralRefresh: false });
    await tokens.load();

    store.externalWrite({ accessToken: fresh, refreshToken: "refresh-r2" });

    await expect(tokens.ensureAccessToken()).resolves.toBe(fresh);
    expect(tokens.getRefreshToken()).toBe("refresh-r2");
    expect(mock.calls).toHaveLength(0);
  });

  it("runs reload, refresh and save inside the store lock", async () => {
    const next = makeAccessToken(HOUR);
    const store = new TestTokenStore({ refreshToken: "refresh-fake", lock: true });
    const mock = createMockFetch([tokenResponse(next, "refresh-next")]);
    const { tokens } = createTestHttp({ mock, store, unsafeEphemeralRefresh: false });
    await tokens.load();
    store.events.length = 0;

    await tokens.refresh({ force: true });

    expect(store.events).toEqual(["lock", "load", "save:start", "save:end", "unlock"]);
  });

  it("wraps lock acquisition failures in ZetaAuthError without a network call", async () => {
    const store = new TestTokenStore({ refreshToken: "refresh-fake" });
    const lockError = new Error("lock timeout");
    store.withLock = () => Promise.reject(lockError);
    const mock = createMockFetch();
    const { tokens } = createTestHttp({ mock, store, unsafeEphemeralRefresh: false });

    const error = await tokens.refresh({ force: true }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ZetaAuthError);
    expect((error as ZetaAuthError).cause).toBe(lockError);
    expect(mock.calls).toHaveLength(0);
  });

  it("reports store load failures as ZetaAuthError", async () => {
    const store = new TestTokenStore({ refreshToken: "refresh-fake" });
    store.failLoad = new Error("EACCES");
    const { tokens } = createTestHttp({ mock: createMockFetch(), store });

    const error = await tokens.ensureAccessToken().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ZetaAuthError);
    expect((error as ZetaAuthError).message).toContain("Failed to load tokens");

    store.failLoad = null;
    await expect(tokens.load()).resolves.toEqual({
      accessToken: null,
      refreshToken: "refresh-fake",
    });
  });

  it("reuses a newer in-memory token after a 401 instead of refreshing again", async () => {
    const first = makeAccessToken(HOUR, { uid: "first" });
    const second = makeAccessToken(HOUR, { uid: "second" });
    const mock = createMockFetch([tokenResponse(second, "refresh-next")]);
    const { tokens } = createTestHttp({
      mock,
      accessToken: first,
      refreshToken: "refresh-fake",
    });

    await tokens.refresh({ force: true });
    await expect(tokens.handleUnauthorized(first)).resolves.toBe(second);
    expect(mock.calls).toHaveLength(1);
  });

  it("clear() saves empty tokens to the store", async () => {
    const store = new TestTokenStore({
      accessToken: makeAccessToken(HOUR),
      refreshToken: "refresh-fake",
    });
    const { tokens } = createTestHttp({ mock: createMockFetch(), store });

    await tokens.clear();

    expect(store.current).toEqual({ accessToken: null, refreshToken: null });
    expect(tokens.getRefreshToken()).toBeNull();
  });
});

describe('TokenManager refreshPolicy "never"', () => {
  it("throws instead of spending the refresh token when the access token expired", async () => {
    const mock = createMockFetch();
    const { tokens } = createTestHttp({
      mock,
      accessToken: makeAccessToken(10 * 1000),
      refreshToken: "refresh-fake",
      refreshPolicy: "never",
      unsafeEphemeralRefresh: false,
    });

    await expect(tokens.ensureAccessToken()).rejects.toThrow(/refreshPolicy is "never"/);
    await expect(tokens.refresh({ force: true })).rejects.toBeInstanceOf(ZetaAuthError);
    expect(mock.calls).toHaveLength(0);
    expect(tokens.getRefreshToken()).toBe("refresh-fake");
  });

  it("borrows a fresh access token that another client stored", async () => {
    const fresh = makeAccessToken(HOUR);
    const store = new TestTokenStore({
      accessToken: makeAccessToken(10 * 1000),
      refreshToken: "refresh-fake",
    });
    const mock = createMockFetch();
    const { tokens } = createTestHttp({
      mock,
      store,
      refreshPolicy: "never",
      unsafeEphemeralRefresh: false,
    });
    await tokens.load();
    store.externalWrite({ accessToken: fresh });

    await expect(tokens.ensureAccessToken()).resolves.toBe(fresh);
    expect(mock.calls).toHaveLength(0);
  });

  it("uses a valid access token without the refresh margin", async () => {
    const current = makeAccessToken(5 * 60 * 1000);
    const { tokens } = createTestHttp({
      mock: createMockFetch(),
      accessToken: current,
      refreshPolicy: "never",
    });

    await expect(tokens.refresh()).resolves.toBe(current);
  });
});
