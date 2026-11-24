// F1 (owner, 24 Nov 2026): the private legal-case deadline watch runs with no
// database configured. The email sender must not load shared/db.js (which
// refuses to start without SUPABASE_URL) unless a database is configured, and
// the database-backed sender mode must still win whenever one is.
import { test, expect, vi } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const backend = fileURLToPath(new URL("../", import.meta.url));
const resolveEmailSenderMode = vi.fn();
vi.mock("../roraArch/contracts/systemSettings.js", () => ({ resolveEmailSenderMode }));

const probeLine = run => run.stdout.split("\n").find(line => /^(SENT|ERR )/.test(line));
// A child process whose environment has no database at all.
function runWithoutDatabase(args, extraEnv, cwd) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    !/^(SUPABASE_|DATABASE_URL|EMAIL_SENDER_MODE|RESEND_API_KEY|RORA_LEGAL_)/.test(key)));
  return spawnSync(process.execPath, args, { cwd, env: { ...env, ...extraEnv }, encoding: "utf8", timeout: 20000 });
}

test("with no database, the sender imports and uses EMAIL_SENDER_MODE, else log", () => {
  const cwd = mkdtempSync(path.join(tmpdir(), "rora-f1-"));
  try {
    const sender = path.join(backend, "roraArch/services/emailSender.js");
    const probe = `import(${JSON.stringify(sender)}).then(m => m.sendTransactionalEmail({to:"ops@example.invalid",subject:"s",text:"t",purpose:"f1"})).then(() => console.log("SENT"), e => console.log("ERR " + e.code + " " + e.message))`;
    const resend = runWithoutDatabase(["-e", probe], { EMAIL_SENDER_MODE: "resend" }, cwd);
    expect(resend.stderr).not.toContain("SUPABASE_URL");
    expect(probeLine(resend)).toBe("ERR email_sender_not_configured Email sender not configured — missing RESEND_API_KEY");
    const unset = runWithoutDatabase(["-e", probe], {}, cwd);
    expect(probeLine(unset)).toBe("ERR email_sender_not_configured Email delivery is not enabled");
  } finally { rmSync(cwd, { recursive: true, force: true }); }
});

test("with no database, the legal-case watch runs to the alert sender and writes its status", () => {
  const cases = mkdtempSync(path.join(tmpdir(), "rora-f1-cases-"));
  try {
    const deadline = new Date(Date.now() + 6 * 3600000).toISOString();
    writeFileSync(path.join(cases, "cases.jsonl"), JSON.stringify({ reference: "RORA-00000000-0000-4000-8000-000000000001",
      category: "intimate_image", status: "review", deadline, events: [] }) + "\n", { mode: 0o600 });
    const run = runWithoutDatabase([path.join(backend, "scripts/watchLegalCases.mjs")], {
      RORA_LEGAL_CASE_DIRECTORY: cases, RORA_LEGAL_ALERT_SEND: "true", RORA_LEGAL_ALERT_TO: "ops@example.invalid",
    }, backend);
    expect(run.stderr).not.toContain("SUPABASE_URL");
    // Log mode refuses delivery, so the alert stays pending and the run exits 1 (retry), as designed.
    expect(run.status).toBe(1);
    expect(run.stdout).toContain("Transactional email prepared in log mode");
    const status = JSON.parse(readFileSync(path.join(cases, "watch-status.json"), "utf8"));
    expect(status).toMatchObject({ active: 1, emitted: 0, failed: 1, removedIndexes: 0 });
    const state = JSON.parse(readFileSync(path.join(cases, "alert-state.json"), "utf8"));
    expect(Object.keys(state)).toEqual(["RORA-00000000-0000-4000-8000-000000000001:deadline_approaching"]);
  } finally { rmSync(cases, { recursive: true, force: true }); }
});

test("with a database configured, the system setting still decides the mode", async () => {
  const saved = { url: process.env.SUPABASE_URL, mode: process.env.EMAIL_SENDER_MODE };
  process.env.SUPABASE_URL = "http://127.0.0.1:9";
  process.env.EMAIL_SENDER_MODE = "resend";
  resolveEmailSenderMode.mockResolvedValue("log");
  try {
    const { sendTransactionalEmail } = await import("../roraArch/services/emailSender.js");
    await expect(sendTransactionalEmail({ to: "ops@example.invalid", subject: "s", text: "t" }))
      .rejects.toMatchObject({ code: "email_sender_not_configured", message: "Email delivery is not enabled" });
    expect(resolveEmailSenderMode).toHaveBeenCalledTimes(1);
  } finally {
    for (const [key, value] of [["SUPABASE_URL", saved.url], ["EMAIL_SENDER_MODE", saved.mode]]) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});
