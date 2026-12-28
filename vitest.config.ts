import { defineConfig } from "vitest/config";
import path from "node:path";

const resolve = { alias: { "@": path.resolve(__dirname, "src") } };

export default defineConfig({
  test: {
    projects: [
      { resolve, test: { name: "app", include: ["src/**/*.test.ts"], exclude: ["src/ds/**"], environment: "node" } },
      // The components need a DOM; the app's own tests stay in plain node.
      {
        resolve,
        oxc: { jsx: { runtime: "automatic" } },
        test: {
          name: "ds",
          include: ["src/ds/**/*.test.{ts,tsx}"],
          environment: "jsdom",
          globals: true,
          setupFiles: ["./src/ds/ui/test/setup.ts"],
        },
      },
    ],
  },
});
