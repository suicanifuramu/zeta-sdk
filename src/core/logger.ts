/** Minimal logger accepted by the SDK. `console` is never used directly. */
export interface Logger {
  debug?(...args: unknown[]): void;
  warn?(...args: unknown[]): void;
}
