import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import tseslint from "typescript-eslint";

// ECMA-262 leaves these Math functions implementation-approximated, so results may
// differ between JS engines. Banned in the deterministic engine.
const IMPRECISE_MATH = [
  "random", "sin", "cos", "tan", "asin", "acos", "atan", "atan2", "sinh", "cosh", "tanh",
  "asinh", "acosh", "atanh", "exp", "expm1", "log", "log1p", "log2", "log10", "pow", "cbrt", "hypot",
];

export default defineConfig(
  {
    ignores: [
      "**/node_modules/**",
      "**/.next/**",
      "**/dist/**",
      "**/out/**",
      ".pnpm-store/**",
      "contracts/**",
      "**/next-env.d.ts",
      "apps/web/test-results/**",
      "apps/web/playwright-report/**",
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-non-null-assertion": "off",
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
  {
    files: ["**/scripts/**/*.mjs"],
    languageOptions: {
      globals: { process: "readonly", console: "readonly", localStorage: "readonly", document: "readonly" },
    },
  },
  {
    files: ["packages/engine/src/**/*.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        { name: "Date", message: "Engine logic must not read the clock." },
        { name: "performance", message: "Engine logic must not read the clock." },
        { name: "crypto", message: "Use the seeded Sfc32 PRNG." },
        { name: "setTimeout", message: "Engine logic advances only via step()." },
        { name: "setInterval", message: "Engine logic advances only via step()." },
      ],
      "no-restricted-properties": [
        "error",
        ...IMPRECISE_MATH.map((property) => ({
          object: "Math",
          property,
          message: "Not bit-exact across JS engines. Use integer math or a precomputed table.",
        })),
      ],
      "no-restricted-syntax": [
        "error",
        { selector: "BinaryExpression[operator='**']", message: "Exponentiation is implementation-approximated." },
        { selector: "AssignmentExpression[operator='**=']", message: "Exponentiation is implementation-approximated." },
      ],
    },
  },
);
