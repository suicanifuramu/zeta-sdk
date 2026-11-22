import { path } from "../core/path.js";
import { sleep } from "../core/sleep.js";
import type { PlotDetailResponse } from "../types/plots.js";
import type {
  ClaimQuizResponse,
  JoinQuizResponse,
  QuizAutoParticipateOptions,
  QuizAutoParticipateResult,
  QuizData,
  QuizJoinSelection,
  QuizPlot,
  QuizRequestOptions,
} from "../types/quiz.js";
import { Resource } from "./base.js";

function isJoined(data: QuizData): boolean {
  return data.type === "Selected" || Boolean(data.selection);
}

function isClaimed(data: QuizData): boolean {
  return (
    data.type === "Claimed" ||
    data.claimed === true ||
    data.rewardClaimed === true
  );
}

function toDate(value: string | undefined): Date | null {
  return value ? new Date(value) : null;
}

function formatTime(date: Date | null): string {
  return date ? date.toLocaleString("ja-JP") : "-";
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Daily quiz endpoints and the automation flow (api-spec §5.10). */
export class QuizResource extends Resource {
  /**
   * Today's quiz (`id`, state, question with the selectable plots).
   *
   * `GET /v1/daily-quizzes`
   *
   * @see api.ts:getQuiz
   */
  get(options: QuizRequestOptions = {}): Promise<QuizData> {
    return this.http.request<QuizData>("GET", "/v1/daily-quizzes", {
      signal: options.signal,
    });
  }

  /**
   * Joins the quiz with one plot. Accepts a bare plot id or `{ plotId }`.
   * Always sends exactly `{ selection: { type: "SinglePlotSelection", plotId } }`.
   *
   * `POST /v1/daily-quizzes/{quizId}/selection` with
   * `{ selection: { type: "SinglePlotSelection", plotId } }`.
   *
   * @see api.ts:joinQuiz
   */
  join(
    quizId: string | number,
    selection: QuizJoinSelection | string,
    options: QuizRequestOptions = {},
  ): Promise<JoinQuizResponse> {
    const plotId =
      typeof selection === "string" ? selection : selection.plotId;
    return this.http.request<JoinQuizResponse>(
      "POST",
      path`/v1/daily-quizzes/${quizId}/selection`,
      {
        body: { selection: { type: "SinglePlotSelection", plotId } },
        signal: options.signal,
      },
    );
  }

  /**
   * Claims the reward (no body).
   *
   * `POST /v1/daily-quizzes/{quizId}/claim-reward`
   *
   * @see api.ts:claimQuiz
   */
  claim(
    quizId: string | number,
    options: QuizRequestOptions = {},
  ): Promise<ClaimQuizResponse> {
    return this.http.request<ClaimQuizResponse>(
      "POST",
      path`/v1/daily-quizzes/${quizId}/claim-reward`,
      { signal: options.signal },
    );
  }

  /**
   * High-level quiz automation (port of `runQuizAutomation`): joins if needed
   * (picking the plot with the highest `interactionCount`, else the first),
   * re-fetches after 500 ms, then claims the reward, retrying once after 2000 ms
   * when it just joined.
   *
   * The default `wait` is a real `sleep` (the server needs the delay), and an
   * aborted signal rejects that wait. The returned object describes what happened.
   *
   * @see quiz-client.ts:runQuizAutomation
   */
  async autoParticipate(
    options: QuizAutoParticipateOptions = {},
  ): Promise<QuizAutoParticipateResult> {
    const wait = options.wait ?? sleep;
    const delay = (ms: number): Promise<void> =>
      options.signal ? wait(ms, options.signal) : wait(ms);
    const result: QuizAutoParticipateResult = {
      outcome: "error",
      message: "",
      quizId: null,
      quiz: null,
      joined: false,
      justJoined: false,
      selectedPlot: null,
      selection: null,
      claim: null,
      retriedClaim: false,
      error: null,
    };

    try {
      let data = await this.get({ signal: options.signal });
      if (!data || !data.id) {
        return { ...result, outcome: "no-quiz", message: "クイズが見つかりません" };
      }

      const quizId = data.id;
      result.quizId = quizId;
      result.quiz = data;

      if (isClaimed(data)) {
        return {
          ...result,
          outcome: "already-claimed",
          joined: isJoined(data),
          message: "報酬は既に受取済みです",
        };
      }

      let justJoined = false;
      if (!isJoined(data)) {
        const plots = data.question?.plots ?? [];
        if (plots.length === 0) {
          return {
            ...result,
            outcome: "no-options",
            message: "クイズに選択肢がありません",
          };
        }

        const selectedPlot = await this.pickPlot(plots, options.signal);
        result.selectedPlot = selectedPlot;

        const joined = await this.join(quizId, selectedPlot.id, {
          signal: options.signal,
        });
        result.selection = joined.selection ?? {
          type: "SinglePlotSelection",
          plotId: selectedPlot.id,
        };
        justJoined = true;
        result.justJoined = true;

        await delay(500);
        data = await this.get({ signal: options.signal });
        result.quiz = data;
      }

      result.joined = isJoined(data);
      const state = justJoined ? "しました" : "済み";
      const now = new Date();
      const availableAt = toDate(data.availableAt);
      const rewardUntil = toDate(data.rewardUntil);

      if (availableAt && now < availableAt) {
        return {
          ...result,
          outcome: "joined-waiting",
          message: `参加${state}。報酬開始: ${formatTime(availableAt)}`,
        };
      }
      if (rewardUntil && now > rewardUntil) {
        return {
          ...result,
          outcome: "reward-window-closed",
          message: `参加${state}。報酬期間終了 (${formatTime(rewardUntil)})`,
        };
      }

      try {
        const claim = await this.claim(quizId, { signal: options.signal });
        result.claim = claim;
        return {
          ...result,
          outcome: "claimed",
          message: `報酬を受け取りました${
            claim.reward ? ` (${JSON.stringify(claim.reward)})` : ""
          }`,
        };
      } catch (claimError) {
        if (!justJoined) {
          if (options.signal?.aborted) throw claimError;
          return {
            ...result,
            outcome: "claim-failed",
            error: claimError,
            message: `参加済み。報酬受け取り失敗: ${errorMessage(claimError)}`,
          };
        }

        await delay(2000);
        try {
          const claim = await this.claim(quizId, { signal: options.signal });
          result.claim = claim;
          result.retriedClaim = true;
          return {
            ...result,
            outcome: "claimed",
            message: `報酬を受け取りました (リトライ)${
              claim.reward ? ` (${JSON.stringify(claim.reward)})` : ""
            }`,
          };
        } catch (retryError) {
          if (options.signal?.aborted) throw retryError;
          return {
            ...result,
            outcome: "claim-failed",
            error: retryError,
            retriedClaim: true,
            message: `参加しました。報酬受け取り失敗: ${errorMessage(retryError)}`,
          };
        }
      }
    } catch (error) {
      return {
        ...result,
        outcome: "error",
        error,
        message: `エラー: ${errorMessage(error)}`,
      };
    }
  }

  /** Plot with the highest numeric `interactionCount`; first option on failure. */
  private async pickPlot(
    plots: QuizPlot[],
    signal?: AbortSignal,
  ): Promise<QuizPlot> {
    const details = await Promise.all(
      plots.map((plot) => this.fetchPlot(plot.id, signal)),
    );
    const valid = details.filter(
      (plot): plot is PlotDetailResponse =>
        plot !== null && typeof plot.interactionCount === "number",
    );
    if (valid.length === 0) return plots[0] as QuizPlot;
    return valid.reduce((max, plot) =>
      (plot.interactionCount ?? 0) > (max.interactionCount ?? 0) ? plot : max,
    );
  }

  private async fetchPlot(
    plotId: string,
    signal?: AbortSignal,
  ): Promise<PlotDetailResponse | null> {
    try {
      return await this.http.request<PlotDetailResponse>(
        "GET",
        path`/v1/plots/${plotId}`,
        { signal },
      );
    } catch {
      return null;
    }
  }
}
