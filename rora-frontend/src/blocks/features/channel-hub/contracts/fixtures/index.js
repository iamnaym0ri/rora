// Channel Hub Switchboard — deterministic fixture + acceptance barrel (R1B).
//
// FIXTURE_ONLY. Test/design-evidence only. Never import this barrel (or anything
// under this `fixtures/` directory) from production runtime code. The R1B build
// isolation proof asserts the FIXTURE_ONLY_MARKER never appears in a production
// build artifact.

export * from "./fixtureFactory.js";
export * from "./adapterFixtures.js";
export * from "./switchboardScenes.js";
export * from "./acceptanceMatrix.js";
export * from "./dockScenes.js";
