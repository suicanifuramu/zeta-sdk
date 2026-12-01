import { ZetaApiError, ZetaError } from "../../core/errors.js";
import type { QueryParams } from "../../core/http.js";
import { path } from "../../core/path.js";
import { sleep } from "../../core/sleep.js";
import {
  assertPlotStorySettings,
  compactStylePreset,
  storySettingsFromDraft,
} from "../../helpers/story-style.js";
import type {
  CreatorPlot,
  CreatorPlotListResponse,
  CreatorPlotStatsDuration,
  CreatorPlotStatsResponse,
  DraftStylePreset,
  KeywordTestType,
  PlotStorySettings,
} from "../../types/creator.js";
import type { CheckPlotNameResult, KeywordTest } from "../../types/schemas.js";
import { Resource } from "../base.js";

/** `modes` constant sent by the creator plot list (api-spec §5.11). */
const CREATOR_MODES = "STORY_CHAT,VISUAL_NOVEL";

/** Waits before the 2nd and 3rd DELETE call (api-spec §8.10). */
export const DELETE_BACKOFF_MS: readonly number[] = [2000, 4000];
/** Wait before the confirming second check (api-spec §8.10). */
export const DELETE_CONFIRM_MS = 2000;

const DELETED_STATUSES: ReadonlySet<string> = new Set([
  "DELETED",
  "HARD_DELETED",
]);

const DELETE_FAILED_MESSAGE =
  "プロットを削除できませんでした。もう一度お試しください。";

/** Parameters of `GET /v1/plots/creator`. */
export interface ListCreatorPlotsParams {
  /** `PRERELEASE` (drafts) or `RELEASE` (published). */
  status: "PRERELEASE" | "RELEASE";
  /** Omit for both. */
  isPrivate?: boolean;
  /** Defaults to 15. */
  limit?: number;
  cursor?: string | null;
}

/** Options accepted by every creator plot request. */
export interface CreatorPlotsRequestOptions {
  signal?: AbortSignal;
}

/** Options of {@link CreatorPlotsResource.deleteAndVerify}. */
export interface DeleteAndVerifyOptions extends CreatorPlotsRequestOptions {
  /** Delay function. Defaults to `sleep`; inject a no-op in tests. */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  /** Waits before the 2nd and 3rd DELETE. Defaults to `[2000, 4000]`. */
  backoffMs?: readonly number[];
  /** Wait before the confirming second GET. Defaults to 2000. */
  confirmMs?: number;
}

/** Options of {@link CreatorPlotsResource.getStats}. */
export interface GetCreatorPlotStatsOptions extends CreatorPlotsRequestOptions {
  /**
   * Stats period. `WEEK` = last 7 days (default), `MONTH` = last 30 days.
   */
  duration?: CreatorPlotStatsDuration;
}

/** Options of {@link CreatorPlotsResource.updateSettings}. */
export interface UpdateStorySettingsOptions extends CreatorPlotsRequestOptions {
  /**
   * Settings already on the server. When given, a partial `settings` object is
   * completed from here instead of issuing an extra GET.
   */
  current?: PlotStorySettings;
}

/** Plot list, draft CRUD, publishing and deletion (§5.11). */
export class CreatorPlotsResource extends Resource {
  /**
   * One page of the creator's plots.
   *
   * `GET /v1/plots/creator`
   *
   * @see api.ts:listCreatorPlots
   */
  async list(
    params: ListCreatorPlotsParams,
    options: CreatorPlotsRequestOptions = {},
  ): Promise<CreatorPlotListResponse> {
    const query: QueryParams = {
      limit: params.limit ?? 15,
      "orderBy.property": "UPDATED_AT",
      "orderBy.direction": "DESC",
      status: params.status,
      modes: CREATOR_MODES,
    };
    if (params.isPrivate !== undefined) query.isPrivate = params.isPrivate;
    if (params.cursor) query.cursor = params.cursor;

    return this.http.request<CreatorPlotListResponse>(
      "GET",
      "/v1/plots/creator",
      { query, signal: options.signal },
    );
  }

  /**
   * Creates an empty `PRERELEASE` plot (no body).
   *
   * `POST /v1/plots`
   *
   * @see api.ts:createCreatorPlot
   */
  create(options: CreatorPlotsRequestOptions = {}): Promise<CreatorPlot> {
    return this.http.request<CreatorPlot>("POST", "/v1/plots", {
      signal: options.signal,
    });
  }

  /**
   * Loads one plot for the editor.
   *
   * `GET /v1/plots/{plotId}/creator`
   *
   * @see api.ts:getCreatorPlot
   */
  get(
    plotId: string,
    options: CreatorPlotsRequestOptions = {},
  ): Promise<CreatorPlot> {
    return this.http.request<CreatorPlot>(
      "GET",
      path`/v1/plots/${plotId}/creator`,
      { signal: options.signal },
    );
  }

  /**
   * Creator dashboard stats for one plot: impressions (`showUserCount`), click
   * conversion (`showToPress`), talk conversion (`pressToPlay`) and 10-minute
   * talk conversion (`playToSuccess`), plus daily talk counts.
   *
   * `GET /v1/creators/dashboard/plots/{plotId}/stats?duration=WEEK|MONTH`
   *
   * @see official Android app `getPlotStatsApi` (HAR #1516)
   */
  getStats(
    plotId: string,
    options: GetCreatorPlotStatsOptions = {},
  ): Promise<CreatorPlotStatsResponse> {
    return this.http.request<CreatorPlotStatsResponse>(
      "GET",
      path`/v1/creators/dashboard/plots/${plotId}/stats`,
      {
        query: { duration: options.duration ?? "WEEK" },
        signal: options.signal,
      },
    );
  }

  /**
   * Reads the story presentation settings (`stylePreset`, `infoBoxSetting`,
   * `cyoaSetting`) from the plot's draft. Missing or non-object values come back
   * as `null`, mirroring `normalizeDraft`.
   *
   * The returned objects are typed with the app's closed enums, but reads are
   * not validated: server data is returned unchanged.
   *
   * `GET /v1/plots/{plotId}/creator`
   *
   * @see zeta/src/lib/plot-draft.ts:normalizeDraft
   * @see zeta/src/lib/plot-draft.ts:buildSectionBody
   * @see zeta/src/components/creator/style-section.tsx
   */
  async getSettings(
    plotId: string,
    options: CreatorPlotsRequestOptions = {},
  ): Promise<PlotStorySettings> {
    const plot = await this.get(plotId, options);
    return storySettingsFromDraft(plot.draft);
  }

  /**
   * Saves the story presentation settings.
   *
   * The reference always PATCHes the three keys together
   * (`buildSectionBody("settings")`), and the server's merge semantics for them
   * are unverified (api-spec §10 open question 16). Every key missing from
   * `settings` is therefore filled from `options.current`, or from one extra
   * {@link getSettings} call when `current` is omitted.
   *
   * Before anything is sent (including the extra GET), the outgoing
   * `stylePreset` / `infoBoxSetting` / `cyoaSetting` are checked against the
   * app's complete key and value sets. An unknown key or enum value throws a
   * {@link ZetaValidationError} and no request is made.
   *
   * `PATCH /v1/plots/{plotId}` with `{ stylePreset, infoBoxSetting, cyoaSetting }`
   *
   * @see zeta/src/lib/plot-draft.ts:buildSectionBody
   * @see zeta/src/components/creator/style-section.tsx
   */
  async updateSettings(
    plotId: string,
    settings: Partial<PlotStorySettings>,
    options: UpdateStorySettingsOptions = {},
  ): Promise<CreatorPlot> {
    assertPlotStorySettings(settings);

    const incomplete =
      settings.stylePreset === undefined ||
      settings.infoBoxSetting === undefined ||
      settings.cyoaSetting === undefined;
    const base = incomplete
      ? (options.current ??
        (await this.getSettings(plotId, { signal: options.signal })))
      : null;

    const body: PlotStorySettings = {
      stylePreset:
        settings.stylePreset !== undefined
          ? settings.stylePreset
          : (base?.stylePreset ?? null),
      infoBoxSetting:
        settings.infoBoxSetting !== undefined
          ? settings.infoBoxSetting
          : (base?.infoBoxSetting ?? null),
      cyoaSetting:
        settings.cyoaSetting !== undefined
          ? settings.cyoaSetting
          : (base?.cyoaSetting ?? null),
    };
    assertPlotStorySettings(body);
    return this.patch(plotId, body, options);
  }

  /**
   * Sets only `stylePreset` (`null` = "設定しない"). Keys whose value is
   * `undefined` are dropped, because the reference deletes an unset scalar key
   * instead of sending `null` for it. Unknown keys or enum values throw a
   * {@link ZetaValidationError} before any request (including the possible
   * extra GET).
   *
   * Uses the same request as {@link updateSettings}, so it may issue one extra
   * GET unless `options.current` is given.
   *
   * `PATCH /v1/plots/{plotId}` with `{ stylePreset, infoBoxSetting, cyoaSetting }`
   *
   * @see zeta/src/components/creator/style-section.tsx:setScalar
   * @see zeta/src/components/creator/style-section.tsx:patch
   * @see zeta/src/lib/plot-draft.ts:buildSectionBody
   */
  setStylePreset(
    plotId: string,
    preset: DraftStylePreset | null,
    options: UpdateStorySettingsOptions = {},
  ): Promise<CreatorPlot> {
    return this.updateSettings(
      plotId,
      { stylePreset: preset === null ? null : compactStylePreset(preset) },
      options,
    );
  }

  /**
   * Partial section save (send whole sections).
   *
   * `PATCH /v1/plots/{plotId}`
   *
   * @see api.ts:patchCreatorPlot
   */
  patch(
    plotId: string,
    body: Record<string, unknown>,
    options: CreatorPlotsRequestOptions = {},
  ): Promise<CreatorPlot> {
    return this.http.request<CreatorPlot>(
      "PATCH",
      path`/v1/plots/${plotId}`,
      { body, signal: options.signal },
    );
  }

  /**
   * Full-document save used right before publishing.
   *
   * `PUT /v1/plots/{plotId}`
   *
   * @see api.ts:putCreatorPlot
   */
  put(
    plotId: string,
    body: Record<string, unknown>,
    options: CreatorPlotsRequestOptions = {},
  ): Promise<CreatorPlot> {
    return this.http.request<CreatorPlot>(
      "PUT",
      path`/v1/plots/${plotId}`,
      { body, signal: options.signal },
    );
  }

  /**
   * Toggles the plot's privacy flag.
   *
   * `PATCH /v1/plots/{plotId}/private`
   *
   * @see api.ts:setCreatorPlotPrivate
   */
  setPrivate(
    plotId: string,
    isPrivate: boolean,
    options: CreatorPlotsRequestOptions = {},
  ): Promise<CreatorPlot> {
    return this.http.request<CreatorPlot>(
      "PATCH",
      path`/v1/plots/${plotId}/private`,
      { body: { isPrivate }, signal: options.signal },
    );
  }

  /**
   * Sets the plot status (`RELEASE` publishes, `DELETE` deletes immediately).
   *
   * `PATCH /v1/plots/{plotId}/status`
   *
   * @see api.ts:setCreatorPlotStatus
   */
  setStatus(
    plotId: string,
    status: "RELEASE" | "DELETE",
    options: CreatorPlotsRequestOptions = {},
  ): Promise<CreatorPlot> {
    return this.http.request<CreatorPlot>(
      "PATCH",
      path`/v1/plots/${plotId}/status`,
      { body: { status }, signal: options.signal },
    );
  }

  /**
   * Publishes or re-publishes the draft.
   *
   * `PATCH /v1/plots/{plotId}/status` with `{ status: "RELEASE" }`
   *
   * @see api.ts:publishCreatorPlot
   */
  publish(
    plotId: string,
    options: CreatorPlotsRequestOptions = {},
  ): Promise<CreatorPlot> {
    return this.setStatus(plotId, "RELEASE", options);
  }

  /**
   * Deletes the plot immediately (no verification).
   *
   * `PATCH /v1/plots/{plotId}/status` with `{ status: "DELETE" }`
   *
   * @see api.ts:deleteCreatorPlot
   */
  delete(
    plotId: string,
    options: CreatorPlotsRequestOptions = {},
  ): Promise<CreatorPlot> {
    return this.setStatus(plotId, "DELETE", options);
  }

  /**
   * Returns the warning keywords for a plot name (empty when clean).
   *
   * `GET /v1/plots/check-name?name=<name>`
   *
   * @see api.ts:checkPlotName
   */
  async checkName(
    name: string,
    options: CreatorPlotsRequestOptions = {},
  ): Promise<string[]> {
    const data = await this.http.request<CheckPlotNameResult>(
      "GET",
      "/v1/plots/check-name",
      { query: { name }, signal: options.signal },
    );
    return data.warnKeywords ?? [];
  }

  /**
   * Tests one keyword target and returns whether it contains an abusing keyword.
   *
   * `POST /v1/keywords/test`
   *
   * @see api.ts:testKeywords
   */
  async testKeywords(
    type: KeywordTestType,
    text: string,
    options: CreatorPlotsRequestOptions = {},
  ): Promise<boolean> {
    const data = await this.http.request<KeywordTest>(
      "POST",
      "/v1/keywords/test",
      { body: { type, text }, signal: options.signal },
    );
    return data.hasAbusingKeyword;
  }

  /**
   * Deletes the plot and resolves only after it is confirmed gone twice
   * (api-spec §8.10). Retries DELETE up to three times with backoff.
   *
   * High-level flow: `PATCH /v1/plots/{plotId}/status` + `GET /v1/plots/{plotId}/creator`
   *
   * @see plot-delete.ts:deletePlotVerified
   */
  async deleteAndVerify(
    plotId: string,
    options: DeleteAndVerifyOptions = {},
  ): Promise<void> {
    const wait = options.sleep ?? sleep;
    const delay = (ms: number): Promise<void> =>
      options.signal ? wait(ms, options.signal) : wait(ms);
    const backoff = options.backoffMs ?? DELETE_BACKOFF_MS;
    const confirmMs = options.confirmMs ?? DELETE_CONFIRM_MS;
    const attempts = backoff.length + 1;

    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        await this.delete(plotId, { signal: options.signal });
      } catch (error) {
        // 404 means it is already gone; the GET below decides. Other failures only log.
        if (!(error instanceof ZetaApiError && error.status === 404)) {
          this.http.logger?.warn?.("[creator] delete request failed", error);
        }
      }

      if (await this.isGone(plotId, options.signal)) {
        await delay(confirmMs);
        if (await this.isGone(plotId, options.signal)) return;
      }

      if (attempt < backoff.length) {
        await delay(backoff[attempt] ?? 0);
      }
    }

    throw new ZetaError(DELETE_FAILED_MESSAGE);
  }

  /** True when GET creator answers 404, or the plot status is a deleted one. */
  private async isGone(
    plotId: string,
    signal?: AbortSignal,
  ): Promise<boolean> {
    try {
      const plot = await this.get(plotId, { signal });
      return DELETED_STATUSES.has(plot.status);
    } catch (error) {
      return error instanceof ZetaApiError && error.status === 404;
    }
  }
}
