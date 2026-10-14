# Feed Batch 2 — IR-FB2-C01 correction

Complete client successor on `android/feed-repair-batch2`, based on reviewed C `1ac209133238dac02adb3dce6e8ed616e35263f9` and its handoff `f0759d4410766d49b5218549e5e37e923674b6e6`. Exact successor C and trees are in `../publication.json`; the final documentation tip is not a combined device source. Android retains shared client ownership. No installation or deployment occurred.

## Finding and correction

Independent review `273eb62d3e6c6b76edad668d0063c35de0b7ec41` and its adjacent `cancel-resolution.cjs` were read and preserved under `supplied/`. The unchanged desired-outcome probe reproduced both failures before editing: uncertain stop later showed two copies and no later receipt lookup; definite first-POST403 retained a failed journal and disabled Send. Both made only one POST, correctly preserving no-resend intent. See `before.txt`.

The operation journal already supports a stopped read-only check. The comment presentation policy had incorrectly disabled that path. Local stop now forbids retry while permitting bounded account/operation receipt reads. Cancel starts a separate stopped recovery batch, and each later sheet visit may perform at most two receipt reads (350ms then900ms delays); no automatic POST, polling loop, new-ID resend or visible technical check control is introduced. Closing/unmount/session change retires stale UI continuations. Inline stopped feedback remains visible during background reads. A still-unresolved operation remains reserved after the bounded batch; reopening permits another bounded lookup.

A committed receipt still passes the existing exact work/text/parent matcher, obtained from the saved operation's account-scoped status URL. No loaded row is matched by text alone. The canonical ID is merged into the existing list, the grey row disappears, the journal slot releases and native typed refresh restores the permitted persona. Recovered root counts use the existing reconcile path and replies do not add a root count. Invalid/mismatched receipts, access loss, expiry and unknown status do not release the slot.

The journal's existing `failed` state proves noncommit only under its first-POST/typed-refusal policy. After Cancel, such a row can be cleared locally without a network request. The same applies to a never-attempted pending row; uncertainty is never reclassified merely because attempts were stopped. A definite noncommit does not clear the composer or its reply target. Capability checks remain in Send.

The connected draft defect was also corrected: acknowledgment previously cleared the reply target even when newer text was retained under that same parent. Composer text and parent now clear only as a matching pair, preserving later text and reply ancestry together. The submitted operation retains its original ID and exact snapshot; it is never rewritten from the newer composer.

Only `MainCommentsSheet.jsx`, `commentDelivery.js` and its focused test change from the reviewed client. The shared journal, useReliableAction, request/response contracts, native projects, styling, avatar/font paths, keyboard/detent/focus infrastructure and backend remain unchanged.

## Focused verification

- `unit-tests.txt`:20/20 selected comment policy, real journal and existing matching/IME/thread checks pass. The stopped policy permits read-only recovery even after access/expiry/attempt limits while still forbidding retry. Existing journal restart, stop/late-flight, exact paired body/header, status-first, account isolation and noncommit/uncertain distinctions pass.
- `../evidence/cancel-resolution.json`: nine extended browser scenarios pass. Root/reply uncertain stops resolve after reload into one canonical row; definite root/reply first-POST403 stops release without status calls. Access-refused, expired, wrong-work, wrong-parent and wrong-text outcomes retain exact original evidence and keep Send disabled. Each later valid resolution enables one subsequent legitimate explicit submission with a distinct ID, unchanged paired-ID contract, preserved newer text/reply and exactly one canonical row. Another reload finds no resurrected journal or resend. The original operation makes exactly one POST in every case; no comment-cancel endpoint is used.
- `../evidence/delivery.json`: retained affected Reader reply journey passes IME/Shift+Enter protection, two status-only automatic checks, explicit status-first same-ID/exact-payload retry, stable muted-to-canonical row/typography and acknowledgment deduplication. It now also asserts the newer draft retains its reply parent. The generic Main-sheet definite403 case releases on Cancel, retains its draft and stays unsent after reload.
- `../evidence/cancel-lifecycle.json`: delayed stopped receipt checks cannot affect another resource or a replacement session; a later visit to the original resource can resolve it without another POST.
- `../evidence/recovered.json`: automatic recovery and explicit retry finding an already-committed receipt retain one POST, canonical-ID matching and typed persona refresh.
- Changed-file ESLint passes (`lint.txt`), `git diff --check` passes. `build.txt`: production build and its repository-mandated prebuild/private-plane gates pass; existing chunk-size advisory remains. No legal binding changes are required for this delta.

The supplied regression is extended in `../probes/cancel-resolution.cjs`; the original is retained byte-for-byte under `supplied/`. The initial post-fix browser run passed, then the full nine-case probe was rerun against final source after adding the bounded cleanup guard. Browser results use isolated Chromium/transport/storage fixtures with unmatched external/API traffic blocked and WebSockets closed. They are not live service or physical device evidence. Replay via the existing `prepare-probes.py`/`run-probe.ps1` workflow. The unit command is:

```powershell
node --test src/main/feed/commentDelivery.test.mjs src/main/feed/feedBatch.test.mjs src/platform/recovery.test.mjs
```

## Corrected server dependency and carried evidence

Consumed S3 `d075861bf4a0d3281db2665fad7e68f73e6e1e84`, backend `9c70636bf7c0d085f64228a4f7fd88644d1546a1`, reconciliation `c2ffff8bd8221ce95fdc37ff3132f82939c28c4d`. Read the current contracts, review-repair and coordinator reconciliation and compared the exact S2→S3 runtime delta. It moves the existing moderation invocation before fallible persona projection, retaining its replay guard. Fonts, persona/avatar projection, canonical interaction.postId and reliable operation contracts remain compatible. `contract-consumption.json`, `server-runtime-delta.diff` and `server-reconciliation.md` retain this check. S2 remains rejected; S3 is a required proposed dependency, not a deployed service or independent PASS.

Carry review273eb62d's accepted Search/Friends, fonts, avatar-rendering, keyboard/detent, Reader preview, shared overlay/focus/gesture, tap-marker, media/session and actual native/recovery matcher evidence within its documented limits. No historical UI suite, owner checklist, account switching or social fixture generation was repeated. The two selected Messages UI passes carry because no shared journal/hook/DM source changed. Physical keyboard/gestures/accessibility, current viewer-authorized media bytes, the review's nonfatal ResizeObserver warning and prior session-reset limitation remain explicit; the new isolated stopped-response check does not erase unrelated limitations.

Both phones remain installed exact R9; Android pr-20/account30 is untouched. No signing/session/draft/pending inspection is claimed at a new replacement boundary. Matching successor client and S3 reviews, combined R assembly and successful authorized API rollout receipts are required before exact-source native builds and a safe in-place installation. Website W/Aesthetic, Verse-owned notification/Overview/pagination gaps, protected media and closed recovery proof remain preserved. No owner retry now.
