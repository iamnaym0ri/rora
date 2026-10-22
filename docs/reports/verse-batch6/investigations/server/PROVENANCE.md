# Server investigation import: provenance (B6-1.01)

Imported 2026-10-20 by the server agent (rora-Server, Ubuntu WSL2) on `server/verse-b6`, branched from the B6 base `dec33f2181d378b97cae4d62e7281a672d27692d`.

These are **historical reports**, imported read-only and byte for byte. They describe the old B5 base, not the B6 base. Their line citations resolve at `ce477fc6`, not at `dec33f21`. The current answers are in `docs/reports/verse-batch6/contracts.md` (C6 ids), which re-traces every L-series finding on the B6 base.

No product code, no old tree and no branch was imported or merged. The investigation checkout stays untouched (read-only input).

| File | Source path on rora-Server | sha256 (identical at source and here) | What it is |
|---|---|---|---|
| `reader-contract-integration-investigation-2026-10-18.md` | `/home/iamnaym0ri/projects/rora-verse-reader-investigation/docs/reports/reader-contract-integration-investigation-2026-10-18.md` (untracked in that checkout; never committed or pushed) | `f5f3b02d5cb1e104dec6ad344de0591318b5a53cc1ea086f3d7bc437255dd459` | The server's Reader contract and integration investigation (coordinator report, "RS" in the deep report). Codex continuation of Claude's handoff. L1–L13, P1–P6, contract map, B5 overlap map, 125 focused checks |
| `HANDOFF-reader-investigation-2026-10-18.md` | `/home/iamnaym0ri/projects/rora-verse-design-kit-2026-10-18/HANDOFF-reader-investigation-2026-10-18.md` (beside the extracted design kit) | `7252e02088b4baa09d6128eb391de8c083d991149acb0dba1bd006880954ee32` | Claude's mid-investigation handoff to Codex (about 60% done), which the report above completes |

## Source identities of the investigation

| Field | Value |
|---|---|
| Investigation checkout | `/home/iamnaym0ri/projects/rora-verse-reader-investigation`, local branch `verse/reader-investigation`, sparse checkout, never pushed |
| Base examined | `ce477fc694f2805db541b2a8eec67dae869cd584` (old B5 base; Reader executable code equal to R3 `410590b876cda4a004462c2a02d66b242d098b1c`) |
| B5 comparison commits named inside | ANDROID `9bede78cb3121aa77d67715f95008fdb9e0b1bc2`, SERVER `c27eca4c85f49fb0c5870e91fffe3cc37e6f6ac0`, iOS `ec19d603937fae926b34d98ffd03e721540610bd` |
| Investigation dates | handoff 2026-10-18 (Claude); report 2026-10-18 (Codex continuation) |
| Import date | 2026-10-20 |
| Design kit | `/home/iamnaym0ri/projects/rora-verse-design-kit-2026-10-18/` (`received.zip` 1,519,896 bytes, sha256 `8fd6406b…`; 123/123 `SHA256SUMS.txt` entries reported matching in the handoff, not re-verified for this import). The kit itself is not imported: android and the iMac hold their own extractions (`baseline.md`) |

## Read with this

- Precedence (`requirements-stage1.md`): the owner's words, then the current source and contracts, then the latest receipts, then the deep report, then these investigations. Where `contracts.md` disagrees with this report, `contracts.md` (current source) wins; each L-item records "confirmed", "changed" or "not reproduced" on the B6 base.
- The anonymous 403 probes in §7 of the report were an edge refusal at that time; production was re-read for B6 (see the server index section).
