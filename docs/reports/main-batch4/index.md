# Rora Main Refinement Batch 4 — context index

## iMac checkpoint

- Role branch/worktree: `ios/main-batch4`, `/Users/josh/Projects/rora-main-b4`.
- Latest independent server review: exact partial source [`b9921b889539d0bb18a279ab2a0ddeaa7bdf32a9`](https://github.com/iamnaym0ri/rora/commit/b9921b889539d0bb18a279ab2a0ddeaa7bdf32a9), **scoped PASS**; [review report](ios/reviews/server-b9921b88.md), [verification](ios/reviews/server-b9921b88/verification.json). Documentation/evidence only; no complete-backend or delivery clearance. Source checks 16+20+2, policy replay 28/28, artifact hashes 4/4, legal 306/306. Unit 1's owner-observation dependency below remains unchanged.
- Latest investigation source: [`3ae57b785fac2f1ff6472af0e45206485b71917b`](https://github.com/iamnaym0ri/rora/commit/3ae57b785fac2f1ff6472af0e45206485b71917b). This checkpoint commit adds only the index; the relay handoff pins the full publication tip.
- Active unit: section 1, iPhone comments keyboard/root-scroll/isolation. **Blocked on physical observation**, not complete and not an `ios-complete` declaration.
- [Detailed findings, ledger contribution, and single grouped owner observation request](ios/unit-1-comments-investigation.md).
- [Fresh read-only baseline audit](ios/unit-1/baseline-audit.json), [audit command](ios/unit-1/baseline-audit.py), [prepared viewport snapshot](ios/unit-1/viewport-snapshot.js), [native source hashes](ios/unit-1/native-source.json).
- Verified base: R12 `8de78a8b100e91055ed02401c9864bdb53af21c2`; operative controls `a85ec0ef`; iPhone receipt `3a1c2cb6`. Current full app registration matches that receipt. Fresh installed-byte rehash and account/draft/pending-work boundary were not performed.
- Source findings: Main is absent from the permanent html/body/root containment rule; comments have an existing temporary lock and inert implementation; viewport-height/bottom-inset geometry and isolation coverage need physical measurement. Capacitor 8.5.2 already disables bounce and Rora uses `contentInset: never`.
- Device: iPhone 11, iOS 27.0 (24A437), USB connected/paired. Inspector returned no Rora page. No app launch/navigation, native/shared/backend change, build/install/deploy, or data mutation occurred. No diagnostic collector remains running.
- Next input: one owner `iphone-observation` request, containing the grouped baseline observations and leaving a comments failure visible for the prepared read-only snapshot. Then publish consumable `ios-source` with evidence limits. Android owns shared fixes and the live ledger; iMac has not edited either.
- Later work remains: section 12, iPhone sides of 3/5/6/7/8/9, native adaptation decision, exact source reviews, `ios-complete`, and exact combined-R delivery under relay gates. Owner acceptance remains pending.
- Context mismatch handled read-only: local context HEAD `6df21626`; template/baseline/workflow/ledger match required `3ec3a784` byte-for-byte. Other checkouts and interactive sessions untouched.
