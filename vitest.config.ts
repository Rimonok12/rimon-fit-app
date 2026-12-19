import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Unit tests for the pure modules: shared domain maths, op replay, the
// snapshot and screen views, plans and the update check, the dictionaries,
// and the outbox queue and retry.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["src/shared/**/*.test.ts", "src/logic/**/*.test.ts", "src/data/**/*.test.ts", "src/i18n/**/*.test.ts"],
    environment: "node",
  },
});
