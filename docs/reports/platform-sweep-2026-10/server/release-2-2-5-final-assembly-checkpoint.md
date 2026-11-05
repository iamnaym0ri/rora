# Release 2.2.5 replacement assembly — interruption checkpoint

PLATFORM-SWEEP r3; server-assemble server-mw3zs6ah-y74zs.a1.
Assembly is incomplete because the SSH agent stopped after the interruption.
No build or dependency installation started and no commit was pushed this turn.
The owner must reload the agent at /home/iamnaym0ri/.ssh/rora-agent.sock, then
admin retry server server-mw3zs6ah-y74zs. This is a local checkpoint, not a release.

The approved product is client93affa392b63977cb40ae9b9610b5225f849607d, containing
servere942f689152ea1e36d90f840b0f62403662b2564 and iOSd2c298e715dafa0a30bcee6260f50e8eefd36601,
with live77f4db665eb4de6f95fadad6780ce5315615ce01 as ancestor. All were fetched;
the managed -22-r branch fast-forwarded to93. Eleven component trees match their
role sources; four supplied iMac review artifact hashes and34 unchanged migration/
proof artifact hashes pass. Three Vercel deployment guards remainfalse. Product
bytes were not authored. Exact identities and lock hashes are in assembly-inputs.json.

Initial SSH check found1identity and fetch/pushdry-run passed; disk777Gfree.
After interruption,59 materialized tracked files were empty, exactly the paths of
the fast-forward delta, with no other tracked change. Git objects remained intact.
A write/readback probe passed. Their empty-file metadata was saved, then those59
files were restored byte-for-byte from HEAD with fsync/readback; tracked treeclean.
The cause is UNKNOWN; no claim that the broader filesystem problem is fixed.
An original partial export contained12702 empty files. The second export also
stopped partway through an interruption. Its recovery copied only missing/mismatched
files from the clean tracked tree, then our own export process was terminated when
the mandatory SSH prerequisite failed. Exports are NOT build-certified; retry must
verify or recreate only these own temporary files. No existing user edit was reset,
cleaned or discarded. No shared process or other checkout was touched.

Fresh SSH check: mandated socket connection refused; git push --dry-run failed
Permission denied (publickey). SSH also reported its configured public-key path
as an unusable fallback; no key was read, chmodded or added by this agent.
check_go(client-build-check) allowed the action, but the SSH prerequisite prevented
all npm installs/builds/tests. No hosted CI was triggered or rerun. Existing client93
all10 CI pass is carried peer evidence; the eventual release R still requires all10
required jobs on its own exact SHA, with no exception, plus rel.mjs ci PASS.

Proposal release-proposal-2-2-5.md has NOT yet been updated from historical5f9/0d.
Retry must update it to e942/93, preserve migrations31→40 and D06631/40, workerafter33,
expected activeAPIrollback8876b7ef/prodpin77, guardedAPI+web/www200JSON, smoke and
explicit data-preserving rollback. Production still awaits a separate ownergrant.
No migration/deploy/env/useremail/productionread or phone/social action occurred.

Peer#2089 verifies748/749 and the one-time removal/authenticated404 of3511 and3512;
no confirmed residue remains. Corrected93 addresses747 with source/fixture evidence;
targeted747/C731 native parity is pending (#2092 started). Carried742/745/746 passes
stand. Both older account28 unknowns remain preserved. Prior read-only temporal
aggregates in5f9 are not identity-bound proof; do not repeat them or infer cleanup.
PS466 dev-tooling and deferred075/080b/081 remain separate. Legalactivationfalse;
no installed/live or owneraccepted status is earned by this checkpoint.

PS-3.11 remainsin_progress. MAIN UI TOUCHED:none authored. Skills used:none applicable.
