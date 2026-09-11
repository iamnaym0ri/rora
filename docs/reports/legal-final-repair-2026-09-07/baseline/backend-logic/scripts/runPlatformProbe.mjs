#!/usr/bin/env node
// Command Panel V2 — Phase 7.2 §3.3. The durable external entry point.
//
//   npm run probe:tick
//
// The in-process runner in `server.js` is the normal path. This exists for the
// same reason `writePlatformHeartbeat.mjs` does, and the reason is a limit
// rather than a convenience: an in-process timer cannot report anything while
// its own process is dead, so the strongest version of this plane is driven
// from OUTSIDE the application. Pointing an external scheduler at this script
// needs no code change here — and an external prober's observations are
// indistinguishable from an in-process one's except by `writer_id`, which is
// exactly the distinction worth keeping.
//
// One cycle, every declared target, then exit. Never throws: the runner returns
// a typed outcome, and the exit code is what a scheduler reads.
//
// ─── RUN THIS WHERE THE APPLICATION RUNS. MEASURED, NOT ADVISORY. ───────────
//
// A prober records what IT can reach. Run from an environment whose egress
// differs from the deployment's, it records a substrate outage that is really a
// PROBER outage — and the observation is indistinguishable from a real one once
// it is stored, because both are just a row saying the substrate did not answer.
//
// This was demonstrated rather than theorised. Run from the WSL2 development
// environment on 2026-08-21, where Node's `fetch` cannot reach Supabase at all
// (7.1 §H7: undici's non-configurable 10s connect timeout against ~15s DNS),
// this entry point recorded all four targets `unavailable` and managed to store
// one of them — a false outage, written to production, by a monitor reporting on
// its own network. Both rows were removed.
//
// The in-process runner in `server.js` does not have this problem, because it
// shares the application's egress BY CONSTRUCTION: if it cannot reach the
// substrate, neither can a request. That is the argument for the in-process
// timer being the normal path and this being the deliberate one — and it is the
// same shape as 7.1 §B3's honest limit on the heartbeat, where a gap is real
// evidence but cannot be ATTRIBUTED.
//
// An external scheduler pointed at this script should therefore sit inside the
// deployment's network, and its `writer_id` will distinguish it from the
// in-process writer if it does not.

import { logger } from "../shared/logger.js";
import { platformProbeRunner } from "../verseArch/platformProbe/platformProbeRunner.js";

const result = await platformProbeRunner.cycleOnce();
if (!result?.ok) {
  logger.error({ code: result?.code }, "Platform probe cycle failed");
  process.exit(1);
}
const stored = (result.observations || []).filter((observation) => observation.stored).length;
logger.info({
  at: result.at,
  observations: (result.observations || []).map((observation) => `${observation.probeKey}:${observation.outcome}`),
  stored,
}, "Platform probe cycle completed");
// A cycle that ran but could not STORE what it saw is a failure, not a success
// with a warning: an observation nobody can read is not evidence, and a
// scheduler that reads exit codes has to be told.
process.exit(stored === (result.observations || []).length ? 0 : 1);
