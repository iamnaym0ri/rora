/**
 * Onboarding — the Rora Main tutorial's lifecycle and the first-steps list.
 *
 * Pure: no database, no request. `services/onboardingService.js` loads the
 * facts and persists the record; everything that DECIDES lives here so the
 * contract test can pin it (`npm run test:onboarding`).
 *
 * STORAGE
 * The record lives at `rora_main_settings.settings.onboarding.tutorial`
 * (declared serviceOwned in mainSettingsSchema.js — a plain settings PATCH
 * may not write it). No table, no migration.
 *
 * WHO SEES THE TOUR BY ITSELF
 * Accounts created on or after the auto-start date, until they start, skip or
 * finish it. Existing accounts are never ambushed by a tour of a product they
 * already use; anyone can still take it from the menu. A tour left part-way
 * (`active`) is offered again on the next visit, whoever started it. An
 * operator can offer it afresh to one existing account (`offeredAt`, written
 * by scripts/offerTutorial.mjs): that account then gets the new-account
 * welcome, on every device, until it answers again.
 *
 * WHY ACTIONS, NOT A STATUS FIELD
 * The client says what happened ("start", "step", "skip", "complete"), tagged
 * with the id of the run it happened in. A tab left open on step 4 of an old
 * run cannot rewind a tour another tab finished: its run id no longer
 * matches, so its step is ignored. `completed` is never downgraded to
 * `skipped`, and a new run only begins with an explicit "start".
 *
 * TASKS ARE OBSERVED, NEVER CLICKED
 * Each first step is derived from the real thing (an owned Verse, a
 * membership, a friendship or friend request, an invite or referral link, a
 * profile picture or bio). A read that fails reports `done: null` — "not
 * measured" — which the client shows as still open. It never guesses done.
 *
 * EVERY FIRST STEP IS CELEBRATED ONCE
 * `celebrated` lists the steps whose completion this person has already been
 * congratulated for (or that were done before the list ever appeared, which
 * the client acknowledges in one silent baseline — `null` means that baseline
 * has not been taken yet). It lives here, not in a browser, so a step finished
 * inside a Verse or on another device is still celebrated on the next visit
 * to Main — and never twice.
 *
 * THE LIST LEAVES ONLY TWO WAYS
 * When every step is done it gets one last celebration and
 * `checklistFinishedAt` is stamped: gone for good. Before that, only the
 * person's own setting (`platform.showFirstSteps`, in Settings) hides it;
 * closing the list merely folds it into its button.
 */

export const ONBOARDING_TUTORIAL_VERSION = 1;

export const TUTORIAL_STATUSES = Object.freeze(["active", "skipped", "completed"]);

export const ONBOARDING_ACTIONS = Object.freeze([
  "start",
  "step",
  "skip",
  "complete",
  "acknowledge-tasks",
  "finish-checklist",
  // Sent by builds from before the list moved to Settings. Still accepted (a
  // cached tab must not get a 400) and still recorded, but no longer read:
  // `platform.showFirstSteps` is what hides the list now.
  "dismiss-checklist",
  "restore-checklist",
]);

/** Must match rora-frontend/src/main/tutorial/tutorialTasks.js (contract-tested). */
export const ONBOARDING_TASK_KEYS = Object.freeze([
  "join-verse",
  "create-verse",
  "add-friend",
  "invite-to-verse",
  "setup-profile",
]);

/**
 * Every new account is placed in the starter Verse at signup
 * (services/starterVerseService.js, STARTER_VERSE_KEYS). Being put somewhere
 * is not joining it, so the starter never completes "Join a Verse".
 */
export const STARTER_VERSE_KEYS = Object.freeze(["aesthetics", "aesthetic"]);

/** The day the tour started opening by itself for new accounts. */
export const TUTORIAL_AUTO_START_SINCE = "2026-09-18T00:00:00.000Z";

/** Verse statuses that count as "you made one" (an archived Verse was still made). */
export const OWNED_VERSE_STATUSES = Object.freeze(["active", "archived"]);

const RUN_ID = /^[a-z0-9][a-z0-9-]{7,63}$/i;
const STEP_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const EMPTY_BIO_VALUES = new Set(["", "add bio"]);

/** The task keys in `value` that exist, once each, in the list's own order. */
function knownTaskKeys(value) {
  if (!Array.isArray(value)) return [];
  const given = new Set(value.filter((key) => typeof key === "string"));
  return ONBOARDING_TASK_KEYS.filter((key) => given.has(key));
}

function isoOrNull(value) {
  if (typeof value !== "string" || !value) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

export function isValidRunId(value) {
  return typeof value === "string" && RUN_ID.test(value);
}

export function isValidStepId(value) {
  return typeof value === "string" && STEP_ID.test(value);
}

/** The stored record, in a known shape whatever was (or was not) stored. */
export function normalizeTutorialRecord(raw) {
  const source = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const status = TUTORIAL_STATUSES.includes(source.status) ? source.status : null;
  return {
    version: ONBOARDING_TUTORIAL_VERSION,
    status,
    runId: isValidRunId(source.runId) ? source.runId : null,
    stepId: status === "active" && isValidStepId(source.stepId) ? source.stepId : null,
    startedAt: isoOrNull(source.startedAt),
    finishedAt: isoOrNull(source.finishedAt),
    updatedAt: isoOrNull(source.updatedAt),
    checklistDismissed: source.checklistDismissed === true,
    offeredAt: isoOrNull(source.offeredAt),
    // null: the baseline has not been taken. []: taken, nothing done yet.
    celebrated: Array.isArray(source.celebrated) ? knownTaskKeys(source.celebrated) : null,
    checklistFinishedAt: isoOrNull(source.checklistFinishedAt),
  };
}

/**
 * The tour offered afresh, as if the account were new: no answer, no run,
 * the first-steps list back, and `offeredAt` so every device — including one
 * that remembers answering before — opens the welcome again. Operator-only
 * (scripts/offerTutorial.mjs); no client action can reach it.
 *
 * The first steps start over too. By default the steps this person has
 * already done are acknowledged silently when the list next appears (nobody is
 * congratulated for last year's profile picture); `celebrateDone` opens the
 * list with an empty baseline instead, so every finished step is celebrated —
 * how an existing account previews what a newcomer will see.
 */
export function offerTutorialRecord(record, now = new Date(), { celebrateDone = false } = {}) {
  const current = normalizeTutorialRecord(record);
  const at = now.toISOString();
  return {
    ...current,
    status: null,
    runId: null,
    stepId: null,
    startedAt: null,
    finishedAt: null,
    checklistDismissed: false,
    celebrated: celebrateDone ? [] : null,
    checklistFinishedAt: null,
    offeredAt: at,
    updatedAt: at,
  };
}

/**
 * Apply one client action to a record.
 *
 * Returns `{ record, changed }`. `changed` is false when the action means
 * nothing now — a stale run, a repeated step, a redundant dismissal — so the
 * caller skips the write entirely instead of re-saving the same document.
 */
export function applyTutorialAction(record, input, now = new Date()) {
  const current = normalizeTutorialRecord(record);
  const next = nextTutorialRecord(current, input, now);
  return { record: next, changed: next !== current };
}

// Returns `current` itself when nothing changes.
function nextTutorialRecord(current, input, now) {
  const action = input?.action;
  const runId = input?.runId;
  const stepId = input?.stepId;
  const at = now.toISOString();
  const sameRun = Boolean(runId) && runId === current.runId;

  switch (action) {
    case "start": {
      if (!isValidRunId(runId) || !isValidStepId(stepId)) return current;
      if (current.status === "active" && sameRun) {
        return current.stepId === stepId ? current : { ...current, stepId, updatedAt: at };
      }
      return {
        ...current,
        status: "active",
        runId,
        stepId,
        startedAt: at,
        finishedAt: null,
        updatedAt: at,
      };
    }
    case "step": {
      if (current.status !== "active" || !sameRun || !isValidStepId(stepId)) return current;
      if (current.stepId === stepId) return current;
      return { ...current, stepId, updatedAt: at };
    }
    case "skip": {
      if (!isValidRunId(runId)) return current;
      // Skipping from the welcome card, before any run was recorded.
      if (current.status === null) {
        return { ...current, status: "skipped", runId, stepId: null, finishedAt: at, updatedAt: at };
      }
      if (current.status !== "active" || !sameRun) return current;
      return { ...current, status: "skipped", stepId: null, finishedAt: at, updatedAt: at };
    }
    case "complete": {
      if (!isValidRunId(runId)) return current;
      const fromWelcome = current.status === null;
      if (!fromWelcome && !(current.status === "active" && sameRun)) return current;
      // Finishing always brings the first-steps list back: the finale promises it.
      return {
        ...current,
        status: "completed",
        runId: fromWelcome ? runId : current.runId,
        stepId: null,
        finishedAt: at,
        updatedAt: at,
        checklistDismissed: false,
      };
    }
    case "acknowledge-tasks": {
      // Idempotent union; an empty list still takes the baseline.
      const known = knownTaskKeys([...(current.celebrated || []), ...knownTaskKeys(input?.taskKeys)]);
      if (current.celebrated && known.length === current.celebrated.length) return current;
      return { ...current, celebrated: known, updatedAt: at };
    }
    case "finish-checklist": {
      if (current.checklistFinishedAt) return current;
      // The last celebration has been shown: only when every step really has
      // been acknowledged, so a confused client cannot make the list vanish.
      const known = knownTaskKeys([...(current.celebrated || []), ...knownTaskKeys(input?.taskKeys)]);
      if (known.length !== ONBOARDING_TASK_KEYS.length) return current;
      return { ...current, celebrated: known, checklistFinishedAt: at, updatedAt: at };
    }
    case "dismiss-checklist":
      return current.checklistDismissed ? current : { ...current, checklistDismissed: true, updatedAt: at };
    case "restore-checklist":
      return current.checklistDismissed ? { ...current, checklistDismissed: false, updatedAt: at } : current;
    default:
      return current;
  }
}

/** The configured auto-start date, or the built-in one when unset or invalid. */
export function resolveAutoStartSince(env = process.env) {
  const configured = Date.parse(String(env?.RORA_TUTORIAL_AUTO_START_SINCE || ""));
  return new Date(Number.isFinite(configured) ? configured : Date.parse(TUTORIAL_AUTO_START_SINCE));
}

/** Should the client open the tour (or offer to resume it) by itself? */
export function isTutorialEligible(record, accountCreatedAt, since = resolveAutoStartSince()) {
  const current = normalizeTutorialRecord(record);
  if (current.status === "active") return true;
  if (current.status !== null) return false;
  if (current.offeredAt) return true;
  const created = Date.parse(String(accountCreatedAt || ""));
  if (!Number.isFinite(created)) return false;
  return created >= since.getTime();
}

// ─── First-step facts ────────────────────────────────────────────────────

function normalizedKey(value) {
  return String(value || "").trim().toLowerCase();
}

/**
 * Has this person joined a Verse of their own choosing?
 *
 * Two populations, because Rora has two kinds of Verse:
 *   - self-verses record joins in `verse_memberships`; the person's own Verses
 *     (owner) and the starter do not count;
 *   - founder Verses record joins as a `verse_sub_accounts` row keyed by
 *     versetype, often with no membership row at all.
 * Returns null when neither read answered.
 */
export function hasJoinedVerse({ userId, memberships, subaccounts, predefinedKeys }) {
  const viewer = Number(userId);
  const starters = new Set(STARTER_VERSE_KEYS);
  let answered = false;

  if (Array.isArray(memberships)) {
    answered = true;
    const joined = memberships.some((row) => {
      const verse = row?.verse;
      if (!verse || verse.status !== "active") return false;
      if (Number(verse.owner_user_id) === viewer) return false;
      if (verse.is_predefined === true && starters.has(normalizedKey(verse.template_key))) return false;
      return true;
    });
    if (joined) return true;
  }

  if (Array.isArray(subaccounts) && predefinedKeys instanceof Set) {
    answered = true;
    const joined = subaccounts.some((row) => {
      const key = normalizedKey(row?.versetype);
      return predefinedKeys.has(key) && !starters.has(key);
    });
    if (joined) return true;
  }

  return answered ? false : null;
}

/** A picture other than the enforced default, or a bio other than the placeholder. */
export function isProfileCustomized(profile, defaultPictureUrl) {
  if (!profile || typeof profile !== "object") return false;
  const picture = String(profile.profile_picture || "").trim();
  const bio = String(profile.bio || "").trim();
  const customPicture = Boolean(picture) && picture !== String(defaultPictureUrl || "").trim();
  const customBio = !EMPTY_BIO_VALUES.has(bio.toLowerCase());
  return customPicture || customBio;
}

function fact(value) {
  return value === true || value === false ? value : null;
}

/**
 * The task map the client renders. `facts` holds one boolean-or-null per
 * observation; any null stays null ("not measured") rather than becoming a
 * confident false.
 */
export function deriveTaskState(facts = {}) {
  const either = (a, b) => {
    const x = fact(a);
    const y = fact(b);
    if (x === true || y === true) return true;
    if (x === null || y === null) return null;
    return false;
  };
  return {
    "join-verse": { done: fact(facts.joinedVerse) },
    "create-verse": { done: fact(facts.ownsVerse) },
    "add-friend": { done: either(facts.hasFriend, facts.sentFriendRequest) },
    "invite-to-verse": { done: either(facts.sentInvite, facts.sharedReferral) },
    "setup-profile": { done: fact(facts.profileCustomized) },
  };
}

/**
 * Are the first-step facts worth reading on this GET? Only when something can
 * show them: a tour about to open (or resume), or an answered tour whose list
 * is still in play (not finished, not switched off in Settings). Everyone
 * else — most existing accounts — costs one settings read instead of ten. A
 * client that is showing the list asks explicitly (`?include=tasks`), which
 * also covers the moment right after a tour ends, before the server has heard
 * about it.
 */
export function shouldObserveTasks(record, eligible = false, requested = false, showFirstSteps = true) {
  if (requested === true || eligible === true) return true;
  const current = normalizeTutorialRecord(record);
  if (current.status === "active") return true;
  if (current.checklistFinishedAt || showFirstSteps === false) return false;
  return current.status === "skipped" || current.status === "completed";
}

/** The person's own switch for the list (Settings → Platform). On unless they turned it off. */
export function readShowFirstSteps(settings) {
  return settings?.platform?.showFirstSteps !== false;
}

/** GET/PATCH /rora/main/onboarding response body. */
export function buildOnboardingPayload({ record, eligible = false, tasks = null, showFirstSteps = true }) {
  const current = normalizeTutorialRecord(record);
  const body = {
    version: ONBOARDING_TUTORIAL_VERSION,
    tutorial: {
      status: current.status || "unseen",
      runId: current.runId,
      stepId: current.stepId,
      eligible: eligible === true,
      version: current.version,
      offeredAt: current.offeredAt,
    },
    checklist: {
      // Hidden by the person's own setting — nothing else hides an unfinished list.
      dismissed: showFirstSteps === false,
      finished: Boolean(current.checklistFinishedAt),
      celebrated: current.celebrated,
    },
  };
  if (tasks) body.tasks = tasks;
  return body;
}
