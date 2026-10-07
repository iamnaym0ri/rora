import test from "node:test";
import assert from "node:assert/strict";
import { RATE_LIMIT_RETRIES, REFUSED_STATUSES, SEND_RETRY_DELAYS_MS, sendFailureDecision, stoppedSendLabel } from "./reliableSendPolicy.js";
import { DEFINITE_REFUSALS } from "./reliableActions.js";

const answered = (status, data = {}) => Object.assign(new Error(`status ${status}`), { response: { status, data } });
const unanswered = (code = "ERR_NETWORK") => Object.assign(new Error("Network Error"), { code });
const problem = (code) => Object.assign(new Error(code), { code, response: { data: { code } } });

test("no answer is an unknown outcome, retried under the same operation until the budget runs out", () => {
  for (let attempt = 0; attempt < SEND_RETRY_DELAYS_MS.length; attempt += 1) {
    assert.deepEqual(sendFailureDecision(unanswered(), attempt), { action: "retry", delayMs: SEND_RETRY_DELAYS_MS[attempt] });
  }
  assert.deepEqual(sendFailureDecision(unanswered(), SEND_RETRY_DELAYS_MS.length), { action: "stop", outcome: "unknown", reason: null });
  assert.equal(sendFailureDecision(unanswered("ECONNABORTED"), 0).action, "retry");
  assert.equal(sendFailureDecision(problem("operation_interrupted"), 0).action, "retry");
});

test("a server that cannot say is unknown, not a refusal", () => {
  for (const status of [500, 502, 503, 504, 408]) {
    assert.equal(sendFailureDecision(answered(status), 0).action, "retry", `status ${status}`);
  }
  assert.equal(sendFailureDecision(answered(503, { code: "operation_status_unavailable" }), 2).action, "retry");
});

test("a refusal is never retried automatically, on the first attempt or a later one", () => {
  for (const attempt of [0, 1, 4]) {
    const decision = sendFailureDecision(answered(403, { message: "You cannot message this conversation right now." }), attempt);
    assert.deepEqual(decision, { action: "stop", outcome: "refused", reason: "You cannot message this conversation right now." });
  }
  for (const status of [400, 404, 409, 410, 413, 415, 422]) {
    assert.equal(sendFailureDecision(answered(status), 1).outcome, "refused", `status ${status}`);
  }
});

test("the journal and the queue agree: every status the journal releases is a refusal, and only 409/410 are refusals it keeps", () => {
  for (const status of DEFINITE_REFUSALS) assert.equal(REFUSED_STATUSES.has(status), true, `status ${status}`);
  assert.deepEqual([...REFUSED_STATUSES].filter((status) => !DEFINITE_REFUSALS.includes(status)).sort(), [409, 410]);
  for (const status of [413, 415]) assert.equal(DEFINITE_REFUSALS.includes(status), true, `${status} is released`);
});

test("a 413 says why: the server's words, or the status's when a proxy answers without them", () => {
  // The A16 harness and the owner's refused send: { message: "File too large" }.
  const fileTooLarge = sendFailureDecision(answered(413, { message: "File too large" }), 0);
  assert.deepEqual(fileTooLarge, { action: "stop", outcome: "refused", reason: "File too large" });
  assert.equal(stoppedSendLabel(fileTooLarge.outcome, fileTooLarge.reason), "Not sent · File too large. Tap to try again");
  const proxy = Object.assign(new Error("status 413"), { response: { status: 413, data: "<html>413 Request Entity Too Large</html>" } });
  assert.equal(sendFailureDecision(proxy, 0).reason, "This message is too large to send.");
  assert.equal(sendFailureDecision(answered(415), 0).reason, "This attachment type can’t be sent.");
});

test("known refusal codes are worded for people", () => {
  assert.equal(sendFailureDecision(answered(400, { code: "invalid_gif" }), 0).reason, "That GIF couldn’t be sent. Try another.");
  assert.equal(sendFailureDecision(answered(400, { code: "too_many_files", message: "Too many attachments uploaded." }), 0).reason, "Up to 3 attachments can go in one message.");
  assert.equal(sendFailureDecision(answered(400, { code: "file_too_large" }), 0).reason, "An attachment is over the 12 MB limit.");
});

test("a committed answer settles, whatever its status", () => {
  assert.deepEqual(sendFailureDecision(answered(410, { code: "operation_committed_unavailable", committed: true }), 3), { action: "committed" });
});

test("401 stops: retrying cannot help until the person signs in", () => {
  assert.deepEqual(sendFailureDecision(answered(401, { code: "unauthenticated" }), 0), { action: "stop", outcome: "auth", reason: "Sign in again to send this." });
});

test("429 waits longer, a bounded number of times, then stops saying why", () => {
  for (let attempt = 0; attempt < RATE_LIMIT_RETRIES; attempt += 1) {
    assert.equal(sendFailureDecision(answered(429, { error: "Too many requests" }), attempt).action, "retry");
    assert.ok(sendFailureDecision(answered(429), attempt).delayMs >= 15000);
  }
  assert.deepEqual(sendFailureDecision(answered(429), RATE_LIMIT_RETRIES), { action: "stop", outcome: "rate", reason: "Too many messages at once. Wait a moment." });
});

test("journal states: another account drops the job, a held slot is resolved first, an exhausted operation is not called unsent", () => {
  assert.deepEqual(sendFailureDecision(problem("account_changed"), 0), { action: "abandon" });
  assert.deepEqual(sendFailureDecision(problem("operation_pending"), 0), { action: "slot-taken" });
  assert.deepEqual(sendFailureDecision(problem("operation_limit"), 6), { action: "stop", outcome: "unknown", reason: null });
  assert.equal(sendFailureDecision(problem("attachment_reselect"), 1).outcome, "unknown");
  // The journal no longer holds the operation this try resumed: another run of
  // it settled or released it. Never "Not sent", never a new submission.
  assert.deepEqual(sendFailureDecision(problem("operation_format"), 1), { action: "gone" });
});

test("the row never claims an unknown message was not sent", () => {
  assert.equal(stoppedSendLabel("unknown", null), "Not confirmed · Tap to retry");
  assert.equal(stoppedSendLabel("refused", "You cannot message this conversation right now."), "Not sent · You cannot message this conversation right now. Tap to try again");
  assert.equal(stoppedSendLabel("auth", "Sign in again to send this."), "Not sent · Sign in again to send this. Tap to try again");
  assert.match(stoppedSendLabel("unknown", "Attach the same files again to send this."), /^Not confirmed/);
});

test("a row that cannot be sent as it stands offers no tap", () => {
  assert.equal(stoppedSendLabel("refused", "Attach the same files again to send this.", { retry: false }), "Not sent · Attach the same files again to send this.");
  assert.equal(stoppedSendLabel("refused", null, { retry: false }), "Not sent");
  assert.doesNotMatch(stoppedSendLabel("unknown", "Gone", { retry: false }), /Tap/);
  assert.equal(stoppedSendLabel("blocked", null), "Not sent · Tap to try again");
});
