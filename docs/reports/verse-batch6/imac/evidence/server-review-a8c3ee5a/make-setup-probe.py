"""Use the exact server's isolated setup fixture to check an existing archive.
Usage: python3 make-setup-probe.py REVIEW_CHECKOUT
Run with backend-logic/node_modules/.bin/vitest run --root . review-probes/setup-boundary.test.mjs
"""
from pathlib import Path
import sys
root = Path(sys.argv[1]).resolve()
source = (root / 'backend-logic/tests/verseB6ReaderSetupWiring.test.mjs').read_text()
source = source.split('describe("L1/L11/SC-1:')[0]
source = source.replace('"../', '"../backend-logic/').replace('"./helpers/', '"../backend-logic/tests/helpers/')
source += r'''
test("the bounded scan reports no published work/topic when the active work is older than 200 archives", async () => {
  for (let i = 1; i <= 200; i++) mocks.memory.tables.rora_posts.push(
    workRow(i, { archivedAt: "2026-10-20T00:00:00Z" }, { updated_at: "2026-10-20T00:00:00Z" }));
  mocks.memory.tables.rora_posts.push(workRow(201, { topicKey: "papers" }, { updated_at: "2026-01-01T00:00:00Z" }));
  const rows = await reader.readerSetupProgress({ verseId: 41, userId: 7 });
  const done = Object.fromEntries(rows.map((row) => [row.key, row.done]));
  expect(mocks.memory.tables.rora_posts.filter((r) => !r.metadata.reader.archivedAt)).toHaveLength(1);
  expect(done["publish-first-work"]).toBe(false);
  expect(done["choose-topics"]).toBe(false);
  process.stdout.write("PROBE setup scan: one active topic-bearing work behind 200 archived rows -> publish-first-work=false, choose-topics=false\n");
});
'''
dest = root / 'review-probes/setup-boundary.test.mjs'
dest.write_text(source)
print(dest)
