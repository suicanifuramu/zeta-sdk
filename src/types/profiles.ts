import type { CropCoordinates } from "./creator.js";

export interface UserChatProfile {
  id: string;
  name: string;
  description?: string | null;
  isDefault?: boolean;
  profileImageUrl?: string | null;
  selected?: boolean;
}

export interface PlotChatProfile {
  id: string;
  plotId: string;
  name: string;
  imageUrl?: string | null;
  summary?: string | null;
  description?: string | null;
  isUsingDefaultName?: boolean;
}

export interface UserChatProfilesResponse {
  userChatProfiles?: UserChatProfile[];
  profiles?: UserChatProfile[];
  cursor?: string;
  nextCursor?: string;
}

export interface MyPlotChatProfileResponse {
  id: string;
  userId: string;
  roomId: string;
  plotChatProfileId?: string | null;
  name: string;
  imageUrl?: string | null;
  summary?: string | null;
  description?: string | null;
  selected?: boolean;
}

export interface SelectedUserPersonaResponse {
  name: string;
  profileImageUrl?: string | null;
  description?: string | null;
}

export interface SelectedPersonaResponse {
  profile?: UserChatProfile;
}

export interface SelectProfileResponse {
  success: boolean;
  profile?: UserChatProfile;
}

export interface SelectPlotChatProfileResponse {
  success: boolean;
}

export interface AbuseCheckResponse {
  isAbusing: boolean;
  reason?: string;
}

/** Integer pixel crop of the image (`cropCoordinates` in the reference). */
export interface ProfileRequestOptions {
  signal?: AbortSignal;
}

export interface UserChatProfilesListOptions extends ProfileRequestOptions {
  /** Defaults to 20. Omitted when falsy (0 / NaN / ""). */
  limit?: number;
  /** Only sent when non-empty. */
  plotId?: string;
  /** Only sent when non-empty. */
  roomId?: string;
}

export interface CreateUserChatProfileInput {
  name: string;
  /** Omitted from the body when falsy. */
  description?: string;
  /** Signed URL from the upload endpoint; omitted when falsy. */
  profileImageUrl?: string;
}

export interface UpdateUserChatProfileInput {
  name: string;
  /** `""` clears it; `undefined` omits the key. */
  description?: string;
  /** `""` clears it; `undefined` omits the key; a signed upload URL replaces it. */
  profileImageUrl?: string;
}

export interface SelectUserChatProfileTarget {
  plotId?: string;
  roomId?: string;
}

export interface UploadProfileImageOptions extends ProfileRequestOptions {
  /**
   * `JSON.stringify({ minX, minY, maxX, maxY })` in source pixels. Strings are
   * forwarded verbatim, objects are serialized; `undefined` / `null` / `""`
   * omit the multipart field entirely (reference `if (cropCoordinates)`).
   */
  cropCoordinates?: string | CropCoordinates | null;
}

/** Body of `POST /v1/rooms/{roomId}/user-plot-chat-profiles/selected`. */
export interface PlotChatProfileSelection {
  roomId: string;
  plotChatProfileId: string;
  plotId: string;
  name: string;
  profileImageUrl: string;
  summary: string;
  description: string;
}

export interface UpdateMyPlotChatProfileInput {
  name?: string;
  description?: string;
  /** Omitted keeps the current image; `""` clears it. */
  imageUrl?: string;
}
