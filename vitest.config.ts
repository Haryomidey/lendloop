import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@convex": path.resolve("convex"), "@": path.resolve("src") } },
  // Convex functions run without Node APIs, so the tests do too.
  test: { environment: "edge-runtime", include: ["tests/**/*.test.ts"], server: { deps: { inline: ["convex-test"] } } },
});
