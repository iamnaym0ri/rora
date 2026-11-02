import { defineConfig } from "vitest/config";
export default defineConfig({ root: process.env.VITEST_ROOT, test: { setupFiles: [process.env.VITEST_ROOT + "/tests/helpers/vitestSetup.mjs", "/tmp/r223d5/fakeclock/setup.mjs"] } });
