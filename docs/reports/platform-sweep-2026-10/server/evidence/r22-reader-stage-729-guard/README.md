# Evidence: the rest of PS-FUNC-API-729 (iMac #1723 on e9bbc8a4, #1725 on 3a0ffaad), exec server-mvykkckt-tzeka

- `readerWorkFileStages-pgproof.txt`: disposable postgres:17, migration 27 (with the release guard) and its rollback, **32 steps**. The 4 new 729 steps use the REAL `decide_reviewed_post_v1` and `post_review_version_v1` (= the live bodies), with the iMac's narrow fixture for the RPC's branches, called as `service_role`:
  - reviewed Clear refused while a claimed file is `checking` or `awaiting_review`: RMS01 `reader_work_file_release_required`, no state change, no audit row, file still undecided;
  - a person's Clear is allowed once the file cleared (the gate's own human hold), and a refused file still removes the work;
  - direct state writes (visible/clean, visible/flagged, visible/actioned) are refused; visible + pending_review (still hidden) passes; restoring a removed work whose file was refused is refused; an ordinary post without claims is unaffected;
  - a release verdict racing a reviewed Clear serialises on the state row: readable only after the file cleared.
- `negative-controls.md`: what fails without the guard.
- `catalog-read.md`: the read-only catalog reads behind it.
Report: `../../release-2-2-2-source.md` section 11.
