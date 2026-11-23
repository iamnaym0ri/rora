import { callHistoryQuery, callStateQuery, validateCallQuery } from './schemas/callReadSchema.js';
import { orderVerseCollection } from "./contracts/verseCollectionOrder.js";
import { PROFILE_VERSE_PIN_LIMIT } from "./contracts/profileVerseLibrary.js";
import { screenTextBeforeWrite, clientOperationReceipt, lookIntoOperationReceipt } from "../middlewares/textScreeningGate.js";
import { takedownRequestSchema, takedownLookupSchema } from "./schemas/takedownRequestSchema.js";
import * as takedownRequests from "./services/takedownRequestService.js";
import { storeAgeSignalSchema } from "./contracts/storeAgeSignal.js";
import * as accountAgeSignals from "./services/accountAgeSignalService.js";
import { getFeedShareRecipients } from "./services/feedShareRecipientsService.js";
import { authorizeMainMessageUpload, stageMainMessageAttachment, getMainMessageAttachmentStatus } from './services/mainMessageAttachments.js';
import { getOperationResult, cancelOperationRequest } from "./reliability/operationService.js";
import { pendingProfileView, profileSlotState } from "./services/profileMediaAdmission.js";
import { mainPostAudience, restrictMainPostQuery } from "./contracts/mainPostAudience.js";
import {discordScopes,mayShowDiscordImport,mobileDiscordImportRequested} from "./contracts/discordImport.js";
import { GOOGLE_AUTHORIZATION_OPTIONS, googleSignInScopes } from "./contracts/providerSignup.js";
import { assertProviderSignupStart, screenSignupBirthday } from "./services/signupEligibilityService.js";
import { COUNTRY_NOT_AVAILABLE, countryGateDecision } from "./contracts/signupRegions.js";
import { versionPolicyProbe } from "./contracts/appVersion.js";
import { heldTextReadHandler, heldTextItemHandler, heldTextWithdrawHandler, heldTextOperationHandler } from "../moderationArch/textSafety/heldTextService.js";
import { confirmSignInRegion } from "./services/regionGateService.js";
import express from "express";
import { upload, uploadProfileImages, uploadGroupAvatar } from "../middlewares/multer.js";
import { makeComposerStageHandlers } from "../shared/composerStageHttp.js";
import { authorizeMainComposer } from "../verseArch/media/composerStageAuthority.js";
import { messageUploadTransport } from "../middlewares/messageUploadTransport.js";
import requireAuth from "../middlewares/requireAuth.js";
// REFINEMENT List 02 S2: strong ETag + 304 for the semi-permanent JSON reads.
import { revalidatedJson, revalidatedJsonWithout } from "../middlewares/revalidatedJson.js";
import checkHeaders from "../middlewares/checkHeaders.js";
import { rateLimitKeyed } from "../shared/rateLimit.js";
import { projectMediaDeep } from "../mediaArch/mediaProjection.js";

// Rate limit middleware factory
function rateLimit(prefix, windowSec, limit) {
  return async (req, res, next) => {
    const userId = req.session?.user?.id || req.user?.id;
    if (!userId) return next();
    const { allowed } = await rateLimitKeyed({ key: `${prefix}:${userId}`, windowSec, limit });
    if (!allowed) return res.status(429).json({ error: "Too many requests" });
    next();
  };
}

async function isDormantAccount(userId) {
  try {
    return Boolean(await accountLifecycleModel.findActiveDeactivation(Number(userId)));
  } catch (error) {
    const code = String(error?.code || "").toUpperCase();
    const message = String(error?.message || "").toLowerCase();
    if (code === "42P01" || code === "PGRST205" || message.includes("account_deactivation_requests")) return false;
    throw error;
  }
}

// Domain services
import * as identity from "./services/identityService.js";
import * as social from "./services/socialService.js";
import * as feed from "./services/feedService.js";
import { listProfileMainPosts } from "./services/profileMainPostsService.js";
import * as messaging from "./services/messagingService.js";
import { postThreadTyping } from "./services/messageTypingService.js";
import * as settings from "./services/settingsService.js";
import * as aiSetupConsent from "./services/aiSetupConsentService.js";
import { aiSetupConsentSchema } from "./schemas/aiSetupConsentSchema.js";
import * as accountSecurity from "./services/accountSecurityService.js";
import * as accountDeletion from "./services/accountDeletionService.js";
import * as accountLifecycle from "./services/accountLifecycleService.js";
import * as accountLifecycleModel from "./models/accountLifecycleModel.js";
import * as verseOwnership from "./services/verseOwnershipService.js";
import * as legalConsent from "./services/legalConsentService.js";
import * as backerAds from "./services/backerAdsService.js";
import * as verseHub from "./services/verseHubService.js";
import * as inbox from "./services/inboxService.js";
import * as push from "../pushArch/pushRegistrationService.js";
import * as accountDevices from "./services/accountDevices.js";
import * as pushDisplay from "../pushArch/pushDisplayService.js";
import { endSessionStreams } from "../realtimeArch/realtimeSessions.js";
import * as onboarding from "./services/onboardingService.js";

// Foundation services (redesign prep)
import * as verseLike from "./services/verseLikeService.js";
import * as lookInto from "./services/lookIntoService.js";
import * as contentDelivery from "./services/contentDeliveryService.js";
import { searchProfileShareRecipients } from "./services/profileShareRecipientsService.js";
import { resolveInstanceSettingFlags } from "./services/feedInstancePlan.js";
import * as savedContent from "./services/savedContentService.js";
import * as friendsCorner from "./services/friendsCornerService.js";
import * as feedInteraction from "./services/feedInteractionService.js";
import * as profileVerseLibrary from "./services/profileVerseLibraryService.js";
import * as verseEngagement from "./services/verseEngagementService.js";
import * as verseShareCard from "./services/verseShareCard.js";
import * as verseJoinRequest from "./services/verseJoinRequestService.js";

// V1 Main Content Domain
import * as mainContent from "./services/mainContentService.js";

// V1 Recommender event ingestion
import * as verseEvent from "./services/verseEventService.js";

// Zod validation
import { validate } from "../middlewares/validate.js";
import { registerSchema } from "./schemas/registerSchema.js";
import { loginSchema } from "./schemas/loginSchema.js";
import { createContentSchema } from "./schemas/createContentSchema.js";
import { sendMessageSchema, sendStagedMessageSchema } from "./schemas/sendMessageSchema.js";
import {
  mainMessageEditSchema,
  mainMessageDeleteSchema,
  mainMessageForwardSchema,
} from "./schemas/mainMessageMutationSchema.js";
import { friendRequestSchema } from "./schemas/friendRequestSchema.js";
import { createSubaccountSchema } from "./schemas/createSubaccountSchema.js";
import { updateProfileSchema } from "./schemas/updateProfileSchema.js";
import { signupStartSchema } from "./schemas/signupStartSchema.js";
import { signupVerifyEmailSchema } from "./schemas/signupVerifyEmailSchema.js";
import { signupCompleteProfileSchema } from "./schemas/signupCompleteProfileSchema.js";
import { oauthCompleteProfileSchema, oauthPendingSignupSchema } from "./schemas/oauthCompleteProfileSchema.js";
import { completeBirthdaySchema } from "./schemas/birthdaySchema.js";
import { completeBirthday } from "./services/birthdayService.js";
import { disconnectProviderSchema } from "./schemas/disconnectProviderSchema.js";
import { legacyUploadSchema } from "./schemas/legacyUploadSchema.js";
import { verseHubEventSchema } from "./schemas/verseHubEventSchema.js";
import { createInteractionSchema } from "./schemas/createInteractionSchema.js";
import { createInteractionV2Schema } from "./schemas/createInteractionV2Schema.js";
import { commentEditSchema } from "./schemas/commentMutationSchema.js";
import { deleteContentBatchSchema } from "./schemas/deleteContentBatchSchema.js";
import { shareContentSchema } from "./schemas/shareContentSchema.js";
import { externalShareSchema } from "./schemas/externalShareSchema.js";
import { profileVerseCommentSchema } from "./schemas/profileVerseCommentSchema.js";
import { postCounts } from "./services/postCountsService.js";
import { profileVerseCommentEditSchema } from "./schemas/profileVerseCommentMutationSchema.js";
import { profileVersePublicationSchema } from "./schemas/profileVersePublicationSchema.js";
import { verseJoinRequestSchema } from "./schemas/verseJoinRequestSchema.js";
import { createThreadSchema } from "./schemas/createThreadSchema.js";
import { sendLookIntoMessageSchema } from "./schemas/sendLookIntoMessageSchema.js";
import { sendStagedLookIntoMessage, getStagedLookIntoMessageStatus } from "./services/stagedLookIntoMessage.js";
import { authorizeLookIntoMessageUpload, stageLookIntoMessageAttachment, getLookIntoMessageAttachmentStatus } from "./services/lookIntoMessageAttachments.js";
import { replyVerseDmSchema } from "./schemas/replyVerseDmSchema.js";
import { joinVerseSchema } from "./schemas/joinVerseSchema.js";
import { linkConnectorSchema } from "./schemas/linkConnectorSchema.js";
import { unlinkConnectorSchema } from "./schemas/unlinkConnectorSchema.js";
import { cockpitDefaultSchema } from "./schemas/cockpitDefaultSchema.js";
import { cockpitPinSchema } from "./schemas/cockpitPinSchema.js";
import { cockpitDeactivateSchema } from "./schemas/cockpitDeactivateSchema.js";
import { cockpitReactivateSchema } from "./schemas/cockpitReactivateSchema.js";
import { cockpitSlotsSchema } from "./schemas/cockpitSlotsSchema.js";
import { cockpitBackerBadgeSchema } from "./schemas/cockpitBackerBadgeSchema.js";
import { backerRedeemSchema } from "./schemas/backerRedeemSchema.js";
import { redeemClaimCode, redeemBackerClaim } from "./contracts/backerClaimCode.js";
import { resolveSignupMode, resolveWaitlistUrl } from "./contracts/systemSettings.js";
import { presenceStatusSchema } from "./schemas/presenceStatusSchema.js";
import { presenceBatchSchema } from "./schemas/presenceBatchSchema.js";
import { createCallSchema } from "./schemas/createCallSchema.js";
import { callSessionSchema } from "./schemas/callSessionSchema.js";
import { callTokenSchema } from "./contracts/callSetup.js";
import { pullUserSchema } from "./schemas/pullUserSchema.js";
import { notificationsSchema } from "./schemas/notificationsSchema.js";
import { updateTagSchema } from "./schemas/updateTagSchema.js";
import { removeSchema } from "./schemas/removeSchema.js";
import { cancelFriendRequestSchema } from "./schemas/cancelFriendRequestSchema.js";
import { inboxReadSchema } from "./schemas/inboxReadSchema.js";
import { inboxDismissSchema } from "./schemas/inboxDismissSchema.js";
import { inboxDismissBatchSchema } from "./schemas/inboxDismissBatchSchema.js";
import { inboxActionSchema } from "./schemas/inboxActionSchema.js";
import {
  pushRegisterSchema, pushDetachSchema, pushPreferencesSchema, pushResolveSchema,
} from "./schemas/pushSchemas.js";
import { updateSettingsSchema } from "./schemas/updateSettingsSchema.js";
import { onboardingUpdateSchema } from "./schemas/onboardingSchema.js";
import { changeUsernameSchema } from "./schemas/changeUsernameSchema.js";
import { requestEmailChangeSchema } from "./schemas/requestEmailChangeSchema.js";
import { confirmEmailChangeSchema } from "./schemas/confirmEmailChangeSchema.js";
import {
  changePasswordSchema,
  requestPasswordResetSchema,
  confirmPasswordResetSchema,
  twoFactorCodeSchema,
  disableTwoFactorSchema,
  requestDeletionSchema,
  requestDeactivationSchema,
  transferVerseSchema,
  transferVersesSchema,
} from "./schemas/accountSecuritySchemas.js";

// Overview & bridge services (overview/message foundation pass)
import * as overview from "./services/overviewService.js";
import * as verseBridge from "./services/verseBridgeService.js";
import * as subaccountContent from "./services/subaccountContentService.js";
import * as calls from "./services/callService.js";

// Profile Display Bar services
import * as verseActivity from "./services/verseActivityService.js";
import * as friendActivity from "./services/friendActivityService.js";
import { withEffectiveActivityPrivacy } from "./services/profileActivityPrivacyService.js";
import * as spotifyConnector from "./services/spotifyConnectorService.js";

// GIF Proxy
import * as gifProxy from "./services/gifProxyService.js";

// Auth Onboarding (OAuth + Email Verification)
import * as authOnboarding from "./services/authOnboardingService.js";
import { getOAuthLinkContext, cancelOAuthAccountLink } from "./services/oauthAccountLinkService.js";
import passport from "./services/passportSetup.js";
import { OAuthStateStore } from "./contracts/oauthStateStore.js";
import { mobileTrialRouter, prepareMobileTrialOAuth, captureMobileTrialCallback } from "../mobileArch/mobileTrial.js";
import { appleAvailability, requireAppleReady } from "./contracts/appleReadiness.js";
import { authProvidersProjection } from "./contracts/authProviderAvailability.js";

// Contract services (direct contract endpoints)
import * as cockpit from "./contracts/subaccountCockpit.js";
import * as presence from "./contracts/presenceContract.js";
import * as connectors from "./contracts/connectorContract.js";
import { discordAvatarNeedsImport, importDiscordAvatarForUser } from "./services/discordAvatarImport.js";
import { getAllVerseMetadata, getVerseMetadata, getBrowsableVerses, getBrowseStats, getAllBrowseStats, bumpCacheBuster } from "./contracts/verseMetadataRegistry.js";
import { resolveVerseVisuals } from "../shared/storageUrl.js";
import { getPanelsForVerse, getRegisteredVerseKeys } from "./contracts/statePanelRegistry.js";
import {
  buildAggregatedProfile,
  getViewerRelation,
  isFieldVisible,
  projectProfileFriendIdsForViewer,
} from "./contracts/profilePrivacy.js";
import { resolveProfilePicture } from "./contracts/profileDefaults.js";
import { validateSessionUser } from "./contracts/sessionGuard.js";
import * as verseRootSettings from "./services/verseRootSettingsService.js";
import * as blockService from "./services/blockService.js";
import * as parentLink from "./services/parentLinkService.js";
import * as parentControls from "./services/parentControlsService.js";
import * as blockModel from "./models/blockModel.js";
import { canViewUserProfile, buildRedactedProfile } from "./contracts/profileVisibility.js";
import * as identityModel from "./models/identityModel.js";
import { appendQueryParams, resolveFrontendRedirectTarget } from "./contracts/oauthRedirects.js";
import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";
import { sanitizePostgrestValue } from "../shared/sanitizePostgrest.js";
import { setVerseMuted } from "./services/verseMembershipPayloadService.js";
import { containmentRouterGate } from "../verseSupportArch/verseContainmentGate.js";
import { ACCESS_CLASS } from "../verseSupportArch/verseAccessRegistry.js";
import { outreachDraftGuard, verseIdInList } from "../verseArch/outreach/outreachDraftGuardInstance.js";
import { isOutreachOperator } from "../verseArch/outreach/outreachDraftFlags.js";

const router = express.Router();
router.use((req, res, next) => {
  res.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
  res.vary("Cookie");
  next();
});

// Track A / A2a (R3) — a profile's public Verse count. Outreach drafts do not
// inflate it: only an allowlisted operator can own a draft, so only an
// operator's count is filtered, and seats with no `verse_id` (legacy
// predefined seats) are always kept.
async function countProfileVerseSeats(profileUserId) {
  let query = supabase
    .from("verse_sub_accounts")
    .select("*", { count: "exact", head: true })
    .eq("user_id", profileUserId)
    .is("deactivated_at", null);
  if (isOutreachOperator(profileUserId)) {
    const draftExclusion = await outreachDraftGuard.exclusionForOwner(profileUserId);
    if (draftExclusion.ids.length) {
      query = query.or(`verse_id.is.null,verse_id.not.in.${verseIdInList(draftExclusion.ids)}`);
    }
  }
  return query;
}

// ══ VERSE PLATFORM CONTAINMENT, ON THE MAIN PRODUCT SHELL ══════════════════
//
// The second of the three gated mounts. `/rora/main` carries the routes that
// reach a specific Verse by id — join requests, ownership transfer, the profile
// Verse library, membership payloads, the overview cockpit — and until the
// closure pass none of them consulted containment at all.
//
// Classified `direct_entry`: blocks at `quarantined`, allows under
// `restricted`, because a restriction stops Rora ADMITTING people and does not
// stop the people already there. The admission paths on this mount — join,
// join-request, discovery, search — carry their own call-site gates at their
// own classes, which block at both states.
//
// Path shapes: `/verses/:verseId/...` and `/profile/verses/:verseId/...`, plus
// the query/body `verseId` the shell posts on its event and mute endpoints.
router.use(containmentRouterGate({
  accessClass: ACCESS_CLASS.DIRECT_ENTRY,
  pathPrefixes: ["verses", "profile/verses"],
}));
const OAUTH_INTENT_MAX_AGE_MS = 15 * 60 * 1000;

// The two screens an OAuth round trip can come back to. Kept as functions
// because the env is read at call time, not at module load.
function oauthErrorBase() {
  return resolveFrontendRedirectTarget(process.env.OAUTH_REDIRECT_ERROR_URL, "/login");
}
function oauthConnectBase() {
  return resolveFrontendRedirectTarget(process.env.OAUTH_CONNECT_RETURN_URL, "/settings");
}

// `routeProvider` is the provider whose callback route we are actually in.
// It must win over the session snapshot: the snapshot reflects the last start
// this browser made, which on a stale or forged callback is a DIFFERENT
// provider — and naming the wrong service in an auth error is worse than
// naming none.
function oauthFailureRedirect(req, code, bucket = "passport_failure", routeProvider = "") {
  const base = oauthErrorBase();
  const snapshot = req?.session?.oauthIntent || {};
  const debugRequested = snapshot?.debugRequested === true || normalizeFlag(req?.query?.oauth_debug, false);
  const trace = String(snapshot?.trace || req?.query?.trace || "").trim();
  return appendQueryParams(base, {
    error: code,
    ...((routeProvider || snapshot?.provider)
      ? { provider: String(routeProvider || snapshot.provider) }
      : {}),
    ...(debugRequested ? { oauth_trace: trace || "missing", oauth_bucket: bucket } : {}),
  });
}

// Linking starts on the settings screen, so every linking outcome has to land
// back there. This used to resolve to OAUTH_REDIRECT_SUCCESS_URL ("/app"),
// which dropped people somewhere they never asked to be.
function oauthConnectFailureRedirect(req, code, bucket = "connect_passport_failure", routeProvider = "") {
  const base = oauthConnectBase();
  const snapshot = req?.session?.oauthIntent || {};
  const debugRequested = snapshot?.debugRequested === true || normalizeFlag(req?.query?.oauth_debug, false);
  const trace = String(snapshot?.trace || req?.query?.trace || "").trim();
  return appendQueryParams(base, {
    error: code,
    ...((routeProvider || snapshot?.provider)
      ? { provider: String(routeProvider || snapshot.provider) }
      : {}),
    ...(debugRequested ? { oauth_trace: trace || "missing", oauth_bucket: bucket } : {}),
  });
}

// Kept in step with normalizeOAuthIntent in authOnboardingService.js — the
// callback reads the same vocabulary back out of the session.
function normalizeOAuthIntent(value) {
  const clean = String(value || "").trim().toLowerCase();
  // 2.2.19n S3: add_account = "Create or log into existing account" (an existing identity signs in, a new one signs
  // up), allowed while another account is signed in on this device.
  if (clean === "login" || clean === "signup" || clean === "connect" || clean === "add_account") return clean;
  return "";
}

function normalizeFlag(value, fallback = false) {
  const clean = String(value ?? "").trim().toLowerCase();
  if (!clean) return fallback;
  if (["1", "true", "yes", "on"].includes(clean)) return true;
  if (["0", "false", "no", "off"].includes(clean)) return false;
  return fallback;
}

function createOAuthTraceId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeOAuthNextPath(value) {
  // Mirrors the validator in authOnboardingService.normalizeNextPath. The
  // value is later resolved against the frontend origin allowlist before
  // any redirect happens.
  const raw = String(value || "").trim();
  if (!raw) return "";
  if (raw.length > 512) return "";
  if (/^\s*javascript:/i.test(raw)) return "";
  if (/^\s*data:/i.test(raw)) return "";
  return raw;
}

function stashOAuthIntent(req, provider, forcedIntent = "") {
  // `forcedIntent` is how the connect routes declare themselves. It is never
  // read from the query string, so a crafted ?intent=connect on a login start
  // cannot turn a sign-in into a silent account link.
  const intent = normalizeOAuthIntent(forcedIntent) || normalizeOAuthIntent(req.query?.intent);
  const providerKey = String(provider || "").trim().toLowerCase();
  const debugRequested = normalizeFlag(req.query?.oauth_debug, false);
  const trace = String(req.query?.trace || "").trim() || createOAuthTraceId();
  const next = normalizeOAuthNextPath(req.query?.next);
  if (!req?.session || !intent) return Promise.resolve();

  // A new provider round trip replaces any unfinished linking/login attempt.
  delete req.session.pendingOAuthLink;
  delete req.session.pendingTwoFactor;

  req.session.oauthIntent = {
    provider: providerKey,
    intent,
    initiatingUserId: intent === "connect" ? Number(req.session.user?.id) : null,
    profileImport: providerKey === "discord" && intent === "connect" && req.query?.profile_import === "1",
    createdAt: Date.now(),
    maxAgeMs: OAUTH_INTENT_MAX_AGE_MS,
    trace,
    debugRequested,
    next,
  };

  logger.info(
    {
      trace,
      provider: providerKey,
      intent,
      debugRequested,

      origin: req.headers?.origin || "",
    },
    "OAuth start",
  );

  if (typeof req.session.save !== "function") return Promise.resolve();
  return new Promise((resolve) => {
    req.session.save(() => resolve());
  });
}

/**
 * Persist the session before redirecting to the provider, even when there is
 * no intent to stash. Passport's CSRF `state` also lives in the session, and
 * it has to be on disk before the 302 leaves or the callback cannot verify it.
 */
function persistSessionBeforeRedirect(req) {
  if (!req?.session || typeof req.session.save !== "function") return Promise.resolve();
  return new Promise((resolve) => {
    req.session.save(() => resolve());
  });
}

/**
 * A start route for a provider that may not be configured.
 *
 * Without this, hitting /auth/google/start on a backend with no Google
 * credentials throws "Unknown authentication strategy" out of passport and
 * renders a 500 HTML page — no message, no way back. Now it lands on the
 * login screen with a code the SPA has copy for.
 */
/**
 * `requireAuth` answers with a JSON 401, which is right for fetch callers and
 * wrong for a browser navigation — the person would be staring at raw JSON on
 * a blank page. Connect start is a top-level navigation, so it redirects.
 */
async function requireAuthForRedirect(req, res, next) {
  const auth = await validateSessionUser(req, res, { useCache: true });
  if (auth.ok) return next();
  return res.redirect(appendQueryParams(oauthErrorBase(), {
    error: "connect_requires_login",
  }));
}

function requireStrategy(provider, resolveBase) {
  return (req, res, next) => {
    if (typeof passport._strategy === "function" && passport._strategy(provider)) return next();
    logger.error(
      { provider, context: "oauth.requireStrategy" },
      "OAuth start blocked: strategy is not registered (missing client id/secret?)",
    );
    return res.redirect(appendQueryParams(resolveBase(), {
      error: "oauth_provider_unavailable",
      provider,
    }));
  };
}

/**
 * Release 2.2.16 (owner brief, provider sign-up): "Sign up with Google/Apple/Discord" goes to the provider FIRST; the
 * birthday is asked at profile setup (or taken from the provider). A signup start is still refused, back on Create
 * account, for a visitor outside the approved countries and for a session holding a live under-age rejection.
 */
async function providerSignupStartGate(req, res, next) {
  if (String(req.query?.intent || "").toLowerCase() !== "signup") return next();
  try { await assertProviderSignupStart(req); }
  catch (error) { return res.redirect(appendQueryParams(resolveFrontendRedirectTarget(undefined, "/register"), { error: error.status ? error.code : "eligibility_unavailable" })); }
  return next();
}

function beginOAuth(provider, strategy, options = {}, forcedIntent = "") {
  return async (req, res, next) => {
    await stashOAuthIntent(req, provider, forcedIntent);
    await persistSessionBeforeRedirect(req);
    // NOTE: CSRF `state` is configured on the Strategy in passportSetup.js, not
    // here — passport-oauth2 picks its state store in the constructor, and an
    // `state: true` passed to authenticate() is read as a literal state VALUE
    // and silently does nothing useful.
    return passport.authenticate(strategy, {
      session: false,
      ...options,
      // 2.2.18 item 7: the app's Discord link that asked for the profile import needs `connections` too.
      ...(provider === "discord" ? {scope: discordScopes(req.session?.oauthIntent?.profileImport === true || mobileDiscordImportRequested(req))} : {}),
      // Release 2.2.16: the Google birthday scope only while RORA_GOOGLE_BIRTHDAY_ENABLED is "true" (providerSignup.js).
      // Release 2.2.19e: Google always shows its account chooser (providerSignup.js GOOGLE_AUTHORIZATION_OPTIONS).
      ...(provider === "google" ? GOOGLE_AUTHORIZATION_OPTIONS : {}),
      ...(provider === "google" && Array.isArray(options.scope) ? { scope: googleSignInScopes(options.scope, {
        intent: normalizeOAuthIntent(req.session?.oauthIntent?.intent), appLink: req.session?.mobileTrialOAuth?.intent === "link" }) } : {}),
    })(req, res, next);
  };
}

/**
 * Turn a passport failure into something a person can act on.
 *
 * `failureRedirect` collapses every cause into one code, so a cancelled
 * sign-in, an expired security check and a provider outage all read as
 * "sign-in failed". They need different sentences, because they need
 * different actions.
 */
function classifyOAuthFailure(provider, err, info, req) {
  // Apple posts its outcome in a form body rather than the query string
  // (response_mode=form_post), so a cancelled Apple sign-in would otherwise
  // read as a generic failure. Google and Discord always populate the query,
  // so for them this reads exactly as it did before.
  const providerError = String(req?.query?.error || req?.body?.error || "").trim().toLowerCase();
  if (providerError === "access_denied" || providerError === "user_cancelled_login") {
    return "oauth_cancelled";
  }
  if (providerError) return "oauth_provider_refused";

  // An id_token that did not verify is its own outcome, and a distinct one:
  // the provider answered, the round trip completed, and the thing it handed
  // us was not a valid assertion about anybody. Classified before the text
  // sniffing below, because several of the verification reasons contain words
  // ("state" is not one, but "token" is) that would be read as something else.
  if (err?.name === "AppleIdentityError" || info?.name === "AppleIdentityError") {
    return "oauth_identity_unverified";
  }

  const text = `${err?.message || ""} ${err?.name || ""} ${info?.message || ""}`.toLowerCase();
  if (text.includes("state")) return "oauth_state_mismatch";
  if (text.includes("econnrefused") || text.includes("etimedout") || text.includes("enotfound")
    || text.includes("socket") || text.includes("network")) {
    return "oauth_provider_unreachable";
  }
  if (text.includes("failed to obtain access token") || text.includes("tokenerror")) {
    return "oauth_token_exchange_failed";
  }
  if (text.includes("failed to fetch user profile") || text.includes("userinfo")) {
    return "oauth_profile_unavailable";
  }
  return `${provider}_failed`;
}

/**
 * Callback handler with a custom passport callback, so failures can be
 * classified rather than funnelled through a single failureRedirect.
 */
function oauthCallback(provider, { onFailure, onSuccess }) {
  return (req, res, next) => {
    passport.authenticate(provider, { session: false }, async (err, user, info) => {
      if (err || !user) {
        let code = classifyOAuthFailure(provider, err, info, req);
        // Passport exits early on provider denial, before its state store runs.
        // Consume and check that attempt too; a cancellation cannot be replayed.
        if (provider === "discord" && req.query?.error) {
          const valid = await new Promise(resolve => {
            new OAuthStateStore(provider).verify(req, req.query.state, (stateError, ok) => resolve(!stateError && ok));
          });
          if (!valid) code = "oauth_state_mismatch";
        }
        logger.warn(
          {
            context: "oauth.callbackFailure",
            provider,
            code,
            providerError: String(req?.query?.error || "") || null,
            reason: String(err?.message || info?.message || "unknown"),
            trace: String(req.session?.oauthIntent?.trace || "") || "missing",
          },
          "OAuth callback failed",
        );
        return res.redirect(onFailure(req, code));
      }
      try {
        return await onSuccess(req, res, user);
      } catch (handlerErr) {
        logger.error({ err: handlerErr, provider, context: "oauth.callbackHandler" }, "OAuth callback handler threw");
        return res.redirect(onFailure(req, "oauth_failed"));
      }
    })(req, res, next);
  };
}

function logOAuthCallbackEntry(provider) {
  return (req, _res, next) => {
    const snapshot = req.session?.oauthIntent || null;
    const trace = String(snapshot?.trace || req.query?.trace || "").trim() || "missing";
    const debugRequested = snapshot?.debugRequested === true;
    const intent = normalizeOAuthIntent(snapshot?.intent || req.query?.intent);
    const sessionUserId = Number(req.session?.user?.id) || null;
    // Query first, body second — identical output for Google and Discord,
    // which only ever use the query. Apple's form_post callback puts both of
    // these in the body, and a log line that always said hasCode:false would
    // make a working Apple sign-in look like a broken one.
    const hasCode = Boolean(String(req.query?.code || req.body?.code || "").trim());
    const hasState = Boolean(String(req.query?.state || req.body?.state || "").trim());

    logger.info(
      {
        trace,
        provider,
        intent: intent || "none",
        debugRequested,
        hasCode,
        hasState,

        sessionUserId,
      },
      "OAuth callback entry",
    );
    next();
  };
}

const PROFILE_USER_SELECT = "id, username, name, is_backer, backer_badge_tier, backer_badge_granted_at, backer_badge_source";

async function resolveProfileFriendProjection({ profileUserId, viewerUserId, profileFriendIds = [] }) {
  const ownerId = Number(profileUserId);
  const viewerId = Number(viewerUserId);
  if (viewerId === ownerId) {
    return projectProfileFriendIdsForViewer({
      profileUserId: ownerId,
      viewerUserId: viewerId,
      profileFriendIds,
      viewerFriendIds: profileFriendIds,
    });
  }
  if (!Number.isInteger(viewerId) || viewerId <= 0) return [];

  const { data: viewerFriendRows, error } = await supabase
    .from("friends")
    .select("friend_id")
    .eq("user_id", viewerId);
  if (error) throw error;

  return projectProfileFriendIdsForViewer({
    profileUserId: ownerId,
    viewerUserId: viewerId,
    profileFriendIds,
    viewerFriendIds: (viewerFriendRows || []).map((row) => row.friend_id),
  });
}

async function buildPublicProfilePayload(profileUserId, {
  contentLimit = 24,
  contentBefore = null,
} = {}) {
  const numericProfileUserId = Number(profileUserId);
  if (!Number.isFinite(numericProfileUserId) || numericProfileUserId <= 0) {
    return { ok: false, status: 400, error: "Invalid profile user." };
  }

  const [{ data: user, error: userErr }, { data: profile }, { data: friendRows }] = await Promise.all([
    supabase
      .from("rora")
      .select(PROFILE_USER_SELECT)
      .eq("id", numericProfileUserId)
      .maybeSingle(),
    supabase
      .from("user_profiles")
      .select("*")
      .eq("user_id", numericProfileUserId)
      .maybeSingle(),
    supabase
      .from("friends")
      .select("friend_id")
      .eq("user_id", numericProfileUserId),
  ]);

  if (userErr || !user) {
    return { ok: false, status: 404, error: "Profile not found" };
  }

  const visibilityResult = await canViewUserProfile(
    null,
    numericProfileUserId,
    profile?.privacy_settings || {},
  );
  if (!visibilityResult?.allowed) {
    return { ok: false, status: 403, error: "Profile unavailable", canonicalUsername: user.username };
  }

  const privacy = profile?.privacy_settings || {};
  const friendIds = (friendRows || [])
    .map((row) => Number(row.friend_id))
    .filter((id) => Number.isFinite(id) && id > 0);
  const projectedFriendIds = await resolveProfileFriendProjection({
    profileUserId: numericProfileUserId,
    viewerUserId: null,
    profileFriendIds: friendIds,
  });
  const viewerRelation = getViewerRelation(null, numericProfileUserId, friendIds);
  const { profile: effectiveProfile } = await withEffectiveActivityPrivacy(numericProfileUserId, profile || {});
  const effectivePrivacy = effectiveProfile.privacy_settings || {};
  const publicCanSee = (key) => isFieldVisible(key, viewerRelation, effectivePrivacy, { viewerUserId: null });

  const { count: verseCount } = await countProfileVerseSeats(numericProfileUserId);

  let friendsForAggregation = [];
  if (String(privacy.friend_list_visibility || "").trim().toLowerCase() === "public" && projectedFriendIds.length > 0) {
    const [{ data: friendUsers }, { data: friendProfiles }] = await Promise.all([
      supabase
        .from("rora")
        .select("id, username, name")
        .in("id", projectedFriendIds),
      supabase
        .from("user_profiles")
        .select("user_id, profile_picture")
        .in("user_id", projectedFriendIds),
    ]);

    const friendUserMap = Object.fromEntries((friendUsers || []).map((row) => [Number(row.id), row]));
    const friendPfpMap = Object.fromEntries((friendProfiles || []).map((row) => [Number(row.user_id), row.profile_picture || null]));
    friendsForAggregation = projectedFriendIds.map((id) => ({
      friend_id: id,
      username: friendUserMap[id]?.username || "Unknown",
      display_name: friendUserMap[id]?.name || friendUserMap[id]?.username || "Unknown",
      profile_picture: friendPfpMap[id] || null,
    }));
  }

  const [verseLibrary, verseActivityData, friendsActivityData] = await Promise.all([
    profileVerseLibrary.fetchProfileVerseLibrary({
      ownerUserId: numericProfileUserId,
      viewerUserId: null,
      viewerRelation,
      limit: contentLimit,
      before: contentBefore,
    }),
    publicCanSee("verse_activity_visibility")
      ? verseActivity.getProfileVerseActivity(numericProfileUserId, { viewerUserId: null }).catch(() => null)
      : Promise.resolve(null),
    publicCanSee("friends_activity_visibility")
      ? friendActivity.getFriendActivityStream(numericProfileUserId, { viewerUserId: null, limit: 20 }).catch(() => null)
      : Promise.resolve(null),
  ]);

  const aggregated = buildAggregatedProfile({
    user,
    profile: effectiveProfile,
    viewerRelation,
    viewerUserId: null,
    counts: {
      verseCount: verseCount || 0,
      subaccountCount: verseCount || 0,
      contentCount: verseLibrary.totalCount,
    },
    friends: friendsForAggregation,
    verseActivity: verseActivityData,
    friendsActivity: friendsActivityData,
  });

  aggregated.viewerRelation = viewerRelation;
  aggregated.content = {
    mode: "content",
    contentModel: "profile_verse_library_v1",
    items: verseLibrary.items,
    hasMore: verseLibrary.hasMore,
    nextCursor: verseLibrary.nextCursor,
    // 2.2.19k S2: how many Verse posts the owner may pin.
    pinLimit: PROFILE_VERSE_PIN_LIMIT,
  };

  return {
    ok: true,
    userId: numericProfileUserId,
    canonicalUsername: user.username,
    aggregated,
  };
}

// ─── Identity ────────────────────────────────────────────────────────

router.post("/register", async (req, res, next) => {
  const ip = String(req.ip || req.headers?.["x-forwarded-for"] || "unknown").split(",")[0].trim();
  const { allowed } = await rateLimitKeyed({ key: `register:${ip}`, windowSec: 3600, limit: 5 });
  if (!allowed) return res.status(429).json({ error: "Too many requests" });
  next();
}, validate(registerSchema), identity.register);
router.post("/login", validate(loginSchema), identity.login);
// PS-AGE-LEGAL-901: the declared US state for a sign-in left pending in this session (contract signup-gates, stateGates_901.signIn).
router.post("/auth/region", rateLimit("auth-region", 15 * 60, 10), (req, res) => {
  // 2.2.19k S3: the pending sign-in's own first step names how the account is linked to this device.
  const via = { password: "login", two_factor: "2fa", oauth: "oauth" }[String(req.session?.pendingRegionSignIn?.via || "")] || "login";
  return confirmSignInRegion(req, res, { establish: (request, userId) => identity.establishSessionForUserId(request, userId, { via }) });
});
router.get("/auth/oauth/link-context", getOAuthLinkContext);
router.delete("/auth/oauth/link-context", cancelOAuthAccountLink);
router.post("/createSubaccount", checkHeaders, validate(createSubaccountSchema), identity.createSubaccount);
// /pullUser is for internal search lookups. The canonical profile resolver is GET /profile/resolve/:username.
router.post("/pullUser", requireAuth, validate(pullUserSchema), identity.searchUser);
// ══ CLOSURE PHASE — FRONTEND ERROR INTAKE ══════════════════════════════════
//
// Closes Phase 3's `frontend.main: frontend.error_stream`. The product frontend
// runs on Vercel in a browser; nothing this backend can poll knows whether it
// is throwing, so it reports.
//
// FOUR guards, and the first is the one that matters most:
//
//   1. `requireAuth`. An UNAUTHENTICATED intake would be an open write endpoint
//      on the platform's operational store — a spam surface that any script
//      could fill. Errors thrown before a session exists are lost, and that is
//      the right trade: an anonymous visitor's stack trace is not worth an
//      unauthenticated writer.
//   2. a hard rate limit, per account.
//   3. the model accepts four scalar fields and has nowhere to put a token, a
//      cookie, a stack or user content.
//   4. the message is sanitized and truncated SERVER-SIDE, so a caller cannot
//      opt out of it.
//
// Always 202. A browser can do nothing useful with a telemetry failure, and
// telling it about one just produces a second error to report.
router.post("/platform/client-errors", requireAuth, rateLimit("client-error", 60, 20), async (req, res) => {
  try {
    const { clientErrorModel } = await import("../observerArch/clientErrorModel.js");
    await clientErrorModel.record({
      surface: req.body?.surface,
      errorClass: req.body?.errorClass,
      message: req.body?.message,
      releaseId: req.body?.releaseId,
    });
  } catch {
    // Deliberately silent. `record` already logs; a throw here would turn an
    // observability aid into a 500 in the product.
  }
  return res.status(202).json({ accepted: true });
});

router.get("/users/search", requireAuth, rateLimit("user-search", 60, 120), identity.searchUsers);
router.post("/updateProfile", requireAuth, uploadProfileImages.fields([
  { name: "pfp", maxCount: 1 },
  { name: "banner", maxCount: 1 },
  { name: "background", maxCount: 1 },
]), validate(updateProfileSchema), screenTextBeforeWrite("main_profile", ["bio"]), identity.updateProfile);

router.post("/account/change-username", requireAuth, validate(changeUsernameSchema), identity.changeUsername);
router.get("/account/username-cooldown", requireAuth, identity.getUsernameCooldown);
router.post("/account/change-email", requireAuth, validate(requestEmailChangeSchema), identity.requestEmailChange);
router.post("/account/confirm-email", requireAuth, validate(confirmEmailChangeSchema), identity.confirmEmailChange);

// ─── Account security: sessions + password ───────────────────────────
// Sessions live in the Postgres `session` table. Deleting a row IS the
// revocation — express-session reads the store on every request.
router.get("/account/sessions", requireAuth, accountSecurity.listSessions);
router.delete("/account/sessions/:sessionId", requireAuth, accountSecurity.revokeSession);
router.post("/account/sessions/revoke-others", requireAuth, accountSecurity.revokeOtherSessions);

router.post(
  "/account/change-password",
  requireAuth,
  validate(changePasswordSchema),
  accountSecurity.changePassword,
);

// Password reset is the one account route that CANNOT require auth — it exists
// for people who are locked out. Both steps are rate-limited by email+IP, and
// the request step answers identically whether or not the account exists.
router.post(
  "/auth/password/forgot",
  validate(requestPasswordResetSchema),
  accountSecurity.requestPasswordReset,
);
router.post(
  "/auth/password/reset",
  validate(confirmPasswordResetSchema),
  accountSecurity.confirmPasswordReset,
);

// ─── Two-factor authentication ───────────────────────────────────────
// The flag lives in settings but is `serviceOwned`, so it can ONLY change
// through these verified flows — never through a plain settings PATCH.
router.post("/account/2fa/enable", requireAuth, accountSecurity.startTwoFactorEnrollment);
router.post("/account/2fa/confirm", requireAuth, validate(twoFactorCodeSchema), accountSecurity.confirmTwoFactorEnrollment);
router.post("/account/2fa/disable", requireAuth, validate(disableTwoFactorSchema), accountSecurity.disableTwoFactor);

// Unauthenticated by necessity: the caller has given a correct password but is
// not signed in yet. The pending challenge lives in their session, so the user
// id is never taken from the request body.
router.post("/auth/2fa/verify", validate(twoFactorCodeSchema), accountSecurity.verifyTwoFactorLogin);

// ─── Verse ownership transfer ────────────────────────────────────────
// The only way for an owner to leave a Verse other people are still using,
// which makes it a precondition of account deletion rather than a convenience.
router.get("/verses/:verseId/transfer-candidates", requireAuth, verseOwnership.listTransferCandidates);
router.post("/verses/:verseId/transfer", requireAuth, validate(transferVerseSchema), verseOwnership.transferVerseOwnership);
router.post(
  "/verses/ownership-transfers",
  requireAuth,
  rateLimit("verse-ownership-transfer", 60, 10),
  validate(transferVersesSchema),
  verseOwnership.requestVerseOwnershipTransfers,
);

// ─── Account deletion ────────────────────────────────────────────────
// Nothing is destroyed at request time. The hold is a real window in which the
// owner — and the members of any Verse being erased — can act.
router.get("/account/deletion", requireAuth, accountDeletion.getDeletionStatus);
// An account with no password proves ownership with a one-time code to its own
// verified address. Refused outright for an account that has a password.
router.post("/account/deletion/reauth", requireAuth, accountSecurity.startDeletionReauth);
router.post("/account/deletion", requireAuth, validate(requestDeletionSchema), accountDeletion.requestDeletion);
router.delete("/account/deletion", requireAuth, accountDeletion.cancelDeletion);
router.post("/account/deactivation", requireAuth, validate(requestDeactivationSchema), accountLifecycle.requestDeactivation);

router.get("/me", async (req, res) => {
  const oauthDebug = normalizeFlag(process.env.OAUTH_DEBUG, false)
    || normalizeFlag(process.env.OAUTH_TRIPWIRE_ENABLED, false);

  if (oauthDebug) {
    logger.info(
      {
        host: req.headers.host || "none",
        origin: req.headers.origin || "none",
        referer: String(req.headers.referer || "none").slice(0, 120),
        cookiePresent: Boolean(req.headers.cookie),

        hasUser: Boolean(req.session?.user),
      },
      "/me tripwire",
    );
  }

  const auth = await validateSessionUser(req, res, { useCache: false });
  if (!auth.ok) {
    const code = auth.reason === "missing_account" ? "session_user_missing" : "not_authenticated";
    const message = auth.reason === "missing_account"
      ? "Your account no longer exists. Please sign in again."
      : "Not authenticated";
    return res.status(401).json({ message, code });
  }
  res.status(200).json(projectMediaDeep({ user: req.session.user }));
});

/**
 * Sign THIS session out: POST /logout, and removing the active account from
 * the device (DELETE /auth/accounts/:accountKey, 2.2.19k S3) run exactly this.
 * Answers `{ ok: true }` once the session row is gone (cookies cleared), or
 * `{ ok: false, status: 503, body }` when the sign-out did not happen.
 */
function signOutThisSession(req, res, { clearSessionCookie = true } = {}) {
  // Signing out has to reach the push registry too. A device that stops
  // holding a session keeps its provider token, and the server is the only
  // party that can stop using it: `PushNotifications.unregister()` on the
  // phone cannot run if the phone is offline, flat, or already in someone
  // else's hands. Detaching here bounds that to the request itself.
  //
  // Detached, not deleted: the registration is what lets push resume on the
  // next sign-in without asking the OS for permission again.
  //
  // Only THIS session's device. Detaching every installation of the account
  // made a sign-out on the website or on one phone silently stop push on all
  // the others (8B device test, 2026-10-01). The session remembers the
  // installation it registered (in the session and in a session-bound cookie,
  // because concurrent requests rewrite the session blob; see
  // pushRegistrationService); a browser session has none and detaches nothing.
  // "Sign out everywhere", password changes and deletion still detach every
  // device.
  const userId = Number(req.session?.user?.id);
  const signedIn = Number.isInteger(userId) && userId > 0;
  // Captured before destroy(), which takes req.session away. The session
  // object itself keeps the installation id the detach reads.
  const session = req.session;
  const sessionId = req.sessionID;
  const store = req.sessionStore;
  const cookieValue = req.cookies?.[push.SESSION_INSTALLATION_COOKIE];
  const pushCookieOptions = push.sessionInstallationCookieOptions(req.session?.cookie);
  // The protected store deletes the row and detaches this session's device in
  // ONE transaction (8B follow-up): the detach can no longer be lost between
  // the delete and the follow-up detach below. A store without `signOut`
  // deletes as express-session always has.
  const revoke = signedIn ? push.signOutRevocation({ userId, session, sessionId, cookieValue }) : null;
  const endSession = typeof store?.signOut === "function"
    ? (callback) => store.signOut(sessionId, { revoke }).then(() => {
      // The row is gone; express-session's own copy goes too, so nothing
      // writes this session back or re-issues its cookie.
      delete req.session;
      callback(null);
    }, (error) => callback(error || new Error("sign_out_failed")))
    : (callback) => req.session.destroy(callback);
  return new Promise((resolve) => endSession(async (destroyError) => {
    // The sign-out is the deleted session row; everything below relies on it.
    // A failed delete is retried once. If the row still stands, the answer
    // says so (503, retry) instead of claiming a sign-out that did not happen,
    // and nothing is detached: that session is still signed in.
    let deleteError = destroyError || null;
    if (deleteError) {
      deleteError = await new Promise((settle) => setTimeout(() => (typeof store?.signOut === "function"
        ? store.signOut(sessionId, { revoke }).then(() => { delete req.session; settle(null); }, (error) => settle(error || new Error("sign_out_failed")))
        : store.destroy(sessionId, (error) => settle(error || null))), 250));
    }
    if (deleteError) {
      logger.error({ context: "logout", code: deleteError?.code || deleteError?.name || null }, "Session could not be deleted; the sign-out did not complete");
      res.set("Retry-After", "2");
      resolve({ ok: false, status: 503, body: { code: "logout_incomplete", retryable: true, message: "Signing out didn't finish. Please try again." } });
      return;
    }
    try {
      // Signing out reaches this session's realtime streams too: a stream is one
      // long request that would not otherwise notice the deleted row until its
      // own next check. Only THIS session's streams; the account's other tabs
      // and devices stay connected. After the destroy, not before it, so a
      // stream registering concurrently either receives this or finds no
      // session when it checks.
      if (signedIn) endSessionStreams({ userId, session: sessionId });
      // The push detach, likewise AFTER the session row is gone, and awaited
      // (bounded) before answering. A registration that loaded this session
      // before the sign-out either finds the session gone when it looks and
      // writes nothing (or undoes its write), or wrote its binding (every
      // binding names its session) before this detach looks for it -- so the
      // signed-out phone ends detached either way (8B round 3). A slow or
      // failed detach never fails the sign-out. The bindings that existed at
      // the delete were already detached with it (same transaction); one a
      // registration writes after the delete is undone by that registration's
      // own look, or left unconfirmed (never notified) for the dispatcher's
      // sweep. Only a binding written in the instant before the delete commits
      // relies on this follow-up detach alone.
      if (signedIn) await push.detachSignedOutSession({ userId, session, sessionId, cookieValue });
    } catch (error) {
      logger.warn({ err: error, context: "push.logout" }, "Sign-out cleanup failed; the session is gone and the attachment will expire on its own");
    }
    // 2.2.19k S3: signing out of an account on this device ends this device's
    // link to it, so no other account here can switch back into it. Its push
    // secondary bindings detach with the link. Never fails the sign-out.
    if (signedIn) await accountDevices.endThisDeviceLink(req, { userId, reason: "logout", sessionDeviceId: session?.accountDeviceId });
    // 2.2.19n S2: a logout that switches leaves the cookie to the next session (express-session sets it on this
    // response); the caller clears it when no switch happens.
    if (clearSessionCookie) res.clearCookie("connect.sid");
    res.clearCookie(push.SESSION_INSTALLATION_COOKIE, pushCookieOptions);
    resolve({ ok: true });
  }));
}

router.post("/logout", async (req, res) => {
  // 2.2.19n S2 (N15; owner: "if i log out of an account and there is atlease 1 account available to switch too then i
  // will be automatically be switched over to it, not taken back to the login page"). With { switchToNext: true }:
  // the next account is chosen BEFORE the sign-out (this device's other live links, most recently used first, the
  // switch route's gates), this account signs out exactly as below, then the chosen one starts on a new session.
  const switchToNext = req.body?.switchToNext === true;
  const fromUserId = Number(req.session?.user?.id);
  const plan = switchToNext && Number.isSafeInteger(fromUserId) && fromUserId > 0
    ? await accountDevices.planLogoutSwitch(req, fromUserId)
    : null;
  const outcome = await signOutThisSession(req, res, { clearSessionCookie: !plan });
  if (!outcome.ok) return res.status(outcome.status).json(outcome.body);
  if (!switchToNext) return res.status(200).json({ message: "Successfully logged out :)" });
  const switched = plan ? await accountDevices.switchAfterLogout(req, plan, { fromUserId }) : { switched: false };
  if (!switched.switched && plan) res.clearCookie("connect.sid");
  return res.status(200).json({ ok: true, ...switched, message: "Successfully logged out :)" });
});

// ─── Account switch (2.2.19k S3) ─────────────────────────────────────
// The accounts fully signed in on THIS device (the `rora_device` credential),
// a switch between them without a password, and removing one. Behind the
// session and the CSRF double-submit like every other route here; the routes
// check the session themselves (validateSessionUser), not requireAuth, so an
// account held at a gate (legal, age, review) can still switch AWAY. The
// account switched TO meets requireAuth on its next request.
router.get("/auth/accounts", (req, res) => accountDevices.listDeviceAccounts(req, res));
router.post("/auth/accounts/switch", (req, res) => accountDevices.switchDeviceAccount(req, res));
router.delete("/auth/accounts/:accountKey", (req, res) => accountDevices.removeDeviceAccount(req, res, { signOut: signOutThisSession }));

// ─── Public Appeal Submission (no auth — user is banned) ─────────────

router.post("/appeal/submit", async (req, res) => {
  const ip = String(req.ip || req.headers?.["x-forwarded-for"] || "unknown").split(",")[0].trim();
  const { allowed } = await rateLimitKeyed({ key: `appeal:${ip}`, windowSec: 3600, limit: 3 });
  if (!allowed) return res.status(429).json({ error: "Too many appeal attempts. Try again later." });

  try {
    const { identifier, password, statement } = req.body;
    if (!identifier || !password || !statement) {
      return res.status(400).json({ error: "All fields are required." });
    }
    if (String(statement).trim().length < 20) {
      return res.status(400).json({ error: "Appeal statement must be at least 20 characters." });
    }

    // Verify identity
    const { default: bcrypt } = await import("bcrypt");
    const { findUserByIdentifier } = await import("./models/identityModel.js");
    const foundUser = await findUserByIdentifier(String(identifier).trim());
    if (!foundUser || !foundUser.password) {
      return res.status(401).json({ error: "Invalid credentials." });
    }
    const match = await bcrypt.compare(String(password), foundUser.password);
    if (!match) {
      return res.status(401).json({ error: "Invalid credentials." });
    }

    // Verify they are actually suspended (not permanently banned)
    const { supabase } = await import("../shared/db.js");
    const { data: modState } = await supabase
      .from("moderation_subject_state")
      .select("visibility_state, metadata")
      .eq("subject_type", "user_profile")
      .eq("subject_id", String(foundUser.id))
      .maybeSingle();

    if (!modState || modState.visibility_state !== "removed") {
      return res.status(400).json({ error: "Your account is not currently suspended." });
    }
    const meta = modState.metadata || {};
    if (meta.ban_type === "permanent") {
      return res.status(403).json({ error: "Permanent bans are not eligible for appeal." });
    }

    // Check for existing open appeal
    const { data: existingAppeal } = await supabase
      .from("appeal_submissions")
      .select("id, status")
      .eq("subject_type", "user_profile")
      .eq("subject_id", String(foundUser.id))
      .in("status", ["open", "under_review"])
      .maybeSingle();

    if (existingAppeal) {
      return res.status(409).json({ error: "You already have a pending appeal. Please wait for a response." });
    }

    // Submit appeal
    const { data: appeal, error: appealErr } = await supabase
      .from("appeal_submissions")
      .insert({
        appellant_user_id: foundUser.id,
        subject_type: "user_profile",
        subject_id: String(foundUser.id),
        appellant_statement: String(statement).trim(),
        status: "open",
      })
      .select("id")
      .single();

    if (appealErr) throw appealErr;

    return res.status(201).json({ submitted: true, appealId: appeal.id });
  } catch (err) {
    logger.error({ err, context: "publicAppeal" }, "Appeal submission failed");
    return res.status(500).json({ error: "Unable to submit appeal right now." });
  }
});

// ─── Auth Onboarding (OAuth + Email Verification) ───────────────────

// Public config — lets the frontend decide whether to show the waitlist modal
// before any signup form is rendered. Unauthenticated; returns only safe values.
router.get("/auth/signup/mode", async (req, res) => {
  res.set("Cache-Control", "no-store, max-age=0");
  const [mode, waitlistUrl] = await Promise.all([
    resolveSignupMode(),
    resolveWaitlistUrl(),
  ]);
  // PS-GEO-API-905: additive; the visitor's country is never echoed.
  const available = countryGateDecision(req).allowed;
  return res.status(200).json({ mode, waitlistUrl, available, ...(available ? {} : { code: COUNTRY_NOT_AVAILABLE }) });
});

// PS-OPS-API-057: the minimum app version per platform (public; contract
// app-version-contract.json). The 426 on any request is the authoritative signal.
router.get("/app/version-policy", (req, res) => versionPolicyProbe(req, res));

/**
 * GET /auth/providers — which sign-in providers the SIGNED-OUT screens may
 * offer. Public, no credentials, no configuration values: one boolean per
 * provider. "Available" means the strategy is registered and, for Apple,
 * that the token storage prerequisite is met. A frontend flag alone never
 * advertises a provider; this is the other half of that promise.
 */
router.get("/auth/providers", async (_req, res) => {
  res.set("Cache-Control", "no-store, max-age=0");
  const registered = (provider) => typeof passport._strategy === "function" && Boolean(passport._strategy(provider));
  const apple = await appleAvailability();
  return res.status(200).json(authProvidersProjection({
    google: registered("google"),
    discord: registered("discord"),
    apple: registered("apple") && apple.ready,
  }));
});

router.post("/auth/signup/eligibility", rateLimit("signup-eligibility", 300, 10), screenSignupBirthday);

// Email/password 3-step signup
router.post("/auth/signup/start", validate(signupStartSchema), authOnboarding.signupStart);
router.post("/auth/signup/verify-email", validate(signupVerifyEmailSchema), authOnboarding.signupVerifyEmail);
router.post("/auth/signup/complete-profile", validate(signupCompleteProfileSchema), authOnboarding.signupCompleteProfile);

// OAuth complete profile (username setup after OAuth redirect)
router.post("/auth/oauth/complete-profile", validate(oauthCompleteProfileSchema), authOnboarding.oauthCompleteProfile);
// Release 2.2.16: profile setup asks whether a birthday is still needed (the provider's own is never returned).
router.post("/auth/oauth/pending-signup", rateLimit("oauth-pending-signup", 300, 30), validate(oauthPendingSignupSchema), authOnboarding.oauthPendingSignupStatus);
router.post("/auth/complete-birthday", requireAuth, rateLimit("birthday", 300, 10), validate(completeBirthdaySchema), completeBirthday);

router.get("/auth/oauth/tripwire", (req, res) => {
  const isProduction = String(process.env.NODE_ENV || "").trim().toLowerCase() === "production";
  if (isProduction) {
    return res.status(404).json({ message: "Not found." });
  }

  const enabled = normalizeFlag(process.env.OAUTH_TRIPWIRE_ENABLED, normalizeFlag(process.env.OAUTH_DEBUG, false));
  if (!enabled) {
    return res.status(404).json({ message: "Tripwire endpoint disabled." });
  }

  return res.status(200).json({

    oauthIntent: req.session?.oauthIntent || null,
    oauthLast: req.session?.oauthLast || null,
    user: req.session?.user ? {
      id: req.session.user.id,
      username: req.session.user.username,
    } : null,
    now: new Date().toISOString(),
  });
});

router.use('/mobile-trial', mobileTrialRouter);

// ─── OAuth: sign in / sign up ────────────────────────────────────────
//
// Both providers share ONE callback per provider. The connect flow rides the
// same callback with `intent=connect` stashed in the session, because
// passport-oauth2 resolves `options.callbackURL || this._callbackURL` and the
// old dedicated /auth/connect/:provider/callback routes never passed an
// override — so they could never fire, and account linking has never worked.
// Routing intent through the session fixes it without a second redirect URI
// in the Google and Discord consoles.

// Signing in asks for the minimum. Linking asks for more, because linking is
// what populates the connector card — and a permission prompt is far easier to
// justify on a button that says "Connect Discord" than on one that says
// "Continue with Discord".
//
// Apple asks for the same thing in both flows, and `name` is not optional
// greed: Apple supplies a person's name on the FIRST authorization only, in
// the callback body, and never again. Dropping the scope would mean every
// Apple account arriving with no name at all, for ever.
const OAUTH_SCOPES = {
  login: {
    google: ["profile", "email"],
    discord: ["identify", "email"],
    apple: ["name", "email"],
  },
  connect: {
    google: ["profile", "email"],
    discord: ["identify", "email"],
    apple: ["name", "email"],
  },
};

for (const provider of ["google", "discord"]) {
  router.get(
    `/auth/${provider}/start`,
    prepareMobileTrialOAuth(provider),
    providerSignupStartGate,
    requireStrategy(provider, oauthErrorBase),
    beginOAuth(provider, provider, { scope: OAUTH_SCOPES.login[provider] }),
  );

  router.get(
    `/auth/${provider}/callback`,
    captureMobileTrialCallback,
    logOAuthCallbackEntry(provider),
    oauthCallback(provider, {
      // A failure has to land where the person STARTED. Someone who pressed
      // Connect in Settings and then cancelled at the provider is still signed
      // in — dropping them on the login screen reads as "you've been logged
      // out". The intent is still in the session here; it is consumed later,
      // inside handleOAuthCallback.
      onFailure: (req, code) => (
        req.session?.oauthIntent?.intent === "connect"
          ? oauthConnectFailureRedirect(req, code, `${provider}_connect_passport_failure`, provider)
          : oauthFailureRedirect(req, code, `${provider}_passport_failure`, provider)
      ),
      onSuccess: (req, res, user) => authOnboarding.handleOAuthCallback(req, res, user),
    }),
  );

  // Account linking start. `requireAuth` first: linking is meaningless without
  // a signed-in account to link TO, and failing here — before the provider
  // round trip — is a far clearer error than failing after it.
  router.get(
    `/auth/connect/${provider}/start`,
    requireAuthForRedirect,
    requireStrategy(provider, oauthConnectBase),
    beginOAuth(provider, provider, { scope: OAUTH_SCOPES.connect[provider] }, "connect"),
  );
}

// ─── OAuth: Apple ────────────────────────────────────────────────────
//
// Apple is registered outside the loop above because the loop assumes a GET
// callback and Apple's is a POST. Everything else is deliberately identical:
// the same start guard, the same intent stashing, the same
// `handleOAuthCallback`, the same failure redirects. Apple is a third way into
// the SAME identity path, not a second identity path.
//
// WHY THE CALLBACK IS A POST
// Requesting the `name` or `email` scope obliges Apple to use
// `response_mode=form_post`: instead of redirecting the browser back with a
// query string, Apple renders a form on appleid.apple.com and submits it to us.
// Three consequences, each handled below:
//
//   1. The body is `application/x-www-form-urlencoded`. The app only installs
//      `express.json()` globally, so this route brings its own parser. It is
//      scoped to this route so no other endpoint's body handling changes.
//   2. Redirecting away from a POST must be 303, not 302. Browsers do convert
//      a 302-after-POST into a GET in practice, but that is a deviation from
//      the spec they all happen to share rather than a guarantee. 303 says
//      exactly what we mean. `handleOAuthCallback` and the failure paths all
//      call `res.redirect(url)` with a single argument, so the status is
//      forced here rather than threaded through every call site.
//   3. It is a CROSS-SITE POST, which has two implications worth stating
//      plainly. The session cookie must be `SameSite=None; Secure` to survive
//      it — production is (server.js), a local run with
//      ALLOW_INSECURE_LOCAL_COOKIES=1 is not, and Apple sign-in therefore
//      cannot complete on such a run. And the CSRF double-submit header can
//      never be present, because Apple submits the form; that route is
//      exempted in middlewares/csrfDoubleSubmit.js, where the reasoning and
//      the replacement protection are written out.

/**
 * Force `res.redirect(url)` to answer 303 for the rest of this request.
 *
 * Installed before `captureMobileTrialCallback`, so the mobile-trial wrapper
 * captures this patched version and its own redirects are 303 too.
 */
function seeOtherRedirects(req, res, next) {
  const original = res.redirect.bind(res);
  res.redirect = (...args) => (
    args.length === 1 && typeof args[0] === "string"
      ? original(303, args[0])
      : original(...args)
  );
  next();
}

// 64kb is far more than Apple's largest realistic callback (a code, an
// id_token, a state and a small JSON name blob) and far less than anything
// worth trying to exhaust memory with.
const appleCallbackBody = express.urlencoded({ extended: false, limit: "64kb" });

const appleCallbackHandlers = [
  seeOtherRedirects,
  captureMobileTrialCallback,
  logOAuthCallbackEntry("apple"),
  oauthCallback("apple", {
    onFailure: (req, code) => (
      req.session?.oauthIntent?.intent === "connect"
        ? oauthConnectFailureRedirect(req, code, "apple_connect_passport_failure", "apple")
        : oauthFailureRedirect(req, code, "apple_passport_failure", "apple")
    ),
    onSuccess: (req, res, user) => authOnboarding.handleOAuthCallback(req, res, user),
  }),
];

router.get(
  "/auth/apple/start",
  prepareMobileTrialOAuth("apple"),
  providerSignupStartGate,
  // Registration is not readiness: the token this round trip returns must
  // have somewhere to live before Apple may be offered (contracts/appleReadiness.js).
  requireAppleReady(oauthErrorBase, { appendQueryParams }),
  requireStrategy("apple", oauthErrorBase),
  beginOAuth("apple", "apple", { scope: OAUTH_SCOPES.login.apple }),
);

router.post("/auth/apple/callback", appleCallbackBody, ...appleCallbackHandlers);

// The same handler on GET. Apple only uses form_post while we request scopes,
// so this should never fire — but a 404 with a raw HTML body is the worst
// possible answer on an auth surface, and the strategy already reads the code
// and state from the query when they arrive that way. If Apple ever returns
// query-mode (or somebody opens the URL by hand), this lands them on the login
// screen with a sentence instead.
router.get("/auth/apple/callback", ...appleCallbackHandlers);

router.get(
  "/auth/connect/apple/start",
  requireAuthForRedirect,
  requireAppleReady(oauthConnectBase, { appendQueryParams }),
  requireStrategy("apple", oauthConnectBase),
  beginOAuth("apple", "apple", { scope: OAUTH_SCOPES.connect.apple }, "connect"),
);

// Unlinking a provider. POST rather than DELETE because it carries a password
// in the body, and a reauthenticated write is not a plain resource deletion.
router.post(
  "/auth/connect/:provider/disconnect",
  requireAuth,
  validate(disconnectProviderSchema),
  authOnboarding.disconnectProvider,
);
router.get("/auth/connect/status", requireAuth, authOnboarding.getConnectStatus);

// ─── Social (Friends + Notifications) ────────────────────────────────

router.post("/notifications", requireAuth, validate(notificationsSchema), social.notifications);
router.get("/newNotifications", requireAuth, social.newNotification);
router.get("/previousFrndReq", requireAuth, social.previousFriendRqst);
router.post("/updateTag", requireAuth, validate(updateTagSchema), social.updateReqTag);
router.post("/friendsList", requireAuth, rateLimit("friend", 300, 20), validate(friendRequestSchema), social.newFriend);
router.get("/friends", requireAuth, revalidatedJson, social.friends);
router.post("/remove", requireAuth, validate(removeSchema), social.removeFr);
router.post("/friend-request/cancel", requireAuth, validate(cancelFriendRequestSchema), social.cancelFriendRequest);

// ─── Inbox (New notification system) ────────────────────────────────

router.get("/inbox/v2", requireAuth, inbox.getInboxV2);
router.get("/inbox/v2/unread-count", requireAuth, inbox.getUnreadCountV2);
router.post("/inbox/v2/ack", requireAuth, rateLimit("inbox", 60, 30), inbox.acknowledgeV2);
router.post("/inbox/v2/read", requireAuth, rateLimit("inbox", 60, 30), inbox.markReadV2);
router.post("/inbox/v2/read-all", requireAuth, rateLimit("inbox", 60, 30), inbox.markAllReadV2);
router.post("/inbox/v2/dismiss", requireAuth, rateLimit("inbox", 60, 30), inbox.dismissV2);
router.get("/inbox", requireAuth, inbox.getInbox);
router.get("/inbox/unread-count", requireAuth, inbox.getUnreadCount);
router.post("/inbox/read", requireAuth, rateLimit("inbox", 60, 30), validate(inboxReadSchema), inbox.markRead);
router.post("/inbox/read-all", requireAuth, rateLimit("inbox", 60, 30), inbox.markAllRead);
router.post("/inbox/dismiss", requireAuth, rateLimit("inbox", 60, 30), validate(inboxDismissSchema), inbox.dismissInboxEvent);
router.post("/inbox/dismiss-batch", requireAuth, rateLimit("inbox", 60, 30), validate(inboxDismissBatchSchema), inbox.dismissBatch);
router.post("/inbox/action", requireAuth, rateLimit("inbox", 60, 30), validate(inboxActionSchema), inbox.handleInboxAction);

// ─── Push notifications (Track B, Phase 5) ──────────────────────────
// Push is a delivery CHANNEL for the inbox above, not a second notification
// system: every one of these routes is about which devices an account can be
// reached on, never about what it is told. The account comes from the session
// on all five; no body field names a user. CSRF is the global double-submit
// mount in server.js, which does not exempt /rora/main.
router.post("/push/installations", requireAuth, rateLimit("push", 60, 20), validate(pushRegisterSchema), push.registerInstallation);
router.post("/push/installations/detach", requireAuth, rateLimit("push", 60, 20), validate(pushDetachSchema), push.detachInstallation);
router.get("/push/state", requireAuth, push.getPushState);
router.post("/push/preferences", requireAuth, rateLimit("push", 60, 20), validate(pushPreferencesSchema), push.updatePushPreferences);
// A tap resolves here, after authenticating. The payload carried an opaque
// event reference and no destination, so this is where one is produced — and
// only for the account the notification was actually written for.
router.post("/push/resolve", requireAuth, rateLimit("push", 60, 60), validate(pushResolveSchema), push.resolvePushTap);
// Conversation notifications (payload v2, docs/mobile/phase8b-notification-
// contract-v2.md). The two display routes are the only ones that accept the
// display credential, a read-only bearer held by the phone's notification
// renderer; they read no cookie and are rate limited per installation inside
// the handler. The badge route is the app's own session reconciliation.
router.get("/push/display", pushDisplay.getDisplayDetails());
router.get("/push/display/avatar", pushDisplay.getDisplayAvatar());
router.get("/push/display/binding", pushDisplay.getDisplayBinding());
router.get("/push/badge", requireAuth, rateLimit("push-badge", 60, 60), pushDisplay.getBadge());

// ─── Main Content V1 (Canonical) ────────────────────────────────────

router.get("/actions/:kind/:operationId", requireAuth, rateLimit("action-read", 60, 120), getOperationResult);
// Media safety §4.2: cancel a submission. Serialized in the database against the
// insert and its receipt; answers `cancelled` or the real committed result.
router.post("/actions/:kind/:operationId/cancel", requireAuth, rateLimit("action-cancel", 60, 30), cancelOperationRequest);

// PS-FUNC-API-066 (composer-stage-2026-11-01.1): stage a picked file on attach; /content/create consumes it by reference.
const mainPostStage = makeComposerStageHandlers({ kind: "main_post", authorize: authorizeMainComposer, context: "mainPostStage" });
router.post("/content/uploads/:operationId/:slot", requireAuth, rateLimit("create-upload", 60, 30), mainPostStage.preAuthorize, upload.single("file"), mainPostStage.stage);
router.post("/content/uploads/:operationId/:slot/status", requireAuth, rateLimit("create-upload-read", 60, 120), mainPostStage.status);
router.post("/content/create", requireAuth, rateLimit("create", 60, 10), upload.array("media"), validate(createContentSchema), mainContent.createContent);
router.get("/content/list", requireAuth, mainContent.listContent);
router.get("/content/counts", requireAuth, rateLimit("post-counts", 60, 120), postCounts.get);
router.post("/content/delete-batch", requireAuth, rateLimit("delete-batch", 60, 5), validate(deleteContentBatchSchema), mainContent.deleteContentBatch);
router.delete("/content/:postId", requireAuth, rateLimit("delete", 60, 20), mainContent.deleteContent);
router.get("/content/:postId", requireAuth, mainContent.getContent);
router.post("/content/:postId/like", requireAuth, mainContent.toggleLike);
router.get("/content/:postId/interactions", requireAuth, mainContent.getInteractions);
router.post("/content/:postId/interaction", requireAuth, validate(createInteractionSchema), screenTextBeforeWrite("main_comment", ["text"], { existingOperation: clientOperationReceipt("main_comment") }), mainContent.createInteraction);
router.patch("/content/:postId/interactions/:commentId", requireAuth, rateLimit("comment-mutate", 60, 30), validate(commentEditSchema), screenTextBeforeWrite("main_comment", ["text"], { existingOperation: clientOperationReceipt("main_comment_edit") }), mainContent.editInteraction);
router.delete("/content/:postId/interactions/:commentId", requireAuth, rateLimit("comment-mutate", 60, 30), mainContent.deleteInteraction);
router.get("/content/:postId/likes", requireAuth, mainContent.getLikeActors);

// ─── Feed Legacy (DEPRECATED — use /content/* above) ────────────────
// These routes are kept temporarily for backward compatibility.
// They now delegate to mainContentService internally for like/interaction/likes.
// Target removal: next major pass after all consumers migrate.

router.post("/upload", requireAuth, rateLimit("create", 60, 10), upload.array("media"), validate(legacyUploadSchema), feed.post); // PS-SEC-API-032: same bucket as /content/create
router.get("/posts", requireAuth, feed.fetchPosts);
router.get("/posts/:postId/interactions", requireAuth, mainContent.getInteractions);
router.get("/posts/:postId/likes", requireAuth, mainContent.getLikeActors);
router.post("/posts/:postId/interaction", requireAuth, validate(createInteractionSchema), screenTextBeforeWrite("main_comment", ["text"], { existingOperation: clientOperationReceipt("main_comment") }), mainContent.createInteraction);
router.patch("/posts/:postId/interactions/:commentId", requireAuth, rateLimit("comment-mutate", 60, 30), validate(commentEditSchema), screenTextBeforeWrite("main_comment", ["text"], { existingOperation: clientOperationReceipt("main_comment_edit") }), mainContent.editInteraction);
router.delete("/posts/:postId/interactions/:commentId", requireAuth, rateLimit("comment-mutate", 60, 30), mainContent.deleteInteraction);
router.post("/posts/:postId/like", requireAuth, mainContent.toggleLike);

// ─── Feed V2 (Subaccount-Aware Interactions) ────────────────────────

router.post("/feed/posts/:postId/like", requireAuth, feedInteraction.toggleLikeV2);
// MAIN-B5 C5-9.3: one Verse post as its Joined-feed packet, for this viewer's position.
router.get("/feed/posts/:postId/packet", requireAuth, contentDelivery.getVersePostPacket);
// MAIN-B5 C5-2.11.3: a Verse post shared in a DM, bound to that message.
// List 03 part 2: packetBuiltAt is the only per-request value in this body; no client reads it.
router.get("/messages/threads/:threadId/messages/:messageId/shared-post", requireAuth, rateLimit("shared-post-read", 60, 120), revalidatedJsonWithout("packet.meta.packetBuiltAt"), contentDelivery.getSharedMessagePostPacket);
router.get("/messages/threads/:threadId/messages/:messageId/shared-post/cover", requireAuth, rateLimit("shared-post-media", 60, 240), contentDelivery.getSharedMessagePostCover);
router.head("/messages/threads/:threadId/messages/:messageId/shared-post/cover", requireAuth, rateLimit("shared-post-media", 60, 240), contentDelivery.getSharedMessagePostCover);
router.get("/feed/posts/:postId/interactions", requireAuth, feedInteraction.getInteractionsV2);
router.post("/feed/posts/:postId/interaction", requireAuth, validate(createInteractionV2Schema), screenTextBeforeWrite("main_comment", ["text"], { existingOperation: clientOperationReceipt("main_comment") }), feedInteraction.createInteractionV2);
router.patch("/feed/posts/:postId/interactions/:commentId", requireAuth, rateLimit("comment-mutate", 60, 30), validate(commentEditSchema), screenTextBeforeWrite("main_comment", ["text"], { existingOperation: clientOperationReceipt("main_comment_edit") }), mainContent.editInteraction);
router.delete("/feed/posts/:postId/interactions/:commentId", requireAuth, rateLimit("comment-mutate", 60, 30), mainContent.deleteInteraction);
router.get("/feed/share/recipients", requireAuth, getFeedShareRecipients);
// MAIN-B5 C5-10.3: any Rora user, by username, for "Share profile within Rora".
router.get("/share/profile/recipients", requireAuth, rateLimit("profile-share-search", 60, 120), searchProfileShareRecipients);
router.post("/feed/share", requireAuth, validate(shareContentSchema), feedInteraction.shareContent);
router.post("/feed/share/external", requireAuth, validate(externalShareSchema), feedInteraction.trackExternalShare);

// Profile Verse library engagement. These act on a concrete self-Verse
// instance; access is rechecked by the service for every request.
router.get("/profile/verses/:verseId/comments", requireAuth, rateLimit("profile-verse-comments-read", 60, 60), profileVerseLibrary.listComments);
router.post("/profile/verses/:verseId/comments", requireAuth, rateLimit("profile-verse-comments-write", 60, 20), validate(profileVerseCommentSchema), screenTextBeforeWrite("verse_card_comment", ["body"], { existingOperation: clientOperationReceipt("profile_verse_comment") }), profileVerseLibrary.createComment);
router.patch("/profile/verses/:verseId/comments/:commentId", requireAuth, rateLimit("profile-verse-comments-mutate", 60, 30), validate(profileVerseCommentEditSchema), screenTextBeforeWrite("verse_card_comment", ["body"], { existingOperation: clientOperationReceipt("profile_verse_comment_edit") }), profileVerseLibrary.editComment);
router.delete("/profile/verses/:verseId/comments/:commentId", requireAuth, rateLimit("profile-verse-comments-mutate", 60, 30), profileVerseLibrary.deleteComment);
router.post("/profile/verses/:verseId/like", requireAuth, rateLimit("profile-verse-like", 60, 60), profileVerseLibrary.toggleLike);
router.patch("/profile/verses/:verseId/publication", requireAuth, rateLimit("profile-verse-publication", 60, 20), validate(profileVersePublicationSchema), profileVerseLibrary.updatePublication);
// 2.2.19k S2: pin or unpin one of the owner's Verse posts (at most three pins).
// Owner-only and published-only in the database (migration 61); CSRF is the
// global double-submit; containment is the router gate above (profile/verses).
router.put("/profile/verses/:verseId/pin", requireAuth, rateLimit("profile-verse-pin", 60, 30), profileVerseLibrary.pinProfileVerse);
router.delete("/profile/verses/:verseId/pin", requireAuth, rateLimit("profile-verse-pin", 60, 30), profileVerseLibrary.unpinProfileVerse);

// MAIN-B5 C5-2.08/2.09: a Verse's card. The same likes, comments and shares as
// its profile post (one store), open to anyone who can see the card; comment
// access, anonymity and the members-only setting are decided here, server side.
router.get("/verses/engagement", requireAuth, rateLimit("verse-engagement-read", 60, 120), verseEngagement.getVerseEngagement);
router.get("/verses/:verseId/comments", requireAuth, rateLimit("profile-verse-comments-read", 60, 60), profileVerseLibrary.listCardComments);
router.post("/verses/:verseId/comments", requireAuth, rateLimit("profile-verse-comments-write", 60, 20), validate(profileVerseCommentSchema), screenTextBeforeWrite("verse_card_comment", ["body"], { existingOperation: clientOperationReceipt("profile_verse_comment") }), profileVerseLibrary.createCardComment);
router.patch("/verses/:verseId/comments/:commentId", requireAuth, rateLimit("profile-verse-comments-mutate", 60, 30), validate(profileVerseCommentEditSchema), screenTextBeforeWrite("verse_card_comment", ["body"], { existingOperation: clientOperationReceipt("profile_verse_comment_edit") }), profileVerseLibrary.editCardComment);
router.delete("/verses/:verseId/comments/:commentId", requireAuth, rateLimit("profile-verse-comments-mutate", 60, 30), profileVerseLibrary.deleteCardComment);
router.post("/verses/:verseId/like", requireAuth, rateLimit("profile-verse-like", 60, 60), profileVerseLibrary.toggleCardLike);
router.get("/verses/:verseId/share-card", requireAuth, rateLimit("verse-share-card", 60, 60), verseShareCard.getVerseShareCard);
router.get("/verses/:verseId/engagement-settings", requireAuth, verseEngagement.getEngagementSettings);
router.patch("/verses/:verseId/engagement-settings", requireAuth, rateLimit("verse-engagement-settings", 60, 20), verseEngagement.updateEngagementSettings);
// MAIN-B5 C5-2.09.3 (D10): the anonymous author's picture, released by image moderation.
router.post("/verses/:verseId/anonymous-author/picture", requireAuth, rateLimit("verse-anonymous-picture", 300, 10), uploadProfileImages.single("picture"), verseEngagement.uploadAnonymousAuthorPicture);

// Request-to-join for invite-only self-Verses. The owner's decision runs
// through /inbox/action (an actionable verse_join_requested event), so there
// is no approve/decline route here — one decision path, one authority check.
router.get("/verses/:verseId/join-request", requireAuth, verseJoinRequest.getMyJoinRequest);
router.post("/verses/:verseId/join-request", requireAuth, rateLimit("verse-join-request", 3600, 10), validate(verseJoinRequestSchema), verseJoinRequest.createJoinRequest);
router.delete("/verses/:verseId/join-request", requireAuth, rateLimit("verse-join-request-cancel", 60, 20), verseJoinRequest.cancelJoinRequest);
router.get("/verses/:verseId/join-requests", requireAuth, verseJoinRequest.listJoinRequests);

// ─── Messaging (Foundation) ──────────────────────────────────────────

router.get("/messages/contacts", requireAuth, messaging.getContacts);
router.get("/messages/threads", requireAuth, revalidatedJson, messaging.getThreads);
router.get("/messages/unread-summary", requireAuth, messaging.getUnreadSummary);
router.get("/messages/threads/:threadId", requireAuth, messaging.getThread);
router.post("/messages/thread", requireAuth, validate(createThreadSchema), messaging.createThread);
router.post('/messages/threads/:threadId/uploads/:operationId/:slot', requireAuth, rateLimit('msg-upload', 60, 30), authorizeMainMessageUpload, messageUploadTransport.stage('chat'), messageUploadTransport.run(stageMainMessageAttachment));
router.post('/messages/threads/:threadId/uploads/:operationId/:slot/status', requireAuth, rateLimit('msg-upload-read', 60, 120), getMainMessageAttachmentStatus);
router.post('/messages/send-staged', requireAuth, rateLimit('msg', 60, 30), validate(sendStagedMessageSchema), screenTextBeforeWrite("main_dm", ["text"], { existingOperation: clientOperationReceipt("main_message") }), messaging.sendMessage);
router.post("/messages/send", requireAuth, rateLimit("msg", 60, 30), messageUploadTransport.chat, validate(sendMessageSchema), screenTextBeforeWrite("main_dm", ["text"], { existingOperation: clientOperationReceipt("main_message") }), messageUploadTransport.run(messaging.sendMessage));
router.post("/messages/forward", requireAuth, rateLimit("msg", 60, 30), validate(mainMessageForwardSchema), messaging.forwardMessage);
router.patch("/messages/:messageId", requireAuth, rateLimit("msg-mutate", 60, 30), validate(mainMessageEditSchema), screenTextBeforeWrite("main_dm", ["body"]), messaging.editMessage);
router.delete("/messages/:messageId", requireAuth, rateLimit("msg-mutate", 60, 30), validate(mainMessageDeleteSchema), messaging.deleteMessage);
// Reads ring every open view of the thread, so they are bounded like every
// other write here. Generous: an open conversation credits about one read per
// incoming message.
router.post("/messages/threads/:threadId/read", requireAuth, rateLimit("message-read", 60, 120), messaging.markThreadRead);
router.post("/messages/read", requireAuth, rateLimit("message-read", 60, 120), messaging.markThreadRead);
// REFINEMENT List 01 S2: typing pings. Ephemeral (no write); the 2 s per-thread limit lives in the
// service and drops extra pings with a 204, so this route never answers 429 for the client to toast.
router.post("/messages/threads/:threadId/typing", requireAuth, postThreadTyping);

// Per-side closure. Closing hides the thread from the caller's rail only; the
// thread is destroyed outright once every seat on it is closed.
router.post("/messages/threads/:threadId/close", requireAuth, rateLimit("msg-thread", 60, 20), messaging.closeThread);
// 2.2.19n S4 (N19): mute this conversation's alerts for the caller's own seat; the same limit as close.
router.post("/messages/threads/:threadId/mute", requireAuth, rateLimit("msg-thread", 60, 20), messaging.muteThread);
router.delete("/messages/threads/:threadId/mute", requireAuth, rateLimit("msg-thread", 60, 20), messaging.unmuteThread);
router.post("/messages/threads/:threadId/open", requireAuth, rateLimit("msg-thread", 60, 20), messaging.reopenThread);

// Group threads. `createGroup` and `updateGroup` are multipart because both
// carry the group picture; the rest are plain JSON.
router.post("/messages/group", requireAuth, rateLimit("msg-group", 300, 10), uploadGroupAvatar.single("avatar"), messaging.createGroup);
router.get("/messages/threads/:threadId/group", requireAuth, messaging.getGroupDetail);
router.patch("/messages/threads/:threadId/group", requireAuth, rateLimit("msg-group", 60, 20), uploadGroupAvatar.single("avatar"), messaging.updateGroup);
router.post("/messages/threads/:threadId/members", requireAuth, rateLimit("msg-group", 60, 20), messaging.inviteGroupMembers);
router.post("/messages/threads/:threadId/members/:memberId/role", requireAuth, rateLimit("msg-group", 60, 20), messaging.setGroupMemberRole);
router.post("/messages/threads/:threadId/transfer", requireAuth, rateLimit("msg-group", 60, 10), messaging.transferGroupOwnership);
router.post("/messages/threads/:threadId/leave", requireAuth, rateLimit("msg-group", 60, 10), messaging.leaveGroup);

// ─── Settings (Foundation) ───────────────────────────────────────────

router.get("/settings", requireAuth, revalidatedJson, settings.getSettings);
router.patch("/settings", requireAuth, validate(updateSettingsSchema), settings.updateSettings);
router.post("/settings", requireAuth, validate(updateSettingsSchema), settings.updateSettings);
// 2.2.19z (#2679): the AI setup sheet's consent, per account (contracts/aiSetupConsent.js). Stored in the account's
// settings row (purged with the account); never enforced on Assemble.
router.get("/verse-create/ai-consent", requireAuth, rateLimit("ai-consent-read", 60, 60), aiSetupConsent.getAiSetupConsent);
router.post("/verse-create/ai-consent", requireAuth, rateLimit("ai-consent", 60, 20), validate(aiSetupConsentSchema), aiSetupConsent.recordAiSetupConsent);
router.get("/legal/catalog", legalConsent.getPublicLegalCatalog);

// PS-AGE-API-904 (Texas SCOPE ch. 509; owner option A): the mutual-consent parent link
// (contract parent-link-contract.json). Every change needs an Idempotency-Key and confirm: true.
router.get("/parent-link", requireAuth, rateLimit("parent-link-read", 60, 60), parentLink.readHandler);
router.get("/parent-link/operations/:operationId", requireAuth, rateLimit("parent-link-read", 60, 60), parentLink.operationHandler);
router.get("/parent-link/links/:linkId/events", requireAuth, rateLimit("parent-link-read", 60, 60), parentLink.eventsHandler);
router.post("/parent-link/invitations", requireAuth, rateLimit("parent-link-write", 60, 20), parentLink.inviteHandler);
router.post("/parent-link/invitations/:invitationId/cancel", requireAuth, rateLimit("parent-link-write", 60, 20), parentLink.cancelHandler);
router.post("/parent-link/invitations/:invitationId/accept", requireAuth, rateLimit("parent-link-write", 60, 20), parentLink.acceptHandler);
router.post("/parent-link/invitations/:invitationId/decline", requireAuth, rateLimit("parent-link-write", 60, 20), parentLink.declineHandler);
router.post("/parent-link/links/:linkId/end", requireAuth, rateLimit("parent-link-write", 60, 20), parentLink.endHandler);
// 904 part 2: the parent's controls, the teen's time use and the §509.103 data tools.
router.get("/parent-link/links/:linkId/controls", requireAuth, rateLimit("parent-link-read", 60, 60), parentControls.controlsReadHandler);
router.put("/parent-link/links/:linkId/controls", requireAuth, rateLimit("parent-link-write", 60, 20), parentControls.controlsWriteHandler);
router.get("/parent-link/links/:linkId/usage", requireAuth, rateLimit("parent-link-read", 60, 60), parentControls.usageReadHandler);
router.get("/parent-link/links/:linkId/data", requireAuth, rateLimit("parent-link-data", 60, 10), parentControls.dataReadHandler);
router.get("/parent-link/links/:linkId/data/download", requireAuth, rateLimit("parent-link-data", 60, 10), parentControls.dataDownloadHandler);
router.post("/parent-link/links/:linkId/data/delete", requireAuth, rateLimit("parent-link-write", 60, 20), parentControls.dataDeleteHandler);
router.post("/usage/heartbeat", requireAuth, rateLimit("usage-heartbeat", 60, 10), parentControls.heartbeatHandler);

// PS-SAFE-API-011 hold tier: the caller's OWN held texts (contract held-text-contract.json, "read").
router.get("/held-text", requireAuth, rateLimit("held-text-read", 60, 60), heldTextReadHandler);
// The exact lookup by operation (scope + id) when the first answer was lost; before /:heldId.
router.get("/held-text/operation", requireAuth, rateLimit("held-text-read", 60, 60), heldTextOperationHandler);
router.get("/held-text/:heldId", requireAuth, rateLimit("held-text-read", 60, 60), heldTextItemHandler);
router.post("/held-text/:heldId/withdraw", requireAuth, rateLimit("held-text-withdraw", 60, 30), heldTextWithdrawHandler);
router.get("/legal/consent-status", requireAuth, legalConsent.getConsentStatus);
router.post("/legal/accept", requireAuth, legalConsent.acceptLegalDocuments);

// ─── PS-AGE-API-031: store age signal (contracts/age-signal-contract.json) ──
// The native bridge reports the latest Apple Declared Age Range / Google Play
// Age Signals result on each launch. The answer is the account's effective age
// status under the lowest-age rule; a client report can only ever restrict.
router.post("/account/age-signal", requireAuth, rateLimit("age-signal", 3600, 30), validate(storeAgeSignalSchema), async (req, res) => {
  try {
    const userId = req.session?.user?.id || req.user?.id;
    return res.json(await accountAgeSignals.recordAgeSignal({ userId, signal: req.body }));
  } catch (err) {
    if (!err?.status || err.status >= 500) logger.error({ err, context: "ageSignal.record" }, "Age signal not recorded");
    return res.status(err?.status || 503).json({ ok: false, code: err?.code || "age_signal_unavailable", error: err?.status ? err.message : "The age signal could not be recorded" });
  }
});
// ─── PS-SAFE-API-012: TAKE IT DOWN notices (public; no account) ──────────
// Anyone may file. CSRF double-submit applies exactly as for every /rora/main
// write: fetch GET /rora/main/csrf first. Limited per network address (the
// shared limiter above skips anonymous callers). Contract: phase3-round2.md §3.
function takedownRateLimit(prefix, windowSec, limit) {
  return async (req, res, next) => {
    const { allowed } = await rateLimitKeyed({ key: `${prefix}:${req.ip || "unknown"}`, windowSec, limit });
    if (!allowed) return res.status(429).json({ ok: false, code: "takedown_rate_limited", error: "Too many requests. Try again later." });
    return next();
  };
}
function takedownFailure(res, err, context) {
  if (!err?.status || err.status >= 500) logger.error({ err, context }, "TAKE IT DOWN request failed");
  return res.status(err?.status || 503).json({ ok: false, code: err?.code || takedownRequests.TAKEDOWN_ERRORS.UNAVAILABLE,
    error: err?.status ? err.message : "The request could not be recorded. Try again." });
}
router.post("/legal/takedown-requests", takedownRateLimit("takedown-submit", 3600, 5), validate(takedownRequestSchema), async (req, res) => {
  try {
    const result = await takedownRequests.submitTakedownRequest(req.body);
    return res.status(result.replayed ? 200 : 201).json(result);
  } catch (err) { return takedownFailure(res, err, "takedown.submit"); }
});
router.post("/legal/takedown-requests/lookup", takedownRateLimit("takedown-lookup", 3600, 60), validate(takedownLookupSchema), async (req, res) => {
  try { return res.json(await takedownRequests.lookupTakedownRequest(req.body.clientRequestId)); }
  catch (err) { return takedownFailure(res, err, "takedown.lookup"); }
});
router.get("/legal/takedown-requests/:reference", takedownRateLimit("takedown-status", 3600, 60), async (req, res) => {
  try { return res.json(await takedownRequests.takedownStatus(req.params.reference)); }
  catch (err) { return takedownFailure(res, err, "takedown.status"); }
});


// The Rora Main tutorial: its lifecycle and the first-steps list
// (contracts/onboarding.js). Separate from /settings because the record is
// service-owned and moves only by run-tagged actions.
router.get("/onboarding", requireAuth, onboarding.getOnboarding);
router.patch("/onboarding", requireAuth, rateLimit("onboarding", 60, 60), validate(onboardingUpdateSchema), onboarding.updateOnboarding);

// Backer ads preference (Kickstarter backer privilege)
router.get("/ads/preference", requireAuth, backerAds.getAdsPreference);
router.post("/ads/preference", requireAuth, backerAds.setAdsPreference);

// ─── Block List (Safety) ─────────────────────────────────────────────

router.get("/settings/blocks", requireAuth, blockService.getBlocks);
router.post("/settings/blocks", requireAuth, blockService.addBlock);
router.delete("/settings/blocks/:targetUserId", requireAuth, blockService.removeBlock);
// What relation the caller holds toward one person. The global block/restrict
// modal opens from anywhere and has to know before it renders.
router.get("/settings/blocks/relation/:targetUserId", requireAuth, blockService.getRelation);

// ─── Verse Hub (Foundation) ──────────────────────────────────────────

router.get("/overview", requireAuth, verseHub.getOverview);
router.get("/verses/hub", requireAuth, revalidatedJson, verseHub.getVerseHub);
router.get("/verses/joined", requireAuth, revalidatedJson, verseHub.getJoinedVerses);
router.post("/verses/join", requireAuth, rateLimit("vjoin", 60, 5), validate(joinVerseSchema), verseHub.joinVerse);
router.post("/verses/feedback", requireAuth, verseHub.recordFeedback);
router.get("/verses/subaccounts", requireAuth, verseHub.getSubaccountPanel);
router.post("/verses/subaccounts/default", requireAuth, verseHub.setDefaultVerse);
// Release 2.2.18 (owner item 10): no default Verse at all.
router.delete("/verses/subaccounts/default", requireAuth, verseHub.clearDefaultVerse);
router.post("/verses/subaccounts/pin", requireAuth, verseHub.updatePinnedVerse);
router.post("/verses/favourite", requireAuth, rateLimit("verse-favourite", 60, 60), verseHub.toggleFavouriteVerse);
router.post("/verses/leave", requireAuth, verseHub.leaveVerse);
router.get("/verses/recommendations", requireAuth, verseHub.getRecommendations);
router.get("/verses/directory", requireAuth, verseHub.getVerseDirectory);
router.get("/verses/search", requireAuth, verseHub.searchVerses);

// ─── Verse Root Settings ────────────────────────────────────────────

router.get("/verses/settings-root", requireAuth, verseRootSettings.getVerseRootSettings);
router.patch("/verses/settings-root", requireAuth, verseRootSettings.patchVerseRootSettings);

// ─── Lightweight Joined List (Gear Drawer) ──────────────────────────

router.get("/verses/joined-list", requireAuth, revalidatedJson, async (req, res) => {
  const userId = req.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  try {
    // PHASE 10B-A2 Task 6 — instance-aware joined list. Each row carries
    // `verseId`, `subaccountId`, `slug`, and the manifest's `defaultSurface`
    // so the frontend can thread verseId to default/pin/favourite setters
    // and route entries to the archetype's declared landing surface.
    const [{ getJoinedMemberships }, { getSettingsRow }] = await Promise.all([
      import("./models/verseHubModel.js"),
      import("./models/settingsModel.js"),
    ]);

    const [memberships, settingsRow, verseMetadata] = await Promise.all([
      getJoinedMemberships(userId),
      getSettingsRow(userId),
      // 2.2.19 (owner item 19): a predefined Verse goes by its catalog name, as the Hub and Join Manager show it.
      getAllVerseMetadata().catch(() => new Map()),
    ]);

    const settings = settingsRow?.settings || {};
    const defaultVerse = String(settings?.verses?.defaultVerse || "").trim().toLowerCase() || null;
    const pinned = Array.isArray(settings?.platform?.quickSwitchPinnedVerses)
      ? settings.platform.quickSwitchPinnedVerses.map((v) => String(v).trim().toLowerCase()).filter(Boolean)
      : [];
    const favourites = Array.isArray(settings?.verses?.favouriteVerses)
      ? settings.verses.favouriteVerses.map((v) => String(v).trim().toLowerCase()).filter(Boolean)
      : [];

    const dedupeIds = (values) => Array.from(new Set(
      (Array.isArray(values) ? values : [])
        .map((v) => Number(v))
        .filter((n) => Number.isFinite(n) && n > 0)
    ));
    const defaultVerseId = Number(settings?.verses?.defaultVerseId);
    const defaultVerseIdValue = Number.isFinite(defaultVerseId) && defaultVerseId > 0 ? defaultVerseId : null;
    const pinnedIds = dedupeIds(settings?.platform?.quickSwitchPinnedVerseIds);
    const favouriteIds = dedupeIds(settings?.verses?.favouriteVerseIds);
    const favouriteVerseOrder = Array.isArray(settings?.verses?.favouriteVerseOrder)
      ? settings.verses.favouriteVerseOrder.map((value) => String(value || "").trim().toLowerCase()).filter(Boolean)
      : [];

    // PHASE 3 — instance-native settings isolation. A self-verse (non
    // predefined, carries a verseId) resolves default/pin/favourite ONLY from
    // the verseId lists, never from the shared `aesthetic_club` versetype key —
    // otherwise pinning one self-verse would mark every sibling self-verse
    // pinned too. Predefined verses keep legacy key matching. The rule lives in
    // a pure, contract-tested helper so the backend and the Phase 3 contract
    // share one definition.
    const joined = (memberships || [])
      .map((m) => {
        const flags = resolveInstanceSettingFlags(
          { verseId: m.verseId, versetype: m.versetype, isPredefined: m.isPredefined === true },
          {
            defaultVerse,
            defaultVerseId: defaultVerseIdValue,
            pinnedKeys: pinned,
            pinnedIds,
            favouriteKeys: favourites,
            favouriteIds,
          },
        );
        return {
          verseKey:       m.versetype,
          verseId:        m.verseId,
          subaccountId:   m.subaccountId,
          slug:           m.slug,
          // One name per Verse: a predefined Verse's catalog name (its compiled payload said "Aesthetics Verse"
          // while the Hub and Join Manager said "Aesthetic Verse").
          name:           (m.isPredefined === true && String(verseMetadata?.get?.(m.versetype)?.displayName || "").trim()) || m.name,
          isPredefined:   m.isPredefined === true,
          defaultSurface: m.defaultSurface,
          archetype:      m.archetype,
          recipeKey:      m.recipeKey || null,
          joinedAt:       m.joinedAt,
          isDefault:      flags.isDefault,
          isPinned:       flags.isPinned,
          isFavourite:    flags.isFavourite,
          // Release 2.2.19 (owner item 19): an owner cannot leave their own Verse (the leave route answers 403), so
          // Join Manager hides Leave for these rows. Rora's predefined Verses have no person as owner.
          isOwner:        m.isPredefined !== true && Number(m.ownerUserId) > 0 && Number(m.ownerUserId) === Number(userId),
        };
      })
      .filter((r) => r.verseKey);

    return res.status(200).json({
      joined: orderVerseCollection(joined, settings),
      defaultVerse,
      defaultVerseId: defaultVerseIdValue,
      pinned,
      pinnedVerseIds: pinnedIds,
      favourites,
      favouriteVerseIds: favouriteIds,
      favouriteVerseOrder,
      favouriteVerseTimestamps: settings?.verses?.favouriteVerseTimestamps || {},
    });
  } catch (error) {
    logger.error({ err: error, context: "verses.joined-list" }, "Failed to fetch joined verse list");
    return res.status(500).json({ message: "Failed to fetch joined list" });
  }
});

// ─── Verse Event Ingestion (V1 Recommender) ─────────────────────────

router.post("/verses/event", requireAuth, rateLimit("vevt-main", 60, 120), validate(verseHubEventSchema), async (req, res) => {
  const userId = req.user?.id || req.session?.user?.id;
  if (!userId) return res.status(401).json({ message: "Unauthorized" });

  const { verseKey, eventType, surface, context } = req.body;
  if (!verseKey || !eventType) {
    return res.status(400).json({ message: "verseKey and eventType are required" });
  }

  try {
    const result = await verseEvent.recordEvent(userId, { verseKey, eventType, surface, context });
    return res.status(200).json({ message: "Event recorded", ...result });
  } catch (error) {
    const msg = String(error?.message || "").toLowerCase();
    // A rejected event is the caller's input, never a server failure. The self-Verse identity rejection carries none
    // of the words below, so it is matched by its code (PS-FUNC-API-115; it answered 500 before).
    if (error?.code === "SELF_VERSE_EVENT_IDENTITY_INCOMPLETE"
      || msg.includes("invalid") || msg.includes("unknown") || msg.includes("disabled") || msg.includes("required")) {
      return res.status(400).json({ message: error.message });
    }
    logger.error({ err: error, context: "verses.event" }, "Failed to record verse event");
    return res.status(500).json({ message: "Failed to record verse event" });
  }
});

// ─── Saved Content ──────────────────────────────────────────────────

router.post("/saved/toggle", requireAuth, rateLimit("saved", 60, 30), savedContent.toggleSave);
router.get("/saved", requireAuth, savedContent.getSavedContent);
router.get("/saved/check", requireAuth, savedContent.checkSaved);

// ─── Friends Corner ─────────────────────────────────────────────────

router.get("/friends-corner", requireAuth, friendsCorner.getFriendsCorner);
router.get("/friends-corner/:friendId/verses", requireAuth, friendsCorner.getFriendVerses);
router.get("/friends-corner/:friendId/posts", requireAuth, friendsCorner.getFriendPosts);
router.post("/friends-corner/:friendId/seen", requireAuth, rateLimit("fcorner", 60, 30), friendsCorner.markFriendSeen);

// ─── Joined-Verse Feed (Content Packet Delivery) ────────────────────

router.get("/feed/joined-verses", requireAuth, contentDelivery.getJoinedVerseFeed);

// ─── Look Into (Verse Message Summaries + Full Thread Mode) ─────────

router.get("/messages/look-into", requireAuth, revalidatedJson, lookInto.getLookIntoSummaries);
router.get("/messages/look-into/thread", requireAuth, lookInto.getLookIntoThread);
router.post('/messages/look-into/operations/:operationId/send', requireAuth, rateLimit('msg', 60, 30), screenTextBeforeWrite("verse_dm", ["text"], { existingOperation: lookIntoOperationReceipt() }), sendStagedLookIntoMessage);
router.post('/messages/look-into/operations/:operationId/status', requireAuth, rateLimit('msg-status', 60, 120), getStagedLookIntoMessageStatus);
router.post("/messages/look-into/send", requireAuth, messageUploadTransport.chat, validate(sendLookIntoMessageSchema), screenTextBeforeWrite("verse_dm", ["text"]), messageUploadTransport.run(lookInto.sendLookIntoMessage));
router.post('/messages/look-into/:verseKey/threads/:threadId/uploads/:uploadId/:slot', requireAuth, rateLimit('msg-upload', 60, 30), authorizeLookIntoMessageUpload, messageUploadTransport.stage('chat'), messageUploadTransport.run(stageLookIntoMessageAttachment));
router.post('/messages/look-into/:verseKey/threads/:threadId/uploads/:uploadId/:slot/status', requireAuth, rateLimit('msg-upload-read', 60, 120), getLookIntoMessageAttachmentStatus);
router.post("/messages/look-into/read", requireAuth, lookInto.markLookIntoRead);

// ─── Verse Likes (Popularity + Recommendation Signal) ───────────────

router.post("/verses/like", requireAuth, verseLike.toggleVerseLike);
router.get("/verses/likes", requireAuth, revalidatedJson, verseLike.getUserVerseLikes);

// ─── Verse Metadata Registry ────────────────────────────────────────

router.get("/verses/metadata", requireAuth, revalidatedJson, async (req, res) => {
  try {
    const all = await getAllVerseMetadata();
    return res.json({ metadata: Object.fromEntries(all) });
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch verse metadata" });
  }
});

router.get("/verses/metadata/:verseKey", requireAuth, revalidatedJson, async (req, res) => {
  try {
    const meta = await getVerseMetadata(req.params.verseKey);
    if (!meta) return res.status(404).json({ error: "Verse not found" });
    return res.json({ metadata: meta });
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch verse metadata" });
  }
});

router.get("/verses/browse", requireAuth, async (req, res) => {
  try {
    const browsable = await getBrowsableVerses();
    return res.json({ verses: browsable });
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch browsable verses" });
  }
});

router.get("/verses/browse-stats", requireAuth, async (req, res) => {
  try {
    const stats = await getAllBrowseStats();
    return res.json({ stats });
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch browse stats" });
  }
});

router.get("/verses/browse-stats/:verseKey", requireAuth, async (req, res) => {
  try {
    const stats = await getBrowseStats(req.params.verseKey);
    if (!stats) return res.status(404).json({ error: "Verse not found" });
    return res.json(stats);
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch verse browse stats" });
  }
});

// ─── Verse Visual Cache Buster ───────────────────────────────────────

router.patch("/verses/metadata/:verseKey/assets/cache-buster", requireAuth, async (req, res) => {
  try {
    const { verseKey } = req.params;
    const { bump, set } = req.body || {};

    const result = await bumpCacheBuster(verseKey, { bump, set });
    const visuals = resolveVerseVisuals(result.assets);

    return res.json({
      verseKey,
      cacheBuster: result.cacheBuster,
      heroUrl: visuals.heroUrl,
      backgroundUrl: visuals.backgroundUrl,
    });
  } catch (err) {
    if (err.message?.includes("not found")) {
      return res.status(404).json({ error: err.message });
    }
    logger.error({ err, context: "cache-buster" }, "Failed to bump verse visual cache buster");
    return res.status(500).json({ error: "Failed to bump cache buster" });
  }
});

// ─── Subaccount Cockpit ─────────────────────────────────────────────

router.get("/cockpit", requireAuth, async (req, res) => {
  try {
    const userId = req.session.user.id;
    const data = await cockpit.buildCockpitData(userId);
    return res.json(projectMediaDeep(data));
  } catch (err) {
    logger.error({ err, context: "cockpit" }, "Failed to build cockpit data");
    return res.status(500).json({ error: "Failed to build cockpit data" });
  }
});

router.post("/cockpit/default", requireAuth, rateLimit("cockpit", 60, 30), validate(cockpitDefaultSchema), async (req, res) => {
  try {
    await cockpit.setDefault(req.session.user.id, req.body.subaccountId);
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: "Failed to set default" });
  }
});

router.post("/cockpit/pin", requireAuth, rateLimit("cockpit", 60, 30), validate(cockpitPinSchema), async (req, res) => {
  try {
    const pinned = await cockpit.togglePin(req.session.user.id, req.body.subaccountId);
    return res.json({ pinned });
  } catch (err) {
    return res.status(500).json({ error: "Failed to toggle pin" });
  }
});

router.post("/cockpit/deactivate", requireAuth, rateLimit("cockpit", 60, 30), validate(cockpitDeactivateSchema), async (req, res) => {
  try {
    await cockpit.deactivateSubaccount(req.session.user.id, req.body.subaccountId, {
      duration: req.body.duration,
      reason: req.body.reason,
    });
    return res.json({ success: true });
  } catch (err) {
    // MAIN-B5 C5-14.3: the owner refusal and a foreign/missing persona are
    // explicit, not a generic failure (the client hides the option for
    // `role: "owner"`; the server enforces it).
    if (err?.code === "VERSE_OWNER_CANNOT_LEAVE") {
      return res.status(403).json({ code: "verse_owner_cannot_deactivate",
        error: "You own this Verse, so its identity cannot be deactivated." });
    }
    if (err?.code === "SUBACCOUNT_NOT_FOUND") return res.status(404).json({ code: "subaccount_not_found", error: "Subaccount not found" });
    // MAIN-B5 C5-14.2: dormancy refusals, each truthful and changing nothing.
    if (err?.code === "SUBACCOUNT_LEFT") {
      return res.status(409).json({ code: "subaccount_already_left", error: "This identity has left the Verse." });
    }
    if (err?.code === "VERSE_MEMBERSHIP_BANNED") {
      return res.status(403).json({ code: "verse_membership_banned", error: "This identity cannot be changed in this Verse." });
    }
    if (err?.code === "DEACTIVATE_UNAVAILABLE") {
      res.set("Retry-After", "60");
      return res.status(503).json({ code: "deactivate_unavailable", error: "Deactivate is not available right now." });
    }
    return res.status(500).json({ error: "Failed to deactivate subaccount" });
  }
});

router.post("/cockpit/reactivate", requireAuth, rateLimit("cockpit", 60, 30), validate(cockpitReactivateSchema), async (req, res) => {
  try {
    await cockpit.reactivateSubaccount(req.session.user.id, req.body.subaccountId);
    return res.json({ success: true });
  } catch (err) {
    if (err?.code === "VERSE_INVITE_ONLY") return res.status(403).json({ error: err.message, code: err.code });
    if (err?.code === "SUBACCOUNT_NOT_FOUND") return res.status(404).json({ code: "subaccount_not_found", error: "Subaccount not found" });
    return res.status(500).json({ error: "Failed to reactivate subaccount" });
  }
});

router.post("/cockpit/slots", requireAuth, rateLimit("cockpit", 60, 30), validate(cockpitSlotsSchema), async (req, res) => {
  try {
    await cockpit.updateSlotOrder(req.session.user.id, req.body.slotMap);
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update slot order" });
  }
});

router.post("/cockpit/backer-badge", requireAuth, rateLimit("cockpit", 60, 30), validate(cockpitBackerBadgeSchema), async (req, res) => {
  try {
    const result = await cockpit.setBackerBadgeVisibility(
      req.session.user.id,
      req.body.subaccountId,
      req.body.showBackerBadge
    );
    return res.json({ success: true, ...result });
  } catch (err) {
    if (Number(err?.status) === 400) {
      return res.status(400).json({
        error: err?.message || "Backer badge is not available for this account",
        code: err?.code || "backer_badge_unavailable",
      });
    }
    return res.status(500).json({ error: "Failed to update backer badge visibility" });
  }
});

router.post("/cockpit/backer-badge/redeem", requireAuth, rateLimit("backer_redeem", 15 * 60, 10), validate(backerRedeemSchema), async (req, res) => {
  try {
    const result = await redeemBackerClaim(req.body.backerCode, req.session.user.id);
    if (!result.ok) {
      const status = result.code === "already_backer" || result.code === "backer_badge_cap_reached" ? 409 : 400;
      return res.status(status).json({ error: result.message, code: result.code });
    }

    // Update session with new backer state
    req.session.user = {
      ...req.session.user,
      isBacker: true,
      backerBadgeTier: result.grantValues?.backer_badge_tier || "kickstarter_gradient",
    };

    // Persist session so backer state survives across requests
    if (typeof req.session.save === "function") {
      await new Promise((resolve) => req.session.save(() => resolve()));
    }

    return res.json({
      success: true,
      isBacker: true,
      backerBadgeTier: result.grantValues?.backer_badge_tier || "kickstarter_gradient",
    });
  } catch (err) {
    return res.status(500).json({ error: "Failed to redeem backer code" });
  }
});

// ─── Per-Verse State Panel Registry ─────────────────────────────────

router.get("/panels/:verseKey", requireAuth, (req, res) => {
  const panels = getPanelsForVerse(req.params.verseKey);
  return res.json({ panels });
});

router.get("/panels", requireAuth, (req, res) => {
  const verseKeys = getRegisteredVerseKeys();
  const registry = {};
  for (const key of verseKeys) {
    registry[key] = getPanelsForVerse(key);
  }
  return res.json({ registry });
});

// ─── Presence ───────────────────────────────────────────────────────

router.post("/presence/heartbeat", requireAuth, rateLimit("presence", 60, 30), async (req, res) => {
  try {
    await presence.heartbeat(req.session.user.id);
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: "Failed to update presence" });
  }
});

router.post("/presence/status", requireAuth, rateLimit("presence", 60, 30), validate(presenceStatusSchema), async (req, res) => {
  try {
    await presence.setStatus(req.session.user.id, req.body.status, req.body.customStatus);
    return res.json({ success: true });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

router.get("/presence/:userId", requireAuth, async (req, res) => {
  try {
    const data = await presence.getPresence(parseInt(req.params.userId), req.session.user.id);
    return res.json(data);
  } catch (err) {
    return res.status(500).json({ error: "Failed to get presence" });
  }
});

router.post("/presence/batch", requireAuth, validate(presenceBatchSchema), async (req, res) => {
  try {
    const map = await presence.getPresenceBatch(req.body.userIds || [], req.session.user.id);
    return res.json({ presences: Object.fromEntries(map) });
  } catch (err) {
    return res.status(500).json({ error: "Failed to get presence batch" });
  }
});

// ─── Connectors ─────────────────────────────────────────────────────

/** A connector row without its stored picture value (metadata.identity.avatarMedia), which only the card projects. */
function withoutStoredAvatarMedia(row) {
  const identity = row?.metadata?.identity;
  if (!identity || typeof identity !== "object" || !("avatarMedia" in identity)) return row;
  const { avatarMedia: _stored, ...rest } = identity;
  return { ...row, metadata: { ...row.metadata, identity: rest } };
}

router.get("/connectors", requireAuth, async (req, res) => {
  try {
    // 2.2.18 item 7: a Discord account linked without an import shows on the owner's own card ("only me").
    const data = await connectors.withPlainDiscordLink(req.session.user.id, await connectors.getUserConnectors(req.session.user.id));
    // `cards` is the rendered shape the profile connector card consumes, built
    // here so the self view and the viewer view (in /profile/:username/activity)
    // cannot drift apart. `unlockedTileKeys` is what a linked Discord's verified
    // connections light up — see collectUnlockedTileKeys.
    const cards = data.map((row) => connectors.buildConnectorCardView(row)).filter(Boolean);
    // Release 2.2.19 (owner item 16): a Discord picture whose installed value is missing or not servable (2.2.18a
    // stored an internal storage URL) is imported again, through the same admission, when its owner reads this.
    const discordRow = data.find((row) => row?.connector_key === "discord" && row?.status === "linked");
    if (discordRow && discordAvatarNeedsImport(discordRow?.metadata?.identity)) void importDiscordAvatarForUser(req.session.user.id);
    return res.json({
      // Never an internal address: the raw rows go without the stored picture value (the card carries its URL).
      connectors: data.map(withoutStoredAvatarMedia),
      cards,
      unlockedTileKeys: connectors.collectUnlockedTileKeys(cards),
    });
  } catch (err) {
    logger.error({ err, context: "connectors.list" }, "Failed to fetch connectors");
    return res.status(500).json({ error: "Failed to fetch connectors" });
  }
});

router.post("/connectors/link", requireAuth, rateLimit("connector", 60, 30), validate(linkConnectorSchema), async (req, res) => {
  try {
    await connectors.linkConnector(req.session.user.id, req.body);
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: "Failed to link connector" });
  }
});

router.post("/connectors/unlink", requireAuth, validate(unlinkConnectorSchema), async (req, res) => {
  try {
    await connectors.unlinkConnector(req.session.user.id, req.body.connectorType, req.body.connectorKey);
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: "Failed to unlink connector" });
  }
});

router.get("/connectors/activity", requireAuth, async (req, res) => {
  try {
    const data = await connectors.getRecentActivity(req.session.user.id, parseInt(req.query.limit) || 10);
    return res.json({ activity: data, slots: connectors.buildActivitySlots(data) });
  } catch (err) {
    return res.status(500).json({ error: "Failed to fetch connector activity" });
  }
});

router.get("/connectors/catalog", requireAuth, (req, res) => {
  return res.json({ catalog: connectors.CONNECTOR_CATALOG });
});

// ─── Spotify OAuth ──────────────────────────────────────────────────

router.get("/connectors/spotify/start", requireAuth, spotifyConnector.startSpotifyOAuth);
router.get("/connectors/spotify/callback", requireAuth, spotifyConnector.handleSpotifyCallback);
router.post("/connectors/spotify/disconnect", requireAuth, spotifyConnector.disconnectSpotify);

// ─── Profile Resolver (username-first, canonical URL support) ────────

router.get("/profile/public/resolve/:username", async (req, res) => {
  try {
    const rawUsername = String(req.params.username || "").trim();
    if (!rawUsername) {
      return res.status(400).json({ error: "Username is required" });
    }

    const resolved = await identityModel.resolveCanonicalUsername(rawUsername);
    if (!resolved) {
      return res.status(404).json({ error: "Profile not found" });
    }
    if (await isDormantAccount(resolved.userId)) {
      return res.status(404).json({ error: "Profile not found" });
    }

    const payload = await buildPublicProfilePayload(resolved.userId, { contentLimit: 1 });
    if (!payload?.ok) {
      return res.status(Number(payload?.status || 500)).json({ error: payload?.error || "Failed to resolve profile" });
    }

    return res.status(200).json({
      userId: payload.userId,
      username: rawUsername,
      canonicalUsername: payload.canonicalUsername,
      isPrivate: false,
      profile: payload.aggregated,
      verses: [],
      isOwnProfile: false,
    });
  } catch (err) {
    logger.error({ err, context: "profile.publicResolve" }, "Failed to resolve public profile by username");
    return res.status(500).json({ error: "Failed to resolve profile" });
  }
});

router.get("/profile/public/:userId", async (req, res) => {
  try {
    if (await isDormantAccount(req.params.userId)) {
      return res.status(404).json({ error: "Profile not found" });
    }
    const payload = await buildPublicProfilePayload(req.params.userId, {
      contentLimit: Math.max(10, Math.min(parseInt(req.query.contentLimit) || 24, 80)),
      contentBefore: req.query.contentBefore || null,
    });

    if (!payload?.ok) {
      return res.status(Number(payload?.status || 500)).json({ error: payload?.error || "Failed to build profile" });
    }

    return res.json(payload.aggregated);
  } catch (err) {
    logger.error({ err, context: "profile.publicAggregate" }, "Failed to build public aggregated profile");
    return res.status(500).json({ error: "Failed to build profile" });
  }
});

// Its own bucket: a profile open spends one resolve AND one profile read, so
// sharing the bucket allowed five opens a minute (8B profile-path trace,
// 2026-10-02). Each route keeps its own 10 per minute.
router.get("/profile/resolve/:username", requireAuth, rateLimit("profile-resolve", 60, 10), async (req, res) => {
  try {
    const viewerUserId = req.session.user.id;
    const rawUsername = String(req.params.username || "").trim();

    if (!rawUsername) {
      return res.status(400).json({ error: "Username is required" });
    }

    // Resolve username to canonical form (case-insensitive)
    const resolved = await identityModel.resolveCanonicalUsername(rawUsername);
    if (!resolved) {
      return res.status(404).json({ error: "Profile not found" });
    }

    const { userId: profileUserId, canonicalUsername } = resolved;
    const isOwnProfile = Number(viewerUserId) === Number(profileUserId);
    if (!isOwnProfile && await isDormantAccount(profileUserId)) {
      return res.status(404).json({ error: "Profile not found" });
    }

    // Block check
    if (!isOwnProfile) {
      try {
        const blocked = await blockModel.isBlocked(viewerUserId, profileUserId);
        if (blocked) {
          return res.status(403).json({ error: "Profile unavailable" });
        }
      } catch {
        return res.status(403).json({ error: "Profile unavailable" });
      }
    }

    // Fetch core user + profile + friends
    const [{ data: user, error: userErr }, { data: profile }, { data: friendRows }] = await Promise.all([
      supabase.from("rora").select(PROFILE_USER_SELECT).eq("id", profileUserId).maybeSingle(),
      supabase.from("user_profiles").select("*").eq("user_id", profileUserId).maybeSingle(),
      supabase.from("friends").select("friend_id").eq("user_id", profileUserId),
    ]);

    if (userErr || !user) {
      return res.status(404).json({ error: "Profile not found" });
    }

    const friendIds = (friendRows || []).map((f) => Number(f.friend_id)).filter((id) => Number.isFinite(id));
    const viewerRelation = getViewerRelation(viewerUserId, profileUserId, friendIds);
    const { profile: effectiveProfile } = await withEffectiveActivityPrivacy(profileUserId, profile || {});

    // Privacy check — return limited data for private profiles
    if (!isOwnProfile) {
      try {
        const { allowed } = await canViewUserProfile(
          viewerUserId,
          profileUserId,
          (profile || {}).privacy_settings || {},
        );
        if (!allowed) {
          return res.status(200).json({
            userId: profileUserId,
            username: rawUsername,
            canonicalUsername,
            isPrivate: true,
            profile: {
              core: {
                userId: profileUserId,
                username: canonicalUsername,
                profilePicture: resolveProfilePicture((profile || {}).profile_picture),
                // The effective profile carries the resolved visibility. Reading
                // the raw row here used to report "private" for everyone, since
                // the key exists on no profile row.
                profileVisibility: effectiveProfile.privacy_settings?.profileVisibility,
              },
            },
            verses: [],
            isOwnProfile: false,
          });
        }
      } catch {
        return res.status(500).json({ error: "Unable to verify profile access" });
      }
    }

    const projectedFriendIds = await resolveProfileFriendProjection({
      profileUserId,
      viewerUserId,
      profileFriendIds: friendIds,
    });

    // Build full aggregated profile
    const [
      { count: verseCount },
      { count: contentCount },
      presenceData,
      verseRowsResult,
    ] = await Promise.all([
      // Each track changed a different element here, so both changes stand.
      // Track A: the seat count excludes an operator's outreach drafts.
      countProfileVerseSeats(profileUserId),
      // Track B: the post count is restricted to what this viewer may see.
      // `.is("verse_type", null)` is not lost — `restrictMainPostQuery` applies
      // it itself unless `includeVerse` is passed, so the Main-only scope the
      // base query spelled out inline is now the helper's default.
      restrictMainPostQuery(supabase.from("rora_posts").select("id", { count: "exact", head: true }).eq("user_id", profileUserId), await mainPostAudience(viewerUserId)),
      presence.getPresence(profileUserId, viewerUserId),
      supabase.from("verse_sub_accounts").select("versetype, last_active_at").eq("user_id", profileUserId).is("deactivated_at", null),
    ]);

    // Friend enrichment
    let friendsForAggregation = [];
    if (projectedFriendIds.length > 0) {
      const [{ data: fu }, { data: fp }] = await Promise.all([
        supabase.from("rora").select("id, username, name").in("id", projectedFriendIds),
        supabase.from("user_profiles").select("user_id, profile_picture").in("user_id", projectedFriendIds),
      ]);
      const friendUserMap = Object.fromEntries((fu || []).map((row) => [Number(row.id), row]));
      const friendPfpMap = Object.fromEntries((fp || []).map((row) => [Number(row.user_id), row.profile_picture || null]));
      friendsForAggregation = projectedFriendIds.map((id) => ({
        friend_id: id,
        username: friendUserMap[id]?.username || "Unknown",
        display_name: friendUserMap[id]?.name || friendUserMap[id]?.username || "Unknown",
        profile_picture: friendPfpMap[id] || null,
      }));
    }

    const aggregated = buildAggregatedProfile({
      user,
      profile: effectiveProfile,
      viewerRelation,
      viewerUserId,
      counts: { verseCount: verseCount || 0, subaccountCount: verseCount || 0, contentCount: contentCount || 0 },
      friends: friendsForAggregation,
      presence: presenceData,
    });

    // Verse list for the profile
    const verses = (verseRowsResult?.data || []).map((row) => ({
      verseKey: String(row.versetype || "").trim().toLowerCase(),
      lastActiveAt: row.last_active_at || null,
    }));

    return res.status(200).json({
      userId: profileUserId,
      username: rawUsername,
      canonicalUsername,
      isPrivate: false,
      profile: aggregated,
      verses,
      isOwnProfile,
    });
  } catch (err) {
    logger.error({ err, context: "profile.resolve" }, "Failed to resolve profile by username");
    return res.status(500).json({ error: "Failed to resolve profile" });
  }
});

// ─── Profile (Aggregated + Privacy) ─────────────────────────────────

router.get("/profile/:userId/posts", requireAuth, rateLimit("profile-posts", 60, 60), listProfileMainPosts);
router.get("/profile/:userId", requireAuth, rateLimit("profile", 60, 10), revalidatedJson, async (req, res) => {
  try {
    const viewerUserId = req.session.user.id;
    const profileUserId = parseInt(req.params.userId);
    if (Number(viewerUserId) !== Number(profileUserId) && await isDormantAccount(profileUserId)) {
      return res.status(404).json({ error: "Profile not found" });
    }

    // Block check: return 403 if blocked
    if (viewerUserId !== profileUserId) {
      try {
        const blocked = await blockModel.isBlocked(viewerUserId, profileUserId);
        if (blocked) {
          return res.status(403).json({ error: "Profile not available" });
        }
      } catch {
        // Fail-closed: if block check fails, deny access
        return res.status(500).json({ error: "Unable to verify profile access" });
      }

      // Profile visibility check
      try {
        const { allowed } = await canViewUserProfile(viewerUserId, profileUserId);
        if (!allowed) {
          return res.status(403).json({
            error: "This profile is not available",
            profile: buildRedactedProfile(profileUserId),
          });
        }
      } catch {
        // Fail-closed: if visibility check fails, deny access
        return res.status(500).json({ error: "Unable to verify profile access" });
      }
    }

    const contentLimit = Math.max(10, Math.min(parseInt(req.query.contentLimit) || 30, 80));
    const contentBefore = req.query.contentBefore || null;
    const savedLimit = Math.max(10, Math.min(parseInt(req.query.savedLimit) || 30, 80));
    const savedBefore = req.query.savedBefore || null;

    const [{ data: user, error: userErr }, { data: profile }, { data: friendRows }] = await Promise.all([
      supabase
        .from("rora")
        .select(PROFILE_USER_SELECT)
        .eq("id", profileUserId)
        .maybeSingle(),
      supabase
        .from("user_profiles")
        .select("*")
        .eq("user_id", profileUserId)
        .maybeSingle(),
      supabase
        .from("friends")
        .select("friend_id")
        .eq("user_id", profileUserId),
    ]);

    if (userErr || !user) return res.status(404).json({ error: "User not found" });

    const friendIds = (friendRows || []).map((f) => Number(f.friend_id)).filter((id) => Number.isFinite(id));
    const viewerRelation = getViewerRelation(viewerUserId, profileUserId, friendIds);
    const projectedFriendIds = await resolveProfileFriendProjection({
      profileUserId,
      viewerUserId,
      profileFriendIds: friendIds,
    });
    const { profile: effectiveProfile } = await withEffectiveActivityPrivacy(profileUserId, profile || {});
    const effectivePrivacy = effectiveProfile.privacy_settings || {};
    const visible = (key) => isFieldVisible(key, viewerRelation, effectivePrivacy, { viewerUserId });

    const [
      { count: verseCount },
      presenceData,
      friendPresenceMap,
      connectorActivityRows,
      verseRowsResult,
      newVerseActivityData,
      newFriendsActivityData,
    ] = await Promise.all([
      countProfileVerseSeats(profileUserId),
      presence.getPresence(profileUserId, viewerUserId),
      presence.getPresenceBatch(projectedFriendIds, viewerUserId),
      connectors.getRecentActivity(profileUserId, 10),
      supabase
        .from("verse_sub_accounts")
        .select("versetype, last_active_at")
        .eq("user_id", profileUserId)
        .is("deactivated_at", null),
      // New: real event-based verse activity (Card 1)
      visible("verse_activity_visibility")
        ? verseActivity.getProfileVerseActivity(profileUserId, { viewerUserId }).catch(() => null)
        : Promise.resolve(null),
      visible("friends_activity_visibility")
        ? friendActivity.getFriendActivityStream(profileUserId, { viewerUserId, limit: 20 }).catch(() => null)
        : Promise.resolve(null),
    ]);

    let friendUsers = [];
    let friendProfiles = [];
    if (projectedFriendIds.length > 0) {
      const [{ data: fu }, { data: fp }] = await Promise.all([
        supabase
          .from("rora")
          .select("id, username, name")
          .in("id", projectedFriendIds),
        supabase
          .from("user_profiles")
          .select("user_id, profile_picture")
          .in("user_id", projectedFriendIds),
      ]);
      friendUsers = fu || [];
      friendProfiles = fp || [];
    }

    const friendUserMap = Object.fromEntries((friendUsers || []).map((row) => [Number(row.id), row]));
    const friendPfpMap = Object.fromEntries((friendProfiles || []).map((row) => [Number(row.user_id), row.profile_picture || null]));

    const friendsForAggregation = projectedFriendIds.map((id) => ({
      friend_id: id,
      username: friendUserMap[id]?.username || "Unknown",
      display_name: friendUserMap[id]?.name || friendUserMap[id]?.username || "Unknown",
      profile_picture: friendPfpMap[id] || null,
      presence_status: friendPresenceMap.get(id)?.status || "offline",
    }));

    // Legacy verse activity (from subaccount rows) — kept for backcompat
    const verseGrouped = {};
    for (const row of verseRowsResult?.data || []) {
      const key = String(row.versetype || "").trim().toLowerCase();
      if (!key) continue;
      if (!verseGrouped[key]) {
        verseGrouped[key] = {
          verseKey: key,
          eventCount: 0,
          lastEventAt: null,
        };
      }
      verseGrouped[key].eventCount += 1;
      const stamp = row.last_active_at || null;
      if (stamp && (!verseGrouped[key].lastEventAt || stamp > verseGrouped[key].lastEventAt)) {
        verseGrouped[key].lastEventAt = stamp;
      }
    }
    const verseActivityLegacy = {
      recentActivity: Object.values(verseGrouped)
        .sort((a, b) => String(b.lastEventAt || "").localeCompare(String(a.lastEventAt || "")))
        .slice(0, 8),
    };

    // New: real event-based verse activity (or fallback to legacy)
    const verseActivityPayload = newVerseActivityData;

    const connectorActivity = {
      recentActivity: (connectorActivityRows || []).slice(0, 8).map((row) => ({
        connectorKey: row.connector_key,
        connectorType: row.connector_type,
        summary: row.summary || row.activity_type || "Activity update",
        occurredAt: row.occurred_at,
        detail: row.detail || null,
      })),
    };

    // Main posts/tweets are no longer the Profile activity model. Only the
    // Verse-system fan-out stream is rendered in this window.
    const friendsActivityLegacy = null;
    const friendsActivityPayload = newFriendsActivityData;

    const verseLibrary = await profileVerseLibrary.fetchProfileVerseLibrary({
      ownerUserId: profileUserId,
      viewerUserId,
      viewerRelation,
      limit: contentLimit,
      before: contentBefore,
    });

    const aggregated = buildAggregatedProfile({
      user,
      profile: effectiveProfile,
      viewerRelation,
      viewerUserId,
      counts: {
        verseCount: verseCount || 0,
        subaccountCount: verseCount || 0,
        contentCount: verseLibrary.totalCount,
      },
      friends: friendsForAggregation,
      presence: presenceData,
      verseActivity: verseActivityPayload,
      connectorActivity,
      friendsActivity: friendsActivityPayload,
    });

    // Add legacy + new activity fields for backcompat migration (section 6)
    if (aggregated.activity) {
      aggregated.activity.verseActivityLegacy = verseActivityLegacy;
      aggregated.activity.friendsActivityLegacy = friendsActivityLegacy;
    }

    aggregated.viewerRelation = viewerRelation;
    aggregated.content = {
      mode: "content",
      contentModel: "profile_verse_library_v1",
      items: verseLibrary.items,
      hasMore: verseLibrary.hasMore,
      nextCursor: verseLibrary.nextCursor,
      // 2.2.19k S2: how many Verse posts the owner may pin.
      pinLimit: PROFILE_VERSE_PIN_LIMIT,
    };

    if (aggregated.savedContent) {
      const saved = await savedContent.getSavedContentForProfile(profileUserId, {
        viewerUserId,
        limit: savedLimit,
        before: savedBefore,
      });
      aggregated.savedContent = {
        mode: "saved",
        items: saved.items || [],
        hasMore: !!saved.hasMore,
        nextCursor: (saved.items || []).length > 0 ? saved.items[saved.items.length - 1].savedAt : null,
      };
    }

    // Media safety M04.4 (additive, owner only): pictures waiting for screening.
    // The live fields above keep the last cleared values until release.
    if (Number(viewerUserId) === Number(profileUserId)) {
      try {
        const { pending } = await profileSlotState(profileUserId);
        const pendingMedia = pendingProfileView(pending);
        if (Object.keys(pendingMedia).length) aggregated.pendingMedia = pendingMedia;
      } catch (pendingErr) {
        logger.warn({ err: pendingErr, context: "profile.aggregate.pendingMedia" }, "Pending profile media unavailable");
      }
    }

    return res.json(aggregated);
  } catch (err) {
    logger.error({ err, context: "profile.aggregate" }, "Failed to build aggregated profile");
    return res.status(500).json({ error: "Failed to build profile" });
  }
});

// ─── Profile Activity (Lightweight) ─────────────────────────────────

router.get("/profile/:userId/activity", requireAuth, async (req, res) => {
  try {
    const viewerUserId = req.session.user.id;
    const profileUserId = parseInt(req.params.userId);

    // Block check
    if (viewerUserId !== profileUserId) {
      try {
        const blocked = await blockModel.isBlocked(viewerUserId, profileUserId);
        if (blocked) return res.status(403).json({ error: "Profile not available" });
      } catch {
        return res.status(500).json({ error: "Unable to verify profile access" });
      }

      try {
        const { allowed } = await canViewUserProfile(viewerUserId, profileUserId);
        if (!allowed) return res.status(403).json({ error: "Profile not available" });
      } catch {
        return res.status(500).json({ error: "Unable to verify profile access" });
      }
    }

    // Determine viewer relation for privacy gating
    const { data: friendRows } = await supabase
      .from("friends")
      .select("friend_id")
      .eq("user_id", profileUserId);
    const friendIds = (friendRows || []).map((f) => Number(f.friend_id)).filter(Number.isFinite);
    const viewerRelation = getViewerRelation(viewerUserId, profileUserId, friendIds);

    // Load profile privacy settings
    const { data: profileRow } = await supabase
      .from("user_profiles")
      .select("privacy_settings")
      .eq("user_id", profileUserId)
      .maybeSingle();
    const { profile: effectiveProfile } = await withEffectiveActivityPrivacy(profileUserId, {
      privacy_settings: profileRow?.privacy_settings || {},
    });
    const privacy = effectiveProfile.privacy_settings || {};
    const visible = (key) => isFieldVisible(key, viewerRelation, privacy, { viewerUserId });

    // Load activity data in parallel (only what privacy allows)
    const [verseActivityData, connectorActivityRows, friendsActivityData, linkedConnectorRows] = await Promise.all([
      visible("verse_activity_visibility")
        ? verseActivity.getProfileVerseActivity(profileUserId, { viewerUserId }).catch(() => null)
        : Promise.resolve(null),
      visible("connector_activity_visibility")
        ? connectors.getRecentActivity(profileUserId, 10).catch(() => [])
        : Promise.resolve([]),
      visible("friends_activity_visibility")
        ? friendActivity.getFriendActivityStream(profileUserId, { viewerUserId, limit: 20 }).catch(() => null)
        : Promise.resolve(null),
      // Linked connectors have their OWN visibility key, separate from
      // connector ACTIVITY. Which accounts you have linked is identity, and
      // showing it to other people is the entire point, so it defaults public.
      // What a connector reports you doing — Spotify listening history — is
      // behaviour, and keeps its own self-by-default key.
      visible("linked_accounts_visibility")
        ? connectors.getUserConnectors(profileUserId)
            // 2.2.18 item 7 / 2.2.18a (owner): a plain-linked Discord shows as connected, to whoever the person's
            // Linked accounts setting lets see linked accounts (this whole read is gated by it).
            .then((rows) => connectors.withPlainDiscordLink(profileUserId, rows))
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const activity = {};
    if (verseActivityData) activity.verseActivity = verseActivityData;

    const connectorCards = (linkedConnectorRows || [])
      .filter(row => mayShowDiscordImport(row, viewerRelation))
      .map((row) => connectors.buildConnectorCardView(row))
      .filter(Boolean);
    if (connectorCards.length > 0) {
      activity.linkedConnectors = {
        cards: connectorCards,
        unlockedTileKeys: connectors.collectUnlockedTileKeys(connectorCards),
      };
    }
    if (connectorActivityRows.length > 0) {
      activity.connectorActivity = {
        recentActivity: connectorActivityRows.slice(0, 8).map((row) => ({
          connectorKey: row.connector_key,
          connectorType: row.connector_type,
          summary: row.summary || row.activity_type || "Activity update",
          occurredAt: row.occurred_at,
          detail: row.detail || null,
        })),
      };
    }
    if (friendsActivityData) activity.friendsActivity = friendsActivityData;

    return res.json({ activity, viewerRelation });
  } catch (err) {
    logger.error({ err, context: "profile.activity" }, "Failed to load profile activity");
    return res.status(500).json({ error: "Failed to load activity" });
  }
});

// ─── Overview Polling (Aggregated) ──────────────────────────────────

router.get("/overview/poll", requireAuth, overview.getOverviewPoll);

// Per-VERSE mute, from the Overview's membership widget. Rate-limited with the
// cockpit bucket because it is the same kind of small, user-scoped preference
// write as pin/default.
router.post("/overview/verse-mute", requireAuth, rateLimit("cockpit", 60, 30), async (req, res) => {
  try {
    const verseId = Number(req.body?.verseId);
    if (!Number.isFinite(verseId) || verseId <= 0) {
      return res.status(400).json({ error: "verseId is required" });
    }
    const result = await setVerseMuted({
      userId: req.session.user.id,
      verseId,
      muted: req.body?.muted === true,
    });
    return res.json(result);
  } catch (err) {
    const status = Number(err?.status) || 500;
    if (status === 500) {
      logger.error({ err, context: "overview.verseMute" }, "Failed to set verse mute");
    }
    return res.status(status).json({ error: err?.message || "Failed to update mute" });
  }
});
router.get("/overview/panel-data/:verseKey/:panelKey", requireAuth, overview.getPanelDataDirect);

// ─── Per-Verse Subaccount Content Browsing ─────────────────────────

router.get("/overview/subaccount/:subaccountId/content", requireAuth, subaccountContent.getSubaccountContent);
router.get("/overview/subaccount/:subaccountId/profile", requireAuth, subaccountContent.getSubaccountProfile);

// ─── Verse Message Bridge (Reply from Main) ────────────────────────

router.post("/messages/verse-reply", requireAuth, validate(replyVerseDmSchema), screenTextBeforeWrite("verse_dm", ["content"]), verseBridge.replyToVerseDm);
router.get("/messages/verse-thread/:threadId", requireAuth, verseBridge.getVerseThreadPreview);

// ─── Calls (VC Foundation) ───────────────────────────────────────────

router.post("/calls/create", requireAuth, validate(createCallSchema), calls.createCall);
router.post("/calls/join", requireAuth, validate(callSessionSchema), calls.joinCall);
router.post("/calls/token", requireAuth, validate(callTokenSchema), calls.getCallToken);
router.post("/calls/end", requireAuth, validate(callSessionSchema), calls.endCall);
router.post("/calls/leave", requireAuth, validate(callSessionSchema), calls.leaveCall);
router.get("/calls/active", requireAuth, calls.getActiveCall);
router.get("/calls/incoming", requireAuth, rateLimit("call-incoming", 60, 30), calls.getIncomingCalls);
router.get("/calls/state", requireAuth, rateLimit("call-state", 60, 180), validateCallQuery(callStateQuery), calls.getCallState);
router.get("/calls/history", requireAuth, rateLimit("call-history", 60, 30), validateCallQuery(callHistoryQuery), calls.getCallHistory);
router.post("/calls/webhook", calls.handleWebhook);

// ─── GIF Proxy ──────────────────────────────────────────────────────

router.get("/gifs/search", requireAuth, gifProxy.searchGifs);
router.get("/gifs/trending", requireAuth, gifProxy.trendingGifs);
router.get("/gifs/:id", requireAuth, gifProxy.getGifById);

// ─── Health ──────────────────────────────────────────────────────────

router.get("/test", (req, res) => {
  return res.status(200).json({ message: "Hi rora⭐" });
});

export default router;
