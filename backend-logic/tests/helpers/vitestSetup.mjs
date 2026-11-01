// Vitest setup (vitest.config.mjs setupFiles). The L1 object fence (mediaArch/withheldObjects.js) reads the
// database before any media byte is served, and fails closed when it cannot. Suites that stream media have no
// database, so they run with an empty withheld set; tests/cs6ObjectFence.test.mjs unpins it to test the fence itself.
import { __pinWithheldObjectsForTests } from "../../mediaArch/withheldObjects.js";

__pinWithheldObjectsForTests([]);
