import { ZetaError } from "../core/errors.js";
import { path } from "../core/path.js";
import type {
  ActiveRoomIdResponse,
  ApiRoomsResponse,
  CreateIntroResponse,
  CreateRoomOptions,
  CreateRoomResponse,
  CyoaSettingResponse,
  DeleteRoomResponse,
  IntroBeforeSelectionResponse,
  ModelSettingResponse,
  RoomDetailResponse,
  RoomRequestOptions,
  RoomsListOptions,
  StartNewChatOptions,
  StartNewChatResult,
} from "../types/rooms.js";
import type { PlotDetailResponse } from "../types/plots.js";
import type { SelectedPersonaResponse, SelectedUserPersonaResponse } from "../types/profiles.js";
import { Resource } from "./base.js";

/**
 * Cursor for the next page of rooms; `null` when the API returned none
 * (single page). Pure helper, no HTTP call.
 *
 * @see api.ts:getNextRoomsCursor
 */
export function getNextCursor(data: ApiRoomsResponse): string | null {
  return data.nextCursor || data.cursor || null;
}

/** Room lifecycle, settings, intros and the new-chat helper (api-spec §5.6). */
export class RoomsResource extends Resource {
  /**
   * Active room for a plot, if the server still has one.
   *
   * `GET /v1/rooms/active-room-id?plotId=...`
   *
   * @see api.ts:getActiveRoomId
   */
  getActiveRoomId(
    plotId: string,
    options: RoomRequestOptions = {},
  ): Promise<ActiveRoomIdResponse> {
    return this.http.request<ActiveRoomIdResponse>(
      "GET",
      "/v1/rooms/active-room-id",
      { query: { plotId }, signal: options.signal },
    );
  }

  /**
   * Creates a room for a plot. The body is `{ plotId }`, or
   * `{ plotId, intent }` when an intent is given.
   *
   * `POST /v1/rooms`
   *
   * @see api.ts:createRoom
   */
  create(
    plotId: string,
    options: CreateRoomOptions = {},
  ): Promise<CreateRoomResponse> {
    const body = options.intent
      ? { plotId, intent: options.intent }
      : { plotId };
    return this.http.request<CreateRoomResponse>("POST", "/v1/rooms", {
      body,
      signal: options.signal,
    });
  }

  /**
   * One page of rooms, newest last message first (`limit` defaults to 30).
   *
   * `GET /v1/rooms?limit&orderBy.property=LAST_MESSAGE_TIME&orderBy.direction=DESC[&cursor]`
   *
   * @see api.ts:getRooms
   */
  list(options: RoomsListOptions = {}): Promise<ApiRoomsResponse> {
    return this.http.request<ApiRoomsResponse>("GET", "/v1/rooms", {
      query: {
        limit: options.limit ?? 30,
        "orderBy.property": "LAST_MESSAGE_TIME",
        "orderBy.direction": "DESC",
        cursor: options.cursor || undefined,
      },
      signal: options.signal,
    });
  }

  /**
   * Room detail; the response embeds the plot (characters, chat profiles, ...).
   *
   * `GET /v1/rooms/{roomId}`
   *
   * @see api.ts:getRoom
   */
  get(
    roomId: string,
    options: RoomRequestOptions = {},
  ): Promise<RoomDetailResponse> {
    return this.http.request<RoomDetailResponse>(
      "GET",
      path`/v1/rooms/${roomId}`,
      { signal: options.signal },
    );
  }

  /**
   * Deletes the room and its messages.
   *
   * `DELETE /v1/rooms/{roomId}`
   *
   * @see api.ts:deleteRoom
   */
  delete(
    roomId: string,
    options: RoomRequestOptions = {},
  ): Promise<DeleteRoomResponse> {
    return this.http.request<DeleteRoomResponse>(
      "DELETE",
      path`/v1/rooms/${roomId}`,
      { signal: options.signal },
    );
  }

  /**
   * Model settings shown as the chat header subtitle.
   *
   * `GET /v1/rooms/{roomId}/model-setting`
   *
   * @see api.ts:getRoomModelSetting
   */
  getModelSetting(
    roomId: string,
    options: RoomRequestOptions = {},
  ): Promise<ModelSettingResponse> {
    return this.http.request<ModelSettingResponse>(
      "GET",
      path`/v1/rooms/${roomId}/model-setting`,
      { signal: options.signal },
    );
  }

  /**
   * Room-level CYOA setting (per-message `cyoa` is used by the chat UI instead).
   *
   * `GET /v1/rooms/{roomId}/settings/cyoa`
   *
   * @see api.ts:getRoomCyoaSetting
   */
  getCyoaSetting(
    roomId: string,
    options: RoomRequestOptions = {},
  ): Promise<CyoaSettingResponse> {
    return this.http.request<CyoaSettingResponse>(
      "GET",
      path`/v1/rooms/${roomId}/settings/cyoa`,
      { signal: options.signal },
    );
  }

  /**
   * Intro messages shown while the chat-profile sheet is open (empty rooms).
   *
   * `GET /v1/rooms/{roomId}/intros/before-selection`
   *
   * @see api.ts:getIntroBeforeSelection
   */
  getIntroBeforeSelection(
    roomId: string,
    options: RoomRequestOptions = {},
  ): Promise<IntroBeforeSelectionResponse> {
    return this.http.request<IntroBeforeSelectionResponse>(
      "GET",
      path`/v1/rooms/${roomId}/intros/before-selection`,
      { signal: options.signal },
    );
  }

  /**
   * Generates the opening message after a chat profile is selected (no body).
   *
   * `POST /v1/rooms/{roomId}/intros`
   *
   * @see api.ts:createIntro
   */
  createIntro(
    roomId: string,
    options: RoomRequestOptions = {},
  ): Promise<CreateIntroResponse> {
    return this.http.request<CreateIntroResponse>(
      "POST",
      path`/v1/rooms/${roomId}/intros`,
      { signal: options.signal },
    );
  }

  /**
   * Legacy selected persona, wrapped in `{ profile }`
   * (`api.ts:getSelectedPersona`; unverified server shape).
   *
   * `GET /v1/plots/{plotId}/rooms/{roomId}/user-personas/selected`
   *
   * @see api.ts:getSelectedPersona
   */
  getSelectedPersona(
    plotId: string,
    roomId: string,
    options: RoomRequestOptions = {},
  ): Promise<SelectedPersonaResponse> {
    return this.http.request<SelectedPersonaResponse>(
      "GET",
      path`/v1/plots/${plotId}/rooms/${roomId}/user-personas/selected`,
      { signal: options.signal },
    );
  }

  /**
   * Legacy selected user persona used as the message-export fallback.
   *
   * `GET /v1/plots/{plotId}/rooms/{roomId}/user-personas/selected`
   *
   * @see api.ts:getSelectedUserPersona
   */
  getSelectedUserPersona(
    plotId: string,
    roomId: string,
    options: RoomRequestOptions = {},
  ): Promise<SelectedUserPersonaResponse> {
    return this.http.request<SelectedUserPersonaResponse>(
      "GET",
      path`/v1/plots/${plotId}/rooms/${roomId}/user-personas/selected`,
      { signal: options.signal },
    );
  }

  /**
   * High-level new-chat flow: fetches the plot in parallel, reuses the active
   * room when the server reports one, otherwise creates a room. Errors from the
   * active-room lookup are treated as "no active room", like the reference.
   *
   * Unlike the reference (which returns silently / shows a toast), a missing
   * room id after creation throws a {@link ZetaError}. The plot fetch is awaited,
   * so a failing plot request delays the result (it resolves to `null`).
   *
   * The reference stores the plot name/image in `sessionStorage` and preloads
   * images; the SDK has no such globals, so the fetched plot is returned instead.
   *
   * @see new-chat.ts:startNewChat
   */
  async startNewChat(
    plotId: string,
    options: StartNewChatOptions = {},
  ): Promise<StartNewChatResult> {
    const plotPromise =
      options.includePlot === false
        ? Promise.resolve<PlotDetailResponse | null>(null)
        : this.fetchPlot(plotId, options.signal);

    let roomId: string | undefined;
    try {
      const active = await this.getActiveRoomId(plotId, {
        signal: options.signal,
      });
      roomId = active.roomId;
    } catch (error) {
      if (options.signal?.aborted) throw error;
      // Any failure is treated as "no active room" (reference behavior).
    }

    let created = false;
    if (!roomId) {
      const room = await this.create(plotId, {
        intent: options.intent,
        signal: options.signal,
      });
      roomId = room.id;
      created = true;
    }
    if (!roomId) {
      throw new ZetaError("startNewChat: room creation returned no id");
    }

    const plot = await plotPromise;
    return { roomId, created, plot };
  }

  private async fetchPlot(
    plotId: string,
    signal?: AbortSignal,
  ): Promise<PlotDetailResponse | null> {
    try {
      return await this.http.request<PlotDetailResponse>(
        "GET",
        path`/v1/plots/${plotId}`,
        { signal },
      );
    } catch {
      return null;
    }
  }
}
