import test from "node:test";
import assert from "node:assert/strict";
import { createCoalescedRuns } from "./coalescedRuns.js";

const deferred = () => {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
};

test("a burst of requests makes one run in flight and one trailing run", async () => {
  const request = createCoalescedRuns();
  const gates = [];
  let runs = 0;
  const run = async () => { runs += 1; const gate = deferred(); gates.push(gate); await gate.promise; };
  const calls = [1, 2, 3, 4, 5, 6].map(() => request("thread:2", run));
  assert.equal(runs, 1);
  gates[0].resolve();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(runs, 2, "one trailing run for the five requests that waited");
  gates[1].resolve();
  await Promise.all(calls);
  assert.equal(runs, 2);
});

test("the trailing run starts after the first ends, so its answer is the newest", async () => {
  const request = createCoalescedRuns();
  const order = [];
  let state = "old";
  const first = deferred();
  let call = 0;
  const run = async () => {
    call += 1;
    const seen = state;
    order.push(`start ${call} sees ${seen}`);
    if (call === 1) await first.promise;
    order.push(`end ${call}`);
  };
  const a = request("k", run);
  state = "new";
  const b = request("k", run);
  first.resolve();
  await Promise.all([a, b]);
  assert.deepEqual(order, ["start 1 sees old", "end 1", "start 2 sees new", "end 2"]);
});

test("a run that no longer applies stops the trailing run", async () => {
  const request = createCoalescedRuns();
  const gate = deferred();
  let runs = 0;
  const first = request("k", async () => { runs += 1; await gate.promise; return false; });
  request("k", async () => { runs += 1; });
  gate.resolve();
  await first;
  assert.equal(runs, 1);
});

test("keys are independent, and a failed run does not wedge its key", async () => {
  const request = createCoalescedRuns();
  let a = 0;
  let b = 0;
  await Promise.all([request("a", async () => { a += 1; }), request("b", async () => { b += 1; })]);
  assert.deepEqual([a, b], [1, 1]);
  await assert.rejects(request("a", async () => { throw new Error("offline"); }));
  await request("a", async () => { a += 1; });
  assert.equal(a, 2);
});

test("requests after a run has finished start a new run", async () => {
  const request = createCoalescedRuns();
  let runs = 0;
  await request("k", async () => { runs += 1; });
  await request("k", async () => { runs += 1; });
  assert.equal(runs, 2);
});

test("with a leading wait, requests that ring together share the first run", async () => {
  const gate = deferred();
  const request = createCoalescedRuns({ leadingMs: 200, wait: () => gate.promise });
  let runs = 0;
  const run = async () => { runs += 1; };
  const calls = [1, 2, 3].map(() => request("thread:2", run));
  assert.equal(runs, 0, "nothing runs during the wait");
  gate.resolve();
  await Promise.all(calls);
  assert.equal(runs, 1, "one run for the whole burst, no trailing run");
});

test("a run that throws still lets the trailing run happen, and only a final failure is reported", async () => {
  const request = createCoalescedRuns();
  const gate = deferred();
  let runs = 0;
  const run = async () => {
    runs += 1;
    if (runs === 1) { await gate.promise; throw new Error("offline"); }
  };
  const first = request("k", run);
  const second = request("k", run);
  gate.resolve();
  await assert.doesNotReject(first, "the trailing run succeeded");
  await second;
  assert.equal(runs, 2, "the request that waited still got its run");
  const lone = createCoalescedRuns();
  await assert.rejects(lone("k", async () => { throw new Error("offline"); }), /offline/);
});
