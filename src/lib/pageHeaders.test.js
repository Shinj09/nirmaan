import { expect, it } from "vitest";
import headers from "../../public/_headers?raw";

// Cloudflare reads this file. Losing a line here would not break anything visible.
it("keeps the protections of every page", () => {
  const every = headers.replace(/\r/g, "").split(/\n(?=\/)/).find((block) => block.startsWith("/*\n")) ?? "";
  for (const line of ["frame-ancestors 'self'", "base-uri 'self'", "object-src 'none'", "X-Frame-Options: SAMEORIGIN", "X-Content-Type-Options: nosniff", "Strict-Transport-Security: max-age=", "Referrer-Policy: strict-origin-when-cross-origin"]) {
    expect(every).toContain(line);
  }
  // "Use this place" on the map needs the visitor's own location.
  expect(every).toContain("geolocation=(self)");
});
