import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { warmPages } from "./pageCode.js";

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("downloads the menu's pages after a quiet moment, also when one fails", async () => {
  const code = { "/a": vi.fn().mockRejectedValue(new Error("offline")), "/b": vi.fn().mockResolvedValue({}), "/c": vi.fn() };
  warmPages(["/a", "/unknown", "/b"], code);
  expect(code["/a"]).not.toHaveBeenCalled();
  await vi.runAllTimersAsync();
  expect(code["/b"]).toHaveBeenCalledOnce();
  expect(code["/c"]).not.toHaveBeenCalled();
});

it("downloads nothing when stopped or when the phone saves data", async () => {
  const code = { "/a": vi.fn().mockResolvedValue({}) };
  warmPages(["/a"], code)();
  vi.stubGlobal("navigator", { connection: { saveData: true } });
  warmPages(["/a"], code);
  await vi.runAllTimersAsync();
  expect(code["/a"]).not.toHaveBeenCalled();
});
