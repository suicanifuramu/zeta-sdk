import { toFormData } from "../../core/multipart.js";
import type { FileInput, PreparedImage } from "../../core/multipart.js";
import type { CropCoordinates } from "../../types/creator.js";
import type { GalleryImage, ImageSetResult } from "../../types/images.js";
import type {
  ImageSetResults,
  ImageUrlResponse,
} from "../../types/schemas.js";
import { Resource } from "../base.js";

/** Options accepted by every creator image request. */
export interface CreatorImagesRequestOptions {
  signal?: AbortSignal;
}

/** Options of {@link CreatorImagesResource.setChatProfileImage}. */
export interface SetChatProfileImageOptions extends CreatorImagesRequestOptions {
  /** Generation result id (history item id), when the image was generated. */
  profileImageResultId?: string | null;
}

interface GalleryWire {
  images: Array<{ imageUrl: string; aspectRatio?: number | null }>;
}

function asFileInput(image: PreparedImage): FileInput {
  return { data: image.blob, fileName: image.fileName };
}

function galleryFrom(data: GalleryWire): GalleryImage[] {
  return (data.images ?? []).map((image) => ({
    imageUrl: image.imageUrl,
    aspectRatio: image.aspectRatio ?? 1,
  }));
}

/** Character/cover galleries and chat-profile images (§5.13). */
export class CreatorImagesResource extends Resource {
  /**
   * Registers an already-generated image (by URL) as a character image.
   *
   * `POST /v2/plots/{plotId}/characters/{characterId}/images`
   *
   * @see api.ts:addCharacterImage
   */
  async addCharacterImage(
    plotId: string,
    characterId: string,
    imageUrl: string,
    options: CreatorImagesRequestOptions = {},
  ): Promise<ImageSetResult[]> {
    const form = toFormData({ imageUrls: imageUrl });
    const data = await this.http.multipart<ImageSetResults>(
      "POST",
      `/v2/plots/${encodeURIComponent(plotId)}/characters/${encodeURIComponent(characterId)}/images`,
      form,
      { signal: options.signal },
    );
    return data.results;
  }

  /**
   * Uploads a prepared local file to a character's gallery.
   *
   * `POST /v2/plots/{plotId}/characters/{characterId}/images` (multipart
   * `images`, `widths`, `heights`, `aspectRatios`)
   *
   * @see api.ts:uploadCharacterImage
   */
  async uploadCharacterImage(
    plotId: string,
    characterId: string,
    image: PreparedImage,
    options: CreatorImagesRequestOptions = {},
  ): Promise<ImageSetResult[]> {
    const form = toFormData({
      images: asFileInput(image),
      widths: image.width,
      heights: image.height,
      aspectRatios: image.aspectRatio,
    });
    const data = await this.http.multipart<ImageSetResults>(
      "POST",
      `/v2/plots/${encodeURIComponent(plotId)}/characters/${encodeURIComponent(characterId)}/images`,
      form,
      { signal: options.signal },
    );
    return data.results;
  }

  /**
   * Replaces the gallery item at `sequence` (0-based).
   *
   * `PUT /v2/plots/{plotId}/characters/{characterId}/images`
   *
   * @see api.ts:replaceCharacterImage
   */
  async replaceCharacterImage(
    plotId: string,
    characterId: string,
    image: PreparedImage,
    sequence: number,
    options: CreatorImagesRequestOptions = {},
  ): Promise<string> {
    const form = toFormData({
      image: asFileInput(image),
      width: image.width,
      height: image.height,
      aspectRatio: image.aspectRatio,
      sequence,
    });
    const data = await this.http.multipart<ImageUrlResponse>(
      "PUT",
      `/v2/plots/${encodeURIComponent(plotId)}/characters/${encodeURIComponent(characterId)}/images`,
      form,
      { signal: options.signal },
    );
    return data.imageUrl;
  }

  /**
   * Removes a character gallery item (JSON body on DELETE).
   *
   * `DELETE /v2/plots/{plotId}/characters/{characterId}/images`
   *
   * @see api.ts:deleteCharacterImage
   */
  deleteCharacterImage(
    plotId: string,
    characterId: string,
    sequence: number,
    options: CreatorImagesRequestOptions = {},
  ): Promise<unknown> {
    return this.http.request<unknown>(
      "DELETE",
      `/v2/plots/${encodeURIComponent(plotId)}/characters/${encodeURIComponent(characterId)}/images`,
      { body: { sequence }, signal: options.signal },
    );
  }

  /**
   * Server-side crop of an already-uploaded character image.
   *
   * `POST /v2/plots/{plotId}/characters/{characterId}/images/crop`
   *
   * @see api.ts:cropCharacterImage
   */
  async cropCharacterImage(
    plotId: string,
    characterId: string,
    imageUrl: string,
    cropCoordinates: CropCoordinates,
    options: CreatorImagesRequestOptions = {},
  ): Promise<string> {
    const data = await this.http.request<ImageUrlResponse>(
      "POST",
      `/v2/plots/${encodeURIComponent(plotId)}/characters/${encodeURIComponent(characterId)}/images/crop`,
      { body: { imageUrl, cropCoordinates }, signal: options.signal },
    );
    return data.imageUrl;
  }

  /**
   * Lists a character's creator gallery (`aspectRatio` defaults to 1).
   *
   * `GET /v2/plots/{plotId}/characters/{characterId}/images/creator`
   *
   * @see api.ts:listCharacterGallery
   */
  async characterGallery(
    plotId: string,
    characterId: string,
    options: CreatorImagesRequestOptions = {},
  ): Promise<GalleryImage[]> {
    const data = await this.http.request<GalleryWire>(
      "GET",
      `/v2/plots/${encodeURIComponent(plotId)}/characters/${encodeURIComponent(characterId)}/images/creator`,
      { signal: options.signal },
    );
    return galleryFrom(data);
  }

  /**
   * Registers an already-generated image as the plot cover.
   *
   * `POST /v2/plots/{plotId}/images`
   *
   * @see api.ts:addPlotCoverImage
   */
  async addCoverImage(
    plotId: string,
    imageUrl: string,
    options: CreatorImagesRequestOptions = {},
  ): Promise<ImageSetResult[]> {
    const form = toFormData({ imageUrls: imageUrl });
    const data = await this.http.multipart<ImageSetResults>(
      "POST",
      `/v2/plots/${encodeURIComponent(plotId)}/images`,
      form,
      { signal: options.signal },
    );
    return data.results;
  }

  /**
   * Uploads a prepared local file to the cover gallery.
   *
   * `POST /v2/plots/{plotId}/images` (multipart `images`, `widths`,
   * `heights`, `aspectRatios`)
   *
   * @see api.ts:uploadCoverImage
   */
  async uploadCoverImage(
    plotId: string,
    image: PreparedImage,
    options: CreatorImagesRequestOptions = {},
  ): Promise<ImageSetResult[]> {
    const form = toFormData({
      images: asFileInput(image),
      widths: image.width,
      heights: image.height,
      aspectRatios: image.aspectRatio,
    });
    const data = await this.http.multipart<ImageSetResults>(
      "POST",
      `/v2/plots/${encodeURIComponent(plotId)}/images`,
      form,
      { signal: options.signal },
    );
    return data.results;
  }

  /**
   * Removes a cover gallery item (JSON body on DELETE).
   *
   * `DELETE /v2/plots/{plotId}/images`
   *
   * @see api.ts:deleteCoverImage
   */
  deleteCoverImage(
    plotId: string,
    sequence: number,
    options: CreatorImagesRequestOptions = {},
  ): Promise<unknown> {
    return this.http.request<unknown>(
      "DELETE",
      `/v2/plots/${encodeURIComponent(plotId)}/images`,
      { body: { sequence }, signal: options.signal },
    );
  }

  /**
   * Lists the cover gallery (`aspectRatio` defaults to 1).
   *
   * `GET /v2/plots/{plotId}/images/creator`
   *
   * @see api.ts:listCoverGallery
   */
  async coverGallery(
    plotId: string,
    options: CreatorImagesRequestOptions = {},
  ): Promise<GalleryImage[]> {
    const data = await this.http.request<GalleryWire>(
      "GET",
      `/v2/plots/${encodeURIComponent(plotId)}/images/creator`,
      { signal: options.signal },
    );
    return galleryFrom(data);
  }

  /**
   * Sets a chat-profile image from a generated image URL.
   *
   * `PUT /v2/plots/{plotId}/chat-profiles/{chatProfileId}/images`
   *
   * @see api.ts:setChatProfileImage
   */
  async setChatProfileImage(
    plotId: string,
    chatProfileId: string,
    imageUrl: string,
    options: SetChatProfileImageOptions = {},
  ): Promise<string> {
    const form = toFormData({
      imageUrl,
      profileImageResultId: options.profileImageResultId || undefined,
    });
    const data = await this.http.multipart<ImageUrlResponse>(
      "PUT",
      `/v2/plots/${encodeURIComponent(plotId)}/chat-profiles/${encodeURIComponent(chatProfileId)}/images`,
      form,
      { signal: options.signal },
    );
    return data.imageUrl;
  }

  /**
   * Uploads a prepared local file as a chat-profile image (no result id).
   *
   * `PUT /v2/plots/{plotId}/chat-profiles/{chatProfileId}/images`
   * (multipart `image`, `width`, `height`, `aspectRatio`)
   *
   * @see api.ts:uploadChatProfileImage
   */
  async uploadChatProfileImage(
    plotId: string,
    chatProfileId: string,
    image: PreparedImage,
    options: CreatorImagesRequestOptions = {},
  ): Promise<string> {
    const form = toFormData({
      image: asFileInput(image),
      width: image.width,
      height: image.height,
      aspectRatio: image.aspectRatio,
    });
    const data = await this.http.multipart<ImageUrlResponse>(
      "PUT",
      `/v2/plots/${encodeURIComponent(plotId)}/chat-profiles/${encodeURIComponent(chatProfileId)}/images`,
      form,
      { signal: options.signal },
    );
    return data.imageUrl;
  }
}
