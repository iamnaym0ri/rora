# C7 revision 1 release evidence

Exact runtime R is b4642c052118e47f296f9373b494e0deb673d1ae. This later documentation packet contains release evidence and harnesses, not additional runtime source.

`server-live.json` is the authoritative handoff in `docs/mobile/product-readiness/c7-2026-10-08/`. `release-plan.json` records the exact authorization scope and rollback targets. `production-before.json` and `production-after.json` record actual deployments and disabled automatic deployment controls. Private keyed configuration fingerprints compare variable sets without storing values; their comparison key remains private outside the repository.

`media-smoke.json` is the completed real production proof for harmless messages310/311 on50→64/thread208. Do not rerun its send harness without a new owner-approved scope. It creates only ordinary short-lived sessions, removes them in `finally`, and records operation prefixes only. Its private operation guard files stay outside Git. The fixture manifest distinguishes the original synthetic video from the valid ISO-BMFF free-box variant used for a fresh analysis.

Browser tests use real deployed website assets and mocked API state. The context guard blocks unmocked API traffic. The browser spec copies preserve the original assertions; only the test-fixture import and inbox coordinate-actionability wait are adapted. Reproducing these read-only checks requires a local ignored `browser-specs/node_modules` link to the existing frontend dependency installation. No dependency link is committed.

The first live suite passed15/16. A diagnostic showed running opening animations and a moving inbox panel when CDP measured its swipe target. The test harness now waits for panel/list animations before measuring coordinates; the targeted case passed3/3. No runtime change, additional deployment or rollback followed. First failure trace and raw logs remain in `browser-first-failure/`; the two checked-in text logs only normalize trailing whitespace for documentation hygiene. Their original bytes are preserved in `raw-logs.zip`.

`verification-summary.json` consolidates final passes. A1/iPhone A7, isolated A4, latency and A9 preparation elsewhere in the parent evidence directory are carried forward. Phone acceptance windows have not started. A9 preparation is not live completion.
