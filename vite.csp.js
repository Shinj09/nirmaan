// @ts-nocheck (runs in Node while building; Node's types are not installed)
// Tells browsers exactly which scripts may run on our pages. If someone ever managed to slip a script into a page,
// the browser would refuse it. The few small scripts inside index.html change with every build, so their
// fingerprints are worked out here and written into dist/_headers.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

/** @param {string} html @returns {string[]} the fingerprint of every script written inside the page */
export function scriptHashes(html) {
  // Browsers read every line end as \n before they compare.
  return [...html.replace(/\r\n?/g, "\n").matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => "'sha256-" + createHash("sha256").update(m[1]).digest("base64") + "'");
}

/** @param {string} headers the text of public/_headers @param {string} html @param {string} [api] the Supabase address */
export function withCsp(headers, html, api) {
  const origin = api ? new URL(api).origin : "";
  const out = headers
    .replace("script-src 'self'", ["script-src 'self'", ...scriptHashes(html)].join(" "))
    .replace("connect-src 'self'", ["connect-src 'self'", ...(origin ? [origin, origin.replace(/^http/, "ws")] : [])].join(" "))
    .replace("img-src 'self' data: blob:", ["img-src 'self' data: blob:", ...(origin ? [origin] : [])].join(" "));
  const line = out.split(/\r?\n/).find((l) => l.includes("Content-Security-Policy:")) ?? "";
  // Cloudflare ignores longer lines without a word, and a missing part would stop the whole app.
  if (!line.includes("sha256-") || line.length > 1900) throw new Error("vite.csp.js: the security line in _headers is not right");
  return out;
}

export default function contentSecurity() {
  let dir = "";
  let api = "";
  return {
    name: "nirmaan-content-security",
    apply: /** @type {const} */ ("build"),
    configResolved(config) {
      dir = resolve(config.root, config.build.outDir);
      api = config.env.VITE_SUPABASE_URL ?? "";
    },
    closeBundle() {
      const file = resolve(dir, "_headers");
      writeFileSync(file, withCsp(readFileSync(file, "utf8"), readFileSync(resolve(dir, "index.html"), "utf8"), api));
    },
  };
}
