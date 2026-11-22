import { describe, expect, it } from "vitest";
import {
  decodeJwtPayload,
  getTokenExpiry,
  normalizeBearerToken,
} from "../../src/core/jwt.js";
import { makeJwt } from "../helpers/jwt.js";

describe("JWT helpers", () => {
  it("decodes a base64url payload, including multi-byte characters", () => {
    const token = makeJwt({ uid: "user-fake", name: "こんにちは", tz: "Asia/Tokyo" });
    expect(decodeJwtPayload(token)).toEqual({
      uid: "user-fake",
      name: "こんにちは",
      tz: "Asia/Tokyo",
    });
  });

  it("strips a Bearer prefix and ignores whitespace", () => {
    const token = makeJwt({ exp: 1_700_000_000 });
    expect(decodeJwtPayload(`Bearer ${token}`)).toEqual({ exp: 1_700_000_000 });
    expect(normalizeBearerToken("  bearer abc.def.ghi  ")).toBe("abc.def.ghi");
  });

  it("returns the expiry in milliseconds, or 0 when missing", () => {
    expect(getTokenExpiry(makeJwt({ exp: 1_700_000_000 }))).toBe(
      1_700_000_000_000,
    );
    expect(getTokenExpiry(makeJwt({ uid: "no-exp" }))).toBe(0);
    expect(getTokenExpiry("not-a-jwt")).toBe(0);
  });

  it("returns null for malformed tokens", () => {
    expect(decodeJwtPayload("")).toBeNull();
    expect(decodeJwtPayload("a.!!!.c")).toBeNull();
    expect(decodeJwtPayload("a.b.c")).toBeNull();
  });
});
