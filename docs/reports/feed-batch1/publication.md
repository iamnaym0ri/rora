# Feed Batch 1 — immutable proposed client

Date: 2026-10-13. Branch: `android/feed-repair-batch1`. Worktree: `C:/rw/feed1`.

| Identity | Value |
| --- | --- |
| Complete proposed client C | `6587ccc7b5c9f57a5b42ebe08a163e9ec0d0604b` |
| Frontend tree at C | `154c2490ecade00e34ff7220efd1adc76f607ffe` |
| Full repository tree at C | `af8cde586eb2d59594809433763c0275bd281345` |
| Implementation base R7 | `6da463d5717148160dd05c243ae3f38c6b3d2b39` |
| Consumed backend proposal B | `97a42fada8ce9c43ff4fcd91a02ace3e05ed5b75` |
| Consumed iMac findings | `ea891d556a7693d6443dc720df4801f8d21b7267` |

The commit adding this receipt changes documentation only; its frontend tree must equal the C tree above. Review C as the complete proposed client, not as a combined R or installed successor. Independent matching review, server assembly and operator-recorded native API dependency rollout remain pending.

56/56 focused tests pass; full frontend `npm run build` including required prebuild and private-data-plane postbuild passes (69 text assets, zero forbidden findings). Existing R7 Feed lint findings remain explicit. Browser evidence is isolated, with native/platform coverage limitations in the ledger/report. The only source edit after the final build was removal of one trailing blank line from RoraConfirmation.jsx; no executable content changed.

Documents at C: `brief.md`, `client-proposal.md`, `ledger.md`, `coordinator-handoff.md`, `evidence/` in this directory. Installation remains Android pr-18/account30/R7 and iPhone account28/R7 by accepted receipts; neither device was polled or replaced for this work.

Coordinator: relay C and the current handoff to iMac for exact-source review and server for assembly planning. Do not install or deploy this branch directly. Preserve the separately deployed website Aesthetic tree.
