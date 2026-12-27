import { afterEach, describe, expect, it, vi } from "vitest";

// The helper reads the address and public key when it loads, so set them first.
vi.stubEnv("VITE_SUPABASE_URL", "https://example.test");
vi.stubEnv("VITE_SUPABASE_ANON_KEY", "public-anon-key");
const { publicRpc, publicFunction } = await import("./publicApi.js");

afterEach(() => vi.unstubAllGlobals());

/** @param {number} status @param {unknown} [body] @returns {any} */
function fakeFetch(status, body) {
  const fn = vi.fn(async (/** @type {any[]} */ ..._args) => ({ ok: status < 300, status, text: async () => (body === undefined ? "" : JSON.stringify(body)) }));
  vi.stubGlobal("fetch", fn);
  return fn;
}

describe("publicApi", () => {
  it("calls a database function with only the public key", async () => {
    const f = fakeFetch(200, { ok: true, id: "abc" });
    const res = await publicRpc("submit_enquiry", { p_slug: "s" });
    expect(res).toEqual({ data: { ok: true, id: "abc" }, error: null });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://example.test/rest/v1/rpc/submit_enquiry");
    expect(init.headers.apikey).toBe("public-anon-key");
    expect(JSON.parse(init.body)).toEqual({ p_slug: "s" });
  });

  it("passes on the database's message when it refuses", async () => {
    fakeFetch(400, { code: "P0001", message: "Please enter your name." });
    expect(await publicRpc("submit_enquiry", {})).toEqual({ data: null, error: { message: "Please enter your name." } });
  });

  it("turns a network failure into an error instead of a crash", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    expect((await publicFunction("notify-enquiry", { id: "x" })).error.message).toBe("Network error.");
  });

  it("cannot be pointed at another path", async () => {
    const f = fakeFetch(200, null);
    await publicRpc("../auth/v1/admin", {});
    expect(f.mock.calls[0][0]).toBe("https://example.test/rest/v1/rpc/..%2Fauth%2Fv1%2Fadmin");
  });

  it("uses an answer index.html already asked for once, then asks again", async () => {
    const f = fakeFetch(200, "fresh");
    const key = '/rest/v1/rpc/get_public_site{"p_slug":"shop"}';
    vi.stubGlobal("earlyCalls", { [key]: Promise.resolve({ ok: true, status: 200, text: async () => '"early"' }) });
    expect((await publicRpc("get_public_site", { p_slug: "other" })).data).toBe("fresh");
    expect((await publicRpc("get_public_site", { p_slug: "shop" })).data).toBe("early");
    expect((await publicRpc("get_public_site", { p_slug: "shop" })).data).toBe("fresh");
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("asks again when the early call failed", async () => {
    fakeFetch(200, "fresh");
    const failed = Promise.reject(new Error("offline"));
    failed.catch(() => {});
    vi.stubGlobal("earlyCalls", { '/rest/v1/rpc/get_public_site{"p_slug":"shop"}': failed });
    expect((await publicRpc("get_public_site", { p_slug: "shop" })).data).toBe("fresh");
  });
});
