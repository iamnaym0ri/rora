import test from "node:test";
import assert from "node:assert/strict";
import { isProtectedMediaUrl, loadProtectedMedia, createProtectedMediaController } from "./nativeMedia.js";
import { createSessionBoundary } from "./sessionBoundary.js";

const API = "https://api.trial.test";

test("only URLs the API serves are gated; the document's own and external ones stay plain", () => {
  assert.equal(isProtectedMediaUrl(`${API}/media/v1/o/abc`, API), true);
  assert.equal(isProtectedMediaUrl(`${API}/verses/9/works/3/image`, API), true);
  assert.equal(isProtectedMediaUrl("/media/owned/xyz", API), true, "relative paths resolve against the API");
  assert.equal(isProtectedMediaUrl("//evil.test/x", API), false);
  assert.equal(isProtectedMediaUrl("/icons/avatar.png", API), false, "bundled assets keep the document origin");
  assert.equal(isProtectedMediaUrl("https://cdn.example/a.png", API), false);
  assert.equal(isProtectedMediaUrl("blob:https://localhost/1", API), false);
  assert.equal(isProtectedMediaUrl("data:image/png;base64,AAAA", API), false);
  assert.equal(isProtectedMediaUrl("", API), false);
  assert.equal(isProtectedMediaUrl(`${API}/x`, ""), false, "no configured origin, nothing is gated");
});

function fakeUrlApi() {
  const created = [];
  const revoked = [];
  return {
    created,
    revoked,
    createObjectURL: (blob) => { const url = `blob:test/${created.length + 1}`; created.push({ url, blob }); return url; },
    revokeObjectURL: (url) => { revoked.push(url); },
  };
}

const okFetch = (type = "image/png") => async () => ({ ok: true, status: 200, blob: async () => ({ type }) });

test("a protected load hands back a revocable object URL and revokes exactly once", async () => {
  const urlApi = fakeUrlApi();
  const result = await loadProtectedMedia(`${API}/media/v1/o/a`, { fetchImpl: okFetch(), urlApi });
  assert.equal(result.url, "blob:test/1");
  result.revoke();
  result.revoke();
  assert.deepEqual(urlApi.revoked, ["blob:test/1"]);
});

test("a refused byte route and a mislabelled object both fail closed, holding nothing", async () => {
  const urlApi = fakeUrlApi();
  await assert.rejects(
    loadProtectedMedia(`${API}/media/v1/o/a`, { fetchImpl: async () => ({ ok: false, status: 403 }), urlApi }),
    (error) => error.status === 403,
  );
  await assert.rejects(
    loadProtectedMedia(`${API}/media/v1/o/a`, { fetchImpl: okFetch("text/html"), urlApi }),
    TypeError,
  );
  await assert.rejects(loadProtectedMedia("http://insecure.test/a", { fetchImpl: okFetch(), urlApi }), TypeError);
  assert.equal(urlApi.created.length, 0);
});

test("the controller releases what it holds on the next request and on release()", async () => {
  const urlApi = fakeUrlApi();
  const load = (source, options) => loadProtectedMedia(source, { ...options, fetchImpl: okFetch(), urlApi });
  const controller = createProtectedMediaController({ load });
  assert.equal(await controller.request(`${API}/media/v1/o/a`), "blob:test/1");
  assert.equal(controller.holding, true);
  assert.equal(await controller.request(`${API}/media/v1/o/b`), "blob:test/2");
  assert.deepEqual(urlApi.revoked, ["blob:test/1"], "the previous picture is released before the next is held");
  controller.release();
  assert.equal(controller.holding, false);
  assert.deepEqual(urlApi.revoked, ["blob:test/1", "blob:test/2"]);
});

test("an account change revokes every held blob and drops a late response from the old account", async () => {
  const urlApi = fakeUrlApi();
  const boundary = createSessionBoundary();
  let resolveSlow;
  const slow = new Promise((resolve) => { resolveSlow = resolve; });
  const load = async (source, options) => {
    if (source.endsWith("/slow")) { await slow; }
    return loadProtectedMedia(source, { ...options, fetchImpl: okFetch(), urlApi });
  };
  const held = createProtectedMediaController({ load, boundary });
  const pending = createProtectedMediaController({ load, boundary });
  assert.equal(await held.request(`${API}/media/v1/o/held`), "blob:test/1");
  const late = pending.request(`${API}/media/v1/o/slow`);

  boundary.reset("other-account");
  assert.deepEqual(urlApi.revoked, ["blob:test/1"], "the held picture is gone the moment the account changes");
  assert.equal(held.holding, false);

  resolveSlow();
  assert.equal(await late, null, "the old account's late bytes are never handed to the UI");
  assert.deepEqual(urlApi.revoked, ["blob:test/1", "blob:test/2"], "…and are revoked, not leaked");
  assert.equal(pending.holding, false);
});

test("release() aborts the in-flight fetch", async () => {
  let observed = null;
  const load = async (source, { signal }) => {
    observed = signal;
    await new Promise((resolve) => setTimeout(resolve, 5));
    if (signal.aborted) { const error = new Error("aborted"); error.name = "AbortError"; throw error; }
    return { url: "blob:test/x", revoke() {} };
  };
  const controller = createProtectedMediaController({ load });
  const request = controller.request(`${API}/media/v1/o/a`);
  controller.release();
  assert.equal(observed.aborted, true);
  assert.equal(await request, null, "a released request resolves to nothing rather than throwing into the UI");
});
