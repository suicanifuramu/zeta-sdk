import type { IntroItem } from "./intros.js";
import type { PlotChatProfile } from "./profiles.js";

export interface Plot {
  id: string;
  name: string;
  imageUrl?: string;
  coverImageUrl?: string;
  shortDescription?: string;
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
  imageUrl?: string;
  description?: string;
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
  longDescription?: string;
  initialRoomImageUrl?: string;
  creator?: {
    id: string;
    nickname: string;
    username: string;
  };
  intros?: IntroItem[];
  isAboutPublic?: boolean;
  about?: {
    contents: Array<{
      content?: string;
      text?: string;
    }>;
    characters: Array<{
      characterId: string;
      description: string;
    }>;
  };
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
