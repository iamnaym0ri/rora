// SELF-VERSE REBUILD — Phase 1 Boundary Banner
// Owner: self-verse-only (façade)
// Policy: Re-exports the existing self-verse authoring surface so callers can express intent. No behavior change.
// Future-phase repair: Phase 5 — replace the single-template compiler with a manifest-driven engine; this façade becomes a thin adapter or is removed.
// See: docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md

import { createRequire } from "module";

const require = createRequire(import.meta.url);
const { compileVersePayload, validateCompiledPayload } = require("../templateCompiler/index.cjs");

export { compileVersePayload, validateCompiledPayload };
