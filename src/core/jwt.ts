const BASE64URL_ALPHABET = /[-_]/g;

/** Strip a leading `Bearer ` prefix (case-insensitive) and surrounding whitespace. */
export function normalizeBearerToken(token: string): string {
  return String(token ?? "")
    .trim()
    .replace(/^Bearer\s+/i, "");
}

function base64UrlToBytes(payload: string): Uint8Array {
  let base64 = payload.replace(BASE64URL_ALPHABET, (char) =>
    char === "-" ? "+" : "/",
  );
  const pad = base64.length % 4;
  if (pad !== 0) base64 += "=".repeat(4 - pad);

  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** Decode a JWT payload without verifying the signature. Returns null on malformed input. */
export function decodeJwtPayload(
  token: string,
): Record<string, unknown> | null {
  try {
    const normalized = normalizeBearerToken(token);
    const parts = normalized.split(".");
    if (parts.length < 2) return null;
    const json = new TextDecoder().decode(base64UrlToBytes(parts[1] ?? ""));
    const parsed: unknown = JSON.parse(json);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** `exp` claim in milliseconds since the epoch, or 0 when unavailable. */
export function getTokenExpiry(token: string): number {
  const payload = decodeJwtPayload(token);
  const exp = payload?.exp;
  return typeof exp === "number" && Number.isFinite(exp) ? exp * 1000 : 0;
}
