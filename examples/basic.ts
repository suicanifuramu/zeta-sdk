/**
 * Read-only smoke test: current user, a page of rooms, and a plot ranking.
 *
 * Usage (Node 24, after `pnpm build`):
 *   ZETA_DEVICE_ID=... ZETA_REFRESH_TOKEN=... node examples/basic.ts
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
