import { defineConfig } from "./browser-specs/node_modules/@playwright/test/index.mjs";
export default defineConfig({
 testDir: "./browser-specs", outputDir: "/tmp/rora-c7-live-playwright",
 timeout: 60000, fullyParallel: false, retries: 0, workers: 1,
 reporter: [["list"]], use: { baseURL: "https://rorasocial.com", headless: true, trace: "retain-on-failure" }
});
