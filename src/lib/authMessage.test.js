import { expect, it } from "vitest";
import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";
import { NO_CONNECTION, authMessage, noAnswer } from "./authMessage.js";

it("says wrong password only when the server said so", () => {
  expect(authMessage(new AuthApiError("Invalid login credentials", 400, "invalid_credentials"))).toBe("Wrong email or password.");
  for (const text of ["Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource."]) {
    expect(authMessage(new AuthRetryableFetchError(text, 0))).toBe(NO_CONNECTION);
  }
});

it("tells a busy server and too many tries apart from a lost connection", () => {
  expect(authMessage(new AuthRetryableFetchError("{}", 503))).toMatch(/not answering/);
  expect(authMessage(new AuthApiError("slow down", 429, "over_request_rate_limit"))).toMatch(/Too many tries/);
  expect(noAnswer(new AuthApiError("slow down", 429, "over_request_rate_limit"))).toBe(false);
  expect(noAnswer(null)).toBe(false);
});
