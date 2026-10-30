// PS-MON-API-034: the logger keeps a scrubbed error message and lowercase
// snake_case codes (both were dropped), and error/fatal calls reach an error
// tracker with the SAME minimised event, never raw arguments. The tracker is
// inert without RORA_ERROR_TRACKER_DSN and never throws.
import { Writable } from "node:stream";
import { describe, expect, test } from "vitest";
import { minimizeLogFields, sanitizeErrorMessage, serializeError } from "../shared/logPrivacy.js";
import { buildEvent, createErrorTracker, parseDsn } from "../shared/errorTracker.js";
import { createLogger } from "../shared/logger.js";

describe("the error message is kept, scrubbed", () => {
  test.each([
    ['duplicate key value violates unique constraint "rora_email_key"', 'duplicate key value violates unique constraint "[value omitted]"'],
    ["Key (email)=(someone@example.test) already exists", "Key ([key omitted])=([value omitted]) already exists"],
    ["user someone@example.test not found", "user [email omitted] not found"],
    ["failed for user 123456", "failed for user [number omitted]"],
    ["bad token abcdefghijklmnopqrstuvwxyz012345", "bad token [token omitted]"],
    ["fetch https://api.example.test/x?code=abc failed", "fetch [url omitted] failed"],
    ["Account eligibility check failed", "Account eligibility check failed"],
  ])("%s", (raw, expected) => {
    expect(sanitizeErrorMessage(raw)).toBe(expected);
    expect(serializeError(new Error(raw)).message).toBe(expected);
  });
  test("long messages are capped; an empty one is absent", () => {
    expect(sanitizeErrorMessage("word ".repeat(200)).length).toBeLessThanOrEqual(300);
    expect(serializeError(new Error("")).message).toBeUndefined();
  });
});

describe("lowercase codes are kept when they are words, tokens never", () => {
  test("snake_case letter codes stay; mixed-case or digit tokens and single words go", () => {
    expect(minimizeLogFields({ code: "held_text_unavailable" })).toEqual({ code: "held_text_unavailable" });
    expect(serializeError(Object.assign(new Error("x"), { code: "operation_decided" })).code).toBe("operation_decided");
    for (const token of ["aBc123xyz", "abc123def456", "a_b", "4f9e_22aa", "ya29_AhSecret"]) expect(minimizeLogFields({ code: token })).toEqual({});
    expect(minimizeLogFields({ code: "ETIMEDOUT" })).toEqual({ code: "ETIMEDOUT" });
  });
});

describe("the error tracker", () => {
  test("a DSN must be https with a key and a numeric project", () => {
    expect(parseDsn("https://pub@errors.example.test/42")).toMatchObject({ endpoint: "https://errors.example.test/api/42/envelope/", publicKey: "pub" });
    for (const bad of ["", "http://pub@x.test/1", "https://x.test/1", "https://pub@x.test/abc", "not a url"]) expect(parseDsn(bad)).toBeNull();
  });
  test("inert without a DSN: nothing is sent", () => {
    const calls = [];
    const tracker = createErrorTracker({ dsn: "", fetchImpl: async (...a) => { calls.push(a); return { ok: true }; } });
    expect(tracker.enabled).toBe(false);
    expect(tracker.capture(50, [{ context: "x" }, "boom"])).toBe(false);
    expect(calls).toHaveLength(0);
  });
  test("the logger sends error and fatal calls with the minimised event only; info is not sent; secrets never leave", async () => {
    const calls = [];
    const tracker = createErrorTracker({ dsn: "https://pub@errors.example.test/7", fetchImpl: async (url, init) => { calls.push({ url, init }); return { ok: true }; }, release: "abc123", environment: "production" });
    let out = "";
    const log = createLogger({ destination: new Writable({ write(c, _e, d) { out += c.toString(); d(); } }), pretty: false, tracker });
    log.info({ context: "fine" }, "all good");
    log.error({ context: "push.logout", err: Object.assign(new Error('failed for "private-SENTINEL"'), { code: "held_text_unavailable" }), password: "pw-SENTINEL", headers: { cookie: "c-SENTINEL" } }, "Sign-out cleanup failed");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://errors.example.test/api/7/envelope/");
    expect(calls[0].init.headers["X-Sentry-Auth"]).toContain("sentry_key=pub");
    const body = calls[0].init.body;
    expect(body).not.toContain("SENTINEL");
    const event = JSON.parse(body.trim().split("\n")[2]);
    expect(event).toMatchObject({ level: "error", release: "abc123", environment: "production", message: { formatted: "Sign-out cleanup failed" },
      tags: { service: "rora-backend", context: "push.logout", code: "held_text_unavailable" } });
    expect(event.exception.values[0]).toMatchObject({ type: "Error", value: 'failed for "[value omitted]"' });
    expect(out).not.toContain("SENTINEL");
  });
  test("at most 30 events a minute; a failing endpoint never throws into the caller", async () => {
    let t = 1_000_000;
    const tracker = createErrorTracker({ dsn: "https://pub@errors.example.test/7", fetchImpl: async () => { throw new Error("network down"); }, now: () => t });
    const results = Array.from({ length: 35 }, () => tracker.capture(50, [{}, "x"]));
    expect(results.filter(Boolean)).toHaveLength(30);
    t += 60_000;
    expect(tracker.capture(50, [{}, "x"])).toBe(true);
    await new Promise((r) => setTimeout(r, 10));
    expect(tracker.stats.failed).toBeGreaterThan(0);
  });
  test("the event builder never carries the raw arguments (it only sees what it is given)", () => {
    const event = buildEvent({ level: 60, fields: { context: "c", err: { type: "TypeError", message: "m", frames: ["at f (a.js:1:1)"] } }, message: "x" });
    expect(event.level).toBe("fatal");
    expect(event.exception.values[0].stacktrace.frames).toEqual([{ function: "at f (a.js:1:1)" }]);
  });
});
