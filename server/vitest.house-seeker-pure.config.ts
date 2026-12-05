import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/modules/house-seeker/saved-search-contract.test.ts"],
    fileParallelism: false,
    restoreMocks: true,
    testTimeout: 20_000,
  },
});
