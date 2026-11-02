# Evidence: R222-READER-RESOURCE-STAGE (release 2.2.2 part 3)

- `readerWorkFileStages-pgproof.txt`: the disposable postgres:17 proof of migration 27 and its rollback (this head).
- `catalog-read.md`: the read-only live catalog reads made before writing 27 (names and digests only).
- `negative-controls.md`: the controls that fail without the change.
Report: `../../release-2-2-2-source.md` section 8. Contract: `../../contracts/reader-work-file-stage-contract.json`.
