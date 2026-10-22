# Stage 1 iOS source — documentation refresh

22 October 2026. Task `imac-continue`, execution `imac-mvj7baji-j3guk`, input #731 / **3da3387ddd0ff125a84a0d71694c4775fb65f08c**. This commit is a new **ios-source**, as explicitly requested by corrected directive #98. It changes documentation only and gives the completion workflow a new source identity. **The Stage 1 native implementation is complete; client acceptance remains a separate gate.** The later `imac-continue-after-source` declaration follows the passing corrected-candidate delta review, as directed.

## Exact equality [C]

The native tree in this publication is byte-identical to prior ios-source **b4accbf8997b8f9850310201c7a3b944db4733e0** (#604), including implementation **1a00eb448dc2ff5ff0695c1a3799c8689ed527c8**. No native change is needed or introduced by this refresh.

| Tree | Prior b4accbf8 and this publication |
|---|---|
| `rora-frontend/ios` | `3c19c1672ae73f92c270ef583e5d9100c39490c8` |
| `rora-frontend/src` | `1c7c4a59bbdc06d5a056ac23085006593d98d6ad` |
| `backend-logic` | `f294d25656cb1e5129b14b049d3d63490eb20bb8` |
| `shared` | `289c7cfd74ab803271f565bd5b43bfbd53395485` |

Fetched origin; confirmed starting local/remote iOS HEAD 3da3387d and the input report SHA256 `69692bc38454f521b5a418f442b0f971fc2169e5a17765338ca30c32c884a646`. Five unrelated untracked paths are preserved. Native review and earlier proof carry by exact tree equality. Server should review only this documentation refresh; no historical test or phone matrix needs repeating. Assembly must combine the independently approved client and server sources with this native contribution; this iOS branch's inherited shared-client/backend trees are not the new release candidate.

## Separate outstanding gates

Client review #728 of **1a41e69613a1d44c3db769445d5ff09d554f3991** remains **changes-required** for **I6-F-AESTHETIC-01** (B6-1.06/.24/.25). Android owns the Aesthetic keyboard-state consumer correction. NR-1/C6-NATIVE-01 clears only after the focused corrected-candidate review proves dismissal and subsequent navigation. Preserve the native hold and Main. All previously confirmed corrections and unchanged layouts carry; the retired legacy geometry flag stays retired.

B6-1.25 advances only the source/completion workflow. This publication is neither client-review pass, formal ios-complete, combined release, release installation nor owner acceptance. B6-1.26 remains open. No owner action is needed for this checkpoint.

No build, install, phone interaction or repeated product tests occurred. Evidence is **C only** this turn; no new **P2/I/D/O** claim. Earlier physical and isolated results retain their exact source and scope in [the candidate review](client-review-1a41e696.md), [native report](native-origin-report.md) and [frame contract](native-frame-contract.md).

**MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn; existing boards and D-check evidence carry unchanged. NEW SYSTEM: none.**

Fresh-session entry: [iMac index section](../index.md) and [context file](../../../batch6/agent-context/imac.md). Next assigned work is the cumulative server review of 0381fde8; the corrected client gets its own focused review. Then the new ios-source receives its formal completion declaration.
