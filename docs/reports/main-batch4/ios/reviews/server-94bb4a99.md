# MAIN-B4 delta review — 94bb4a99

**Changes required for B4-S21-R2 only. B4-S21-R1 passes.** Exact source `94bb4a992360ec739ed2e800949fb029e22dfd17`, delta from `aee2b9a5857fe67135b7fce050f37f6d8047a258`, input #257, execution `imac-mvbzehzd-vq3di`.

## Reader SQL: B4-S21-R1 closed for this source

The four apply/rollback files reproduce byte-for-byte from the generator. All seven identity/persona/version/metadata pins match the published read-only capture:303/3449–3452 and the owner-authorized228/2932–2934. The timestamp comparison matches the captured database's `timestamp without time zone` type.

Both directions lock rows in ID order, validate all pinned empty states before changing visibility, and distinguish all-from/APPLIED from all-to/verified REPLAY. Missing rows, edited content/media/metadata, changed versions, archived/other visibility and mixed states fail before the update. Rollback uses the same validation. Only visibility changes, and the NOTICE plus final SELECT/COMMIT output provides the application receipt. The23-case disposable PostgreSQL proof covers the requested counterexamples and decoys; its first failed harness attempt remains recorded. Those PostgreSQL results are attributed, not independently rerun on this host.

No further SQL change is requested. Applying it remains an owner/operator action; this review applied nothing. Private content policy and other Verse rows remain unchanged.

## B4-S21-R2 remains open — two bounded capacity corrections

The new P1–P5 gates correctly separate source readiness from live activation, retain the owner's satisfied Cloudflare receipt and stop installation before the remaining receipts. However, the new means of satisfying P2 and P3 can still produce insufficient evidence.

**R2a (priority P2), prerequisite P2: enforce the requested boundary and the worker's actual completion checks.** `provider-acceptance-check.py` rejects only files larger than N and recommends an approximately48.8MB clip. Its final `pass` expression never requires exactly50,000,000 bytes. A successful smaller clip therefore produces PASS without proving the published66,666,813-byte request boundary. Independently evaluating its exact size condition and pass expression confirms this missing condition; the one-byte receipt-shaped fixture is an isolated predicate counterexample, not a claim that Google accepted an invalid video.

The checker also calls nonempty frames the worker's pass bar, but `safety_providers.py:719–735` additionally requires duration/segment/frame coverage and known likelihood values. With a60-second clip and only its first frame returned, the checker's receipt expression passes while the exact worker `video_coverage` returns `complete:false`, `last_frame_early`. The helper could therefore certify provider delivery while the real worker keeps the same response held.

Require a valid synthetic exact-N clip before any provider request and include that size condition in PASS. Reuse the worker's duration/coverage and known-likelihood checks for the one returned operation, retaining one request and no database/storage/user state. Preserve truthful failure receipts. Update the fixture instructions accordingly; no agent should make the real call.

**R2b (priority P2), prerequisite P3: replace the single-buffer image memory bound.** The published244MiB/image value is one64,000,000-pixel RGBA buffer, not the peak of the actual renderer. In unchanged `embed-worker/media_rendition.py:115–163`, `render` retains the original and the EXIF-oriented image; `_flatten` converts to another RGBA image, allocates a full RGB canvas and splits channels; `_encode` copies its full-size input before thumbnailing. These allocations overlap. Pillow documents conversion/copy operations as producing copies and EXIF transpose as returning a new image by default. [Image conversion/copy](https://pillow.readthedocs.io/en/stable/reference/Image.html#PIL.Image.Image.convert), [EXIF transpose](https://pillow.readthedocs.io/en/stable/reference/ImageOps.html#PIL.ImageOps.exif_transpose).

The aligned probe measures fetched bytes, not this render path, and explicitly has no Pillow. Adding one244MiB buffer per image plus25% does not cover the additional full-size buffers. The0.75/1.3/2.4GiB rows therefore cannot yet serve as safe admission thresholds.

Measure the actual render path with bounded synthetic fixtures near the supported pixel cap, including alpha/EXIF handling and mixed video/image work, or derive a conservative allocation bound that includes all concurrent full-size copies and decoder overhead. Then update P3 and its stop threshold. A headroom check against the worker's normal24-hour peak remains useful, but cannot substitute for this missing per-job increment. No broad optimization or worker runtime change is requested.

## Verification and remaining gates

- Ten supplied artifact pins match raw Git bytes. All five runtime trees are identical to the prior source;339 unchanged legal bindings carry, activation false.
- Four SQL outputs reproduced independently; seven row pins compared to the capture. No independent PostgreSQL is available here; server23/23 proof inspected and attributed.
- Three changed Python files parse. Exact helper expressions and actual worker coverage function produced the two R2a counterexamples without executing helper main, importing credentials or making a request. R2b is source/allocation analysis, not a measured RSS claim.
- Server eight aligned capacity runs and prior697/51 backend checks carry as attributed evidence. No repeated broad suites, new harness, build, install, phone action or production write.
- P1 Cloudflare104,857,600 bytes is satisfied by the owner receipt. P2–P5 remain unverified operator dependencies; actual provider, memory, storage-path and worker-value receipts must precede the enabled-gate install. Native/shared focus and physical phone verification remain separate.

Evidence: [verification](server-94bb4a99/verification.json), [capacity counterexamples](server-94bb4a99/capacity-checks.json). Server should retain the accepted Reader SQL unchanged, correct R2a/R2b together and publish one exact successor.
