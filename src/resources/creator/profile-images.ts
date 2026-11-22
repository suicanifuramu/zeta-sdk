import { ZetaError } from "../../core/errors.js";
import { path } from "../../core/path.js";
import { sleep } from "../../core/sleep.js";
import type {
  ProfileImageHistoryResponse,
  ProfileImageJobStatus,
  ProfileImageResult,
  ProfileImageStyle,
} from "../../types/images.js";
import type {
  ProfileImageJobIds,
  ProfileImageStyleList,
} from "../../types/schemas.js";
import { Resource } from "../base.js";

/** Initial delay before the first poll (api-spec §9.10). */
const POLL_INITIAL_DELAY_MS = 1000;
/** Poll interval observed in the reference app. */
const POLL_INTERVAL_MS = 5000;
/** Maximum number of job status polls. */
const POLL_MAX_ATTEMPTS = 120;

/** Body of `POST /v1/plots/profile-image/{plotId}/job/register`. */
export interface RegisterProfileImageJobsBody {
  prompt: string;
  quantity: number;
  styleId: string;
  defaultPrompt: string;
  negativePrompt: string;
}

/** Parameters of the profile-image history / saved lists. */
export interface ProfileImageListParams {
  /** Defaults to 10 for history and 20 for saved images. */
  limit?: number;
  cursor?: string | null;
}

/** Options accepted by every profile-image request. */
export interface CreatorProfileImagesRequestOptions {
  signal?: AbortSignal;
}

/** Options of {@link CreatorProfileImagesResource.waitForJob}. */
export interface WaitForJobOptions extends CreatorProfileImagesRequestOptions {
  /** Poll interval. Defaults to 5000 ms. */
  intervalMs?: number;
  /** Overall polling budget. Defaults to 120 × 5000 ms. */
  timeoutMs?: number;
  /** Delay function. Defaults to `sleep`; inject a no-op in tests. */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

/** Profile-image generation endpoints (§5.12). */
export class CreatorProfileImagesResource extends Resource {
  /**
   * Lists the available generation styles.
   *
   * `GET /v1/plots/profile-image/styles`
   *
   * @see api.ts:getProfileImageStyles
   */
  async styles(
    options: CreatorProfileImagesRequestOptions = {},
  ): Promise<ProfileImageStyle[]> {
    const data = await this.http.request<ProfileImageStyleList>(
      "GET",
      "/v1/plots/profile-image/styles",
      { signal: options.signal },
    );
    return data.styles;
  }

  /**
   * Registers `quantity` generation jobs and returns one id per image.
   *
   * `POST /v1/plots/profile-image/{plotId}/job/register`
   *
   * @see api.ts:registerProfileImageJobs
   */
  async registerJobs(
    plotId: string,
    body: RegisterProfileImageJobsBody,
    options: CreatorProfileImagesRequestOptions = {},
  ): Promise<string[]> {
    const data = await this.http.request<ProfileImageJobIds>(
      "POST",
      path`/v1/plots/${plotId}/profile-image/job/register`,
      {
        body: {
          prompt: body.prompt,
          quantity: body.quantity,
          styleId: body.styleId,
          defaultPrompt: body.defaultPrompt,
          negativePrompt: body.negativePrompt,
        },
        signal: options.signal,
      },
    );
    return data.jobIds;
  }

  /**
   * Reads one job's status (single poll).
   *
   * `GET /v1/plots/profile-image/job/{jobId}`
   *
   * @see api.ts:getProfileImageJob
   */
  getJob(
    jobId: string,
    options: CreatorProfileImagesRequestOptions = {},
  ): Promise<ProfileImageJobStatus> {
    return this.http.request<ProfileImageJobStatus>(
      "GET",
      path`/v1/plots/profile-image/job/${jobId}`,
      { signal: options.signal },
    );
  }

  /**
   * One page of a plot's generation history.
   *
   * `GET /v1/plots/profile-image/{plotId}/history?limit=<n>[&cursor]`
   *
   * @see api.ts:getProfileImageHistory
   */
  history(
    plotId: string,
    params: ProfileImageListParams = {},
    options: CreatorProfileImagesRequestOptions = {},
  ): Promise<ProfileImageHistoryResponse> {
    return this.http.request<ProfileImageHistoryResponse>(
      "GET",
      path`/v1/plots/${plotId}/profile-image/history`,
      {
        query: { limit: params.limit ?? 10, cursor: params.cursor || undefined },
        signal: options.signal,
      },
    );
  }

  /**
   * One page of saved profile images.
   *
   * `GET /v1/plots/saved-profile-image/list?limit=<n>[&cursor]`
   *
   * @see api.ts:getSavedProfileImages
   */
  saved(
    params: ProfileImageListParams = {},
    options: CreatorProfileImagesRequestOptions = {},
  ): Promise<ProfileImageHistoryResponse> {
    return this.http.request<ProfileImageHistoryResponse>(
      "GET",
      "/v1/plots/saved-profile-image/list",
      {
        query: { limit: params.limit ?? 20, cursor: params.cursor || undefined },
        signal: options.signal,
      },
    );
  }

  /**
   * Fetches one generation result (signed `imageUrl`).
   *
   * `GET /v1/plots/profile-image/{resultId}`
   *
   * @see api.ts:getProfileImageResult
   */
  getResult(
    resultId: string,
    options: CreatorProfileImagesRequestOptions = {},
  ): Promise<ProfileImageResult> {
    return this.http.request<ProfileImageResult>(
      "GET",
      path`/v1/plots/profile-image/${resultId}`,
      { signal: options.signal },
    );
  }

  /**
   * Polls a job until it completes and returns the generated result.
   *
   * Matches the reference `pollJob` (api-spec §9.10): an initial 1000 ms delay,
   * then up to 120 checks with a 5000 ms sleep after each one (including the
   * last). A failing poll GET is wrapped in a {@link ZetaError} with the
   * underlying error as `cause`; the reference marks the job failed and returns.
   *
   * High-level flow: `GET /v1/plots/profile-image/job/{jobId}` +
   * `GET /v1/plots/profile-image/{resultId}` (api-spec §9.10).
   *
   * @see use-profile-image-generator.ts:pollJob
   */
  async waitForJob(
    jobId: string,
    options: WaitForJobOptions = {},
  ): Promise<ProfileImageResult> {
    const wait = options.sleep ?? sleep;
    const signal = options.signal;
    const delay = (ms: number): Promise<void> =>
      signal ? wait(ms, signal) : wait(ms);
    const intervalMs = Math.max(1, options.intervalMs ?? POLL_INTERVAL_MS);
    const timeoutMs = options.timeoutMs ?? POLL_MAX_ATTEMPTS * POLL_INTERVAL_MS;
    const maxAttempts = Math.max(
      1,
      Math.min(POLL_MAX_ATTEMPTS, Math.ceil(timeoutMs / intervalMs)),
    );

    throwIfAborted(signal);
    await delay(POLL_INITIAL_DELAY_MS);

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      throwIfAborted(signal);
      let status: ProfileImageJobStatus;
      try {
        status = await this.getJob(jobId, { signal });
      } catch (cause) {
        throwIfAborted(signal);
        throw new ZetaError("生成ジョブの状態を取得できませんでした", { cause });
      }
      throwIfAborted(signal);

      if (status.userStatus && status.userStatus !== "NORMAL") {
        const days =
          typeof status.blockDays === "number" ? `（${status.blockDays}日）` : "";
        throw new ZetaError(`生成が制限されています${days}`);
      }

      if (status.status === "COMPLETE") {
        if (!status.profileImageResultId) {
          throw new ZetaError("生成結果を取得できませんでした");
        }
        return this.getResult(status.profileImageResultId, { signal });
      }

      if (status.status !== "IN_PROGRESS") {
        throw new ZetaError("生成に失敗しました");
      }

      await delay(intervalMs);
    }

    throw new ZetaError(
      "生成に時間がかかっています。履歴から後で確認できます",
    );
  }
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new ZetaError("生成の待機が中断されました");
}
