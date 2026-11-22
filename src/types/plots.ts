import type { IntroItem } from "./intros.js";
import type { PlotChatProfile } from "./profiles.js";

export interface Plot {
  id: string;
  name: string;
  imageUrl?: string | null;
  coverImageUrl?: string;
  shortDescription?: string | null;
  interactionCount?: number;
  hashtags?: string[];
  rank?: number;
  rankDiff?: number;
  isNew?: boolean;
  characters?: Character[];
  /**
   * Preset chat profiles defined by the plot creator. The Android client reads
   * these from `room.plot.chatProfiles` rather than fetching the plot separately.
   */
  chatProfiles?: PlotChatProfile[];
}

export interface Character {
  id: string;
  name: string;
  imageUrl?: string | null;
  description?: string | null;
}

export interface CharacterImageResponse {
  images: Array<{
    imageUrl: string;
    aspectRatio: number;
  }>;
}

export interface CharacterDetail {
  id: string;
  name: string;
  description: string;
  imageUrl: string;
}

/** Plot as returned by `GET /v1/plots/{plotId}`. */
export interface PlotDetailResponse extends Plot {
  longDescription?: string | null;
  initialRoomImageUrl?: string | null;
  creator?: {
    id: string;
    nickname: string;
    username: string;
  };
  intros?: IntroItem[];
  isAboutPublic?: boolean;
  about?: {
    contents: Array<{
      content?: string | null;
      text?: string | null;
    }>;
    characters: Array<{
      characterId?: string | null;
      description?: string | null;
    }>;
  } | null;
  chatProfiles?: PlotChatProfile[];
}

export interface PlotImage {
  id: string;
  url: string;
  type: string;
  order: number;
}

export interface CharacterImage {
  id: string;
  url: string;
  characterId: string;
  order: number;
}

export interface SimilarPlotsResponse {
  plots?: Plot[];
}

export interface LikedPlotsResponse {
  plots?: Plot[];
  cursor?: string;
  nextCursor?: string;
}
