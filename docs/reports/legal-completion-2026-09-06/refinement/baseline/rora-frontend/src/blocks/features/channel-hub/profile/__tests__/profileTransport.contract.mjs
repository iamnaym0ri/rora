#!/usr/bin/env node
import assert from "node:assert/strict";

import { createProfileTransport, PROFILE_FAILURE } from "../profileTransport.js";

const calls = [];
const transport = createProfileTransport({
  async post(path, form, options) {
    calls.push({ path, form, options });
    return {
      status: 200,
      data: {
        descriptor: {
          resourceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          renditionKey: "avatar.sq",
          src: "/safe/rendition",
        },
      },
    };
  },
  async delete(path, options) {
    calls.push({ path, options });
    return { status: 200, data: { ok: true } };
  },
});

const uploaded = await transport.uploadPicture({
  verseId: 41,
  slot: "avatar",
  file: new Blob(["image"], { type: "image/png" }),
  idempotencyKey: "profile_upload_key_01",
});
assert.equal(uploaded.ok, true);
assert.equal(calls[0].path, "/verses/41/channel-hub/profile/media");
assert.equal(calls[0].form.get("idempotencyKey"), "profile_upload_key_01");

const discarded = await transport.discardPicture({
  verseId: 41,
  resourceId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
});
assert.deepEqual(discarded, { ok: true });
assert.equal(
  calls[1].path,
  "/verses/41/channel-hub/profile/media/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
);

const offline = createProfileTransport({
  async delete() {
    throw new Error("offline");
  },
});
assert.deepEqual(
  await offline.discardPicture({ verseId: 41, resourceId: "resource" }),
  { ok: false, failure: PROFILE_FAILURE.OFFLINE },
);

process.stdout.write("Channel Hub profile transport intake/cleanup contract passed (3/3)\n");
