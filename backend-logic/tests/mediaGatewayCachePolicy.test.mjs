// The public media route has to do two things that pull against each other:
// authorize every request, and still be cacheable.
//
// They are compatible only because the public authorizer takes NO VIEWER. It
// answers "is this object public?" — a global fact, identical for every caller —
// rather than "may this person see it?". That is what a shared cache may hold.
// The per-viewer route is a different one and stays `no-store`.
//
// This file exists so that property cannot be quietly reverted. An edit that
// makes the route `no-store` turns the CDN off for every image on Rora, and the
// cost of that is invisible in a diff.
import { beforeEach, describe, expect, test, vi } from "vitest";

const spies = vi.hoisted(() => ({ authorized: true, calls: [], streamed: [] }));

vi.mock("../mediaArch/ownedMedia.js", () => ({
  authorizeOwnedMedia: async (args) => {
    spies.calls.push(args);
    return spies.authorized ? { bucket: args.bucket, object_key: args.objectKey } : null;
  },
}));

vi.mock("../mediaArch/storageObjectStream.js", async () => {
  const actual = await vi.importActual("../mediaArch/storageObjectStream.js");
  return {
    ...actual,
    streamStorageObject: async ({ res, cacheControl, corp }) => {
      spies.streamed.push({ cacheControl, corp });
      res.setHeader("Cache-Control", cacheControl);
      res.status(200).end("bytes");
    },
  };
});
vi.mock("../shared/logger.js", () => ({
  logger: { warn: () => {}, error: () => {}, info: () => {}, debug: () => {} },
}));

const express = (await import("express")).default;
const request = (await import("supertest")).default;
const { mountMediaGateway } = await import("../mediaArch/mediaRouter.js");
const { CACHE_POLICY } = await import("../mediaArch/mediaContract.js");
const { mintObjectReference, resetMediaReferenceKeys } = await import("../mediaArch/mediaReference.js");

let app;
let reference;
beforeEach(() => {
  spies.authorized = true;
  spies.calls.length = 0;
  spies.streamed.length = 0;
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.rorasocial.com";
  process.env.RORA_MEDIA_REFERENCE_SECRET = "test-media-reference-secret";
  resetMediaReferenceKeys();
  reference = mintObjectReference({ bucket: "rora-media", objectKey: "1700000000-abc.jpg" });
  app = express();
  mountMediaGateway(app);
});

describe("the public media route authorizes AND stays cacheable", () => {
  test("a reference alone is not a capability — every request is authorized", async () => {
    await request(app).get(`/media/v1/o/${reference}`).expect(200);
    expect(spies.calls.length).toBe(1);
    expect(spies.calls[0]).toMatchObject({ bucket: "rora-media", objectKey: "1700000000-abc.jpg" });
  });

  test("an object that is no longer public is refused", async () => {
    spies.authorized = false;
    await request(app).get(`/media/v1/o/${reference}`).expect(404);
    expect(spies.streamed.length).toBe(0);
  });

  test("an authorized response is PUBLICLY cacheable, not no-store", async () => {
    // The whole CDN depends on this one line. Serving `no-store` here would be
    // safe but would make every image an origin fetch plus an authorization
    // round trip — a decision that should be deliberate, never incidental.
    const res = await request(app).get(`/media/v1/o/${reference}`).expect(200);
    expect(res.headers["cache-control"]).toBe(CACHE_POLICY.PUBLIC_REVALIDATE);
    expect(res.headers["cache-control"]).not.toMatch(/no-store/);
    expect(res.headers["cache-control"]).toMatch(/^public/);
  });

  test("a versioned request gets the longer edge policy", async () => {
    const res = await request(app).get(`/media/v1/o/${reference}?v=7`).expect(200);
    expect(res.headers["cache-control"]).toBe(CACHE_POLICY.PUBLIC_VERSIONED);
  });

  test("no public response is immutable or serves stale", async () => {
    for (const url of [`/media/v1/o/${reference}`, `/media/v1/o/${reference}?v=7`]) {
      const res = await request(app).get(url).expect(200);
      expect(res.headers["cache-control"]).not.toMatch(/immutable/);
      expect(res.headers["cache-control"]).not.toMatch(/stale-while-revalidate/);
    }
  });

  test("a malformed reference is refused before any authorization happens", async () => {
    await request(app).get("/media/v1/o/not-a-real-reference").expect(404);
    expect(spies.calls.length).toBe(0);
  });

  test("HEAD is authorized and cached the same way as GET", async () => {
    const res = await request(app).head(`/media/v1/o/${reference}`).expect(200);
    expect(spies.calls.length).toBe(1);
    expect(res.headers["cache-control"]).toBe(CACHE_POLICY.PUBLIC_REVALIDATE);
  });
});
