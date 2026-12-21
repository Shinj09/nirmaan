import { defineConfig } from "eslint/config";
import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";

export default defineConfig([
  // Folders that are generated or not ours to lint.
  { ignores: ["dist/**", "node_modules/**", "supabase/functions/**", ".wrangler/**"] },

  // App code that runs in the browser.
  {
    files: ["src/**/*.{js,jsx}", "tests/**/*.{js,jsx}"],
    plugins: { js },
    extends: ["js/recommended"],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // Without a React plugin ESLint can't see that <Foo /> uses Foo, so names
      // starting with a capital letter (components) are not reported as unused.
      "no-unused-vars": ["error", { varsIgnorePattern: "^[A-Z_]", argsIgnorePattern: "^_" }],
    },
  },
  {
    files: ["src/**/*.{js,jsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
    },
  },

  // Config files run in Node.js.
  {
    files: ["*.config.js"],
    plugins: { js },
    extends: ["js/recommended"],
    languageOptions: { globals: globals.node },
  },
]);
