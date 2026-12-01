import { describe, expect, it } from "vitest";
import * as sdk from "../../src/index.js";
import * as nodeEntry from "../../src/node/index.js";
import type { FileTokenStoreOptions } from "../../src/node/index.js";
import type {
  RefreshPolicy,
  StoredTokens,
  TokenPersistSink,
  TokensHandler,
  ZetaTokenPersistErrorInit,
  ChatRegenerateResult,
  ChatStreamResult,
  CreatorImagesRequestOptions,
  CreatorLorebooksRequestOptions,
  CreatorPlotDraft,
  CreatorPlotsRequestOptions,
  CreatorPlotStatsDuration,
  CreatorPlotStatsLevel,
  CreatorPlotStatsResponse,
  CreatorPluginsRequestOptions,
  CreatorProfileImagesRequestOptions,
  DeleteAndVerifyOptions,
  ExampleChatBody,
  ExampleChatReplyPart,
  ExampleChatResult,
  ExampleChatStreamOptions,
  ExampleChatStreamRequest,
  GenerateExampleChatOptions,
  GetCreatorPlotStatsOptions,
  ListCreatorPlotsParams,
  LorebookRecommendParams,
  PlotPluginPutResult,
  PlotRankingOptions,
  PlotStorySettings,
  ProfileImageListParams,
  QuizAutoParticipateOptions,
  QuizAutoParticipateResult,
  RecommendationRequestOptions,
  RegisterProfileImageJobsBody,
  SetChatProfileImageOptions,
  StartNewChatOptions,
  StartNewChatResult,
  StylePreset,
  UpdateStorySettingsOptions,
  WaitForJobOptions,
} from "../../src/index.js";

/** Fails `pnpm typecheck` if any of these types stops being re-exported. */
type PublicTypeCheck = [
  RefreshPolicy,
  StoredTokens,
  TokenPersistSink,
  TokensHandler,
  ZetaTokenPersistErrorInit,
  FileTokenStoreOptions,
  ChatStreamResult,
  ChatRegenerateResult,
  StartNewChatOptions,
  StartNewChatResult,
  QuizAutoParticipateOptions,
  QuizAutoParticipateResult,
  DeleteAndVerifyOptions,
  WaitForJobOptions,
  ListCreatorPlotsParams,
  CreatorPlotsRequestOptions,
  GetCreatorPlotStatsOptions,
  CreatorPlotStatsResponse,
  CreatorPlotStatsDuration,
  CreatorPlotStatsLevel,
  CreatorProfileImagesRequestOptions,
  RegisterProfileImageJobsBody,
  ProfileImageListParams,
  CreatorImagesRequestOptions,
  SetChatProfileImageOptions,
  CreatorLorebooksRequestOptions,
  LorebookRecommendParams,
  CreatorPluginsRequestOptions,
  PlotPluginPutResult,
  ExampleChatBody,
  ExampleChatStreamRequest,
  ExampleChatStreamOptions,
  GenerateExampleChatOptions,
  ExampleChatReplyPart,
  ExampleChatResult,
  PlotRankingOptions,
  RecommendationRequestOptions,
  PlotStorySettings,
  StylePreset,
  CreatorPlotDraft,
  UpdateStorySettingsOptions,
];

const typeCheck: PublicTypeCheck | null = null;

describe("public exports", () => {
  it("exports every resource class and helper", () => {
    const runtimeExports: Record<string, unknown> = {
      Resource: sdk.Resource,
      AccountResource: sdk.AccountResource,
      ChatProfilesResource: sdk.ChatProfilesResource,
      UserChatProfilesResource: sdk.UserChatProfilesResource,
      RoomPlotChatProfilesResource: sdk.RoomPlotChatProfilesResource,
      CreatorResource: sdk.CreatorResource,
      CreatorPlotsResource: sdk.CreatorPlotsResource,
      CreatorProfileImagesResource: sdk.CreatorProfileImagesResource,
      CreatorImagesResource: sdk.CreatorImagesResource,
      CreatorExampleChatResource: sdk.CreatorExampleChatResource,
      CreatorLorebooksResource: sdk.CreatorLorebooksResource,
      CreatorPluginsResource: sdk.CreatorPluginsResource,
      DiscoveryResource: sdk.DiscoveryResource,
      MessagesResource: sdk.MessagesResource,
      PlotsResource: sdk.PlotsResource,
      QuizResource: sdk.QuizResource,
      RecommendationsResource: sdk.RecommendationsResource,
      RoomsResource: sdk.RoomsResource,
      SearchResource: sdk.SearchResource,
      getNextCursor: sdk.getNextCursor,
      DELETE_BACKOFF_MS: sdk.DELETE_BACKOFF_MS,
      DELETE_CONFIRM_MS: sdk.DELETE_CONFIRM_MS,
      sleep: sdk.sleep,
      ZetaClient: sdk.ZetaClient,
      ZetaApiError: sdk.ZetaApiError,
      ZetaAuthError: sdk.ZetaAuthError,
      ZetaStreamError: sdk.ZetaStreamError,
      ZetaTokenPersistError: sdk.ZetaTokenPersistError,
      ZetaValidationError: sdk.ZetaValidationError,
      MemoryTokenStore: sdk.MemoryTokenStore,
      TokenManager: sdk.TokenManager,
      FileTokenStore: nodeEntry.FileTokenStore,
      validatePlotStorySettings: sdk.validatePlotStorySettings,
      assertPlotStorySettings: sdk.assertPlotStorySettings,
      formatMessageText: sdk.formatMessageText,
      optimizeImageUrl: sdk.optimizeImageUrl,
    };

    for (const [name, value] of Object.entries(runtimeExports)) {
      expect(value, name).toBeDefined();
    }
  });

  it("keeps the type-only exports importable", () => {
    expect(typeCheck).toBeNull();
    expect(sdk.DELETE_BACKOFF_MS).toEqual([2000, 4000]);
    expect(sdk.DELETE_CONFIRM_MS).toBe(2000);
  });

  it("exposes a standalone getNextCursor helper", () => {
    expect(sdk.getNextCursor({ nextCursor: "next-1" })).toBe("next-1");
    expect(sdk.getNextCursor({ cursor: "cursor-1" })).toBe("cursor-1");
    expect(sdk.getNextCursor({})).toBeNull();
  });
});
