import { expect, it } from "vitest";
import headers from "../../public/_headers?raw";
import { scriptHashes, withCsp } from "../../vite.csp.js";

// Cloudflare reads this file. Losing a line here would not break anything visible.
it("keeps the protections of every page", () => {
  const every = headers.replace(/\r/g, "").split(/\n(?=\/)/).find((block) => block.startsWith("/*\n")) ?? "";
  for (const line of ["script-src 'self';", "connect-src 'self';", "microphone=()", "camera=()", "frame-ancestors 'self'", "base-uri 'self'", "object-src 'none'", "X-Frame-Options: SAMEORIGIN", "X-Content-Type-Options: nosniff", "Strict-Transport-Security: max-age=", "Referrer-Policy: strict-origin-when-cross-origin"]) {
    expect(every).toContain(line);
  }
  // "Use this place" on the map needs the visitor's own location.
  expect(every).toContain("geolocation=(self)");
});

it("lets only the scripts of our own page run", () => {
  const html = '<script>\r\nhello()\r\n</script><script type="module" src="/assets/a.js"></script>';
  expect(scriptHashes(html)).toHaveLength(1);
  // The same page with other line ends is the same page to a browser.
  expect(scriptHashes(html)).toEqual(scriptHashes(html.replace(/\r/g, "")));
  const line = withCsp(headers, html, "https://shop.example.test/rest").split("\n").find((l) => l.includes("Content-Security-Policy")) ?? "";
  const scripts = line.match(/script-src ([^;]*)/)?.[1] ?? "";
  expect(scripts).toBe("'self' " + scriptHashes(html)[0]);
  expect(line).toContain("connect-src 'self' https://shop.example.test wss://shop.example.test;");
  expect(line).toContain("img-src 'self' data: blob: https://shop.example.test;");
  expect(() => withCsp("nothing here", html)).toThrow();
});
