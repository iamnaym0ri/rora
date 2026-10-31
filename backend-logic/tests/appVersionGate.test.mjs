/**
 * PS-OPS-API-057 (owner C4): the minimum supported app version. The REAL
 * header parser (installedClient.js), the REAL gate and probe in a real
 * Express app (supertest), with an injected policy (the shipped policy has
 * no floor until the final release sets one).
 *
 *   npx vitest run tests/appVersionGate.test.mjs
 */
import { readFileSync } from "node:fs";
import express from "express";
import request from "supertest";
import { describe, expect, test } from "vitest";
import { installedClientMiddleware, parseInstalledClient } from "../roraArch/contracts/installedClient.js";
import { appVersionPolicy, belowMinimum, createAppVersionGate, parseMinimum, updateRequirement, versionPolicyProbe } from "../roraArch/contracts/appVersion.js";

const POLICY = { ios: { minimumVersion: "1.2.0", storeUrl: "https://apps.example/rora" }, android: { minimumVersion: "1.2.0+40", storeUrl: null } };
const header = (platform, app) => `platform=${platform}; app=${app}; contract=1; caps=reader`;
const client = (platform, app) => parseInstalledClient(header(platform, app));

describe("the rule", () => {
  test("the shipped policy has no floor yet (the final release sets it)", () => {
    expect(appVersionPolicy.ios.minimumVersion).toBeNull();
    expect(appVersionPolicy.android.minimumVersion).toBeNull();
    expect(updateRequirement(client("ios", "0.0.1"))).toBeNull();
  });
  test("major, minor, patch; the build only when the minimum names one; malformed minimum means no floor", () => {
    expect(parseMinimum("1.2.0")).toEqual({ parts: [1, 2, 0], build: null });
    expect(parseMinimum("1.2.0+40")).toEqual({ parts: [1, 2, 0], build: 40 });
    for (const bad of [null, "", "1.2", "v1.2.0", "1.2.0+beta"]) expect(parseMinimum(bad), String(bad)).toBeNull();
    for (const [app, below] of [["1.1.9", true], ["0.9.0", true], ["1.2.0", false], ["1.2.1", false], ["1.10.0", false], ["2.0.0", false]]) expect(belowMinimum(client("ios", app), "1.2.0"), app).toBe(below);
    for (const [app, below] of [["1.2.0+39", true], ["1.2.0+40", false], ["1.2.0+41", false], ["1.2.0", true], ["1.2.0+rc1", true], ["1.2.1", false]]) expect(belowMinimum(client("android", app), "1.2.0+40"), app).toBe(below);
    expect(belowMinimum(client("ios", "1.0.0"), "garbage")).toBe(false);
  });
  test("only a declared iOS or Android client is gated; a missing or unreadable app= fails closed once a floor exists", () => {
    expect(updateRequirement(parseInstalledClient(undefined), POLICY)).toBeNull();
    expect(updateRequirement(parseInstalledClient("platform=web; app=0.0.1"), POLICY)).toBeNull();
    expect(updateRequirement(parseInstalledClient("platform=desktop; app=0.0.1"), POLICY)).toBeNull();
    expect(updateRequirement(parseInstalledClient("platform=ios; contract=1"), POLICY)).toMatchObject({ code: "update_required", platform: "ios" });
    expect(updateRequirement(parseInstalledClient("platform=ios; app=not-a-version"), POLICY)).toMatchObject({ code: "update_required" });
    expect(updateRequirement(client("ios", "1.1.0"), POLICY)).toEqual({ ok: false, code: "update_required", platform: "ios", minimumVersion: "1.2.0", storeUrl: "https://apps.example/rora", message: "Update Rora to keep using it." });
  });
});

function app(policy = POLICY) {
  const a = express();
  a.use(installedClientMiddleware);
  a.use(createAppVersionGate({ policy }));
  const ok = (_req, res) => res.json({ reached: true });
  a.get("/rora/main/feed", ok); a.post("/rora/main/messages/send", ok); a.get("/verses/abc/feed", ok);
  a.get("/rora/main/legal/catalog", ok); a.post("/rora/main/logout", ok); a.get("/health", ok); a.get("/media/v1/o/x", ok);
  a.get("/rora/main/app/version-policy", (req, res) => versionPolicyProbe(req, res, { policy }));
  return a;
}

describe("the gate (real Express)", () => {
  test("an old iOS or Android build gets 426 update_required on /rora/main and /verses, uncached; nothing reaches the handler", async () => {
    for (const [method, path] of [["get", "/rora/main/feed"], ["post", "/rora/main/messages/send"], ["get", "/verses/abc/feed"]]) {
      const res = await request(app())[method](path).set("X-Rora-Client", header("ios", "1.1.0")).send({});
      expect(res.status, path).toBe(426);
      expect(res.body).toMatchObject({ ok: false, code: "update_required", platform: "ios", minimumVersion: "1.2.0" });
      expect(res.headers["cache-control"]).toBe("no-store");
    }
    expect((await request(app()).get("/rora/main/feed").set("X-Rora-Client", header("android", "1.2.0+39"))).status).toBe(426);
  });
  test("exempt: the policy probe, the legal catalog, logout; outside the API: /health and media", async () => {
    const old = header("ios", "1.0.0");
    for (const [method, path] of [["get", "/rora/main/legal/catalog"], ["post", "/rora/main/logout"], ["get", "/health"], ["get", "/media/v1/o/x"], ["head", "/rora/main/legal/catalog"]]) {
      expect((await request(app())[method](path).set("X-Rora-Client", old)).status, path).toBe(200);
    }
    expect((await request(app()).get("/rora/main/app/version-policy").set("X-Rora-Client", old)).status).toBe(200);
  });
  test("current builds, the web app and a policy without a floor pass", async () => {
    expect((await request(app()).get("/rora/main/feed").set("X-Rora-Client", header("ios", "1.2.0"))).status).toBe(200);
    expect((await request(app()).get("/rora/main/feed").set("X-Rora-Client", header("android", "1.3.0+1"))).status).toBe(200);
    expect((await request(app()).get("/rora/main/feed")).status).toBe(200);
    expect((await request(app(appVersionPolicy)).get("/rora/main/feed").set("X-Rora-Client", header("ios", "0.0.1"))).status).toBe(200);
  });
});

describe("the probe", () => {
  test("per platform, updateRequired from the request's own header, private cache varying on it", async () => {
    let res = await request(app()).get("/rora/main/app/version-policy?platform=ios").set("X-Rora-Client", header("ios", "1.1.0"));
    expect(res.body).toEqual({ ok: true, platform: "ios", minimumVersion: "1.2.0", storeUrl: "https://apps.example/rora", updateRequired: true });
    expect(res.headers["cache-control"]).toBe("private, max-age=300");
    expect(res.headers.vary).toMatch(/X-Rora-Client/i);
    res = await request(app()).get("/rora/main/app/version-policy?platform=android");
    expect(res.body).toEqual({ ok: true, platform: "android", minimumVersion: "1.2.0+40", storeUrl: null, updateRequired: false });
    res = await request(app()).get("/rora/main/app/version-policy").set("X-Rora-Client", header("android", "1.2.0+41"));
    expect(res.body).toMatchObject({ platform: "android", updateRequired: false });
    expect((await request(app()).get("/rora/main/app/version-policy?platform=web")).status).toBe(400);
  });
});

test("server.js mounts the gate once, right after installedClientMiddleware and before cookies, sessions and routes", () => {
  const server = readFileSync(new URL("../server.js", import.meta.url), "utf8");
  const mount = server.indexOf("app.use(createAppVersionGate());");
  expect(mount).toBeGreaterThan(server.indexOf("app.use(installedClientMiddleware);"));
  expect(server.indexOf("app.use(createAppVersionGate());", mount + 1)).toBe(-1);
  for (const later of ["app.use(cookieParser());", "app.use(passport.initialize());", "app.use(csrfDoubleSubmit(", "attachRoutes(app)"]) expect(server.indexOf(later), later).toBeGreaterThan(mount);
  const controller = readFileSync(new URL("../roraArch/mainController.js", import.meta.url), "utf8");
  expect(controller).toContain('router.get("/app/version-policy", (req, res) => versionPolicyProbe(req, res));');
});
