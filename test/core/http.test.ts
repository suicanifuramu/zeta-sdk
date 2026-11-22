import { describe, expect, it, vi } from "vitest";
import { ZetaApiError, ZetaStreamError } from "../../src/core/errors.js";
import { ZetaStream } from "../../src/core/sse.js";
import { makeAccessToken } from "../helpers/jwt.js";
import { createMockFetch } from "../helpers/mock-fetch.js";
import { createTestHttp } from "../helpers/client.js";

describe("HttpClient", () => {
  it("refreshes on 401 and retries the request exactly once", async () => {
    const oldToken = makeAccessToken(60 * 60 * 1000, { uid: "old" });
    const newToken = makeAccessToken(60 * 60 * 1000, { uid: "new" });
    const mock = createMockFetch([
      { status: 401, body: "{}" },
      { body: JSON.stringify({ accessToken: newToken }) },
      { body: JSON.stringify({ ok: true }) },
    ]);
    const { http } = createTestHttp({
      mock,
      accessToken: oldToken,
      refreshToken: "refresh-fake",
    });

    const result = await http.request<{ ok: boolean }>("GET", "/v1/me");

    expect(result).toEqual({ ok: true });
    expect(mock.calls).toHaveLength(3);
    expect(mock.calls[0]!.headers.Authorization).toBe(`Bearer ${oldToken}`);
    expect(mock.calls[1]!.url).toMatch(/\/v1\/auth\/tokens$/);
    expect(mock.calls[1]!.headers.Authorization).toBeUndefined();
    expect(mock.calls[2]!.headers.Authorization).toBe(`Bearer ${newToken}`);
  });

  it("throws ZetaApiError when the retry also returns 401", async () => {
    const mock = createMockFetch([
      { status: 401, body: "{}" },
      { body: JSON.stringify({ accessToken: makeAccessToken(60 * 60 * 1000) }) },
      {
        status: 401,
        body: JSON.stringify({ code: "UNAUTHORIZED", message: "nope" }),
      },
    ]);
    const { http } = createTestHttp({
      mock,
      accessToken: makeAccessToken(60 * 60 * 1000),
      refreshToken: "refresh-fake",
    });

    await expect(http.request("GET", "/v1/me")).rejects.toMatchObject({
      name: "ZetaApiError",
      status: 401,
      code: "UNAUTHORIZED",
      serverMessage: "nope",
    });
    expect(mock.calls).toHaveLength(3);
  });

  it.each([
    [
      "object data",
      JSON.stringify({
        code: "APP_UPDATE_REQUIRED",
        data: { minimumRequiredVersion: "9.9.9" },
      }),
    ],
    [
      "JSON-string data",
      JSON.stringify({
        code: "APP_UPDATE_REQUIRED",
        data: JSON.stringify({ minimumRequiredVersion: "9.9.9" }),
      }),
    ],
  ])(
    "bumps the app version and retries once for APP_UPDATE_REQUIRED (%s)",
    async (_label, body) => {
      const onAppVersionChange = vi.fn();
      const mock = createMockFetch([
        { status: 400, body },
        { body: JSON.stringify({ ok: true }) },
      ]);
      const { http } = createTestHttp({ mock, onAppVersionChange });

      const result = await http.request<{ ok: boolean }>("GET", "/v1/x", {
        auth: false,
      });

      expect(result).toEqual({ ok: true });
      expect(http.appVersion).toBe("9.9.9");
      expect(onAppVersionChange).toHaveBeenCalledTimes(1);
      expect(onAppVersionChange).toHaveBeenCalledWith("9.9.9");
      expect(mock.calls).toHaveLength(2);
      expect(mock.calls[1]!.headers["x-client-version"]).toBe("9.9.9");
      expect(mock.calls[1]!.headers["x-client-native-version"]).toBe("9.9.9");
    },
  );

  it("does not loop when APP_UPDATE_REQUIRED repeats after the retry", async () => {
    const body = JSON.stringify({
      code: "APP_UPDATE_REQUIRED",
      data: { minimumRequiredVersion: "9.9.9" },
    });
    const mock = createMockFetch([
      { status: 400, body },
      { status: 400, body },
    ]);
    const { http } = createTestHttp({ mock });

    await expect(
      http.request("GET", "/v1/x", { auth: false }),
    ).rejects.toBeInstanceOf(ZetaApiError);
    expect(mock.calls).toHaveLength(2);
  });

  it("parses code, serverMessage, status and the raw body on errors", async () => {
    const body = JSON.stringify({
      code: "PLOT_NAME_CONSTRAINT_VIOLATION",
      message: "name is too long",
      extra: true,
    });
    const mock = createMockFetch([{ status: 400, body }]);
    const { http } = createTestHttp({ mock });

    const error = await http
      .request("POST", "/v1/plots", { auth: false, body: { name: "x" } })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ZetaApiError);
    const apiError = error as ZetaApiError;
    expect(apiError.name).toBe("ZetaApiError");
    expect(apiError.status).toBe(400);
    expect(apiError.code).toBe("PLOT_NAME_CONSTRAINT_VIOLATION");
    expect(apiError.serverMessage).toBe("name is too long");
    expect(apiError.body).toBe(body);
    expect(apiError.method).toBe("POST");
    expect(apiError.path).toBe("/v1/plots");
    expect(apiError.message).toBe(`POST /v1/plots -> 400: ${body.slice(0, 160)}`);
    expect(mock.calls).toHaveLength(1);
  });

  it("handles non-JSON error bodies", async () => {
    const mock = createMockFetch([{ status: 503, body: "service down" }]);
    const { http } = createTestHttp({ mock });

    const error = (await http
      .request("GET", "/v1/x", { auth: false })
      .catch((caught: unknown) => caught)) as ZetaApiError;

    expect(error.status).toBe(503);
    expect(error.code).toBeNull();
    expect(error.serverMessage).toBeNull();
    expect(error.body).toBe("service down");
    expect(error.message).toBe("GET /v1/x -> 503: service down");
  });

  it("resolves an empty 2xx body to {}", async () => {
    const mock = createMockFetch([{ body: "" }, { body: null }]);
    const { http } = createTestHttp({ mock });

    await expect(
      http.request("GET", "/v1/a", { auth: false }),
    ).resolves.toEqual({});
    await expect(
      http.request("GET", "/v1/b", { auth: false }),
    ).resolves.toEqual({});
  });

  it("serializes query values, arrays and skips null/undefined", async () => {
    const mock = createMockFetch([{ body: "{}" }]);
    const { http } = createTestHttp({ mock });

    await http.request("GET", "/v1/search?fixed=1", {
      auth: false,
      query: {
        limit: 20,
        cursor: "a:b c",
        tags: ["x", "y"],
        enabled: false,
        zero: 0,
        skip: undefined,
        nil: null,
      },
    });

    expect(mock.calls[0]!.url).toBe(
      "https://api.test.invalid/v1/search?fixed=1&limit=20" +
        "&cursor=a%3Ab%20c&tags=x&tags=y&enabled=false&zero=0",
    );
    const url = new URL(mock.calls[0]!.url);
    expect(url.pathname).toBe("/v1/search");
    expect(url.searchParams.get("fixed")).toBe("1");
    expect(url.searchParams.get("limit")).toBe("20");
    expect(url.searchParams.get("cursor")).toBe("a:b c");
    expect(url.searchParams.getAll("tags")).toEqual(["x", "y"]);
    expect(url.searchParams.get("enabled")).toBe("false");
    expect(url.searchParams.get("zero")).toBe("0");
    expect(url.searchParams.has("skip")).toBe(false);
    expect(url.searchParams.has("nil")).toBe(false);
  });

  it("sends multipart bodies without Content-Type", async () => {
    const mock = createMockFetch([{ body: "{}" }]);
    const accessToken = makeAccessToken(60 * 60 * 1000);
    const { http } = createTestHttp({
      mock,
      accessToken,
    });
    const form = new FormData();
    form.append("name", "value");
    form.append("image", new Blob(["abc"], { type: "image/jpeg" }), "a.jpg");

    await http.multipart("POST", "/v1/upload", form);

    const call = mock.calls[0]!;
    expect(call.headers["Content-Type"]).toBeUndefined();
    expect(call.headers.Authorization).toBe(`Bearer ${accessToken}`);
    expect(call.body).toBe(form);
    expect(mock.formData(0).get("name")).toBe("value");
  });

  it("can skip auth entirely with auth: false", async () => {
    const mock = createMockFetch([{ body: "{}" }]);
    const { http } = createTestHttp({
      mock,
      refreshToken: "refresh-fake",
    });

    await http.request("GET", "/v1/public", { auth: false });

    expect(mock.calls[0]!.headers.Authorization).toBeUndefined();
    expect(mock.remaining).toBe(0);
  });

  it("opens an SSE stream with event-stream headers and retries 401 once", async () => {
    const newToken = makeAccessToken(60 * 60 * 1000);
    const mock = createMockFetch([
      { status: 401, body: "{}" },
      { body: JSON.stringify({ accessToken: newToken }) },
      { chunks: ['data: {"ok":true}\n\n'] },
    ]);
    const { http } = createTestHttp({
      mock,
      accessToken: makeAccessToken(60 * 60 * 1000),
      refreshToken: "refresh-fake",
    });

    const response = await http.stream("/v1/rooms/r1/messages/stream", {
      type: "TEXT",
      text: "hi",
    });
    expect(mock.calls[0]!.headers.accept).toBe("text/event-stream");
    expect(mock.calls[0]!.headers["Content-Type"]).toBe("application/json");
    expect(mock.calls[0]!.headers.Authorization).toBeTruthy();
    expect(mock.calls[2]!.headers.Authorization).toBe(`Bearer ${newToken}`);

    const events: unknown[] = [];
    for await (const event of new ZetaStream(response)) events.push(event);
    expect(events).toEqual([{ ok: true }]);
  });

  it("throws ZetaStreamError for a non-app-update 400 on a stream", async () => {
    const mock = createMockFetch([
      { status: 400, body: JSON.stringify({ code: "BAD_REQUEST" }) },
    ]);
    const { http } = createTestHttp({
      mock,
      accessToken: makeAccessToken(60 * 60 * 1000),
    });

    await expect(
      http.stream("/v1/plots/p1/example-chat", { messages: [] }),
    ).rejects.toBeInstanceOf(ZetaStreamError);
  });

  it("parses code and serverMessage on any non-2xx stream response", async () => {
    const body = JSON.stringify({
      code: "SOMETHING_FAILED",
      message: "server exploded",
    });
    const mock = createMockFetch([{ status: 500, body }]);
    const { http } = createTestHttp({
      mock,
      accessToken: makeAccessToken(60 * 60 * 1000),
    });

    const error = (await http
      .stream("/v1/plots/p1/example-chat", { messages: [] })
      .catch((caught: unknown) => caught)) as ZetaStreamError;

    expect(error).toBeInstanceOf(ZetaStreamError);
    expect(error.status).toBe(500);
    expect(error.code).toBe("SOMETHING_FAILED");
    expect(error.serverMessage).toBe("server exploded");
    expect(error.body).toBe(body);
    expect(error.path).toBe("/v1/plots/p1/example-chat");
    expect(error.message).toBe("POST /v1/plots/p1/example-chat -> 500");
  });

  it("keeps the 400 message format and parses the stream error body", async () => {
    const body = JSON.stringify({ code: "BAD_REQUEST", message: "nope" });
    const mock = createMockFetch([{ status: 400, body }]);
    const { http } = createTestHttp({
      mock,
      accessToken: makeAccessToken(60 * 60 * 1000),
    });

    const error = (await http
      .stream("/v1/plots/p1/example-chat", { messages: [] })
      .catch((caught: unknown) => caught)) as ZetaStreamError;

    expect(error.code).toBe("BAD_REQUEST");
    expect(error.serverMessage).toBe("nope");
    expect(error.message).toBe(
      `POST /v1/plots/p1/example-chat -> 400: ${body.slice(0, 160)}`,
    );
  });

  it("handles non-JSON stream error bodies", async () => {
    const mock = createMockFetch([{ status: 502, body: "bad gateway" }]);
    const { http } = createTestHttp({
      mock,
      accessToken: makeAccessToken(60 * 60 * 1000),
    });

    const error = (await http
      .stream("/v1/rooms/r1/messages/stream", { text: "hi" })
      .catch((caught: unknown) => caught)) as ZetaStreamError;

    expect(error.status).toBe(502);
    expect(error.code).toBeNull();
    expect(error.serverMessage).toBeNull();
    expect(error.body).toBe("bad gateway");
    expect(error.message).toBe("POST /v1/rooms/r1/messages/stream -> 502");
  });
});
