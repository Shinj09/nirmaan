// Speeds up the first visit. Without this a phone downloads index.js, then finds out it needs the page's file,
// then that file's files, one trip after the other. This writes a small list into index.html, so the browser
// asks for all files of the page that is opening at once.

const PAGE = (name) => "/src/pages/" + name + ".jsx";
const APP = "/src/AuthedApp.jsx";
const SHELL = "/src/components/app/AppShell.jsx";

// First match wins. Paths that are not here still work, only without the head start.
const ROUTES = [
  ["^/s/[^/]+(/(?!apply$|book$)[^/]+)?/?$", [PAGE("PublicSite")]],
  ["^/s/[^/]+/order/", [PAGE("PublicOrder")]],
  ["^/s/[^/]+/book$", [PAGE("PublicBook")]],
  ["^/$", [APP, PAGE("Home"), "/src/components/assistant/LandingAssistant.jsx"]],
  ["^/login$", [APP, PAGE("Login")]],
  ["^/dashboard$", [APP, SHELL, PAGE("Dashboard")]],
  ["^/orders$", [APP, SHELL, PAGE("Orders")]],
];

export default function preloadPages() {
  return {
    name: "nirmaan-preload-pages",
    apply: /** @type {const} */ ("build"),
    transformIndexHtml: {
      order: /** @type {const} */ ("post"),
      handler(html, ctx) {
        const chunks = Object.values(ctx.bundle ?? {}).filter((c) => c.type === "chunk");
        const byFile = new Map(chunks.map((c) => [c.fileName, c]));
        const files = [];
        const place = (file) => (files.includes(file) ? files.indexOf(file) : files.push(file) - 1);
        const routes = ROUTES.map(([path, entries]) => {
          const need = new Set();
          const add = (file) => {
            if (need.has(file) || !byFile.has(file)) return;
            need.add(file);
            byFile.get(file).imports.forEach(add);
          };
          for (const entry of entries) {
            const chunk = chunks.find((c) => c.facadeModuleId?.replace(/\\/g, "/").endsWith(entry));
            if (!chunk) throw new Error("vite.preload.js: no file was built for " + entry);
            add(chunk.fileName);
          }
          // Files index.html already asks for are left out.
          return [path, [...need].filter((f) => !html.includes(f)).map(place)];
        });
        const script =
          `(function(f,r){for(var i=0;i<r.length;i++)if(new RegExp(r[i][0]).test(location.pathname)){r[i][1].forEach(function(n){` +
          `var l=document.createElement("link");l.rel="modulepreload";l.crossOrigin="";l.href="/"+f[n];document.head.appendChild(l)});break}})` +
          `(${JSON.stringify(files)},${JSON.stringify(routes)})`;
        // The letters every page is written in. Without this the browser asks for them only after the first text is drawn.
        const font = Object.keys(ctx.bundle ?? {}).find((f) => /geist-latin-wght-normal.*\.woff2$/.test(f));
        if (!font) throw new Error("vite.preload.js: the main font was not found");
        return [
          { tag: "link", attrs: { rel: "preload", as: "font", type: "font/woff2", crossorigin: "", href: "/" + font }, injectTo: "head-prepend" },
          { tag: "script", children: script, injectTo: "head" },
        ];
      },
    },
  };
}
