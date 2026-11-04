# Release 2.2.5 — final server source, deliberate W26 freeze refresh

PLATFORM-SWEEP r3, server-fix-continue `server-mw1vhklb-jx5z1`.
Source is this report's containing commit on `server/platform-sweep-22-r`.
Turn base / last handoff #1990: `3a7c48a32becd582075b318a9c0e8fe6da856231`.
Independent review base #1987: `83dcb9dc99fa000e42ba30e56edc3aaf6a3bf306`.
Pinned client: `a0dd0cc8ff4a0adfb28c74e9a9ea418a0715f587` (Android #1988).

## Deliberate regeneration

The coordinator explicitly approved these two W26 hashes after verifying the
prior eight-binding fold. The existing `commandPanelFreeze/regenerate.mjs`
`buildAll()` path derives the values from the exact Android client Git blobs.
The server-owned wrapper selects only the two approved fields from its output,
checks their old/new values and exact serialized diff, then writes the two files.
It does not rewrite any other generated metadata or baseline. This is a deliberate
refresh for the intended client room-capability checks, not a relaxed assertion.

| Frozen file | Exact target | Old → regenerated |
| --- | --- | --- |
| `command-inventory.json` | channel_hub / owner:create-room / handlerBodyHash | `3f10b2590b1914b6` → `7d353fa49e5130b6` |
| `intent-surface.json` | OPEN_CHATROOM_CREATE_SHEET\|OPEN_ROOM_CREATE_SHEET / bodyHash | `3f10b2590b1914b6` → `7d353fa49e5130b6` |

Both files are under `backend-logic/tests/commandPanelFreeze/frozen/`.
`evidence/release-2-2-5-final-source/regenerate-peer.mjs --apply` reproduces the
scoped derivation from the turn base; it refuses unexpected old values before
writing. `regeneration.json` pins generator and before/after file SHA256s.

No binding changed this turn. The cumulative product/test delta since83dcb9dc is
exactly eight previously approved binding values in `shared/legal/release.json`
and these two baseline values. All other baseline fields, guards, workflows,
runtime/client/native code, migrations and dependencies remain unchanged.
The two GET inventory additions and explicit capability fixtures carry intact.

## Evidence and disposition

Fresh source/fixture proof through the unchanged actual guard with pinned client:
**9,813/9,813 freeze assertions**, **18/18 operations**, **120 Share boundary cases**,
**69 room boundary cases**. The virtual loader read1,117 exact peer blobs and
wrote no client file. This is not an ordinary build, phone or live proof.

All14 input artifact hashes match fetched3a7c48a3. Its exact prior freeze log
is the carried negative control:9,811/9,813, precisely the two approved fields.
The previous legal proof is unchanged by hash:357/357 bindings pass with the
pinned client; exact old manifest fails8; current server-only files fail8 until
incorporation. Legal activation retains the same4 issues and remains disabled.
Three Vercel deploy guards remain false. Scoped secret and diff checks recorded.

The latest FINAL FOLD/coordinator note explicitly authorizes this final
**server-source with `[skip ci]` and no hosted-CI requirement on this head**.
The iMac reviews83dcb9dc..head by exact hash:8 binding values plus2 freeze values.
Accepted backend/runtime/migration/CI facets carry from #1987 by unchanged bytes.
No new hosted pass is claimed, and no workflow or release gate is changed.
Both Android's combined client-source and the release-source must run full hosted
CI and pass EVERY required job, with no exception.

## Next and carried limits

The final fix-phase fold is ready for iMac delta review, then Android's ONE
reviewed merge, intact ordinary build and combined client-source CI. The former
pending W26 hash refresh is complete; do not regenerate it again. The previous
`release-2-2-5-final-bindings.md` future-step wording is historical.

PS-FUNC-API-084 gains mechanical baseline evidence and stays fixed-unverified.
PS-LEGAL-API-044's accepted fold carries; PS-3.11 and PS-4.02 remain in_progress.
No new defect or feature. Cumulative package, every finding, migrations31–37,
rollback hashes/order and deferred P3s remain indexed in
`release-2-2-5-server-source.md` and its immutable manifests.
Grant/catalog/D-066, www direct200JSON, C-PRIV/provider/portal live checks,
ONE final phone parity, legal/store/seal remain separate. W18 client drafts remain
last after fix parity; calls' server groundwork is already carried, E2EE OFF.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta:0. Skills used:none applicable.
No production/env/user-email/phone/social/build/install/deploy action. Protected
media, drafts and closed recovery evidence preserved; activationAllowed=false.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-final-source.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-final-source/
