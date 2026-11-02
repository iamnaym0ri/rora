# Negative controls (exec server-mvyh2y03-3pxog)

- Handler tests (publicationGateEdits, R222 describe) on `5872dd53`'s sources (git archive; the new test file copied in): 6/8 fail; the 2 that pass are unchanged-behaviour controls. 68 carried tests pass on both.
- Service mutations (copy of this tree; each restored after): removing the generic-route gate for `reader.work_file` (1 test fails), the managed authority (2), the claim ownership check (1), the edit pending refusal (1), the shared-bytes guard on a lost same-key race (1).
- SQL mutations on migration 27 (copy): removing the account check fails the "refused, nothing written" step; removing the unclaimed-reference check fails the "never an ordinary reference" step.
- Proof negative control: before 27, two works claiming one stage both commit and the row stays a stage.
