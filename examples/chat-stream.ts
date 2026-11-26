/**
 * Sends a message to a room and prints the cumulative text snapshots from the
 * chat SSE stream. Ctrl+C aborts the stream.
 *
 * Usage (Node 24, after `pnpm build`):
 *   ZETA_DEVICE_ID=... ZETA_REFRESH_TOKEN=... \
 *     node examples/chat-stream.ts <roomId> ["message text"]
 *
 * Refresh tokens are single-use: every refresh rotates them. The rotated pair
 * is kept in ZETA_TOKEN_FILE (default `.zeta-tokens.json`); ZETA_REFRESH_TOKEN
 * is only used to create that file on the first run.
 */

import { ZetaClient } from "zeta-sdk";
import { FileTokenStore } from "zeta-sdk/node";

const deviceId = process.env.ZETA_DEVICE_ID?.trim();
if (!deviceId) {
  console.error("Missing ZETA_DEVICE_ID (see the README).");
  process.exit(1);
}

const roomId = process.argv[2];
if (!roomId) {
  console.error("Usage: node examples/chat-stream.ts <roomId> [message]");
  process.exit(1);
}
const text = process.argv[3] ?? "こんにちは";

const tokenStore = new FileTokenStore(
  process.env.ZETA_TOKEN_FILE?.trim() || ".zeta-tokens.json",
  { seed: { refreshToken: process.env.ZETA_REFRESH_TOKEN?.trim() || null } },
);
const stored = await tokenStore.load();
if (!stored.refreshToken && !stored.accessToken) {
  console.error(
    `No tokens in ${tokenStore.path}. Set ZETA_REFRESH_TOKEN for the first run (see the README).`,
  );
  process.exit(1);
}

const client = new ZetaClient({ deviceId, tokenStore });
const controller = new AbortController();

process.once("SIGINT", () => {
  console.error("\n[abort] Ctrl+C received");
  controller.abort();
});

try {
  const stream = await client.messages.stream(
    roomId,
    { text },
    { signal: controller.signal },
  );

  // chunkMessage.contents is a cumulative snapshot, not a delta.
  for await (const event of stream) {
    const snapshot = (event.chunkMessage?.contents ?? [])
      .map((content) => content.text ?? "")
      .join("");
    if (snapshot) console.log(snapshot);
  }

  console.error(controller.signal.aborted ? "[abort] stream stopped" : "[done]");
} catch (error) {
  if (controller.signal.aborted) {
    console.error("[abort] stream stopped");
    process.exit(0);
  }
  throw error;
}
