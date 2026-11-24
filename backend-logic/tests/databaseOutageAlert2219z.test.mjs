/**
 * 2.2.19z uptime monitor, the VPS-down case: the API emails the operator when it cannot reach the database for 2
 * minutes, and once more when it can again. The REAL module with an injected probe, sender and clock; nothing is sent.
 *
 *   npx vitest run tests/databaseOutageAlert2219z.test.mjs
 */
import { describe, expect, test, vi } from "vitest";

vi.mock("../shared/db.js", () => ({ supabase: { from: vi.fn() } }));
const { createDatabaseOutageAlert, OUTAGE_MS, PROBE_INTERVAL_MS, RESEND_GAP_MS } = await import("../roraArch/services/databaseOutageAlert.js");

function harness({ env = { RORA_MEDIA_ALERT_EMAIL: "ops@example.invalid" }, accept = true } = {}) {
  let t = Date.parse("2026-11-23T21:00:00Z");
  let up = true;
  const sent = [];
  const log = { error: vi.fn(), warn: vi.fn() };
  const alert = createDatabaseOutageAlert({
    env, now: () => t, log,
    probe: async () => { if (up === "throw") throw new Error("ECONNREFUSED"); return up; },
    send: async (m) => { sent.push(m); return { sent: typeof accept === "function" ? accept(m) : accept }; },
  });
  return {
    alert, sent, log,
    set: (value) => { up = value; },
    tickFor: async (ms) => { for (let waited = 0; waited < ms; waited += PROBE_INTERVAL_MS) { await alert.tick(); t += PROBE_INTERVAL_MS; } },
  };
}

describe("database outage alert", () => {
  test("a short outage (under 2 minutes) sends nothing", async () => {
    const h = harness();
    h.set(false);
    await h.tickFor(OUTAGE_MS - PROBE_INTERVAL_MS);
    h.set(true);
    await h.tickFor(PROBE_INTERVAL_MS * 3);
    expect(h.sent).toEqual([]);
  });

  test("2 minutes without the database sends one DOWN email; recovery sends one UP email; no repeats", async () => {
    const h = harness();
    h.set("throw");
    await h.tickFor(OUTAGE_MS + PROBE_INTERVAL_MS);
    expect(h.sent).toHaveLength(1);
    expect(h.sent[0]).toMatchObject({ to: "ops@example.invalid", purpose: "uptime_alert", subject: "Rora is DOWN: Database (seen from the API)" });
    expect(h.sent[0].text).toContain("since 2026-11-23T21:00:00Z");
    expect(h.sent[0].text).toContain("If the API and the data server are both down at once, no alert is sent.");
    await h.tickFor(10 * 60_000);
    expect(h.sent).toHaveLength(1);
    h.set(true);
    await h.tickFor(PROBE_INTERVAL_MS * 5);
    expect(h.sent).toHaveLength(2);
    expect(h.sent[1].subject).toBe("Rora is back UP: Database (seen from the API) (down about 12 min)");
    expect(h.alert.state()).toEqual({ failingSince: null, failures: 0, downSentAt: null, upOwed: false });
  });

  test("the maintenance address wins over the media address, the same route the checker uses", async () => {
    const h = harness({ env: { RORA_MAINTENANCE_ALERT_EMAIL: "maint@example.invalid", RORA_MEDIA_ALERT_EMAIL: "media@example.invalid" } });
    h.set(false);
    await h.tickFor(OUTAGE_MS + PROBE_INTERVAL_MS);
    expect(h.sent[0].to).toBe("maint@example.invalid");
  });

  test("no route: logged, nothing sent, never thrown", async () => {
    const h = harness({ env: {} });
    h.set(false);
    await h.tickFor(OUTAGE_MS + PROBE_INTERVAL_MS);
    expect(h.sent).toEqual([]);
    expect(h.log.error).toHaveBeenCalledWith({ context: "uptime.database" }, "Uptime alert route not configured");
  });

  test("a refused send is retried once a minute until accepted; a DOWN never sent means no UP", async () => {
    let accept = false;
    const h = harness({ accept: () => accept });
    h.set(false);
    await h.tickFor(OUTAGE_MS + RESEND_GAP_MS + PROBE_INTERVAL_MS);
    expect(h.sent.length).toBe(2); // the first attempt and one retry a minute later
    accept = true;
    await h.tickFor(RESEND_GAP_MS);
    expect(h.sent.length).toBe(3);
    expect(h.alert.state().downSentAt).not.toBeNull();

    const quiet = harness({ accept: false });
    quiet.set(false);
    await quiet.tickFor(OUTAGE_MS + PROBE_INTERVAL_MS);
    quiet.set(true);
    await quiet.tickFor(PROBE_INTERVAL_MS * 4);
    expect(quiet.sent.every((m) => m.subject.startsWith("Rora is DOWN"))).toBe(true);
  });

  test("the message carries no URL, account or provider text", async () => {
    const h = harness();
    h.set(false);
    await h.tickFor(OUTAGE_MS + PROBE_INTERVAL_MS);
    expect(h.sent[0].text).not.toMatch(/https?:\/\/|ECONNREFUSED|@/);
  });
});
