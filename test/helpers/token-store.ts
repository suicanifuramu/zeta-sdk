import type { StoredTokens, TokenStore } from "../../src/core/storage.js";

export interface TestTokenStoreOptions {
  accessToken?: string | null;
  refreshToken?: string | null;
  persistent?: boolean;
  /** Expose `withLock` (records enter/exit in `events`). */
  lock?: boolean;
}

/**
 * Async, inspectable TokenStore. `failSave` makes the next saves reject until
 * reset; `events` records load/save/lock activity in order.
 */
export class TestTokenStore implements TokenStore {
  readonly persistent: boolean;
  readonly events: string[] = [];
  readonly saved: StoredTokens[] = [];
  failSave: Error | null = null;
  failLoad: Error | null = null;
  withLock?: <T>(fn: () => Promise<T>) => Promise<T>;
  private data: StoredTokens;

  constructor(options: TestTokenStoreOptions = {}) {
    this.persistent = options.persistent ?? true;
    this.data = {
      accessToken: options.accessToken ?? null,
      refreshToken: options.refreshToken ?? null,
    };
    if (options.lock) {
      this.withLock = async <T>(fn: () => Promise<T>): Promise<T> => {
        this.events.push("lock");
        try {
          return await fn();
        } finally {
          this.events.push("unlock");
        }
      };
    }
  }

  /** Current content, as another process would see it. */
  get current(): StoredTokens {
    return { ...this.data };
  }

  /** Simulate another process writing the store. */
  externalWrite(tokens: Partial<StoredTokens>): void {
    this.data = { ...this.data, ...tokens };
  }

  async load(): Promise<StoredTokens> {
    this.events.push("load");
    await Promise.resolve();
    if (this.failLoad) throw this.failLoad;
    return { ...this.data };
  }

  async save(tokens: StoredTokens): Promise<void> {
    this.events.push("save:start");
    await Promise.resolve();
    if (this.failSave) {
      this.events.push("save:failed");
      throw this.failSave;
    }
    this.data = { ...tokens };
    this.saved.push({ ...tokens });
    this.events.push("save:end");
  }
}
