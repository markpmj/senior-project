import js from "@eslint/js";
import globals from "globals";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";
import prettier from "eslint-config-prettier";

export default tseslint.config(
  { ignores: ["dist", "coverage", "node_modules"] },
  {
    files: ["**/*.{js,jsx,ts,tsx}"],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    settings: { react: { version: "18.3" } },
    plugins: {
      react,
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...react.configs.recommended.rules,
      ...react.configs["jsx-runtime"].rules,
      ...reactHooks.configs.recommended.rules,
      "react/prop-types": "off",
      // Apostrophes and quotes in copy ("Thailand's") render fine in React.
      "react/no-unescaped-entities": ["error", { forbid: [">", "}"] }],
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  {
    // UI gets data through src/api hooks only, so swapping the mock for the
    // n8n backend never touches screens.
    files: ["src/components/**", "src/pages/**", "src/context/**", "src/auth/**", "src/App.jsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/data/seed*", "**/api/mock/**"],
              message: "Use the hooks in src/api/hooks.ts instead of reading seed data directly.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["*.config.js", "scripts/**"],
    languageOptions: { globals: globals.node },
  },
  prettier,
);
