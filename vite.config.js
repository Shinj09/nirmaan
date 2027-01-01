/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import contentSecurity from "./vite.csp.js";
import preloadPages from "./vite.preload.js";

export default defineConfig({
  plugins: [react(), tailwindcss(), preloadPages(), contentSecurity()],
  test: {
    // A fake browser (jsdom) so React components can be tested without opening Chrome.
    environment: "jsdom",
    setupFiles: ["./tests/setup.js"],
    include: ["src/**/*.test.{js,jsx}", "tests/unit/**/*.test.{js,jsx}"],
  },
});
