# Negative controls (exec server-mvyj31y0-2im91)

- **The new proof on `79172fd4`'s migration 27 and rollback: 14 of 28 steps fail.** Every 729 behaviour step and every 730 step fails. The two 729 steps that pass there are unchanged-behaviour controls: "all clear at Publish: no hold" and "unrelated verdicts change nothing". The 13 carried consumption steps pass on both.
- SQL mutations on the new migration (copy, restored after each run):
  - (a) the verdict trigger without its stage-row `FOR UPDATE`: both race orders fail;
  - (b) without the `editHeldAt` condition: the "any other hold is never released by the files" step fails;
  - (c) the post trigger renamed so it fires before `rora_posts_publication_hold`: the trigger-order pin, "a verdict that landed before the write" and the verdict-first race all fail.
- **Handler tests on `79172fd4`'s sources: the 4 changed or new 729 tests fail; 79 carried tests pass.** The read-path tests pass on both: they read the database's states through the unchanged read filter.
- The iMac's own probe: EXACT now records `hold: true` (was `null`); ADAPTED (+1 line, the trigger's state) gives `recipientRows: 0` (`reviewer-probe-run.txt`).
