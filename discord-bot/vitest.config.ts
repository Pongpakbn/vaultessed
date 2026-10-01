import { defineConfig } from "vitest/config";
import path from "node:path";

// Mirrors the "@shared/*" tsconfig path so tests resolve the web's
// shared sources the same way tsx does at runtime.
export default defineConfig({
  resolve: {
    alias: {
      "@shared": path.resolve(__dirname, "..", "src"),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
