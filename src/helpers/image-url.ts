/**
 * CDN host that supports on-the-fly resizing.
 *
 * @see zeta/src/lib/image-url.ts:ZETA_IMAGE_HOST
 */
export const ZETA_IMAGE_HOST = "image.zeta-ai.io";

/**
 * Quality used by the reference client's thumbnails.
 *
 * @see zeta/src/lib/image-url.ts:optimizeImageUrl
 */
export const DEFAULT_IMAGE_QUALITY = 75;

/**
 * Width used by the reference client's ranking preloads.
 *
 * @see zeta/src/lib/image-url.ts:optimizeImageUrl
 */
export const RANKING_IMAGE_WIDTH = 384;

/**
 * Asks the Zeta image CDN for a resized WebP.
 *
 * Plot covers are stored as multi-megabyte PNGs; the CDN honours
 * `?w=<width>&q=<quality>&f=webp` and returns a thumbnail roughly 100x smaller.
 * Existing parameters are preserved: `w`, `q` and `f` are only added when absent.
 *
 * `undefined` and `""` return `undefined`. A malformed URL, or a URL whose host is
 * not exactly {@link ZETA_IMAGE_HOST}, is returned unchanged.
 *
 * @param src Absolute image URL.
 * @param width Requested width in pixels.
 * @param quality WebP quality (1-100).
 *
 * @see zeta/src/lib/image-url.ts:optimizeImageUrl
 */
export function optimizeImageUrl(
  src: string | undefined,
  width: number,
  quality = DEFAULT_IMAGE_QUALITY,
): string | undefined {
  if (!src) return undefined;
  try {
    const url = new URL(src);
    if (url.hostname !== ZETA_IMAGE_HOST) return src;
    if (!url.searchParams.has("w")) url.searchParams.set("w", String(width));
    if (!url.searchParams.has("q")) url.searchParams.set("q", String(quality));
    if (!url.searchParams.has("f")) url.searchParams.set("f", "webp");
    return url.toString();
  } catch {
    return src;
  }
}
