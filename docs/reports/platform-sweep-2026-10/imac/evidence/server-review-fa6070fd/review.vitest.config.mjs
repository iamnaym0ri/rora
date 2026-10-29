const source = new URL("../../../../../../.b6-builds/platform-sweep-review-fa6070fd/source/backend-logic/", import.meta.url).pathname;
export default { resolve: { alias: { vitest: source + 'node_modules/vitest' } }, test: { include: [new URL('./text-forward-replay.test.mjs',import.meta.url).pathname,new URL('./text-staged-bypass.test.mjs',import.meta.url).pathname] } };
