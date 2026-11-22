import { describe, expect, it } from "vitest";
import {
  DEFAULT_IMAGE_QUALITY,
  RANKING_IMAGE_WIDTH,
  ZETA_IMAGE_HOST,
  optimizeImageUrl,
} from "../../../src/helpers/image-url.js";

describe("optimizeImageUrl", () => {
  it("returns undefined for missing or empty input", () => {
    expect(optimizeImageUrl(undefined, 384)).toBeUndefined();
    expect(optimizeImageUrl("", 384)).toBeUndefined();
  });

  it("adds w, q and f to a Zeta CDN URL", () => {
    const result = optimizeImageUrl(
      "https://image.zeta-ai.io/plots/abc.png",
      384,
    );
    const url = new URL(result!);
    expect(url.hostname).toBe(ZETA_IMAGE_HOST);
    expect(url.pathname).toBe("/plots/abc.png");
    expect(url.searchParams.get("w")).toBe("384");
    expect(url.searchParams.get("q")).toBe(String(DEFAULT_IMAGE_QUALITY));
    expect(url.searchParams.get("f")).toBe("webp");
  });

  it("uses the requested quality and width", () => {
    const url = new URL(
      optimizeImageUrl("https://image.zeta-ai.io/a.png", 120, 55)!,
    );
    expect(url.searchParams.get("w")).toBe("120");
    expect(url.searchParams.get("q")).toBe("55");
  });

  it("keeps existing parameters and only adds the missing ones", () => {
    const untouched = optimizeImageUrl(
      "https://image.zeta-ai.io/a.png?w=10&q=20&f=png",
      384,
    );
    expect(untouched).toBe("https://image.zeta-ai.io/a.png?w=10&q=20&f=png");

    const partial = new URL(
      optimizeImageUrl("https://image.zeta-ai.io/a.png?w=10&x=1", 384, 50)!,
    );
    expect(partial.searchParams.get("w")).toBe("10");
    expect(partial.searchParams.get("q")).toBe("50");
    expect(partial.searchParams.get("f")).toBe("webp");
    expect(partial.searchParams.get("x")).toBe("1");
  });

  it("returns other hosts unchanged", () => {
    expect(
      optimizeImageUrl("https://example.com/a.png", 384),
    ).toBe("https://example.com/a.png");
    expect(
      optimizeImageUrl("https://images.zeta-ai.io/a.png", 384),
    ).toBe("https://images.zeta-ai.io/a.png");
    expect(
      optimizeImageUrl("https://image.zeta-ai.io.evil.com/a.png", 384),
    ).toBe("https://image.zeta-ai.io.evil.com/a.png");
  });

  it("returns malformed URLs unchanged", () => {
    expect(optimizeImageUrl("not a url", 384)).toBe("not a url");
    expect(optimizeImageUrl("/relative/a.png", 384)).toBe("/relative/a.png");
    expect(optimizeImageUrl("data:image/png;base64,AAAA", 384)).toBe(
      "data:image/png;base64,AAAA",
    );
  });

  it("exports the reference widths", () => {
    expect(DEFAULT_IMAGE_QUALITY).toBe(75);
    expect(RANKING_IMAGE_WIDTH).toBe(384);
    expect(ZETA_IMAGE_HOST).toBe("image.zeta-ai.io");
  });
});
