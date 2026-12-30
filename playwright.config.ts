import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "apps/web/e2e",
  fullyParallel: true,
  workers: 12,
  timeout: 60_000,
  reporter: "line",
  use: { actionTimeout: 5_000, baseURL: "http://localhost:4173", channel: "chrome", viewport: { width: 1366, height: 820 } },
  webServer: { command: "vite build apps/web && vite preview apps/web --port 4173 --strictPort", url: "http://localhost:4173", reuseExistingServer: false },
});
