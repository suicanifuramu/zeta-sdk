export interface RecommendedMessageEntry {
  replies?: Array<{
    id?: string;
    text?: string;
    content?: string;
    type?: string;
  }>;
  text?: string;
  content?: string;
}

export interface RecommendedResponse {
  isAbusing?: boolean;
  recommendedMessages?: RecommendedMessageEntry[];
  messages?: RecommendedMessageEntry[];
}

export interface RefreshRecommendedResponse {
  success: boolean;
  count?: number;
}

export interface RecommendQuotaResponse {
  remainCount?: number;
  remainingCount?: number;
  totalCount?: number;
  resetAt?: string;
}
