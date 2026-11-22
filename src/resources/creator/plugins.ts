import type {
  CommentWindowStatus,
  DiceTheme,
  PluginCatalogItem,
  PlotPluginState,
  WallpaperPreset,
} from "../../types/plugins.js";
import { Resource } from "../base.js";

/** Options accepted by every plugin/dice/phone request. */
export interface CreatorPluginsRequestOptions {
  signal?: AbortSignal;
}

/** Result of {@link CreatorPluginsResource.putPlugin}. */
export interface PlotPluginPutResult {
  pluginId: string;
  /** The value the server stored (mirror this, not the sent value). */
  value: unknown;
}

interface PluginCatalogWire {
  plugins: Array<{
    id: string;
    displayName?: string | null;
    paid?: boolean | null;
  }>;
}

interface PlotPluginsWire {
  plugins: Array<{
    pluginId: string;
    displayName?: string | null;
    state?: string | null;
    paid?: boolean | null;
    value?: unknown;
    draftValue?: unknown;
    constraints?: Record<string, unknown> | null;
  }>;
}

interface DiceThemesWire {
  items: Array<{ id: string; name?: string | null }>;
}

interface PhoneManifestWire {
  manifest?: {
    wallpaperPresets?: Array<{
      id: string;
      name?: string | null;
      imageUrl?: string | null;
    }> | null;
  } | null;
}

interface CommentSettingWire {
  windowStatus: string;
}

/** Plugins, dice themes, phone presets and the comment window (§5.16). */
export class CreatorPluginsResource extends Resource {
  /**
   * Lists the plugin catalog (`displayName` defaults to `id`).
   *
   * `GET /v1/plugins`
   *
   * @see api.ts:getPluginCatalog
   */
  async catalog(
    options: CreatorPluginsRequestOptions = {},
  ): Promise<PluginCatalogItem[]> {
    const data = await this.http.request<PluginCatalogWire>(
      "GET",
      "/v1/plugins",
      { signal: options.signal },
    );
    return data.plugins.map((plugin) => ({
      id: plugin.id,
      displayName: plugin.displayName ?? plugin.id,
      paid: plugin.paid === true,
    }));
  }

  /**
   * Lists a plot's plugins with defaults applied (`value` published,
   * `draftValue` draft).
   *
   * `GET /v1/plots/{plotId}/plugins`
   *
   * @see api.ts:getPlotPlugins
   */
  async plotPlugins(
    plotId: string,
    options: CreatorPluginsRequestOptions = {},
  ): Promise<PlotPluginState[]> {
    const data = await this.http.request<PlotPluginsWire>(
      "GET",
      `/v1/plots/${encodeURIComponent(plotId)}/plugins`,
      { signal: options.signal },
    );
    return data.plugins.map((plugin) => ({
      pluginId: plugin.pluginId,
      displayName: plugin.displayName ?? plugin.pluginId,
      state: plugin.state ?? "AVAILABLE",
      paid: plugin.paid === true,
      value: plugin.value ?? null,
      draftValue: plugin.draftValue ?? null,
      constraints: plugin.constraints ?? null,
    }));
  }

  /**
   * Stores one plugin value and returns the value the server kept.
   *
   * `PUT /v1/plots/{plotId}/plugins`
   *
   * @see api.ts:putPlotPlugin
   */
  async putPlugin(
    plotId: string,
    pluginId: string,
    value: unknown,
    options: CreatorPluginsRequestOptions = {},
  ): Promise<PlotPluginPutResult> {
    const data = await this.http.request<{
      pluginId: string;
      value?: unknown;
    }>("PUT", `/v1/plots/${encodeURIComponent(plotId)}/plugins`, {
      body: { pluginId, value },
      signal: options.signal,
    });
    return { pluginId: data.pluginId, value: data.value ?? null };
  }

  /**
   * Lists dice themes (`name` defaults to `id`).
   *
   * `GET /v1/dice-themes`
   *
   * @see api.ts:getDiceThemes
   */
  async diceThemes(
    options: CreatorPluginsRequestOptions = {},
  ): Promise<DiceTheme[]> {
    const data = await this.http.request<DiceThemesWire>(
      "GET",
      "/v1/dice-themes",
      { signal: options.signal },
    );
    return data.items.map((theme) => ({
      id: theme.id,
      name: theme.name ?? theme.id,
    }));
  }

  /**
   * Lists the phone-peek wallpaper presets (missing manifest → `[]`).
   *
   * `GET /v1/plugins/phone-peek/manifest`
   *
   * @see api.ts:getPhoneWallpaperPresets
   */
  async wallpaperPresets(
    options: CreatorPluginsRequestOptions = {},
  ): Promise<WallpaperPreset[]> {
    const data = await this.http.request<PhoneManifestWire>(
      "GET",
      "/v1/plugins/phone-peek/manifest",
      { signal: options.signal },
    );
    return (data.manifest?.wallpaperPresets ?? []).map((preset) => ({
      id: preset.id,
      name: preset.name ?? null,
      imageUrl: preset.imageUrl ?? null,
    }));
  }

  /**
   * Reads the comment window status (`"OFF"` only when exactly `"OFF"`).
   *
   * `GET /v1/creator/plots/{plotId}/comment-setting`
   *
   * @see api.ts:getCommentWindowStatus
   */
  async commentWindow(
    plotId: string,
    options: CreatorPluginsRequestOptions = {},
  ): Promise<CommentWindowStatus> {
    const data = await this.http.request<CommentSettingWire>(
      "GET",
      `/v1/creator/plots/${encodeURIComponent(plotId)}/comment-setting`,
      { signal: options.signal },
    );
    return normalizeCommentWindow(data.windowStatus);
  }

  /**
   * Sets the comment window status (request key `status`, response
   * `windowStatus`).
   *
   * `PATCH /v1/creator/plots/{plotId}/comment-setting`
   *
   * @see api.ts:setCommentWindowStatus
   */
  async setCommentWindow(
    plotId: string,
    status: CommentWindowStatus,
    options: CreatorPluginsRequestOptions = {},
  ): Promise<CommentWindowStatus> {
    const data = await this.http.request<CommentSettingWire>(
      "PATCH",
      `/v1/creator/plots/${encodeURIComponent(plotId)}/comment-setting`,
      { body: { status }, signal: options.signal },
    );
    return normalizeCommentWindow(data.windowStatus);
  }
}

function normalizeCommentWindow(value: string): CommentWindowStatus {
  return value === "OFF" ? "OFF" : "ON";
}
