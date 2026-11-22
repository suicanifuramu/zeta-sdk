import type { HttpClient } from "../core/http.js";
import { toFormData } from "../core/multipart.js";
import type { FileInput } from "../core/multipart.js";
import { path } from "../core/path.js";
import type { ImageUploadResponse } from "../types/images.js";
import type { CropCoordinates } from "../types/creator.js";
import type {
  AbuseCheckResponse,
  CreateUserChatProfileInput,
  MyPlotChatProfileResponse,
  PlotChatProfileSelection,
  ProfileRequestOptions,
  SelectPlotChatProfileResponse,
  SelectProfileResponse,
  SelectUserChatProfileTarget,
  UpdateMyPlotChatProfileInput,
  UpdateUserChatProfileInput,
  UploadProfileImageOptions,
  UserChatProfile,
  UserChatProfilesListOptions,
  UserChatProfilesResponse,
} from "../types/profiles.js";
import { Resource } from "./base.js";

function cropField(
  value: string | CropCoordinates | null | undefined,
): string | undefined {
  // The reference only appends the field when `cropCoordinates` is truthy.
  if (value === undefined || value === null || value === "") return undefined;
  return typeof value === "string" ? value : JSON.stringify(value);
}

/** Global user chat profiles (api-spec §5.9, settings page). */
export class UserChatProfilesResource extends Resource {
  /**
   * One page of user chat profiles (`limit` defaults to 20; `plotId`/`roomId`
   * are only sent when non-empty).
   *
   * `GET /v1/user-chat-profiles?limit[&plotId][&roomId]`
   *
   * @see api.ts:getUserChatProfiles
   */
  list(
    options: UserChatProfilesListOptions = {},
  ): Promise<UserChatProfilesResponse> {
    const limit = options.limit ?? 20;
    return this.http.request<UserChatProfilesResponse>(
      "GET",
      "/v1/user-chat-profiles",
      {
        query: {
          limit: limit || undefined,
          plotId: options.plotId || undefined,
          roomId: options.roomId || undefined,
        },
        signal: options.signal,
      },
    );
  }

  /**
   * Creates a user chat profile; falsy `description`/`profileImageUrl` are omitted.
   *
   * `POST /v1/user-chat-profiles`
   *
   * @see api.ts:createUserChatProfile
   */
  create(
    input: CreateUserChatProfileInput,
    options: ProfileRequestOptions = {},
  ): Promise<UserChatProfile> {
    const body: Record<string, unknown> = { name: input.name };
    if (input.description) body.description = input.description;
    if (input.profileImageUrl) body.profileImageUrl = input.profileImageUrl;
    return this.http.request<UserChatProfile>("POST", "/v1/user-chat-profiles", {
      body,
      signal: options.signal,
    });
  }

  /**
   * Runs the abuse check before create/update; `isAbusing` blocks the save.
   *
   * `POST /v1/user-chat-profiles/abusing`
   *
   * @see api.ts:checkUserChatProfileAbuse
   */
  checkAbuse(
    input: { name: string; description?: string },
    options: ProfileRequestOptions = {},
  ): Promise<AbuseCheckResponse> {
    return this.http.request<AbuseCheckResponse>(
      "POST",
      "/v1/user-chat-profiles/abusing",
      {
        body: { name: input.name, description: input.description },
        signal: options.signal,
      },
    );
  }

  /**
   * Updates a user chat profile. `description`/`profileImageUrl`: `""` clears,
   * `undefined` omits the key (keeps the current value).
   *
   * `PATCH /v1/user-chat-profiles/{profileId}`
   *
   * @see api.ts:updateUserChatProfile
   */
  update(
    profileId: string,
    input: UpdateUserChatProfileInput,
    options: ProfileRequestOptions = {},
  ): Promise<unknown> {
    const body: Record<string, unknown> = { name: input.name };
    if (input.description !== undefined) body.description = input.description;
    if (input.profileImageUrl !== undefined) {
      body.profileImageUrl = input.profileImageUrl;
    }
    return this.http.request<unknown>(
      "PATCH",
      path`/v1/user-chat-profiles/${profileId}`,
      { body, signal: options.signal },
    );
  }

  /**
   * Deletes a user chat profile (the UI confirms first).
   *
   * `DELETE /v1/user-chat-profiles/{profileId}`
   *
   * @see api.ts:deleteUserChatProfile
   */
  delete(
    profileId: string,
    options: ProfileRequestOptions = {},
  ): Promise<unknown> {
    return this.http.request<unknown>(
      "DELETE",
      path`/v1/user-chat-profiles/${profileId}`,
      { signal: options.signal },
    );
  }

  /**
   * Attaches a user chat profile to a room/plot. Both body keys are always
   * present (`undefined` is dropped by JSON serialization).
   *
   * `PUT /v1/user-chat-profiles/{profileId}/selected`
   *
   * @see api.ts:selectUserChatProfile
   */
  select(
    profileId: string,
    target: SelectUserChatProfileTarget = {},
    options: ProfileRequestOptions = {},
  ): Promise<SelectProfileResponse> {
    return this.http.request<SelectProfileResponse>(
      "PUT",
      path`/v1/user-chat-profiles/${profileId}/selected`,
      {
        body: { plotId: target.plotId, roomId: target.roomId },
        signal: options.signal,
      },
    );
  }

  /**
   * Marks the profile as the settings default (body `{}`).
   *
   * `PUT /v1/user-chat-profiles/{profileId}/default`
   *
   * @see api.ts:setDefaultUserChatProfile
   */
  setDefault(
    profileId: string,
    options: ProfileRequestOptions = {},
  ): Promise<unknown> {
    return this.http.request<unknown>(
      "PUT",
      path`/v1/user-chat-profiles/${profileId}/default`,
      { body: {}, signal: options.signal },
    );
  }

  /**
   * Uploads a user chat profile image (multipart `image`, optional
   * `cropCoordinates` JSON string). The runtime sets the boundary.
   *
   * `POST /v1/user-chat-profiles/images`
   *
   * @see api.ts:uploadUserChatProfileImage
   */
  uploadImage(
    file: FileInput | Blob,
    options: UploadProfileImageOptions = {},
  ): Promise<ImageUploadResponse> {
    const form = toFormData({
      image: file,
      cropCoordinates: cropField(options.cropCoordinates),
    });
    return this.http.multipart<ImageUploadResponse>(
      "POST",
      "/v1/user-chat-profiles/images",
      form,
      { signal: options.signal },
    );
  }
}

/** Room-scoped plot chat profiles (`/me`) (api-spec §5.9). */
export class RoomPlotChatProfilesResource extends Resource {
  /**
   * Creates (or replaces) the room-scoped `/me` record from a creator preset.
   * Empty strings are sent for unknown optional fields.
   *
   * `POST /v1/rooms/{roomId}/user-plot-chat-profiles/selected`
   *
   * @see api.ts:selectPlotChatProfile
   */
  selectPlotChatProfile(
    selection: PlotChatProfileSelection,
    options: ProfileRequestOptions = {},
  ): Promise<SelectPlotChatProfileResponse> {
    return this.http.request<SelectPlotChatProfileResponse>(
      "POST",
      path`/v1/rooms/${selection.roomId}/user-plot-chat-profiles/selected`,
      {
        body: {
          plotChatProfileId: selection.plotChatProfileId,
          plotId: selection.plotId,
          name: selection.name,
          profileImageUrl: selection.profileImageUrl,
          summary: selection.summary,
          description: selection.description,
        },
        signal: options.signal,
      },
    );
  }

  /**
   * The user's room-scoped plot chat profile. Once it exists it is the only
   * plot profile the UI shows.
   *
   * `GET /v1/rooms/{roomId}/user-plot-chat-profiles/me`
   *
   * @see api.ts:getMyPlotChatProfile
   */
  getMine(
    roomId: string,
    options: ProfileRequestOptions = {},
  ): Promise<MyPlotChatProfileResponse> {
    return this.http.request<MyPlotChatProfileResponse>(
      "GET",
      path`/v1/rooms/${roomId}/user-plot-chat-profiles/me`,
      { signal: options.signal },
    );
  }

  /**
   * Updates the `/me` record; only provided keys are sent (an omitted
   * `imageUrl` keeps the current image).
   *
   * `PATCH /v1/rooms/{roomId}/user-plot-chat-profiles/me`
   *
   * @see api.ts:updateMyPlotChatProfile
   */
  updateMine(
    roomId: string,
    input: UpdateMyPlotChatProfileInput,
    options: ProfileRequestOptions = {},
  ): Promise<unknown> {
    const body: Record<string, unknown> = {};
    if (input.name !== undefined) body.name = input.name;
    if (input.description !== undefined) body.description = input.description;
    if (input.imageUrl !== undefined) body.imageUrl = input.imageUrl;
    return this.http.request<unknown>(
      "PATCH",
      path`/v1/rooms/${roomId}/user-plot-chat-profiles/me`,
      { body, signal: options.signal },
    );
  }

  /**
   * Switches the room's selection to an existing `/me` record (no new record).
   *
   * `PUT /v1/rooms/{roomId}/user-plot-chat-profiles/{plotChatProfileId}/selected`
   *
   * @see api.ts:selectMyPlotChatProfile
   */
  selectMine(
    roomId: string,
    plotChatProfileId: string,
    plotId: string,
    options: ProfileRequestOptions = {},
  ): Promise<SelectPlotChatProfileResponse> {
    return this.http.request<SelectPlotChatProfileResponse>(
      "PUT",
      path`/v1/rooms/${roomId}/user-plot-chat-profiles/${plotChatProfileId}/selected`,
      { body: { plotId }, signal: options.signal },
    );
  }

  /**
   * Uploads a room plot profile image (multipart `image`, optional
   * `cropCoordinates`; the UI enforces a 256 px minimum).
   *
   * `POST /v1/user-plot-chat-profiles/images`
   *
   * @see api.ts:uploadUserPlotChatProfileImage
   */
  uploadImage(
    file: FileInput | Blob,
    options: UploadProfileImageOptions = {},
  ): Promise<ImageUploadResponse> {
    const form = toFormData({
      image: file,
      cropCoordinates: cropField(options.cropCoordinates),
    });
    return this.http.multipart<ImageUploadResponse>(
      "POST",
      "/v1/user-plot-chat-profiles/images",
      form,
      { signal: options.signal },
    );
  }
}

/** Chat-profile endpoints; `user` = global profiles, `room` = `/me` records. */
export class ChatProfilesResource extends Resource {
  readonly user: UserChatProfilesResource;
  readonly room: RoomPlotChatProfilesResource;

  constructor(http: HttpClient) {
    super(http);
    this.user = new UserChatProfilesResource(http);
    this.room = new RoomPlotChatProfilesResource(http);
  }
}
