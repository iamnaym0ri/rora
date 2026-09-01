import { readFile, readdir } from "fs/promises";
import { fileURLToPath } from "url";
import path from "path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(backendRoot, "..");

const results = [];
let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (!condition) throw new Error(message || "Assertion failed");
}

function check(name, fn) {
  try {
    fn();
    results.push({ name, status: "PASS" });
    passed++;
  } catch (error) {
    results.push({ name, status: "FAIL", error: error.message });
    failed++;
  }
}

async function asyncCheck(name, fn) {
  try {
    await fn();
    results.push({ name, status: "PASS" });
    passed++;
  } catch (error) {
    results.push({ name, status: "FAIL", error: error.message });
    failed++;
  }
}

async function readRepoFile(...segments) {
  return await readFile(path.join(repoRoot, ...segments), "utf8");
}

async function listFilesRecursive(dirPath) {
  const entries = await readdir(dirPath, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listFilesRecursive(fullPath)));
    } else {
      files.push(fullPath);
    }
  }
  return files;
}

function normalizeRel(fullPath) {
  return path.relative(repoRoot, fullPath).split(path.sep).join("/");
}

function isConsoleExcluded(relPath) {
  return (
    relPath.startsWith("backend-logic/tests/") ||
    relPath.startsWith("backend-logic/node_modules/") ||
    relPath.includes("/scripts/") ||
    relPath.startsWith("backend-logic/priv-portal-dist/") ||
    relPath === "backend-logic/roraArch/contracts/__checks__.js"
  );
}

function countOccurrences(haystack, needle) {
  return haystack.split(needle).length - 1;
}

await asyncCheck("RLS migration inventory includes backend and Supabase copies for tables 016-037", async () => {
  const backendFiles = (await readdir(path.join(repoRoot, "backend-logic", "migrations"))).sort();
  const supabaseFiles = (await readdir(path.join(repoRoot, "supabase", "migrations"))).sort();

  const tables = [
    "rora",
    "user_profiles",
    "oauth_identities",
    "pending_signups",
    "email_verification_codes",
    "dm_threads",
    "dm_members",
    "main_message_threads",
    "main_message_participants",
    "verse_search_history",
    "rora_main_settings",
    "user_connectors",
    "inbox_events",
    "verse_activity_events",
    "user_presence",
    "verse_user_settings",
    "verse_boards",
    "verse_board_items",
    "saved_content",
    "call_sessions",
    "call_participants",
    "verse_chat_memberships",
  ];

  tables.forEach((table, index) => {
    const migrationNumber = String(index + 16).padStart(3, "0");
    const backendName = `${migrationNumber}_${table}_rls.sql`;
    const supabaseSequence = String(index + 16).padStart(6, "0");
    const supabaseName = `20260316${supabaseSequence}_${table}_rls.sql`;

    assert(backendFiles.includes(backendName), `Missing backend migration ${backendName}`);
    assert(supabaseFiles.includes(supabaseName), `Missing Supabase migration ${supabaseName}`);
  });
});

await asyncCheck("Critical RLS migrations contain owner-only and replacement policy logic", async () => {
  const roraSql = await readRepoFile("backend-logic", "migrations", "016_rora_rls.sql");
  assert(roraSql.includes("ENABLE ROW LEVEL SECURITY"), "016_rora_rls.sql should enable RLS");
  assert(roraSql.includes('"self_select"'), "016_rora_rls.sql should add own SELECT policy");
  assert(roraSql.includes('"self_update"'), "016_rora_rls.sql should add own UPDATE policy");
  assert(!roraSql.includes("FOR INSERT"), "016_rora_rls.sql should not grant authenticated INSERT");

  const settingsSql = await readRepoFile("backend-logic", "migrations", "031_verse_user_settings_rls.sql");
  assert(settingsSql.includes('DROP POLICY IF EXISTS "allow_all_select"'), "031 should drop legacy public select policy");
  assert(settingsSql.includes('"owner_select"'), "031 should add owner SELECT policy");
  assert(settingsSql.includes('"owner_insert"'), "031 should add owner INSERT policy");
  assert(settingsSql.includes('"owner_update"'), "031 should add owner UPDATE policy");

  const callSessionsSql = await readRepoFile("backend-logic", "migrations", "035_call_sessions_rls.sql");
  assert(callSessionsSql.includes("call_participants"), "035 should join call_participants for membership checks");
  assert(callSessionsSql.includes("get_app_user_id()"), "035 should use get_app_user_id()");
});

await asyncCheck("LiveKit webhook route uses express.raw before global JSON parsing", async () => {
  const serverJs = await readRepoFile("backend-logic", "server.js");
  const rawNeedle = 'app.use("/rora/main/calls/webhook", express.raw({ type: "application/json", limit: "2mb" }));';
  const jsonNeedle = 'app.use(express.json({ limit: "2mb" }));';

  const rawIndex = serverJs.indexOf(rawNeedle);
  const jsonIndex = serverJs.indexOf(jsonNeedle);

  assert(rawIndex >= 0, "server.js should mount express.raw on /rora/main/calls/webhook");
  assert(jsonIndex >= 0, "server.js should mount global express.json");
  assert(rawIndex < jsonIndex, "express.raw must be mounted before express.json");
  assert(!serverJs.includes("req.rawBody"), "server.js should not rely on the old rawBody verify hook");
});

await asyncCheck("LiveKit webhook verification requires Authorization and verified receiver path", async () => {
  const callService = await readRepoFile("backend-logic", "roraArch", "services", "callService.js");
  const handleSection = callService.slice(
    callService.indexOf("export async function handleWebhook"),
    callService.indexOf("async function processWebhookEvent")
  );

  assert(!handleSection.includes("LIVEKIT_WEBHOOK_SECRET"), "handleWebhook should not gate on LIVEKIT_WEBHOOK_SECRET");
  assert(handleSection.includes("if (!LK_API_KEY || !LK_API_SECRET)"), "handleWebhook should require API key and secret");
  assert(handleSection.includes("const authHeader = req.headers.authorization;"), "handleWebhook should read Authorization header");
  assert(handleSection.includes("if (!authHeader)"), "handleWebhook should reject missing Authorization");
  assert(handleSection.includes("new WebhookReceiver(LK_API_KEY, LK_API_SECRET)"), "handleWebhook should instantiate WebhookReceiver with API key/secret");
  assert(handleSection.includes("await receiver.receive(rawBody, authHeader)"), "handleWebhook should verify via receiver.receive(rawBody, authHeader)");
  assert(handleSection.includes("return await processWebhookEvent(event, res);"), "handleWebhook should only process verified events");
  assert(countOccurrences(handleSection, "return res.status(401).json({") >= 2, "handleWebhook should return 401 for both missing and invalid signatures");
});

await asyncCheck("Embed worker includes SafeSearch helpers, moderation SQL path, and batch counters", async () => {
  const worker = await readRepoFile("embed-worker", "rora_embed_worker.py");

  assert(worker.includes('GOOGLE_VISION_API_KEY = os.environ.get("GOOGLE_VISION_API_KEY", "").strip()'), "worker should read GOOGLE_VISION_API_KEY");
  assert(worker.includes("LIKELIHOOD_SCORE = {"), "worker should define LIKELIHOOD_SCORE");
  assert(worker.includes("def check_image_safety(image_url: str, api_key: str)"), "worker should define check_image_safety");
  assert(worker.includes("def evaluate_safety(annotation: Dict[str, Any])"), "worker should define evaluate_safety");
  assert(worker.includes("def extract_candidate_image_urls(media) -> List[str]"), "worker should define extract_candidate_image_urls");
  assert(worker.includes("safety_scanned = 0"), "worker should initialize safety_scanned");
  assert(worker.includes("safety_removed = 0"), "worker should initialize safety_removed");
  assert(worker.includes("safety_flagged = 0"), "worker should initialize safety_flagged");
  assert(worker.includes("safety_errors = 0"), "worker should initialize safety_errors");
  assert(worker.includes("if GOOGLE_VISION_API_KEY and image_urls:"), "worker should skip safety scanning for text-only posts");
  assert(worker.includes("UPSERT_MODERATION_SUBJECT_STATE_SQL"), "worker should upsert moderation_subject_state");
  assert(worker.includes("DONE_WITH_NOTE_SQL"), "worker should mark removed jobs done with a note");
  assert(worker.includes('if safety_action in ("remove", "review"):'), "worker should handle remove/review actions");
  assert(worker.includes("Removed by safety scanner:"), "worker should record removal note");
  assert(worker.includes("continue"), "worker should continue after auto-removal");
  assert(countOccurrences(worker, "top_aesthetics = []") >= 2, "worker should preserve the NOT NULL top_aesthetics contract without embeddings");
  assert(worker.includes('"safety_scanned": safety_scanned'), "worker batch log should include safety_scanned");
  assert(worker.includes('"safety_removed": safety_removed'), "worker batch log should include safety_removed");
  assert(worker.includes('"safety_flagged": safety_flagged'), "worker batch log should include safety_flagged");
  assert(worker.includes('"safety_errors": safety_errors'), "worker batch log should include safety_errors");
});

await asyncCheck("Backend console cleanup is complete outside approved exceptions", async () => {
  const backendFiles = await listFilesRecursive(path.join(repoRoot, "backend-logic"));
  const offenders = [];

  for (const fullPath of backendFiles) {
    if (!fullPath.endsWith(".js")) continue;
    const relPath = normalizeRel(fullPath);
    if (isConsoleExcluded(relPath)) continue;

    const content = await readFile(fullPath, "utf8");
    const lines = content.split(/\r?\n/);
    lines.forEach((line, index) => {
      if (/console\.(log|warn|error)\s*\(/.test(line)) {
        offenders.push(`${relPath}:${index + 1}`);
      }
    });
  }

  assert(offenders.length === 0, `Unexpected console usage remains:\n${offenders.join("\n")}`);
});

await asyncCheck("Main content delete flow is wired through controller, service, model, and profile UI", async () => {
  const controller = await readRepoFile("backend-logic", "roraArch", "mainController.js");
  const service = await readRepoFile("backend-logic", "roraArch", "services", "mainContentService.js");
  const model = await readRepoFile("backend-logic", "roraArch", "models", "mainContentModel.js");
  const profileSection = await readRepoFile("rora-frontend", "src", "main", "sections", "ProfileSection.jsx");

  assert(controller.includes('router.post("/content/delete-batch"'), "mainController should expose batch delete route");
  assert(controller.includes('router.delete("/content/:postId"'), "mainController should expose single delete route");
  assert(service.includes("export async function deleteContent("), "mainContentService should implement single delete");
  assert(service.includes("export async function deleteContentBatch("), "mainContentService should implement batch delete");
  assert(model.includes("export async function deleteOwnedMainContent("), "mainContentModel should implement owner delete cleanup");
  assert(model.includes('.from("saved_content")'), "mainContentModel delete should clean saved_content rows");
  assert(model.includes('.from("rora_post_likes")'), "mainContentModel delete should clean likes");
  assert(model.includes('.from("rora_comments")'), "mainContentModel delete should clean comments");
  assert(profileSection.includes("Delete posts"), "ProfileSection should expose desktop delete entry");
  assert(profileSection.includes("/rora/main/content/delete-batch"), "ProfileSection should call batch delete endpoint");
  assert(profileSection.includes("Delete this"), "ProfileSection should expose tablet delete prompt");
});

await asyncCheck("Backer badge feature is wired through auth, cockpit, and shared UI", async () => {
  const backerContract = await readRepoFile("backend-logic", "roraArch", "contracts", "backerBadge.js");
  const sessionContract = await readRepoFile("backend-logic", "roraArch", "contracts", "sessionUser.js");
  const signupSchema = await readRepoFile("backend-logic", "roraArch", "schemas", "signupCompleteProfileSchema.js");
  const registerSchema = await readRepoFile("backend-logic", "roraArch", "schemas", "registerSchema.js");
  const mainController = await readRepoFile("backend-logic", "roraArch", "mainController.js");
  const cockpitContract = await readRepoFile("backend-logic", "roraArch", "contracts", "subaccountCockpit.js");
  const registerPage = await readRepoFile("rora-frontend", "src", "pages", "Register.jsx");
  const registerCompletePage = await readRepoFile("rora-frontend", "src", "pages", "RegisterComplete.jsx");
  const badgeComponent = await readRepoFile("rora-frontend", "src", "components", "BackerBadge.jsx");
  const overviewSection = await readRepoFile("rora-frontend", "src", "main", "sections", "OverviewSection.jsx");
  const profileSection = await readRepoFile("rora-frontend", "src", "main", "sections", "ProfileSection.jsx");
  const verseSettingsPage = await readRepoFile("rora-frontend", "src", "main", "verseSettings", "VerseSettingsPage.jsx");
  const verseJoinedManager = await readRepoFile("rora-frontend", "src", "main", "verseSettings", "components", "VerseJoinedManager.jsx");
  const rendererFamilies = await readRepoFile("rora-frontend", "src", "main", "components", "renderers", "RendererFamilies.jsx");
  const aestheticProfile = await readRepoFile("rora-frontend", "src", "blocks", "features", "grunge", "AestheticProfile.jsx");
  const aestheticProfileExpanded = await readRepoFile("rora-frontend", "src", "blocks", "features", "grunge", "AestheticProfileExpandedBlock.jsx");
  const profilePrivacy = await readRepoFile("backend-logic", "roraArch", "contracts", "profilePrivacy.js");
  const authOnboardingService = await readRepoFile("backend-logic", "roraArch", "services", "authOnboardingService.js");
  const identityService = await readRepoFile("backend-logic", "roraArch", "services", "identityService.js");
  const starterVerseService = await readRepoFile("backend-logic", "roraArch", "services", "starterVerseService.js");

  assert(backerContract.includes('KICKSTARTER_BACKER_BADGE_TIER = "kickstarter_gradient"'), "backerBadge contract should define the Kickstarter tier");
  assert(backerContract.includes("validateKickstarterBackerKey"), "backerBadge contract should validate backer keys");
  assert(sessionContract.includes("isBacker"), "sessionUser contract should expose isBacker");
  assert(sessionContract.includes("backerBadgeTier"), "sessionUser contract should expose backerBadgeTier");
  assert(signupSchema.includes("backerKey"), "signupCompleteProfileSchema should accept backerKey");
  assert(registerSchema.includes("backerKey"), "registerSchema should accept backerKey");
  assert(mainController.includes('const PROFILE_USER_SELECT = "id, username, name, is_backer, backer_badge_tier, backer_badge_granted_at, backer_badge_source"'), "mainController should fetch main-profile badge columns");
  assert(mainController.includes('router.post("/cockpit/backer-badge"'), "mainController should expose the cockpit backer badge route");
  assert(cockpitContract.includes("setBackerBadgeVisibility"), "subaccountCockpit should update per-subaccount badge visibility");
  assert(registerPage.includes("Backer key"), "Register page should render the renamed backer field");
  assert(registerPage.includes("Thank you for your support :)"), "Register page should use the backer key placeholder");
  assert(registerCompletePage.includes("Backer key"), "RegisterComplete page should render the renamed backer field");
  assert(registerCompletePage.includes("Thank you for your support :)"), "RegisterComplete page should use the backer key placeholder");
  assert(badgeComponent.includes("UsernameWithBadge"), "BackerBadge component should export UsernameWithBadge");
  assert(!overviewSection.includes("Show Backer Badge"), "OverviewSection should no longer render the badge visibility toggle");
  assert(profileSection.includes("<UsernameWithBadge"), "ProfileSection should render the badge in the main profile header");
  assert(profileSection.includes("profileHeaderBadgeState"), "ProfileSection should merge self-profile badge state from the current session");
  assert(verseSettingsPage.includes('axios.get("/rora/main/cockpit")'), "VerseSettingsPage should load joined subaccounts for backer badge controls");
  assert(verseJoinedManager.includes("Backer badge visibility"), "VerseJoinedManager should render the verse badge manager");
  assert(verseJoinedManager.includes("Verse subaccount"), "VerseJoinedManager should render the backer badge verse selector");
  assert(verseJoinedManager.includes("UsernameWithBadge"), "VerseJoinedManager should preview the badge next to the verse username");
  assert(rendererFamilies.includes("<UsernameWithBadge"), "RendererFamilies should show the badge on subaccount identity cards");
  assert(aestheticProfile.includes("<UsernameWithBadge"), "AestheticProfile should show the badge on verse profiles");
  assert(aestheticProfileExpanded.includes("<UsernameWithBadge"), "AestheticProfileExpandedBlock should show the badge on expanded verse profiles");
  assert(profilePrivacy.includes("shouldShowBackerBadge"), "Profile aggregation should expose badge visibility state");
  assert(authOnboardingService.includes("ensureStarterVerseMemberships"), "Auth onboarding should bootstrap starter verse memberships");
  assert(identityService.includes("ensureStarterVerseMemberships"), "Legacy register flow should bootstrap starter verse memberships");
  assert(starterVerseService.includes('.eq("is_predefined", true)'), "Starter verse service should source predefined verses");
});

await asyncCheck("Login UX hardening distinguishes missing accounts and avoids auth-route next loops", async () => {
  const identityService = await readRepoFile("backend-logic", "roraArch", "services", "identityService.js");
  const loginPage = await readRepoFile("rora-frontend", "src", "pages", "Login.jsx");
  const appCss = await readRepoFile("rora-frontend", "src", "App.css");

  assert(identityService.includes('code: "account_not_found"'), "identityService login should return account_not_found for missing users");
  assert(loginPage.includes("resolvePostAuthPath"), "Login page should sanitize post-auth next targets");
  assert(loginPage.includes("auth-entry-password-toggle"), "Login page should render a password visibility toggle");
  assert(appCss.includes(".auth-entry-password-toggle"), "Auth CSS should style the password visibility toggle");
});

console.log("\n=== Final Security Hardening Confidence Checks ===\n");
for (const result of results) {
  const icon = result.status === "PASS" ? "+" : "X";
  console.log(`  [${icon}] ${result.name}${result.error ? ` - ${result.error}` : ""}`);
}
console.log(`\n  ${passed} passed, ${failed} failed, ${passed + failed} total\n`);

process.exit(failed > 0 ? 1 : 0);
