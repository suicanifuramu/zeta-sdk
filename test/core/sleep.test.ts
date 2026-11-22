import { afterEach, describe, expect, it, vi } from "vitest";
import { sleep } from "../../src/core/sleep.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("sleep", () => {
  it("resolves only after the requested delay", async () => {
    vi.useFakeTimers();
    let settled = false;
    const promise = sleep(500).then(() => {
      settled = true;
    });

    await vi.advanceTimersByTimeAsync(499);
    expect(settled).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    await promise;
    expect(settled).toBe(true);
  });

  it("rejects with the abort reason and clears the timer", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const promise = sleep(10_000, controller.signal);
    const rejection = expect(promise).rejects.toThrow("stop waiting");

    await vi.advanceTimersByTimeAsync(100);
    expect(vi.getTimerCount()).toBe(1);

    controller.abort(new Error("stop waiting"));
    await rejection;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rejects immediately for an already-aborted signal", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    controller.abort(new Error("already gone"));

    await expect(sleep(1000, controller.signal)).rejects.toThrow(
      "already gone",
    );
    expect(vi.getTimerCount()).toBe(0);
  });

  it("uses the default DOMException reason for a plain abort", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const promise = sleep(1000, controller.signal);
    const rejection = expect(promise).rejects.toBeInstanceOf(DOMException);

    controller.abort();
    await rejection;
  });
});
