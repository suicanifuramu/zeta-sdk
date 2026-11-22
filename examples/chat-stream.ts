/**
 * Sends a message to a room and prints the cumulative text snapshots from the
 * chat SSE stream. Ctrl+C aborts the stream.
 *
 * Usage (Node 24, after `pnpm build`):
 *   ZETA_DEVICE_ID=... ZETA_REFRESH_TOKEN=... \
 *     node examples/chat-stream.ts <roomId> ["message text"]
 */

import { ZetaClient } from "zeta-sdk";

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    console.error(
      `Missing ${name}. Set ZETA_DEVICE_ID and ZETA_REFRESH_TOKEN in the environment ` +
        "(see .env.example and the README).",
    );
    process.exit(1);
  }
  return value;
}

const deviceId = requiredEnv("ZETA_DEVICE_ID");
const refreshToken = requiredEnv("ZETA_REFRESH_TOKEN");

const roomId = process.argv[2];
if (!roomId) {
  console.error("Usage: node examples/chat-stream.ts <roomId> [message]");
  process.exit(1);
}
const text = process.argv[3] ?? "こんにちは";

const client = new ZetaClient({ deviceId, refreshToken });
const controller = new AbortController();

process.once("SIGINT", () => {
  console.error("\n[abort] Ctrl+C received");
  controller.abort();
});

try {
  const stream = await client.messages.stream(
    roomId,
    { type: "TEXT", text },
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
