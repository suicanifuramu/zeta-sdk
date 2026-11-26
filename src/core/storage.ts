/** Access/refresh token pair as kept by a {@link TokenStore}. */
export interface StoredTokens {
  accessToken: string | null;
  refreshToken: string | null;
}

/**
 * Pluggable credential persistence.
 *
 * Zeta refresh tokens are single-use: every refresh rotates the refresh token and
 * the previous one stops working immediately. A store therefore has to keep the
 * latest pair durably, and `load()` must return exactly what the last `save()`
 * wrote (also when another process wrote it).
 *
 * The reference client uses `localStorage`/`sessionStorage`; the SDK never touches
 * those globals.
 */
export interface TokenStore {
  /**
   * `true` when `save()` survives the process (file, database, keychain, ...).
   * `TokenManager` refuses to refresh with a non-persistent store unless an
   * `onTokens` callback persists the rotated tokens.
   */
  readonly persistent: boolean;
  /**
   * Read the latest tokens. Called once at startup and again right before every
   * refresh (inside `withLock` when available) so tokens rotated by another
   * process are picked up instead of reusing a dead refresh token.
   */
  load(): StoredTokens | Promise<StoredTokens>;
  /**
   * Persist both tokens as one unit. Must not resolve before the data is durable;
   * a rejection is surfaced as `ZetaTokenPersistError`.
   */
  save(tokens: StoredTokens): void | Promise<void>;
  /**
   * Optional cross-process mutual exclusion. `TokenManager` runs the whole
   * reload -> refresh -> save sequence inside it so two processes sharing the
   * store never spend the same refresh token.
   */
  withLock?<T>(fn: () => Promise<T>): Promise<T>;
}

export interface MemoryTokenStoreOptions {
  accessToken?: string | null;
  refreshToken?: string | null;
}

/**
 * In-memory store (the default). Not persistent: tokens are lost when the
 * process exits, so refreshing with it requires `onTokens` (or the explicit
 * `unsafeEphemeralRefresh` opt-out).
 */
export class MemoryTokenStore implements TokenStore {
  readonly persistent = false;
  private accessToken: string | null;
  private refreshToken: string | null;

  constructor(options: MemoryTokenStoreOptions = {}) {
    this.accessToken = options.accessToken || null;
    this.refreshToken = options.refreshToken || null;
  }

  load(): StoredTokens {
    return { accessToken: this.accessToken, refreshToken: this.refreshToken };
  }

  save(tokens: StoredTokens): void {
    this.accessToken = tokens.accessToken || null;
    this.refreshToken = tokens.refreshToken || null;
  }
}
