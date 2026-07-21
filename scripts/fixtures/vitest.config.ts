import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["scripts/fixtures/failing.test.ts"],
    retry: 0,
  },
});
