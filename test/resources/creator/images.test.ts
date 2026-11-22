import { describe, expect, it } from "vitest";
import { CreatorImagesResource } from "../../../src/resources/creator/images.js";
import { createTestHttp, TEST_BASE_URL } from "../../helpers/client.js";
import { makeAccessToken } from "../../helpers/jwt.js";
import { createMockFetch } from "../../helpers/mock-fetch.js";
import type { ScriptedResponse } from "../../helpers/mock-fetch.js";

const RESULT = { type: "Success", imageUrl: "https://img/added.jpg" };

function setup(responses: ScriptedResponse[] = []) {
  const mock = createMockFetch(responses);
  const { http } = createTestHttp({
    mock,
    accessToken: makeAccessToken(60 * 60 * 1000),
  });
  return { mock, resource: new CreatorImagesResource(http) };
}

function preparedImage() {
  return {
    blob: new Blob([new Uint8Array([1, 2, 3])], { type: "image/jpeg" }),
    fileName: "photo.jpg",
    width: 1200,
    height: 800,
    aspectRatio: 1.5,
  };
}

function expectNoMultipartContentType(mock: ReturnType<typeof createMockFetch>): void {
  expect(mock.calls[0]!.headers["Content-Type"]).toBeUndefined();
}

describe("CreatorImagesResource", () => {
  it("adds a generated character image by URL", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ results: [RESULT] }) },
    ]);

    const result = await resource.addCharacterImage(
      "plot-1",
      "char-1",
      "https://img/gen.jpg",
    );

    expect(result).toEqual([RESULT]);
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v2/plots/plot-1/characters/char-1/images`,
    );
    const form = mock.formData(0);
    expect(form.get("imageUrls")).toBe("https://img/gen.jpg");
    expectNoMultipartContentType(mock);
  });

  it("uploads a character image with size fields", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ results: [RESULT] }) },
    ]);

    const result = await resource.uploadCharacterImage(
      "plot-1",
      "char-1",
      preparedImage(),
    );

    expect(result).toEqual([RESULT]);
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v2/plots/plot-1/characters/char-1/images`,
    );
    const form = mock.formData(0);
    const file = form.get("images");
    expect(file).toBeInstanceOf(Blob);
    expect((file as File).name).toBe("photo.jpg");
    expect((file as File).type).toBe("image/jpeg");
    expect(form.get("widths")).toBe("1200");
    expect(form.get("heights")).toBe("800");
    expect(form.get("aspectRatios")).toBe("1.5");
    expectNoMultipartContentType(mock);
  });

  it("replaces a character image at a sequence", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ imageUrl: "https://img/replaced.jpg" }) },
    ]);

    const result = await resource.replaceCharacterImage(
      "plot-1",
      "char-1",
      preparedImage(),
      2,
    );

    expect(result).toBe("https://img/replaced.jpg");
    expect(mock.calls[0]!.method).toBe("PUT");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v2/plots/plot-1/characters/char-1/images`,
    );
    const form = mock.formData(0);
    expect((form.get("image") as File).name).toBe("photo.jpg");
    expect(form.get("width")).toBe("1200");
    expect(form.get("height")).toBe("800");
    expect(form.get("aspectRatio")).toBe("1.5");
    expect(form.get("sequence")).toBe("2");
  });

  it("deletes a character image with a JSON body", async () => {
    const { mock, resource } = setup([{ body: JSON.stringify({ ok: true }) }]);

    const result = await resource.deleteCharacterImage("plot-1", "char-1", 2);

    expect(result).toEqual({ ok: true });
    expect(mock.calls[0]!.method).toBe("DELETE");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v2/plots/plot-1/characters/char-1/images`,
    );
    expect(mock.json(0)).toEqual({ sequence: 2 });
  });

  it("crops a character image", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ imageUrl: "https://img/cropped.jpg" }) },
    ]);

    const result = await resource.cropCharacterImage(
      "plot-1",
      "char-1",
      "https://img/gen.jpg",
      { minX: 1, minY: 2, maxX: 3, maxY: 4 },
    );

    expect(result).toBe("https://img/cropped.jpg");
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v2/plots/plot-1/characters/char-1/images/crop`,
    );
    expect(mock.json(0)).toEqual({
      imageUrl: "https://img/gen.jpg",
      cropCoordinates: { minX: 1, minY: 2, maxX: 3, maxY: 4 },
    });
  });

  it("lists the character gallery with a default aspect ratio", async () => {
    const { mock, resource } = setup([
      {
        body: JSON.stringify({
          images: [
            { imageUrl: "https://img/a.jpg", aspectRatio: 0.75 },
            { imageUrl: "https://img/b.jpg" },
          ],
        }),
      },
    ]);

    const result = await resource.characterGallery("plot-1", "char-1");

    expect(result).toEqual([
      { imageUrl: "https://img/a.jpg", aspectRatio: 0.75 },
      { imageUrl: "https://img/b.jpg", aspectRatio: 1 },
    ]);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v2/plots/plot-1/characters/char-1/images/creator`,
    );
  });

  it("adds a generated cover image by URL", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ results: [RESULT] }) },
    ]);

    const result = await resource.addCoverImage(
      "plot-1",
      "https://img/cover.jpg",
    );

    expect(result).toEqual([RESULT]);
    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v2/plots/plot-1/images`,
    );
    expect(mock.formData(0).get("imageUrls")).toBe(
      "https://img/cover.jpg",
    );
  });

  it("uploads a cover image with size fields", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ results: [RESULT] }) },
    ]);

    await resource.uploadCoverImage("plot-1", preparedImage());

    expect(mock.calls[0]!.method).toBe("POST");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v2/plots/plot-1/images`,
    );
    const form = mock.formData(0);
    expect((form.get("images") as File).name).toBe("photo.jpg");
    expect(form.get("widths")).toBe("1200");
    expect(form.get("heights")).toBe("800");
    expect(form.get("aspectRatios")).toBe("1.5");
  });

  it("deletes a cover image with a JSON body", async () => {
    const { mock, resource } = setup([{ body: JSON.stringify({ ok: true }) }]);

    await resource.deleteCoverImage("plot-1", 0);

    expect(mock.calls[0]!.method).toBe("DELETE");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v2/plots/plot-1/images`,
    );
    expect(mock.json(0)).toEqual({ sequence: 0 });
  });

  it("lists the cover gallery", async () => {
    const { mock, resource } = setup([
      {
        body: JSON.stringify({
          images: [{ imageUrl: "https://img/cover.jpg" }],
        }),
      },
    ]);

    const result = await resource.coverGallery("plot-1");

    expect(result).toEqual([
      { imageUrl: "https://img/cover.jpg", aspectRatio: 1 },
    ]);
    expect(mock.calls[0]!.method).toBe("GET");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v2/plots/plot-1/images/creator`,
    );
  });

  it("sets a chat-profile image with an optional result id", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ imageUrl: "https://img/profile.jpg" }) },
    ]);

    const result = await resource.setChatProfileImage(
      "plot-1",
      "profile-1",
      "https://img/gen.jpg",
      { profileImageResultId: "result-1" },
    );

    expect(result).toBe("https://img/profile.jpg");
    expect(mock.calls[0]!.method).toBe("PUT");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v2/plots/plot-1/chat-profiles/profile-1/images`,
    );
    const form = mock.formData(0);
    expect(form.get("imageUrl")).toBe("https://img/gen.jpg");
    expect(form.get("profileImageResultId")).toBe("result-1");
  });

  it("omits profileImageResultId when not given", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ imageUrl: "https://img/profile.jpg" }) },
    ]);

    await resource.setChatProfileImage(
      "plot-1",
      "profile-1",
      "https://img/gen.jpg",
    );

    expect(mock.formData(0).get("profileImageResultId")).toBeNull();
  });

  it("uploads a chat-profile image file", async () => {
    const { mock, resource } = setup([
      { body: JSON.stringify({ imageUrl: "https://img/profile.jpg" }) },
    ]);

    const result = await resource.uploadChatProfileImage(
      "plot-1",
      "profile-1",
      preparedImage(),
    );

    expect(result).toBe("https://img/profile.jpg");
    expect(mock.calls[0]!.method).toBe("PUT");
    expect(mock.calls[0]!.url).toBe(
      `${TEST_BASE_URL}/v2/plots/plot-1/chat-profiles/profile-1/images`,
    );
    const form = mock.formData(0);
    expect((form.get("image") as File).name).toBe("photo.jpg");
    expect(form.get("width")).toBe("1200");
    expect(form.get("height")).toBe("800");
    expect(form.get("aspectRatio")).toBe("1.5");
  });
});
