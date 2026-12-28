import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import wds from "./tools/design-lint/index.js";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Workspace Design System: keep class names on tokens (no arbitrary values, raw colours, visual overrides).
  wds.configs.recommended,
  // src/components/ui/* is the adapter layer that maps the shadcn-shaped API onto @pongpakbn/ui; restyling the DS
  // components is its job, so the visual-override rule does not apply there.
  { files: ["src/components/ui/**"], rules: { "wds/no-visual-override": "off" } },
  // src/ds is the design system itself: it defines the classes the rules above keep everything else on.
  { files: ["src/ds/**"], rules: Object.fromEntries(Object.keys(wds.rules).map((r) => [`wds/${r}`, "off"])) },
  // Copied in from the design system, which did not lint with the Next.js React rules.
  { files: ["src/ds/**"], rules: { "react-hooks/set-state-in-effect": "off" } },
  { files: ["tools/design-lint/**"], rules: { "import/no-anonymous-default-export": "off" } },
  // Tests build class names from token lists on purpose, to check cn() against every token.
  { files: ["**/*.test.ts", "**/*.test.tsx"], rules: { "wds/no-dynamic-classnames": "off" } },
  // The Workspace SSO rule guards app code. Test fixtures and the local verify drivers sign in to a local
  // Supabase with throwaway users on purpose; they never ship.
  { files: ["**/*.test.ts", "**/*.test.tsx", ".claude/skills/verify/**"], rules: { "wds/no-custom-auth": "off" } },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Agent worktrees are full checkouts of this repo.
    ".claude/worktrees/**",
  ]),
]);

export default eslintConfig;
