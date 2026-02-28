/**
 * Lightweight confidence checks for critical Main flows.
 * Run: node tests/confidence.mjs
 *
 * Validates structural integrity via file analysis.
 * Module import checks require SUPABASE_URL and SUPABASE_ANON_KEY env vars.
 */

import { readFile } from "fs/promises";
import { fileURLToPath } from "url";
import path from "path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const results = [];
let passed = 0;
let failed = 0;

function check(name, fn) {
  try {
    fn();
    results.push({ name, status: "PASS" });
    passed++;
  } catch (err) {
    results.push({ name, status: "FAIL", error: err.message });
    failed++;
  }
}

async function asyncCheck(name, fn) {
  try {
    await fn();
    results.push({ name, status: "PASS" });
    passed++;
  } catch (err) {
    results.push({ name, status: "FAIL", error: err.message });
    failed++;
  }
}

function assert(condition, msg) {
  if (!condition) throw new Error(msg || "Assertion failed");
}

async function readLocal(relPath) {
  return await readFile(path.join(root, relPath), "utf8");
}

// =============================================
// FILE-BASED STRUCTURAL CHECKS (no env needed)
// =============================================

await asyncCheck("Bridge removed: verseService uses identityModel directly", async () => {
  const content = await readLocal("verseArch/verseService.js");
  assert(!content.includes("middleman"), "verseService still references middleman.js");
  assert(content.includes("identityModel"), "verseService should import from identityModel");
  assert(!content.includes("createSubaccount({"), "verseService should not use old bridge call pattern");
});

await asyncCheck("Auth: mainController routes have requireAuth on protected routes", async () => {
  const content = await readLocal("roraArch/mainController.js");
  const protectedRoutes = [
    "pullUser", "notifications", "newNotifications",
    "previousFrndReq", "updateTag", "friendsList",
    "friends", "remove", "upload", "updateProfile",
    "posts", "messages", "settings", "overview",
    "verses/hub", "verses/joined",
  ];

  for (const route of protectedRoutes) {
    const lines = content.split("\n").filter(line =>
      line.includes(`"/${route}"`) || line.includes(`"/${route}/"`)
    );
    for (const line of lines) {
      if (line.includes("register") || line.includes("login")) continue;
      assert(
        line.includes("requireAuth") || line.includes("checkHeaders"),
        `/${route} missing requireAuth: ${line.trim()}`
      );
    }
  }
});

await asyncCheck("Auth: register and login do NOT have requireAuth", async () => {
  const content = await readLocal("roraArch/mainController.js");
  const registerLine = content.split("\n").find(l => l.includes('"/register"'));
  const loginLine = content.split("\n").find(l => l.includes('"/login"'));
  assert(registerLine && !registerLine.includes("requireAuth"), "register should not require auth");
  assert(loginLine && !loginLine.includes("requireAuth"), "login should not require auth");
});

await asyncCheck("Security: social service uses req.user.id not req.query.userId", async () => {
  const content = await readLocal("roraArch/services/socialService.js");
  assert(!content.includes("req.query.userId"), "socialService should not use req.query.userId");
});

await asyncCheck("Security: feed service uses req.user not req.body.user for auth", async () => {
  const content = await readLocal("roraArch/services/feedService.js");
  const postFn = content.substring(content.indexOf("export async function post("));
  const fetchFn = content.substring(content.indexOf("export async function fetchPosts("));
  assert(!postFn.includes("req.body.user"), "post handler should not trust req.body.user for auth");
  assert(fetchFn.includes("req.user.id"), "fetchPosts should use req.user.id");
});

await asyncCheck("Domain services exist with expected exports pattern", async () => {
  const services = [
    "identityService.js", "socialService.js", "feedService.js",
    "messagingService.js", "settingsService.js", "verseHubService.js",
    "recommendationService.js",
  ];
  for (const svc of services) {
    const content = await readLocal(`roraArch/services/${svc}`);
    assert(content.includes("export async function"), `${svc} missing async function exports`);
  }
});

await asyncCheck("Domain models exist with expected exports pattern", async () => {
  const models = [
    "identityModel.js", "socialModel.js", "feedModel.js",
    "messagingModel.js", "settingsModel.js", "verseHubModel.js",
  ];
  for (const model of models) {
    const content = await readLocal(`roraArch/models/${model}`);
    assert(
      content.includes("export async function") || content.includes("export function"),
      `${model} missing function exports`
    );
  }
});

await asyncCheck("Barrel exports include identity, social, and feed", async () => {
  const svc = await readLocal("roraArch/mainService.js");
  assert(svc.includes("identityService"), "mainService barrel missing identityService");
  assert(svc.includes("socialService"), "mainService barrel missing socialService");
  assert(svc.includes("feedService"), "mainService barrel missing feedService");

  const mdl = await readLocal("roraArch/mainModel.js");
  assert(mdl.includes("identityModel"), "mainModel barrel missing identityModel");
  assert(mdl.includes("socialModel"), "mainModel barrel missing socialModel");
  assert(mdl.includes("feedModel"), "mainModel barrel missing feedModel");
});

await asyncCheck("Query guardrails: socialModel has .limit() on unbounded queries", async () => {
  const content = await readLocal("roraArch/models/socialModel.js");
  const getNotifications = content.substring(content.indexOf("export async function getNotifications"));
  assert(getNotifications.includes(".limit("), "getNotifications missing .limit()");

  const myFriends = content.substring(content.indexOf("export async function myFriends"));
  assert(myFriends.includes(".limit("), "myFriends missing .limit()");
});

await asyncCheck("Frontend uses /rora/main not /shell", async () => {
  const frontendSrc = path.resolve(root, "..", "rora-frontend", "src");
  const filesToCheck = [
    "Auth.jsx", "pages/Feed.jsx", "pages/Activity.jsx",
    "pages/Friends.jsx", "pages/Comments.jsx",
  ];

  for (const file of filesToCheck) {
    try {
      const content = await readFile(path.join(frontendSrc, file), "utf8");
      assert(!content.includes("/shell/"), `${file} still references /shell/`);
    } catch (e) {
      if (e.code === "ENOENT") continue;
      throw e;
    }
  }
});

await asyncCheck("README is up to date", async () => {
  const readme = await readLocal("roraArch/README.md");
  assert(readme.includes("messagingModel"), "README missing messagingModel");
  assert(readme.includes("settingsModel"), "README missing settingsModel");
  assert(readme.includes("verseHubModel"), "README missing verseHubModel");
  assert(readme.includes("recommendationService"), "README missing recommendationService");
  assert(readme.includes("/rora/main"), "README missing /rora/main route info");
  assert(!readme.includes("Frontend currently calls `/shell`"), "README has outdated shell info");
});

// --- Print results ---

console.log("\n=== Rora Main V2 Confidence Checks ===\n");
for (const r of results) {
  const icon = r.status === "PASS" ? "+" : "X";
  console.log(`  [${icon}] ${r.name}${r.error ? ` — ${r.error}` : ""}`);
}
console.log(`\n  ${passed} passed, ${failed} failed, ${passed + failed} total\n`);

process.exit(failed > 0 ? 1 : 0);
