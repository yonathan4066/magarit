import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    alias: { "server-only": path.resolve(__dirname, "tests/unit/server-only-stub.ts") },
  },
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
});
