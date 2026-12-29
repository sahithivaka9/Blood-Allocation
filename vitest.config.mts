import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    projects: [
      { extends: true, test: { name: "unit", include: ["tests/*.unit.test.ts"] } },
      { extends: true, test: { name: "database", include: ["tests/*.db.test.ts"], globalSetup: "tests/db-setup.ts", testTimeout: 20_000, fileParallelism: false } },
    ],
  },
});
