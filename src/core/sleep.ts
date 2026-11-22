import { ZetaError } from "./errors.js";

/**
 * Resolves after `ms` milliseconds.
 *
 * The timer is cleared when the wait is aborted; the returned promise then
 * rejects with the signal's `reason` (a `DOMException` for `abort()` without an
 * explicit reason). An already-aborted signal rejects without starting a timer.
 *
 * This is the default delay used by the high-level flows (`quiz.autoParticipate`,
 * `creator.plots.deleteAndVerify`, `creator.profileImages.waitForJob`). Tests can
 * inject a fake function with the same shape.
 */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(signal.reason ?? new ZetaError("sleep: aborted"));
  }

  return new Promise<void>((resolve, reject) => {
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(signal?.reason ?? new ZetaError("sleep: aborted"));
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
