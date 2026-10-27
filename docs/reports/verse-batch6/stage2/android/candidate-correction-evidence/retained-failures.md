# Retained failures

- `real-entry-before.txt`: eight failures, two passes against candidate411d40c7. These are the actual real-entry regressions; not relabeled or discarded. The old synthetic builder_config-only statement tests missed them, a fixture deficiency. Replacement tests use the backend compiler plus canonical PATCH row shape.
- `actions.jsonl`: one read-only selector was mangled by PowerShell quoting and rejected by querySelector. No input/request resulted. `inspect-entry.mjs` used argument-safe native tool invocation to inspect the same state; first screenshot was already valid.
- `statement-flow.mjs` initially tried Open Verse menu after a confirmed Save had already returned to the panel. Its bounded reveal refused the covered menu; no tap was delivered. Twelve bounded native swipes were logged. The state and confirmed screenshot established the actual panel return; native Edit wall statement reopened correctly. The original flow script and action log remain. Do not rerun it as a complete proof script without changing that assumption.
- `lint-before.txt` and `lint.txt`: same three existing verseNav hook warnings, zero errors. Deferred inherited warnings, not a new candidate defect.
- `legal.txt`: same four inherited readiness issues; activationAllowed=false. Not a release readiness PASS.
- Report tooling: the initial Python read used Windows' default encoding and refused before any writes; explicit UTF-8 succeeded. An initial partial-row equality check compared CRLF worktree rows with LF Git rows and failed only on trailing CR. The receipt now compares with Git's newline normalization and proves all18 row contents unchanged. Neither is a product-test result.

No raw product failure is classified as a passing assertion. No real account was used for a mutation, and no production access occurred.
