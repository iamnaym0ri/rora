# Unit C first progress — Reader homes and command tasks

Source/build identity and final receipts are appended below after the A16 run. This implementation checkpoint merges exact server c9963f5161304e60a89c52dc2b8de4c6da66cfdc (including d36df7d9 and 3ea20bb2). No backend/native implementation is authored here.

Implemented [C]: phone-only Reading Room rooms/topic shelves and Broadsheet lead/Also in this edition/catalogue; both use the proven Reader frame, runtime and overlays. Existing desktop/tablet and draft-preview renderers remain. Native font/configuration tokens stay local to each Verse. Work/list restoration is scoped by layout and Verse. Reader command task destinations use the existing registry; Add Reference now navigates inside its current panel instead of reopening a mounted panel with stale search state. Featured-work selection opens the work list. Telemetry failures no longer display transport/engineering messages.

Main UI touched: owner Q10 21 Oct only in this delta. Typed permanent media refusals show “this file can't be used” in message send outcomes, profile media and group avatars. Refused local media selections are removed; legitimate failed message rows remain and do not advertise retry. Other errors keep their existing handling. Owner Q5 21 Oct is carried unchanged.

VERSE DIRECTION: D1/D3/D4/D5/D6/D8/D10 advanced; evidence and physical limits will be reconciled below. NEW SYSTEM: none. New compositions use supported Reader operations and creation-time locked layouts. V18: navigation destinations keep words; publish/destructive confirmations and type/mode choices retain words for clarity. Exit Verse remains the owner's standing exception.

Verification so far [I]: 15/16 first browser cases passed, exposing Add Reference; its correction and Q10 component checks are running. Node upload-policy/refusal cases 22/22. Existing failed-send persistence suite 17/21: the exact same four source-regex failures reproduce against a4662cfa's MessagesSection; no new failing case. ESLint zero errors/10 inherited warnings. Legal has the four inherited readiness issues, activationAllowed=false; only verseNav binding refreshed.

Limits: client-progress, not the Unit C slice or stage completion. Unit B's colour-only iPhone proof remains with iMac; no new iPhone or owner acceptance claim. Creator/Design Studio round-trip coverage and the full Reader secondary/task matrix still need consolidation for the Unit C checkpoint. Server contracts are merged, not deployed; no real write or production action is used for proof.
