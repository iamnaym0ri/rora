# Negative controls (exec server-mvykkckt-tzeka)

- **The 32-step proof on `3a0ffaad`'s migration 27 and rollback: 6 steps fail.** They are:
  - the catalog pin (no guard);
  - the reviewed Clear refusal: the work becomes visible while its file is checking, which reproduces the iMac's #1723 finding;
  - the person's Clear (it is not refused before the file cleared);
  - the other release paths (direct writes and restore pass);
  - the two 730 checks that the guard survives the rollback and re-apply.

  The race step passes on both: it is a control.
- **Mutations of the guard** (copy, restored after each):
  - (a) letting a removed work be restored: the "every other release path" step fails;
  - (b) counting a file as cleared only by its row, ignoring a released admission in the same transaction: 5 steps fail. The verdict transaction's own release would be refused and the work stuck held.
- Whole backend vitest 3902/3902 with the guard in place (CI env).
