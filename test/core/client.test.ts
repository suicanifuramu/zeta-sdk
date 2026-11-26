import { describe, expect, it } from "vitest";
import { ZetaClient } from "../../src/client.js";
import { DEFAULT_APP_VERSION } from "../../src/core/version.js";
import { TokenManager } from "../../src/core/tokens.js";
import { AccountResource } from "../../src/resources/account.js";
import { DiscoveryResource } from "../../src/resources/discovery.js";
import { SearchResource } from "../../src/resources/search.js";
import { PlotsResource } from "../../src/resources/plots.js";
import { RoomsResource } from "../../src/resources/rooms.js";
import { MessagesResource } from "../../src/resources/messages.js";
import { RecommendationsResource } from "../../src/resources/recommendations.js";
import { ChatProfilesResource } from "../../src/resources/chat-profiles.js";
import { QuizResource } from "../../src/resources/quiz.js";
import { CreatorResource } from "../../src/resources/creator/index.js";
import { CreatorPlotsResource } from "../../src/resources/creator/plots.js";
import { CreatorProfileImagesResource } from "../../src/resources/creator/profile-images.js";
import { CreatorImagesResource } from "../../src/resources/creator/images.js";
import { CreatorExampleChatResource } from "../../src/resources/creator/example-chat.js";
import { CreatorLorebooksResource } from "../../src/resources/creator/lorebooks.js";
import { CreatorPluginsResource } from "../../src/resources/creator/plugins.js";
import { MemoryTokenStore } from "../../src/core/storage.js";
import type { StoredTokens } from "../../src/core/storage.js";
import { createMockFetch } from "../helpers/mock-fetch.js";
import { TestTokenStore } from "../helpers/token-store.js";

const mock = createMockFetch();

function makeClient(): ZetaClient {
  return new ZetaClient({
    deviceId: "device-fake-0001",
    fetch: mock.fetch,
    language: "ENGLISH",
  });
}

describe("ZetaClient", () => {
  it("requires a deviceId", () => {
    expect(
      () => new ZetaClient({ deviceId: "   ", fetch: mock.fetch }),
    ).toThrow(TypeError);
  });

  it("exposes auth and every resource, including creator sub-resources", () => {
    const client = makeClient();

    expect(client.auth).toBeInstanceOf(TokenManager);
    expect(client.account).toBeInstanceOf(AccountResource);
    expect(client.discovery).toBeInstanceOf(DiscoveryResource);
    expect(client.search).toBeInstanceOf(SearchResource);
    expect(client.plots).toBeInstanceOf(PlotsResource);
    expect(client.rooms).toBeInstanceOf(RoomsResource);
    expect(client.messages).toBeInstanceOf(MessagesResource);
    expect(client.recommendations).toBeInstanceOf(RecommendationsResource);
    expect(client.chatProfiles).toBeInstanceOf(ChatProfilesResource);
    expect(client.quiz).toBeInstanceOf(QuizResource);
    expect(client.creator).toBeInstanceOf(CreatorResource);

    expect(client.creator.plots).toBeInstanceOf(CreatorPlotsResource);
    expect(client.creator.profileImages).toBeInstanceOf(
      CreatorProfileImagesResource,
    );
    expect(client.creator.images).toBeInstanceOf(CreatorImagesResource);
    expect(client.creator.exampleChat).toBeInstanceOf(
      CreatorExampleChatResource,
    );
    expect(client.creator.lorebooks).toBeInstanceOf(CreatorLorebooksResource);
    expect(client.creator.plugins).toBeInstanceOf(CreatorPluginsResource);
  });

  it("uses the default app version and exposes it", () => {
    expect(makeClient().appVersion).toBe(DEFAULT_APP_VERSION);
  });

  it("seeds the gender from the options and normalizes setGender", () => {
    const client = new ZetaClient({
      deviceId: "device-fake-0001",
      fetch: mock.fetch,
      language: "ENGLISH",
      gender: " female ",
    });
    expect(client.gender).toBe("FEMALE");
    expect(client.auth.getState().gender).toBe("FEMALE");

    client.setGender("male");
    expect(client.gender).toBe("MALE");
    expect(client.auth.getState().gender).toBe("MALE");

    client.setGender("");
    expect(client.gender).toBe("");
    expect(client.auth.getState().gender).toBe("");
  });

  it("defaults the gender to an empty string", () => {
    expect(makeClient().gender).toBe("");
    expect(makeClient().auth.getState().gender).toBe("");
  });

  it("exposes parseCredentials statically", () => {
    expect(ZetaClient.parseCredentials("aaa.bbb.ccc")).toEqual({
      accessToken: "aaa.bbb.ccc",
    });
  });

  describe("single-use refresh token guard", () => {
    it("rejects a refresh token without any persistence", () => {
      expect(
        () =>
          new ZetaClient({
            deviceId: "device-fake-0001",
            refreshToken: "refresh-fake",
            fetch: mock.fetch,
          }),
      ).toThrow(/single-use/);
    });

    it("rejects a non-persistent custom store without onTokens", () => {
      expect(
        () =>
          new ZetaClient({
            deviceId: "device-fake-0001",
            tokenStore: new MemoryTokenStore({ refreshToken: "refresh-fake" }),
            fetch: mock.fetch,
          }),
      ).toThrow(/single-use/);
    });

    it.each([
      ["onTokens", { onTokens: (): void => undefined }],
      ["a persistent store", { tokenStore: new TestTokenStore() }],
      ['refreshPolicy "never"', { refreshPolicy: "never" as const }],
      ["the explicit opt-out", { unsafeEphemeralRefresh: true }],
    ])("accepts a refresh token with %s", (_label, extra) => {
      const options =
        "tokenStore" in extra
          ? { deviceId: "device-fake-0001", fetch: mock.fetch, ...extra }
          : {
              deviceId: "device-fake-0001",
              refreshToken: "refresh-fake",
              fetch: mock.fetch,
              ...extra,
            };
      expect(() => new ZetaClient(options)).not.toThrow();
    });

    it("accepts an access token alone (nothing to rotate)", () => {
      expect(
        () =>
          new ZetaClient({
            deviceId: "device-fake-0001",
            accessToken: "aaa.bbb.ccc",
            fetch: mock.fetch,
          }),
      ).not.toThrow();
    });

    it("rejects initial tokens next to a tokenStore", () => {
      expect(
        () =>
          new ZetaClient({
            deviceId: "device-fake-0001",
            tokenStore: new TestTokenStore(),
            refreshToken: "refresh-fake",
            fetch: mock.fetch,
          }),
      ).toThrow(/seed/);
    });

    it("rejects an unknown refreshPolicy", () => {
      expect(
        () =>
          new ZetaClient({
            deviceId: "device-fake-0001",
            fetch: mock.fetch,
            refreshPolicy: "sometimes" as never,
          }),
      ).toThrow(TypeError);
    });
  });

  it("wires the provided token store and onTokens callback", async () => {
    const tokens: StoredTokens[] = [];
    const client = new ZetaClient({
      deviceId: "device-fake-0001",
      accessToken: "aaa.bbb.ccc",
      refreshToken: "refresh-fake",
      fetch: createMockFetch([
        {
          body: JSON.stringify({
            accessToken: "ddd.eee.fff",
            refreshToken: "refresh-rotated",
          }),
        },
      ]).fetch,
      language: "ENGLISH",
      onTokens: (value) => {
        tokens.push(value);
      },
    });

    await client.auth.refresh({ force: true });
    expect(client.auth.getAccessToken()).toBe("ddd.eee.fff");
    expect(client.auth.getRefreshToken()).toBe("refresh-rotated");
    expect(tokens).toEqual([
      { accessToken: "ddd.eee.fff", refreshToken: "refresh-rotated" },
    ]);
  });
});
