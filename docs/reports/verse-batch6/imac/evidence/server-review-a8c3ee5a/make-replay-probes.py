"""Build isolated reviewer probes from the exact server's real-handler fixture.

Usage: python3 make-replay-probes.py /absolute/path/to/a8c3ee5a-checkout
Writes only review-probes/, never tracked product/test files. Run from checkout:
backend-logic/node_modules/.bin/vitest run --root . review-probes/reader-boundaries.test.mjs
node_modules must resolve the backend's locked dependencies. No real services.
"""
from pathlib import Path
import sys

root = Path(sys.argv[1]).resolve()
source = (root / 'backend-logic/tests/verseB6ReaderCreateReplay.test.mjs').read_text()
source = source.replace('"../', '"../backend-logic/').replace('"./helpers/', '"../backend-logic/tests/helpers/')
source += r'''

// Independent review additions. Each assertion records the observed defect,
// not the desired fixed behavior. Original eight positive/negative cases stay.
describe("iMac review: interrupted create boundaries", () => {
  test("a retry after client timeout overlaps the still-running first server write", async () => {
    const model = await import("../backend-logic/verseArch/verseModel.js");
    const insert = model.createVersePost.getMockImplementation();
    let reached, release;
    const reachedInsert = new Promise((resolve) => { reached = resolve; });
    const allowInsert = new Promise((resolve) => { release = resolve; });
    model.createVersePost.mockImplementationOnce(async (args) => {
      reached();
      await allowInsert;
      return insert(args);
    });
    const meta = { ...work(), idempotencyKey: KEY };
    const first = create(meta);
    await reachedInsert; // first server request has passed lookup, not committed
    let retry;
    try {
      // The client's original HTTP request has timed out/connection was lost.
      // Its local finally has cleared single-flight. Server execution continues.
      retry = await create(meta);
    } finally { release(); }
    const original = await first;
    expect([original.statusCode, retry.statusCode]).toEqual([200, 200]);
    expect(original.body.postId).not.toBe(retry.body.postId);
    expect(rows()).toHaveLength(2);
    expect(rows().every((row) => row.metadata.readerIntake.key === KEY)).toBe(true);
    process.stdout.write("PROBE overlap: same key/request, two committed rows, different postIds, both HTTP 200\n");
  });

  test("committed create becomes a false invalid-request outcome if its reference disappears before retry", async () => {
    const resources = await import("../backend-logic/verseArch/resources/verseResourceModel.js");
    const id = "00000000-0000-4000-8000-000000000456";
    const list = vi.spyOn(resources, "listResourcesForVerse")
      .mockResolvedValueOnce([{ id, status: "active", moderation_status: "clean" }])
      .mockResolvedValueOnce([]);
    try {
      const meta = { ...work({ resourceIds: [id] }), idempotencyKey: KEY };
      const first = await create(meta);
      expect(first.statusCode).toBe(200);
      expect(rows()).toHaveLength(1);
      const retry = await create(meta);
      expect(retry.statusCode).toBe(400);
      expect(retry.body.code).toBe("READER_RESOURCE_INVALID");
      expect(retry.body.replayed).toBeUndefined();
      expect(rows()).toHaveLength(1);
      process.stdout.write("PROBE reference: one committed work; identical retry -> 400 READER_RESOURCE_INVALID, no committed/replay result\n");
    } finally { list.mockRestore(); }
  });

  test("a held work approved before retry is incorrectly reported as still in review", async () => {
    const repo = await import("../backend-logic/moderationArch/moderation/repository.js");
    const meta = { ...work({ excerpt: "b6-held-fixture" }), idempotencyKey: KEY };
    const first = await create(meta);
    expect(first.body.review?.status).toBe("in_review");
    repo.getSubjectState.mockResolvedValueOnce({ decision_state: "approved", visibility_state: "visible" });
    const retry = await create(meta);
    expect(retry.body).toMatchObject({ replayed: true, review: { status: "in_review" } });
    process.stdout.write("PROBE approval: canonical decision approved/visible; retry resurrects stale stored hold as in_review\n");
  });

  test("a moderation-state read failure is swallowed and returns publication success", async () => {
    const repo = await import("../backend-logic/moderationArch/moderation/repository.js");
    const meta = { ...work(), idempotencyKey: KEY };
    expect((await create(meta)).statusCode).toBe(200);
    repo.getSubjectState.mockRejectedValueOnce(new Error("isolated moderation read failure"));
    const retry = await create(meta);
    expect(retry.statusCode).toBe(200);
    expect(retry.body).toMatchObject({ ok: true, replayed: true });
    expect(retry.body.review).toBeUndefined();
    process.stdout.write("PROBE review unavailable: canonical read throws; retry -> 200 ok/replayed with no review indication\n");
  });
});
'''
dest = root / 'review-probes/reader-boundaries.test.mjs'
dest.parent.mkdir(exist_ok=True)
dest.write_text(source)
print(dest)
