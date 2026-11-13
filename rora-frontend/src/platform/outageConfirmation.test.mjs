// Release 2.2.17, owner item 6: "Can't reach Rora" only for a real outage, never for a blip.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createOutageConfirmer } from "../api/outageConfirmation.js";

function setup(answers) {
  let clock = 0;
  const calls = [];
  const confirm = createOutageConfirmer({
    probe: async () => {
      calls.push(clock);
      const ok = answers.length ? answers.shift() : true;
      if (!ok) throw new Error("unreachable");
    },
    now: () => clock,
    sleep: async (ms) => { clock += ms; },
  });
  return { confirm, calls, advance: (ms) => { clock += ms; } };
}

test("a blip: the connection check gets through, so no notice", async () => {
  const { confirm, calls } = setup([true]);
  assert.equal(await confirm(), false);
  assert.equal(calls.length, 1);
});

test("one failed check then a good one is still a blip", async () => {
  const { confirm, calls } = setup([false, true]);
  assert.equal(await confirm(), false);
  assert.deepEqual(calls, [0, 2500], "the second check waits a short pause");
});

test("server down or no internet: both checks fail, so the notice shows", async () => {
  const { confirm } = setup([false, false]);
  assert.equal(await confirm(), true);
});

test("many failures at once share one confirmation", async () => {
  const { confirm, calls } = setup([false, false]);
  const results = await Promise.all([confirm(), confirm(), confirm()]);
  assert.deepEqual(results, [true, true, true]);
  assert.equal(calls.length, 2);
});

test("a fresh answer is reused briefly, then checked again", async () => {
  const { confirm, calls, advance } = setup([true, true]);
  await confirm();
  advance(1000);
  await confirm();
  assert.equal(calls.length, 1);
  advance(6000);
  await confirm();
  assert.equal(calls.length, 2);
});

test("axios only raises the notice after the confirmation, without delaying the caller", () => {
  const source = readFileSync(new URL("../axios.jsx", import.meta.url), "utf8");
  assert.match(source, /if \(details\?\.notify\) void confirmOutage\(\)\.then\(\(real\) => \{ if \(real\) serviceNotices\.fail\(ticket, details\); \}\);/);
  assert.match(source, /probe: \(\) => axios\.get\('\/health', \{ roraConnectionCheck: true, timeout: 5000 \}\)/);
});
