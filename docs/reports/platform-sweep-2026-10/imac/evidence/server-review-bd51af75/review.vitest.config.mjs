const source = '/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-review-bd51af75/source/backend-logic';
export default { resolve: { alias: { vitest: source + "/node_modules/vitest" } }, test: { include: [new URL("./profile-boundaries.test.mjs", import.meta.url).pathname, new URL("./recovery-boundaries.test.mjs", import.meta.url).pathname], testNamePattern: "reviewer:" } };
