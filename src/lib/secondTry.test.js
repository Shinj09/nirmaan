import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { firstGood, NoAnswer } from "../../supabase/functions/_shared/second-try.ts";

/** Each step is one call to the AI: [milliseconds, answer or error]. */
const ai = (/** @type {[number, string | Error][]} */ ...steps) => {
  /** @type {AbortSignal[]} */
  const signals = [];
  const ask = vi.fn((/** @type {AbortSignal} */ signal) => {
    const [ms, result] = steps[signals.length];
    signals.push(signal);
    return /** @type {Promise<string>} */ (new Promise((resolve, reject) => setTimeout(() => (result instanceof Error ? reject(result) : resolve(result)), ms)));
  });
  return { ask, signals };
};
/** The result and how long it took. */
const run = async (/** @type {any} */ ask, /** @type {any} */ options = {}) => {
  const from = Date.now();
  const result = firstGood(ask, options).then((answer) => ({ answer, ms: Date.now() - from }), (err) => ({ error: err.message, ms: Date.now() - from }));
  await vi.advanceTimersByTimeAsync(60000);
  return result;
};

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe("firstGood", () => {
  it("asks once when the answer is fast", async () => {
    const { ask } = ai([1200, "one"]);
    expect(await run(ask)).toEqual({ answer: "one", ms: 1200 });
    expect(ask).toHaveBeenCalledTimes(1);
  });
  it("asks again when the first answer is slow, and takes the faster one", async () => {
    const { ask, signals } = ai([9000, "one"], [1000, "two"]);
    expect(await run(ask)).toEqual({ answer: "two", ms: 3500 });
    expect(signals[0].aborted).toBe(true);
  });
  it("still takes the first answer when it wins", async () => {
    const { ask } = ai([3000, "one"], [4000, "two"]);
    expect(await run(ask)).toEqual({ answer: "one", ms: 3000 });
  });
  it("asks once more after a failure", async () => {
    const { ask } = ai([500, new NoAnswer("google 503", 503)], [1000, "two"]);
    expect(await run(ask)).toEqual({ answer: "two", ms: 1800 });
  });
  it("waits for the other call when one of two fails", async () => {
    const { ask } = ai([5000, "one"], [500, new NoAnswer("google 503", 503)]);
    expect(await run(ask)).toEqual({ answer: "one", ms: 5000 });
  });
  it("never asks more than twice", async () => {
    const onFail = vi.fn();
    const { ask } = ai([3000, new NoAnswer("first")], [3000, new NoAnswer("second")]);
    expect(await run(ask, { onFail })).toEqual({ error: "second", ms: 5500 });
    expect(ask).toHaveBeenCalledTimes(2);
    expect(onFail.mock.calls).toEqual([["first", 1], ["second", 2]]);
  });
  it("does not ask again when that cannot help", async () => {
    const { ask } = ai([400, new NoAnswer("google 429", 429, false)]);
    expect(await run(ask)).toEqual({ error: "google 429", ms: 400 });
    expect(ask).toHaveBeenCalledTimes(1);
  });
  it("gives up in the end", async () => {
    const { ask, signals } = ai([90000, "one"], [90000, "two"]);
    expect(await run(ask)).toEqual({ error: "no answer in time", ms: 20000 });
    expect(signals.every((s) => s.aborted)).toBe(true);
  });
});
