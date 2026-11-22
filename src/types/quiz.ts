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
