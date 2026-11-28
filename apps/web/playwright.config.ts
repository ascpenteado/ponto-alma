import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/system",
  timeout: 240_000,
});
