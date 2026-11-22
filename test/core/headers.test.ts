import { describe, expect, it } from "vitest";
import {
  buildCommonHeaders,
  CLIENT_TYPE,
  DEVICE_TYPE,
  detectLanguage,
  languageFromLocale,
  SENTRY_PUBLIC_KEY,
} from "../../src/core/headers.js";
import { createMockFetch } from "../helpers/mock-fetch.js";
import { createTestHttp, TEST_DEVICE_ID } from "../helpers/client.js";
import { makeAccessToken } from "../helpers/jwt.js";

describe("common headers", () => {
  it("sends exactly the documented header set for an unauthenticated GET", async () => {
    const mock = createMockFetch([{ body: "{}" }]);
    const { http } = createTestHttp({ mock, language: "KOREAN" });

    await http.request("GET", "/v1/test", { auth: false });

    const headers = mock.calls[0]!.headers;
    expect(Object.keys(headers).sort()).toEqual(
      [
        "accept",
        "baggage",
        "sentry-trace",
        "x-client-native-version",
        "x-client-type",
        "x-client-version",
        "x-device-type",
        "x-sticky",
        "x-user-language",
      ].sort(),
    );

    expect(headers.accept).toBe("application/json, text/plain, */*");
    expect(headers["x-client-version"]).toBe("3.51.94");
    expect(headers["x-client-native-version"]).toBe("3.51.94");
    expect(headers["x-client-type"]).toBe("app");
    expect(headers["x-device-type"]).toBe("android");
    expect(headers["x-user-language"]).toBe("KOREAN");
    expect(headers["x-sticky"]).toBe(TEST_DEVICE_ID);
    expect(headers.Authorization).toBeUndefined();
    expect(headers["Content-Type"]).toBeUndefined();

    expect(headers["sentry-trace"]).toMatch(/^[0-9a-f]{32}-[0-9a-f]{16}-0$/);
    expect(headers.baggage).toContain("sentry-environment=production");
    expect(headers.baggage).toContain("sentry-release=zeta-chat@3.51.94-web");
    expect(headers.baggage).toContain(
      `sentry-public_key=${SENTRY_PUBLIC_KEY}`,
    );
    expect(headers.baggage).toContain("sentry-sample_rate=0.001");
    expect(headers.baggage).toContain("sentry-sampled=0");
  });

  it("can omit sentry headers", () => {
    const headers = buildCommonHeaders({
      deviceId: "d",
      appVersion: "1.2.3",
      language: "ENGLISH",
      sentry: false,
    });

    expect(headers["sentry-trace"]).toBeUndefined();
    expect(headers.baggage).toBeUndefined();
    expect(headers).toMatchObject({
      accept: "application/json, text/plain, */*",
      "x-client-type": CLIENT_TYPE,
      "x-device-type": DEVICE_TYPE,
    });
  });

  it("maps locales exactly like the reference client", () => {
    expect(languageFromLocale("ja")).toBe("JAPANESE");
    expect(languageFromLocale("ja-JP")).toBe("JAPANESE");
    expect(languageFromLocale("en")).toBe("ENGLISH");
    expect(languageFromLocale("en-US")).toBe("ENGLISH");
    expect(languageFromLocale("ko")).toBe("KOREAN");
    expect(languageFromLocale("ko-KR")).toBe("ENGLISH");
    expect(languageFromLocale("fr-FR")).toBe("ENGLISH");
    expect(languageFromLocale(undefined)).toBe("ENGLISH");
    expect(["JAPANESE", "ENGLISH", "KOREAN"]).toContain(detectLanguage());
  });

  it("lets client and per-call headers override the common set", async () => {
    const mock = createMockFetch([{ body: "{}" }]);
    const { http } = createTestHttp({
      mock,
      accessToken: null,
      extraHeaders: {
        "x-client-type": "web",
        "x-device-type": "pc_web",
        "x-extra": "client",
      },
    });

    await http.request("GET", "/v1/test", {
      auth: false,
      headers: { "x-extra": "call", accept: "application/custom" },
    });

    const headers = mock.calls[0]!.headers;
    expect(headers["x-client-type"]).toBe("web");
    expect(headers["x-device-type"]).toBe("pc_web");
    expect(headers["x-extra"]).toBe("call");
    expect(headers.accept).toBe("application/custom");
  });

  it("sets Content-Type only when there is a JSON body, and Authorization when auth is on", async () => {
    const mock = createMockFetch([{ body: "{}" }, { body: "{}" }]);
    const accessToken = makeAccessToken(60 * 60 * 1000);
    const { http } = createTestHttp({
      mock,
      accessToken,
    });

    await http.request("POST", "/v1/create", { body: { name: "x" } });
    await http.request("POST", "/v1/empty");

    const first = mock.calls[0]!.headers;
    const second = mock.calls[1]!.headers;
    expect(first["Content-Type"]).toBe("application/json");
    expect(first.Authorization).toBe(`Bearer ${accessToken}`);
    expect(second["Content-Type"]).toBeUndefined();
    expect(second.Authorization).toBe(`Bearer ${accessToken}`);
  });
});
