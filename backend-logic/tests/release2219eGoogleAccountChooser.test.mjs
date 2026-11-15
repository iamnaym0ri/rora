// Release 2.2.19e (owner): Google sign-in on Android always reused the one Google account signed in to the phone's
// browser, with no way to pick another. Without a `prompt`, Google signs in silently; `select_account` shows its
// account chooser. These run the real passport-google-oauth20 strategy, so the URL is the one Google receives.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

process.env.GOOGLE_CLIENT_ID ||= "fixture-google-client";
process.env.GOOGLE_CLIENT_SECRET ||= "fixture-google-secret";

const { default: passport } = await import("passport");
await import("../roraArch/services/passportSetup.js");
const { GOOGLE_AUTHORIZATION_OPTIONS } = await import("../roraArch/contracts/providerSignup.js");

async function authorizeUrl(options) {
  const strategy = Object.create(passport._strategy("google"));
  const req = { query: {}, session: {}, headers: { host: "api.rorasocial.test" }, url: "/rora/main/auth/google", connection: {} };
  return new Promise((resolve, reject) => {
    strategy.redirect = (url) => resolve(new URL(url));
    strategy.error = reject;
    strategy.fail = (info) => reject(new Error(`fail ${JSON.stringify(info)}`));
    strategy.authenticate(req, options);
  });
}

describe("Google sign-in shows its account chooser", () => {
  it("the options ask for the chooser", () => {
    expect(GOOGLE_AUTHORIZATION_OPTIONS).toEqual({ prompt: "select_account" });
  });

  it("the real strategy sends prompt=select_account to Google, with the usual scopes and state", async () => {
    const url = await authorizeUrl({ session: false, ...GOOGLE_AUTHORIZATION_OPTIONS, scope: ["profile", "email"] });
    expect(url.hostname).toBe("accounts.google.com");
    expect(url.searchParams.get("prompt")).toBe("select_account");
    expect(url.searchParams.get("scope")).toBe("profile email");
    expect(url.searchParams.get("state")).toBeTruthy();
    expect(url.searchParams.get("login_hint")).toBeNull();
  });

  it("without it Google gets no prompt, which is why it signed in silently", async () => {
    const url = await authorizeUrl({ session: false, scope: ["profile", "email"] });
    expect(url.searchParams.get("prompt")).toBeNull();
  });

  it("every Google start (sign-in, sign-up, link) passes it, and only Google's", () => {
    const source = readFileSync(new URL("../roraArch/mainController.js", import.meta.url), "utf8");
    const begin = source.slice(source.indexOf("function beginOAuth("), source.indexOf("})(req, res, next);", source.indexOf("function beginOAuth(")));
    expect(begin).toContain('...(provider === "google" ? GOOGLE_AUTHORIZATION_OPTIONS : {})');
  });
});
