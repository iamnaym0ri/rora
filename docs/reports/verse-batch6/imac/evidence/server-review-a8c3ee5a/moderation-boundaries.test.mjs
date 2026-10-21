// Copy unchanged to REVIEW_CHECKOUT/review-probes/ for the command in README.
// Independent real-service probes. All storage and audit are process-local.
import { beforeEach, expect, test, vi } from "vitest";
vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/b6-review-report.env";
  process.env.SUPABASE_URL = "https://b6-review.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "b6-review-not-real";
});
import { createMemoryTables } from "../backend-logic/tests/helpers/memoryTables.mjs";
import { createReport } from "../backend-logic/verseArch/services/verseModerationService.js";
let memory;
beforeEach(() => { memory = createMemoryTables({ verse_moderation_reports: [], verse_moderation_actions: [] }); });
const submit = (db = memory.client) => createReport({ verseId: 900, reporterUserId: 7,
  body: { target_type: "verse", reason: "spam", details: "Isolated fixture." },
  db, auditRecorder: async () => ({ recorded: true }) });

test("R2: failed dedup read after a committed first report inserts a duplicate", async () => {
  const first = await submit();
  expect(first.ok).toBe(true);
  let failed = false;
  const db = { from(table) {
    const q = memory.client.from(table);
    if (table === "verse_moderation_reports" && !failed) {
      const limit = q.limit;
      q.limit = (n) => {
        failed = true;
        limit(n);
        q.then = (resolve) => Promise.resolve({ data: null, error: { code: "57014", message: "isolated read timeout" } }).then(resolve);
        return q;
      };
    }
    return q;
  }};
  const retry = await submit(db);
  expect(failed).toBe(true);
  expect(retry.ok).toBe(true);
  expect(retry.duplicate).toBeUndefined();
  expect(memory.tables.verse_moderation_reports).toHaveLength(2);
  process.stdout.write("PROBE report lookup failure: existing report + failed prior read -> second report/action, ok true\n");
});

test("R2: two overlapping same-member/target requests both pass the lookup", async () => {
  let lookedUp = 0, release;
  const bothLookedUp = new Promise((resolve) => { release = resolve; });
  const db = { from(table) {
    const q = memory.client.from(table);
    if (table === "verse_moderation_reports") {
      const limit = q.limit;
      q.limit = (n) => {
        limit(n);
        const run = q.then.bind(q);
        q.then = (resolve, reject) => run(async (result) => {
          lookedUp++;
          if (lookedUp === 2) release();
          await bothLookedUp;
          return resolve(result);
        }, reject);
        return q;
      };
    }
    return q;
  }};
  const [a, b] = await Promise.all([submit(db), submit(db)]);
  expect(a.ok && b.ok).toBe(true);
  expect(a.report.id).not.toBe(b.report.id);
  expect(memory.tables.verse_moderation_reports).toHaveLength(2);
  process.stdout.write("PROBE report overlap: same member/target, both lookup empty -> two reports/actions\n");
});
