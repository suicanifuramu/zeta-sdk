/** Build an unsigned JWT-shaped token with the given payload. */
export function makeJwt(payload: Record<string, unknown>): string {
  const encode = (value: unknown): string =>
    Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
  return `${encode({ alg: "none", typ: "JWT" })}.${encode(payload)}.signature`;
}

/** `exp` claim (seconds) for a token that expires in `ms` from now. */
export function expiresIn(ms: number): number {
  return Math.floor((Date.now() + ms) / 1000);
}

/** A clearly fake access token valid for `ms`. */
export function makeAccessToken(
  ms: number,
  claims: Record<string, unknown> = {},
): string {
  return makeJwt({ exp: expiresIn(ms), uid: "user-fake", ...claims });
}
