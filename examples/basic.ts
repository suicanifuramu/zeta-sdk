/**
 * Read-only smoke test: current user, a page of rooms, and a plot ranking.
 *
 * Usage (Node 24, after `pnpm build`):
 *   ZETA_DEVICE_ID=... ZETA_REFRESH_TOKEN=... node examples/basic.ts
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

const client = new ZetaClient({
  deviceId,
  refreshToken,
  onTokens: ({ refreshToken: next }) => {
    // The refresh token rotates; persist it or the next run will be logged out.
    if (next) console.error("[tokens] store the rotated refresh token");
  },
});

const me = await client.account.getMe();
console.log(`user: ${me.name || me.nickname || me.id}`);

const { rooms = [], nextCursor } = await client.rooms.list({ limit: 5 });
console.log(`rooms: ${rooms.length}${nextCursor ? " (more available)" : ""}`);
for (const room of rooms) {
  console.log(`- ${room.id}\t${room.title ?? room.name ?? room.plot?.name ?? "(untitled)"}`);
}

const ranking = await client.discovery.getRanking({ limit: 3 });
for (const plot of ranking.rankings ?? []) {
  console.log(`ranking: ${plot.id}\t${plot.name}`);
}
