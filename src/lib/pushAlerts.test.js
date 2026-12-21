import { describe, expect, it } from "vitest";
import { alertsSupported, keyToBytes } from "./pushAlerts.js";

describe("pushAlerts", () => {
  it("turns the server's URL-safe key into bytes", () => {
    // "AQID_-8" is URL-safe base64 for the bytes 1, 2, 3, 255, 239
    expect(Array.from(keyToBytes("AQID_-8"))).toEqual([1, 2, 3, 255, 239]);
  });

  it("says alerts are unsupported where the browser has no push (like the test browser)", () => {
    expect(alertsSupported()).toBe(false);
  });
});
