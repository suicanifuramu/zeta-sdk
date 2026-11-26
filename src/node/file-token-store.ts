import { randomBytes } from "node:crypto";
import {
  link,
  mkdir,
  open,
  readFile,
  rename,
  rm,
  stat,
  utimes,
} from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { normalizeBearerToken } from "../core/jwt.js";
import { sleep } from "../core/sleep.js";
import type { StoredTokens, TokenStore } from "../core/storage.js";

export interface FileTokenStoreOptions {
  /**
   * Tokens written to the file when it does not exist yet (e.g. the
   * `REFRESH_TOKEN` copied from the browser on the first run). Ignored once
   * the file exists: the file always holds the newer, rotated tokens.
   */
  seed?: Partial<StoredTokens>;
  /** How long to wait for another process holding the lock. Default 30 000 ms. */
  lockTimeoutMs?: number;
  /**
   * A lock whose heartbeat is older than this is treated as abandoned.
   * The holder refreshes the heartbeat every `staleLockMs / 3`. Default 60 000 ms.
   */
  staleLockMs?: number;
  /** Poll interval while waiting for the lock. Default 50 ms. */
  lockRetryMs?: number;
}

interface LockOwner {
  pid?: unknown;
  id?: unknown;
}

type ErrnoError = Error & { code?: string };

const DEFAULT_LOCK_TIMEOUT_MS = 30_000;
const DEFAULT_STALE_LOCK_MS = 60_000;
const DEFAULT_LOCK_RETRY_MS = 50;
const RENAME_RETRIES = 10;

function errorCode(error: unknown): string | undefined {
  return typeof error === "object" && error !== null
    ? (error as ErrnoError).code
    : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanToken(value: unknown): string | null {
  return typeof value === "string" ? normalizeBearerToken(value) || null : null;
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: the process exists but belongs to someone else.
    return errorCode(error) === "EPERM";
  }
}

/**
 * Durable, multi-process safe `TokenStore` backed by a JSON file.
 *
 * - Writes are atomic: a temp file in the same directory is written, fsynced
 *   and renamed over the target, so a crash never leaves a half-written file.
 *   The file is created with mode 0600.
 * - `withLock` uses an exclusive `<file>.lock` (`open(..., "wx")`) so only one
 *   process refreshes at a time. `TokenManager` reloads the file inside the
 *   lock, so a waiting process reuses the tokens the holder just stored instead
 *   of spending the already-rotated refresh token.
 * - Locks left by a dead process (pid check) or without a heartbeat for
 *   `staleLockMs` are removed automatically.
 * - Unknown top-level keys in the file (for example a `deviceId` you keep
 *   there) are preserved on save.
 *
 * File format: `{ "accessToken": string | null, "refreshToken": string | null, "updatedAt": ISO string }`.
 */
export class FileTokenStore implements TokenStore {
  readonly persistent = true;
  /** Absolute path of the token file. */
  readonly path: string;
  /** Absolute path of the lock file. */
  readonly lockPath: string;

  private readonly seed: StoredTokens | null;
  private readonly lockTimeoutMs: number;
  private readonly staleLockMs: number;
  private readonly lockRetryMs: number;

  constructor(path: string, options: FileTokenStoreOptions = {}) {
    if (typeof path !== "string" || !path.trim()) {
      throw new TypeError("FileTokenStore: `path` is required");
    }
    this.path = resolve(path);
    this.lockPath = `${this.path}.lock`;

    const seed = {
      accessToken: cleanToken(options.seed?.accessToken),
      refreshToken: cleanToken(options.seed?.refreshToken),
    };
    this.seed = seed.accessToken || seed.refreshToken ? seed : null;
    this.lockTimeoutMs = options.lockTimeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS;
    this.staleLockMs = options.staleLockMs ?? DEFAULT_STALE_LOCK_MS;
    this.lockRetryMs = options.lockRetryMs ?? DEFAULT_LOCK_RETRY_MS;
  }

  async load(): Promise<StoredTokens> {
    for (;;) {
      const record = await this.readRecord();
      if (record !== null) {
        return {
          accessToken: cleanToken(record.accessToken),
          refreshToken: cleanToken(record.refreshToken),
        };
      }
      if (!this.seed) return { accessToken: null, refreshToken: null };
      // Create-only: never overwrite a file another process wrote meanwhile
      // (it holds newer, rotated tokens). Re-read it when we lost the race.
      if (await this.createIfAbsent(this.seed)) return { ...this.seed };
    }
  }

  async save(tokens: StoredTokens): Promise<void> {
    const directory = dirname(this.path);
    await mkdir(directory, { recursive: true });

    let existing: Record<string, unknown> = {};
    try {
      existing = (await this.readRecord()) ?? {};
    } catch {
      // A corrupt file is replaced; load() already reported it to the caller.
    }

    const temp = await this.writeTemp(directory, { ...existing, ...this.serialize(tokens) });
    try {
      await this.renameWithRetry(temp, this.path);
    } catch (error) {
      await rm(temp, { force: true }).catch(() => undefined);
      throw error;
    }
    await this.syncDirectory(directory);
  }

  async withLock<T>(fn: () => Promise<T>): Promise<T> {
    const release = await this.acquireLock();
    try {
      return await fn();
    } finally {
      await release();
    }
  }

  private serialize(tokens: StoredTokens): Record<string, unknown> {
    return {
      accessToken: tokens.accessToken ?? null,
      refreshToken: tokens.refreshToken ?? null,
      updatedAt: new Date().toISOString(),
    };
  }

  /** Write `data` to a fresh fsynced temp file next to the target; returns its path. */
  private async writeTemp(
    directory: string,
    data: Record<string, unknown>,
  ): Promise<string> {
    const temp = join(
      directory,
      `.${basename(this.path)}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`,
    );
    const handle = await open(temp, "wx", 0o600);
    try {
      await handle.writeFile(`${JSON.stringify(data, null, 2)}\n`, "utf8");
      await handle.sync();
    } finally {
      await handle.close();
    }
    return temp;
  }

  /** Atomically create the file with `tokens`; false when it already exists. */
  private async createIfAbsent(tokens: StoredTokens): Promise<boolean> {
    const directory = dirname(this.path);
    await mkdir(directory, { recursive: true });
    const temp = await this.writeTemp(directory, this.serialize(tokens));
    try {
      try {
        // link() fails with EEXIST instead of replacing the target.
        await link(temp, this.path);
      } catch (error) {
        const code = errorCode(error);
        if (code === "EEXIST") return false;
        if (code !== "EPERM" && code !== "ENOTSUP" && code !== "ENOSYS") throw error;
        // File systems without hard links: exclusive create (not crash-atomic).
        try {
          const handle = await open(this.path, "wx", 0o600);
          try {
            await handle.writeFile(await readFile(temp, "utf8"), "utf8");
            await handle.sync();
          } finally {
            await handle.close();
          }
        } catch (fallbackError) {
          if (errorCode(fallbackError) === "EEXIST") return false;
          throw fallbackError;
        }
      }
      await this.syncDirectory(directory);
      return true;
    } finally {
      await rm(temp, { force: true }).catch(() => undefined);
    }
  }

  /** Parsed file content, or `null` when the file does not exist. */
  private async readRecord(): Promise<Record<string, unknown> | null> {
    let text: string;
    try {
      text = await readFile(this.path, "utf8");
    } catch (error) {
      if (errorCode(error) === "ENOENT") return null;
      throw error;
    }

    let value: unknown;
    try {
      value = JSON.parse(text);
    } catch (cause) {
      throw new Error(`FileTokenStore: ${this.path} is not valid JSON`, { cause });
    }
    if (!isRecord(value)) {
      throw new Error(`FileTokenStore: ${this.path} must contain a JSON object`);
    }
    return value;
  }

  private async renameWithRetry(from: string, to: string): Promise<void> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        await rename(from, to);
        return;
      } catch (error) {
        const code = errorCode(error);
        // Windows reports transient sharing violations (antivirus, readers).
        const transient = code === "EPERM" || code === "EACCES" || code === "EBUSY";
        if (!transient || attempt >= RENAME_RETRIES) throw error;
        await sleep(20 * (attempt + 1));
      }
    }
  }

  private async syncDirectory(directory: string): Promise<void> {
    if (process.platform === "win32") return;
    try {
      const handle = await open(directory, "r");
      try {
        await handle.sync();
      } finally {
        await handle.close();
      }
    } catch {
      // Best effort: some file systems do not support fsync on directories.
    }
  }

  private async acquireLock(): Promise<() => Promise<void>> {
    await mkdir(dirname(this.lockPath), { recursive: true });
    const id = randomBytes(8).toString("hex");
    const deadline = Date.now() + this.lockTimeoutMs;

    for (;;) {
      try {
        const handle = await open(this.lockPath, "wx", 0o600);
        try {
          await handle.writeFile(
            JSON.stringify({ pid: process.pid, id, createdAt: new Date().toISOString() }),
            "utf8",
          );
        } finally {
          await handle.close();
        }
        return this.startHolding(id);
      } catch (error) {
        if (errorCode(error) !== "EEXIST") throw error;
      }

      if (await this.removeStaleLock()) continue;
      if (Date.now() >= deadline) {
        throw new Error(
          `FileTokenStore: timed out after ${this.lockTimeoutMs} ms waiting for ${this.lockPath}`,
        );
      }
      await sleep(this.lockRetryMs);
    }
  }

  /** Keeps the lock's mtime fresh while held; returns the release function. */
  private startHolding(id: string): () => Promise<void> {
    const heartbeat = setInterval(
      () => {
        const now = new Date();
        utimes(this.lockPath, now, now).catch(() => undefined);
      },
      Math.max(10, Math.floor(this.staleLockMs / 3)),
    );
    heartbeat.unref?.();

    return async () => {
      clearInterval(heartbeat);
      const owner = await this.readLockOwner();
      if (owner?.id === id) await rm(this.lockPath, { force: true });
    };
  }

  private async readLockOwner(): Promise<LockOwner | null> {
    try {
      const value: unknown = JSON.parse(await readFile(this.lockPath, "utf8"));
      return isRecord(value) ? value : null;
    } catch {
      return null;
    }
  }

  /** Removes an abandoned lock. Returns true when the lock is gone. */
  private async removeStaleLock(): Promise<boolean> {
    let modifiedAt: number;
    try {
      modifiedAt = (await stat(this.lockPath)).mtimeMs;
    } catch (error) {
      if (errorCode(error) === "ENOENT") return true;
      throw error;
    }

    const owner = await this.readLockOwner();
    const pid = typeof owner?.pid === "number" ? owner.pid : null;
    const ownerDead = pid !== null && pid !== process.pid && !isProcessAlive(pid);
    const heartbeatLost = Date.now() - modifiedAt > this.staleLockMs;
    if (!ownerDead && !heartbeatLost) return false;

    // Narrow the race with another process that already replaced the stale
    // lock: only remove it when it still belongs to the owner we inspected.
    const again = await this.readLockOwner();
    if (owner?.id !== undefined && again?.id !== owner.id) return false;

    await rm(this.lockPath, { force: true });
    return true;
  }
}
