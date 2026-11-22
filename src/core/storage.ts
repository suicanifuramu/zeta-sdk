/**
 * Pluggable credential persistence.
 *
 * The reference client uses `localStorage`/`sessionStorage`; the SDK never touches
 * those globals. Implementations should be cheap and synchronous.
 */
export interface TokenStore {
  getAccessToken(): string | null;
  setAccessToken(token: string | null): void;
  getRefreshToken(): string | null;
  setRefreshToken(token: string | null): void;
}

export interface MemoryTokenStoreOptions {
  accessToken?: string | null;
  refreshToken?: string | null;
}

/** In-memory store (the default). Tokens are lost when the client is discarded. */
export class MemoryTokenStore implements TokenStore {
  private accessToken: string | null;
  private refreshToken: string | null;

  constructor(options: MemoryTokenStoreOptions = {}) {
    this.accessToken = options.accessToken ?? null;
    this.refreshToken = options.refreshToken ?? null;
  }

  getAccessToken(): string | null {
    return this.accessToken;
  }

  setAccessToken(token: string | null): void {
    this.accessToken = token || null;
  }

  getRefreshToken(): string | null {
    return this.refreshToken;
  }

  setRefreshToken(token: string | null): void {
    this.refreshToken = token || null;
  }
}
