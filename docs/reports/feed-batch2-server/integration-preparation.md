# Feed Batch 2 — complete-client integration preparation

**Superseded as a current input:** review `273eb62d3e6c6b76edad668d0063c35de0b7ec41` rejects the C below for IR-FB2-C01. Retain this prepared tree only as historical integrity evidence; await Android’s corrected source and matching reviews before assembly. See `coordinator-reconciliation.md`.

**Prepared; matching client/backend reviews and successor-specific production authorization remain pending; exact S2 authorization is recorded but S2 failed review. No combined R, revision increment, device build/install clearance or rollout is issued.** Installed phones remain R9; the deployed API remains S and the separate website/Aesthetic tree remains unchanged.

| Input / prepared identity | Exact source |
| --- | --- |
| Complete client C | `1ac209133238dac02adb3dce6e8ed616e35263f9` on `android/feed-repair-batch2` |
| Client handoff publication | `f0759d4410766d49b5218549e5e37e923674b6e6` |
| Client root | `8f3156ceb268024fa17d2eb8fc6e8e6de32d6d30` |
| Exact client frontend | `d1c122d9a3daa15de0ab56cbae872ce08574f0f0` |
| Backend still embedded in C | `c465ff15d117db7ffdea2b479044f6c2019c3a27` — deployed S, not S2 |
| Corrected proposed API S3 | `d075861bf4a0d3281db2665fad7e68f73e6e1e84` |
| Exact S3 backend | `9c70636bf7c0d085f64228a4f7fd88644d1546a1` |
| Server preparation parent | `d075861bf4a0d3281db2665fad7e68f73e6e1e84` |
| Prepared combined Git tree | `b626d51a1dd658737c840a1cb878592fabe3cdde` — tree object only, no cleared build commit |
| Prepared shared tree | `66af93b893bbe03dac6f686cb2b55fd5b2ada792` |
| Combined legal manifest blob | `e80f75db94bbaa17b1da5e3ca8c9da70e336d508` |

The prepared tree overlays exact C frontend and C's `docs/reports/feed-batch2` tree onto the current server source. It retains exact S3 backend and server reports. Only `shared/legal/release.json` requires a combined contribution: C changes the FeedSection binding, and S2 changes mainContentService. All other legal fields/bindings are identical to the common R9 baseline. Activation remains false; legal documents, selection and requirements are unchanged.

| Preserved source binding | SHA-256 |
| --- | --- |
| `rora-frontend/src/main/sections/FeedSection.jsx` from C | `70ebc8f4a42fa0fb1b4d02eed89d026df1f5e6b60af39a94c60e103ff489c0a6` |
| `backend-logic/roraArch/services/mainContentService.js` from S2 | `e348cf1b63230f372280583de4b366616a0ef7f8af99a047475f0a5f4e19ea49` |

All **306 combined bindings** were checked against the source bytes selected for the prepared tree. Client frontend tree inspection confirms 23 changed runtime/test files, all under `src/`; native Android/iOS projects, package/lock files and frontend deployment configuration remain exact R9. Other client root entries match R9 except its frontend/docs/shared changes. The prepared tree reads back exact C frontend, S3 backend and the merged legal blob. Deployment guards, unrelated services, existing SQL/RPC and website W/Aesthetic remain untouched. This is source integrity preparation, not acceptance of the client behavior or S3.

Carried evidence: Android reports 46 focused units, affected isolated browser probes and its required production build gates pass at this C; its four unchanged R9 lint declarations and physical keyboard/gesture/accessibility/media-byte limitations remain. S2's applicable checks carry; the S3 review repair has 68 affected passing checks and 306 source bindings verified. No baseline suite, runtime tests or build was repeated for preparation. iMac must supply matching exact-source client and backend dispositions before clearance. Source review may require a successor and therefore a new prepared tree.

The concrete new-authorization handoff is [rollout.md](rollout.md): API-only from immutable S3, exact Railway service/environment, verified prior deployment and rollback, bounded source/health/authorized existing reads, no SQL/RPC or data changes. The owner authorized exact S2 conditionally, but its review failed; that grant does not silently cover different S3 source. See `review-repair.md` and `authorization.json`. A successful exact API dependency receipt must precede the dependent native builds/installations. Existing safe installation authority remains in force only once those gates are met; current legitimate data must be inspected afresh independently on both phones.

See `../feed-batch2-integration-evidence/preparation.json`, the exact fetched client handoff/publication copies and `combined-legal.json`. No shared-client edits, phone polling, live social fixtures, provider diagnosis, migrations or deployments occurred. Verse-native notification ownership and deferred delivery/Overview/pagination findings, protected media and closed operations remain unchanged.

This successor preparation supersedes blocked C+S2 tree `250bc93f485d2354750ce2e40eb84326d02859a1`. Legal contributions and prepared shared tree are unchanged by S3.
