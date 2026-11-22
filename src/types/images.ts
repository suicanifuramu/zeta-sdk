export interface ImageUploadResponse {
  imageUrl: string;
}

export interface ProfileImageStyle {
  id: string;
  model: string;
  name: string;
  /** Pieces per generation (observed values: 0 and 4). */
  price: number;
  hasDiscount?: boolean | null;
  thumbnail: string;
  isZetaModel: boolean;
  defaultPrompt?: string | null;
  negativePrompt?: string | null;
  enabled?: boolean | null;
  [key: string]: unknown;
}

export interface ProfileImageResult {
  id: string;
  prompt?: string | null;
  defaultPrompt?: string | null;
  negativePrompt?: string | null;
  seed?: number | null;
  style?: ProfileImageStyle | null;
  /** Signed URL. Store and send it exactly as returned. */
  imageUrl: string;
  saved?: boolean | null;
  createdAt?: string | null;
  expiredAt?: string | null;
  [key: string]: unknown;
}

export interface ProfileImageHistoryResponse {
  profileImages: ProfileImageResult[];
  nextCursor?: string | null;
}

export interface ProfileImageJobStatus {
  status: string;
  userStatus?: string | null;
  blockDays?: number | null;
  profileImageResultId?: string | null;
}

export interface ImageSetResult {
  type: string;
  imageUrl: string | null;
  [key: string]: unknown;
}

export interface GalleryImage {
  imageUrl: string;
  aspectRatio?: number | null;
}
