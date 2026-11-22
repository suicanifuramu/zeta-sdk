import { describe, expect, it } from "vitest";
import { parseCredentials } from "../../src/core/tokens.js";

describe("parseCredentials", () => {
  it("parses a cookie-style string and URL-decodes values", () => {
    expect(
      parseCredentials(
        "REFRESH_TOKEN=refresh%20fake; DEVICE_ID=device%2Dfake; TOKEN=aaa.bbb.ccc",
      ),
    ).toEqual({
      refreshToken: "refresh fake",
      deviceId: "device-fake",
      accessToken: "aaa.bbb.ccc",
    });
  });

  it("accepts lowercase cookie keys", () => {
    expect(
      parseCredentials("refresh_token=refresh-fake; device_id=device-fake"),
    ).toEqual({
      refreshToken: "refresh-fake",
      deviceId: "device-fake",
    });
  });

  it("parses JSON with camelCase and snake_case keys", () => {
    expect(
      parseCredentials(
        JSON.stringify({
          accessToken: "aaa.bbb.ccc",
          refresh_token: "refresh-fake",
          device_id: "device-fake",
        }),
      ),
    ).toEqual({
      accessToken: "aaa.bbb.ccc",
      refreshToken: "refresh-fake",
      deviceId: "device-fake",
    });
  });

  it("treats a bare value with three dot parts as an access token", () => {
    expect(parseCredentials("aaa.bbb.ccc")).toEqual({
      accessToken: "aaa.bbb.ccc",
    });
  });

  it("treats any other bare value as a refresh token", () => {
    expect(parseCredentials("refresh-fake")).toEqual({
      refreshToken: "refresh-fake",
    });
    expect(parseCredentials("a.b")).toEqual({ refreshToken: "a.b" });
  });

  it("strips a Bearer prefix from a bare token", () => {
    expect(parseCredentials("Bearer aaa.bbb.ccc")).toEqual({
      accessToken: "aaa.bbb.ccc",
    });
    expect(parseCredentials("bearer refresh-fake")).toEqual({
      refreshToken: "refresh-fake",
    });
  });

  it("returns an empty object for empty or unrecognized input", () => {
    expect(parseCredentials("")).toEqual({});
    expect(parseCredentials("   ")).toEqual({});
    expect(parseCredentials("[1,2,3]")).toEqual({});
    expect(parseCredentials('{"accessToken":""}')).toEqual({});
  });
});
