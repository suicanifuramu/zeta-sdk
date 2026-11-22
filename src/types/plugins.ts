export interface PluginCatalogItem {
  id: string;
  displayName: string;
  paid: boolean;
}

/** One entry of `GET /v1/plots/{plotId}/plugins`. `value` is published, `draftValue` is the draft. */
export interface PlotPluginState {
  pluginId: string;
  displayName?: string | null;
  state?: string | null;
  paid?: boolean | null;
  value?: unknown;
  draftValue?: unknown;
  constraints?: Record<string, unknown> | null;
}

/** One dice theme from `GET /v1/dice-themes`. */
export interface DiceTheme {
  id: string;
  name?: string | null;
}

export type CommentWindowStatus = "ON" | "OFF";

export interface WallpaperPreset {
  id: string;
  name?: string | null;
  imageUrl?: string | null;
}

export type ReviewState = "NONE" | "REVIEWING" | "REJECTED" | (string & {});
