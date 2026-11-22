import { path } from "../core/path.js";
import type {
  CharacterImageResponse,
  PlotDetailResponse,
} from "../types/index.js";
import { Resource } from "./base.js";

/**
 * Public plot and character endpoints. Responses are typed from api-spec §7 but
 * not runtime-validated (the SDK has no schema dependency).
 */
export class PlotsResource extends Resource {
  /**
   * Plot detail, including characters, intros and chat profiles.
   *
   * `GET /v1/plots/{plotId}`
   *
   * @see api.ts:getPlot
   */
  async get(
    plotId: string,
    options: { signal?: AbortSignal } = {},
  ): Promise<PlotDetailResponse> {
    return this.http.request<PlotDetailResponse>("GET", path`/v1/plots/${plotId}`, {
      signal: options.signal,
    });
  }

  /**
   * Plot gallery images (raw response; the reference types this `unknown`).
   *
   * `GET /v2/plots/{plotId}/images`
   *
   * @see api.ts:getPlotImages
   */
  async getImages(
    plotId: string,
    options: { signal?: AbortSignal } = {},
  ): Promise<unknown> {
    return this.http.request<unknown>("GET", path`/v2/plots/${plotId}/images`, {
      signal: options.signal,
    });
  }

  /**
   * Character image carousel for a plot.
   *
   * `GET /v2/plots/{plotId}/characters/{characterId}/images`
   *
   * @see api.ts:getCharacterImages
   */
  async getCharacterImages(
    plotId: string,
    characterId: string,
    options: { signal?: AbortSignal } = {},
  ): Promise<CharacterImageResponse> {
    return this.http.request<CharacterImageResponse>(
      "GET",
      path`/v2/plots/${plotId}/characters/${characterId}/images`,
      { signal: options.signal },
    );
  }
}
