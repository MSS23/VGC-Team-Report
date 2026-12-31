import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { clipboard } from "./scripts/eslint-clipboard.mjs";

// No script may open a browser window on the PC. scripts/browser.mjs is the one launcher.
const visibleBrowser = {
  // The key as headless, "headless", ["headless"] or [`headless`].
  selector: ":matches(Property[computed=false][key.name='headless'], Property[key.value='headless'], Property[key.quasis.0.value.cooked='headless'])[value.value=false]",
  message: "Never open a visible browser. Use launchHeadless from scripts/browser.mjs.",
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    plugins: { local: { rules: { clipboard } } },
    rules: {
      "local/clipboard": "error",
      "no-restricted-syntax": ["error", visibleBrowser],
      "no-restricted-properties": [
        "error",
        ...["launch", "launchPersistentContext", "launchServer"].map((property) => ({
          property,
          message: "Start browsers with launchHeadless from scripts/browser.mjs.",
        })),
        { property: "writeText", message: clipboard.meta.messages.write },
      ],
    },
  },
  {
    // The type scale lives in src/app/globals.css (docs/DESIGN.md).
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/**/__tests__/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        visibleBrowser,
        ...["Literal[value=", "TemplateElement[value.raw="].map((node) => ({
          selector: `${node}/text-\\[[0-9.]+(px|rem|em)\\]/]`,
          message: "Use a size of the type scale (text-xs to text-5xl) instead of an arbitrary font size.",
        })),
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
