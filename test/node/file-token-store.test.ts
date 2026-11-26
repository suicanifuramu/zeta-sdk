import { spawnSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, stat, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { TokenManager } from "../../src/core/tokens.js";
import { FileTokenStore } from "../../src/node/index.js";
import { makeAccessToken } from "../helpers/jwt.js";
import { createMockFetch } from "../helpers/mock-fetch.js";
import { TEST_BASE_URL, TEST_DEVICE_ID } from "../helpers/client.js";

const HOUR = 60 * 60 * 1000;

let directory: string;
let file: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "zeta-sdk-tokens-"));
  file = join(directory, "nested", "tokens.json");
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

async function readJson(path: string): Promise<Record<string, unknown>> {
  return JSON.parse(await readFile(path, "utf8")) as Record<string, unknown>;
}

function deadPid(): number {
  const child = spawnSync(process.execPath, ["-e", ""]);
  if (typeof child.pid !== "number") throw new Error("could not spawn a child process");
  return child.pid;
}

function manager(store: FileTokenStore, fetchImpl: typeof fetch): TokenManager {
  return new TokenManager({
    deviceId: TEST_DEVICE_ID,
    store,
    fetch: fetchImpl,
    baseUrl: TEST_BASE_URL,
    commonHeaders: () => ({}),
  });
}

describe("FileTokenStore", () => {
  it("is persistent and resolves the path", () => {
    const store = new FileTokenStore(file);
    expect(store.persistent).toBe(true);
    expect(store.path).toBe(file);
    expect(store.lockPath).toBe(`${file}.lock`);
    expect(() => new FileTokenStore("  ")).toThrow(TypeError);
  });

  it("returns empty tokens for a missing file without creating it", async () => {
    const store = new FileTokenStore(file);
    await expect(store.load()).resolves.toEqual({ accessToken: null, refreshToken: null });
    await expect(stat(file)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("writes the seed when the file is missing and ignores it afterwards", async () => {
    const seeded = new FileTokenStore(file, { seed: { refreshToken: "Bearer refresh-seed" } });
    await expect(seeded.load()).resolves.toEqual({
      accessToken: null,
      refreshToken: "refresh-seed",
    });
    expect(await readJson(file)).toMatchObject({ refreshToken: "refresh-seed" });

    await seeded.save({ accessToken: null, refreshToken: "refresh-rotated" });
    const stale = new FileTokenStore(file, { seed: { refreshToken: "refresh-seed" } });
    await expect(stale.load()).resolves.toEqual({
      accessToken: null,
      refreshToken: "refresh-rotated",
    });
  });

  it("never lets a concurrent seed overwrite an existing file", async () => {
    const results = await Promise.all(
      ["refresh-a", "refresh-b", "refresh-c"].map((refreshToken) =>
        new FileTokenStore(file, { seed: { refreshToken } }).load(),
      ),
    );

    const winner = (await readJson(file)).refreshToken;
    expect(results.map((tokens) => tokens.refreshToken)).toEqual([winner, winner, winner]);
    const leftovers = (await readdir(join(directory, "nested"))).filter((name) =>
      name.endsWith(".tmp"),
    );
    expect(leftovers).toEqual([]);
  });

  it("saves atomically, keeps unknown keys and leaves no temp files", async () => {
    const store = new FileTokenStore(file);
    await store.save({ accessToken: "a.b.c", refreshToken: "refresh-1" });
    const first = await readJson(file);
    await writeFile(file, JSON.stringify({ ...first, deviceId: "device-kept" }));

    await store.save({ accessToken: "d.e.f", refreshToken: "refresh-2" });

    const saved = await readJson(file);
    expect(saved).toMatchObject({
      accessToken: "d.e.f",
      refreshToken: "refresh-2",
      deviceId: "device-kept",
    });
    expect(typeof saved.updatedAt).toBe("string");
    const leftovers = (await readdir(join(directory, "nested"))).filter((name) =>
      name.endsWith(".tmp"),
    );
    expect(leftovers).toEqual([]);
    if (process.platform !== "win32") {
      expect((await stat(file)).mode & 0o777).toBe(0o600);
    }
  });

  it("rejects a corrupt file instead of treating it as empty", async () => {
    const store = new FileTokenStore(file);
    await store.save({ accessToken: null, refreshToken: "refresh-1" });
    await writeFile(file, "{not json");
    await expect(store.load()).rejects.toThrow(/not valid JSON/);

    await writeFile(file, "[]");
    await expect(store.load()).rejects.toThrow(/JSON object/);
  });

  it("serializes withLock across store instances", async () => {
    const a = new FileTokenStore(file, { lockRetryMs: 5 });
    const b = new FileTokenStore(file, { lockRetryMs: 5 });
    const events: string[] = [];
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });

    const first = a.withLock(async () => {
      events.push("a:start");
      await held;
      events.push("a:end");
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
    const second = b.withLock(async () => {
      events.push("b:start");
    });
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(events).toEqual(["a:start"]);

    release();
    await Promise.all([first, second]);
    expect(events).toEqual(["a:start", "a:end", "b:start"]);
    await expect(stat(`${file}.lock`)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("releases the lock when the callback throws", async () => {
    const store = new FileTokenStore(file);
    await expect(
      store.withLock(() => Promise.reject(new Error("boom"))),
    ).rejects.toThrow("boom");
    await expect(stat(`${file}.lock`)).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("times out while a live process holds the lock", async () => {
    const store = new FileTokenStore(file, { lockTimeoutMs: 60, lockRetryMs: 10 });
    await store.save({ accessToken: null, refreshToken: null });
    await writeFile(`${file}.lock`, JSON.stringify({ pid: process.pid, id: "other" }));

    await expect(store.withLock(async () => "never")).rejects.toThrow(/timed out/);
  });

  it("removes a lock left by a dead process", async () => {
    const store = new FileTokenStore(file, { lockTimeoutMs: 1000, lockRetryMs: 10 });
    await store.save({ accessToken: null, refreshToken: null });
    await writeFile(`${file}.lock`, JSON.stringify({ pid: deadPid(), id: "dead" }));

    await expect(store.withLock(async () => "ok")).resolves.toBe("ok");
  });

  it("removes a lock whose heartbeat is older than staleLockMs", async () => {
    const store = new FileTokenStore(file, {
      lockTimeoutMs: 1000,
      lockRetryMs: 10,
      staleLockMs: 100,
    });
    await store.save({ accessToken: null, refreshToken: null });
    const lock = `${file}.lock`;
    await writeFile(lock, JSON.stringify({ pid: process.pid, id: "hung" }));
    const past = new Date(Date.now() - 10_000);
    await utimes(lock, past, past);

    await expect(store.withLock(async () => "ok")).resolves.toBe("ok");
  });

  it("lets two managers on the same file share one refresh", async () => {
    const next = makeAccessToken(HOUR);
    const seed = { accessToken: makeAccessToken(10 * 1000), refreshToken: "refresh-r1" };
    const mock = createMockFetch([
      { body: JSON.stringify({ accessToken: next, refreshToken: "refresh-r2" }) },
    ]);
    const first = manager(new FileTokenStore(file, { seed, lockRetryMs: 5 }), mock.fetch);
    const second = manager(new FileTokenStore(file, { seed, lockRetryMs: 5 }), mock.fetch);

    const results = await Promise.all([
      first.ensureAccessToken(),
      second.ensureAccessToken(),
    ]);

    expect(results).toEqual([next, next]);
    expect(mock.calls).toHaveLength(1);
    expect(await readJson(file)).toMatchObject({
      accessToken: next,
      refreshToken: "refresh-r2",
    });
    expect(first.getRefreshToken()).toBe("refresh-r2");
    expect(second.getRefreshToken()).toBe("refresh-r2");
  });

  it("picks up tokens rotated by another process on the next refresh", async () => {
    const store = new FileTokenStore(file, {
      seed: { accessToken: makeAccessToken(10 * 1000), refreshToken: "refresh-r1" },
    });
    const mock = createMockFetch([
      {
        body: JSON.stringify({
          accessToken: makeAccessToken(HOUR),
          refreshToken: "refresh-r3",
        }),
      },
    ]);
    const tokens = manager(store, mock.fetch);
    await tokens.load();

    // Another process rotated r1 -> r2 but its access token is already expired.
    await new FileTokenStore(file).save({
      accessToken: makeAccessToken(10 * 1000),
      refreshToken: "refresh-r2",
    });

    await tokens.ensureAccessToken();
    expect(mock.json(0)).toMatchObject({ refreshToken: "refresh-r2" });
    expect(await readJson(file)).toMatchObject({ refreshToken: "refresh-r3" });
  });
});
