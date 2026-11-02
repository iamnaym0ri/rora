# Release 2.2.3 final cumulative client source

Input: server #1777, a0e2b791954248302678fa06d100cd6604259201. Android execution android-mvyzb3fr-pkwur. Review delta: 65c5bb7a531aeea579dd32947528dc7ada789c1c to this containing commit.

The corrected server source is merged once into588531a3 (merge8df91e6c). Shared-client product bytes are unchanged by incorporation. Backend, contracts, migrations28/29 and legal bindings are the server's bytes. Nothing is applied to production here.

## Result and contract integration

All #1771 fixes carry: R222-A1/A2 author-at-once Feed/own profile with independent local media;733 shared room keyboard inset;731 matching deleted direct-route focus;A3 Reader work clears Command Panel return origin;A4 confirmed deleted room seed and known-empty envelopes;#1754 specific status copy, explicit new-operation exit, matching-draft recovery cleanup and dead review branch removal. Implementation details and prior negative controls remain in release223-client.md.

The newly published cs6-send-2026-11-02.7 fixture is SHA256 verified (8f5cb157dd968510a51ed322e4b0d69a9bc9540fb57dd1f88c89f1a381bb398e). Actual Post Focus normalization retains the author's200 response and _moderation as a normal post. Held automatic, human and attachment-file rows stay ordinary. The removed own-profile row wins over cached bytes: removed_notice, mediaUrl null, media empty, local object URL revoked. Other-viewer404 has no post. Both existing desktop profile pagers advance by raw received rows, even when a boundary row is deduplicated. Phone profile uses a single bounded72-row read; no paging contract change.

These are source/fixture proofs, not live authority proof. Server071 and corrected owner Post Focus reads are incorporated, not claimed deployed. No new UI field, product edit or binding refresh is needed in this incorporation.

## Verification

- Five new fixture-consumer tests and86/86 focused checks pass. Test source: rora-frontend/tests/contracts/release223HeldReads.test.mjs. Carries133 focused,14 browser checks, pipeline63/63, recovery23/23, Phase6 39/39 and both negative controls from unchanged588531a3.
- check_go(android-build) GO. Ordinary exact-Git snapshot build passed with the exact lockfile: npm ci287 packages, Node24.21.0/npm12.2.0 on this machine. CI independently uses its configured Node22.
- Legal artifact integrity356/356, activationAllowed=false. All four changed and four new bindings are folded. Exact Git bytes avoid inherited Windows CRLF mismatches without changing bindings or disabling guards.
- Full npm run lint passes:0 errors,114 warnings. This clean snapshot includes tracked fixtures; the previous source-only86-warning count had narrower scope. No lint configuration changed.
- Operations isolation17 clean; operations18/18; freeze9813/9813; Vite2992 modules; bundle check94 text assets/0 forbidden findings. No source maps or fixture entrypoints in build output.
- Production dependency audit0 vulnerabilities. Exact-lock npm ci reports14 advisories including3 high across the full development graph; dependency changes are outside this incorporation. No force upgrade or lockfile edit.
- Final exact-head CI is a publication gate. The structured client-source handoff records run IDs, job conclusions and any configured skips; no CI exception is allowed. Local raw evidence and the final CI receipt are under output/release223-final/.

## States and limits

Client findings remain fixed-unverified on source/fixtures until independent review and the granted2.2.3 phone installs. PS-3.11 andPS-3.26 remain in_progress. Server732 room image,070 resource removal,069 portal state and071 visibility need release verification. Native keyboard behavior on both phones is still a physical proof, not certified by CSS geometry. Existing store/legal/age/SIWA gates and TalkBack deferral carry. No store build before732 is verified. Server067 residual IDs/counts is outside this client delta.

No install, production action, social action, user email or phone preservation change. All12 inherited untracked entries retained. MAIN UI TOUCHED: none this incorporation; cumulative approved Look Into empty-draft cleanup from588531a3. BOUND FILES FINAL:yes. Skills used:none this incorporation; prior Playwright evidence carries by identity.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release223-source.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release223-final/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
