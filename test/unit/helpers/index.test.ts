import { describe, expect, it } from "vitest";
import * as helpers from "../../../src/helpers/index.js";

describe("helpers barrel", () => {
  it("re-exports every helper group", () => {
    expect(typeof helpers.optimizeImageUrl).toBe("function");
    expect(typeof helpers.getActiveCyoaChoices).toBe("function");
    expect(typeof helpers.isInfoBoxContent).toBe("function");
    expect(typeof helpers.formatMessageText).toBe("function");
    expect(typeof helpers.getPlotLimits).toBe("function");
    expect(typeof helpers.validatePluginValue).toBe("function");
    expect(typeof helpers.buildRoomExport).toBe("function");
  });

  it("exposes the constants", () => {
    expect(helpers.ZETA_IMAGE_HOST).toBe("image.zeta-ai.io");
    expect(helpers.HUD_CAPACITY).toBe(4);
    expect(helpers.NAME_CHARS_RE.test("abc")).toBe(true);
    expect(helpers.ROOM_EXPORT_VERSION).toBe(1);
    expect(helpers.STYLE_PRESET_GROUPS).toHaveLength(6);
    expect(typeof helpers.stylePresetLabel).toBe("function");
    expect(typeof helpers.validatePlotStorySettings).toBe("function");
    expect(typeof helpers.assertPlotStorySettings).toBe("function");
    expect(helpers.CYOA_TYPE_OPTIONS).toHaveLength(2);
  });
});
