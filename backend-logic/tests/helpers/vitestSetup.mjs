// Vitest setup (vitest.config.mjs setupFiles). The L1 object fence (mediaArch/withheldObjects.js) reads the
// database before any media byte is served, and fails closed when it cannot. Suites that stream media have no
// database, so they run with an empty withheld set; tests/cs6ObjectFence.test.mjs unpins it to test the fence itself.
import { __pinWithheldObjectsForTests } from "../../mediaArch/withheldObjects.js";

__pinWithheldObjectsForTests([]);

// 2.2.19k S7: suites never probe the short-link hosts over the network; a suite that needs them pins or unpins the
// answer itself (release2219kShortLinks / release2219kLinkPreviews).
import { pinShortLinksForTests } from "../../shareArch/shortLinks.js";
pinShortLinksForTests(false);
