export interface QuizPlot {
  id: string;
  name: string;
  description?: string;
  imageUrl?: string;
  interactionCount?: number;
}

export interface QuizQuestion {
  type: string;
  countType: string;
  plots: QuizPlot[];
  ageGroup?: string | null;
  gender: string;
  period: string;
}

export interface QuizSelection {
  type: string;
  plotId: string;
}

export interface QuizData {
  id: number;
  type: string;
  question?: QuizQuestion;
  selection?: QuizSelection;
  availableAt?: string;
  rewardUntil?: string;
  claimed?: boolean;
  rewardClaimed?: boolean;
}

export interface JoinQuizResponse {
  success: boolean;
  selection?: QuizSelection;
}

export interface ClaimQuizResponse {
  success: boolean;
  reward?: {
    type: string;
    amount: number;
    currency?: string;
  };
}

export interface QuizRequestOptions {
  signal?: AbortSignal;
}

/** Selection sent to `POST /v1/daily-quizzes/{quizId}/selection`. */
export interface QuizJoinSelection {
  plotId: string;
  /** Defaults to `"SinglePlotSelection"`. */
  type?: string;
}

export type QuizAutoParticipateOutcome =
  | "no-quiz"
  | "already-claimed"
  | "no-options"
  | "joined-waiting"
  | "reward-window-closed"
  | "claimed"
  | "claim-failed"
  | "error";

export interface QuizAutoParticipateOptions extends QuizRequestOptions {
  /**
   * Wait implementation used between join/refetch (500 ms) and the claim retry
   * (2000 ms). The SDK installs no timers, so the default resolves immediately;
   * pass `(ms) => new Promise((r) => setTimeout(r, ms))` to mirror the reference.
   */
  wait?: (ms: number) => Promise<void>;
}

/** Outcome of `quiz.autoParticipate` (port of `runQuizAutomation`). */
export interface QuizAutoParticipateResult {
  outcome: QuizAutoParticipateOutcome;
  /** Human-readable status, mirroring the reference toast strings. */
  message: string;
  quizId: number | null;
  /** Latest quiz state observed (after the join re-fetch when one happened). */
  quiz: QuizData | null;
  joined: boolean;
  justJoined: boolean;
  selectedPlot: QuizPlot | null;
  selection: QuizSelection | null;
  claim: ClaimQuizResponse | null;
  retriedClaim: boolean;
  /** Error from the failing step (claim failure, network error), if any. */
  error: unknown;
}
