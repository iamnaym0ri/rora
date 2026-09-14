#!/usr/bin/env node
// AGE DERIVATIVE RECHECK — run the daily recheck on demand.
//
//   node --env-file=/abs/.env scripts/protectedAgeRecheck.mjs run
//
// The same job the backend runs daily (roraArch/services/ageDerivativeRecheck.js):
// every minor and one seventh of adults are rechecked from their birthdays and
// changed derivatives are written with a freshly sealed copy of the same date.
// A no-op while RORA_PROTECTED_FIELDS=off. Prints counts only.

const command = process.argv[2];
if (command !== "run") { console.error("usage: protectedAgeRecheck.mjs run"); process.exit(2); }
const { runAgeDerivativeRecheck } = await import("../roraArch/services/ageDerivativeRecheck.js");
const stats = await runAgeDerivativeRecheck();
console.log(JSON.stringify(stats));
if (stats.failed > 0) process.exitCode = 3;
