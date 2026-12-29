// Cloudflare serves the app's files by itself. It asks this only when no file fits and no person is opening a page,
// so nearly every visit never comes here.
export default {
  /** @param {Request} request @param {{ ASSETS: { fetch: (r: Request) => Promise<Response> } }} env */
  async fetch(request, env) {
    // A file that an update has removed. Without this the answer is the home page, marked "keep for a year",
    // and that browser could never open the page again.
    if (new URL(request.url).pathname.startsWith("/assets/")) {
      return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store", "Content-Type": "text/plain" } });
    }
    // Search engines and link previews get the app, as before.
    return env.ASSETS.fetch(request);
  },
};
