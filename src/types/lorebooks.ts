export interface LorebookSummary {
  id: string;
  title: string;
  description?: string | null;
  [key: string]: unknown;
}

export interface LorebookListItem {
  lorebook: LorebookSummary;
  coverImageUrl?: string | null;
}

export interface LorebookListResponse {
  lorebooks: LorebookListItem[];
  nextCursor?: string | null;
}
