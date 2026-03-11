import * as identityModel from "../models/identityModel.js";
import * as blockModel from "../models/blockModel.js";
import * as socialModel from "../models/socialModel.js";
import { canViewUserProfile } from "../contracts/profileVisibility.js";
import { buildSessionUser } from "../contracts/sessionUser.js";
import { validateUsername, validateEmail, validatePassword } from "../contracts/usernamePolicy.js";
import { buildNewAccountSettings, getProfileEnsureFields } from "../contracts/newAccountDefaults.js";
import { resolveProfilePicture } from "../contracts/profileDefaults.js";
import * as settingsModel from "../models/settingsModel.js";
import bcrypt from "bcrypt";
import { uploadToBucket } from "../../shared/mediaUpload.js";
import { emitUpdatedProfile } from "./friendActivityService.js";

/**
 * Legacy register — kept as dev shortcut (bypasses email verification).
 * In production (NODE_ENV=production), returns 410 — use /auth/signup/* instead.
 */
export async function register(req, res) {
  if (process.env.NODE_ENV === "production") {
    return res.status(410).json({
      message: "Direct registration is disabled. Use /auth/signup/start for email verification flow.",
      code: "register_disabled",
    });
  }

  const { username, password, email, name } = req.body;

  if (!email || !password || !username) {
    return res.status(400).json({ message: "Missing required fields." });
  }

  // ── Input validation ──
  const usernameCheck = validateUsername(username);
  if (!usernameCheck.valid) {
    return res.status(400).json({ message: usernameCheck.message, code: usernameCheck.code });
  }

  const emailCheck = validateEmail(email);
  if (!emailCheck.valid) {
    return res.status(400).json({ message: emailCheck.message, code: emailCheck.code });
  }

  const passwordCheck = validatePassword(password);
  if (!passwordCheck.valid) {
    return res.status(400).json({ message: passwordCheck.message, code: passwordCheck.code });
  }

  // ── Pre-flight duplicate checks (friendly errors before RPC) ──
  const normalizedEmail = email.trim().toLowerCase();

  const existByEmail = await identityModel.findUserByEmail(normalizedEmail);
  if (existByEmail) {
    return res.status(409).json({
      message: "An account already exists with this email. Please log in.",
      code: "email_taken",
    });
  }

  const existByUsername = await identityModel.findUserByUsername(username);
  if (existByUsername) {
    return res.status(409).json({
      message: "This username is already taken.",
      code: "username_taken",
    });
  }

  try {
    const hash = await bcrypt.hash(password, 10);
    const result = await identityModel.saveUser(username, hash, name, normalizedEmail);

    // ── Ensure profile defaults ──
    try {
      await identityModel.ensureProfileDefaults(result.id, getProfileEnsureFields());
    } catch (profileErr) {
      console.error("[register] profile ensure failed:", profileErr.message);
      // Non-fatal — profile row was likely created by save_user RPC
    }

    // ── Persist settings row with defaults ──
    try {
      const settingsDefaults = buildNewAccountSettings({
        username: result.username,
        email: result.email,
        name: result.name || name || null,
      });
      await settingsModel.upsertSettingsRow(result.id, settingsDefaults);
    } catch (settingsErr) {
      console.error("[register] settings bootstrap failed:", settingsErr.message);
      // Non-fatal — settings will be created on first read
    }

    // ── Build full session (identical to login) ──
    const profile = await identityModel.findUserProfile(result.id);
    const sessionUser = buildSessionUser({ userRow: result, profileRow: profile || {} });

    req.session.user = sessionUser;
    req.session.lastActivity = Date.now();

    return res.status(201).json({
      message: "Registration successful",
      user: sessionUser,
    });
  } catch (err) {
    // Catch DB unique constraint violations and return friendly errors
    const errMsg = String(err?.message || "").toLowerCase();
    const errCode = String(err?.code || "");

    if (errCode === "23505" || errMsg.includes("unique") || errMsg.includes("duplicate")) {
      if (errMsg.includes("username") || errMsg.includes("rora_username_lower_uniq")) {
        return res.status(409).json({ message: "This username is already taken.", code: "username_taken" });
      }
      if (errMsg.includes("email") || errMsg.includes("rora_email_lower_uniq")) {
        return res.status(409).json({ message: "An account already exists with this email.", code: "email_taken" });
      }
      return res.status(409).json({ message: "Account already exists.", code: "duplicate" });
    }

    console.error("[register] error:", err.message, err.details, err.hint);
    return res.status(500).json({ message: "Internal server error." });
  }
}

export async function login(req, res) {
  const { identifier, password } = req.body;

  const foundUser = await identityModel.findUserByIdentifier(identifier);

  if (!foundUser) {
    return res.status(404).json({ message: "User not found." });
  }

  const match = await bcrypt.compare(password, foundUser.password);

  if (!match) {
    return res
      .status(401)
      .json({ message: "Incorrect password, please try again." });
  }

  const profile = await identityModel.findUserProfile(foundUser.id);
  const sessionUser = buildSessionUser({ userRow: foundUser, profileRow: profile || {} });

  req.session.user = sessionUser;
  req.session.lastActivity = Date.now();

  res.status(200).json({
    message: "Login Successful",
    user: sessionUser,
    successful: true,
  });
}

export async function createSubaccount(req, res) {
  const { user, verseType } = req.body;
  const type = verseType;

  const create = await identityModel.subAccCreation(user, type);

  if (!create) {
    return res.status(401).json({ message: "Sub accont creation failed!" });
  }

  return res
    .status(200)
    .json({ message: "Sub account created!", succesful: true });
}

function bodyHasField(body, key) {
  return Object.prototype.hasOwnProperty.call(body || {}, key);
}

function trimOrNull(value) {
  const next = String(value || "").trim();
  return next ? next : null;
}

export async function updateProfile(req, res) {
  const userPayload = req.body?.user;
  let user = userPayload;
  if (typeof userPayload === "string") {
    try {
      user = JSON.parse(userPayload);
    } catch {
      return res.status(400).json({ message: "Invalid user payload." });
    }
  }
  if (!user?.id) {
    return res.status(400).json({ message: "Missing user context." });
  }
  const bio = req.body.bio;

  const profile = await identityModel.findUserProfile(user.id);

  let pfpUrl = profile.profile_picture;
  let bannerUrl = profile.banner_picture;
  let backgroundUrl = profile.background_image;

  if (bodyHasField(req.body, "pfpUrl")) {
    pfpUrl = trimOrNull(req.body.pfpUrl);
  }
  if (bodyHasField(req.body, "bannerUrl")) {
    bannerUrl = trimOrNull(req.body.bannerUrl);
  }
  if (bodyHasField(req.body, "backgroundUrl")) {
    backgroundUrl = trimOrNull(req.body.backgroundUrl);
  }

  const pfpFile = req.files?.pfp?.[0];
  const bannerFile = req.files?.banner?.[0];
  const backgroundFile = req.files?.background?.[0];

  if (pfpFile) {
    const up = await uploadToBucket({ file: pfpFile, folder: `users/${user.id}/pfp` });
    pfpUrl = up.publicUrl;
  }

  if (bannerFile) {
    const up = await uploadToBucket({ file: bannerFile, folder: `users/${user.id}/banner` });
    bannerUrl = up.publicUrl;
  }

  if (backgroundFile) {
    const up = await uploadToBucket({ file: backgroundFile, folder: `users/${user.id}/background` });
    backgroundUrl = up.publicUrl;
  }

  const updateBio = bio ? bio : profile.bio;

  const update = await identityModel.editUserProfile(updateBio, pfpUrl, bannerUrl, backgroundUrl, user.id);

  if (!update) {
    return res.status(401).json({ message: "Profile Update Proccess Failed❌" });
  }

  req.session.user = {
    ...req.session.user,
    bio: updateBio,
    pfp: pfpUrl,
    banner: bannerUrl,
    backgroundImage: backgroundUrl,
  };

  // Fire-and-forget: fan-out profile update to friends
  const changedFields = [];
  if (pfpFile || pfpUrl !== profile.profile_picture) changedFields.push("pfp");
  if (bannerFile || bannerUrl !== profile.banner_picture) changedFields.push("banner");
  if (backgroundFile || backgroundUrl !== profile.background_image) changedFields.push("background");
  if (bio && bio !== profile.bio) changedFields.push("bio");
  if (changedFields.length > 0) {
    emitUpdatedProfile(user.id, changedFields);
  }

  return res.status(200).json({ message: "Profile Succesfully Updated✨", succesful: true });
}

export async function getFullUserByIdentifier(identifier) {
  const user = await identityModel.findUserByIdentifier(identifier);
  if (!user) return null;

  const profile = await identityModel.findUserProfile(user.id);
  const profileVisibility = String(profile?.profile_visibility || "public").toLowerCase();

  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    name: user.name,
    pfp: resolveProfilePicture(profile.profile_picture),
    banner: profile.banner_picture,
    bio: profile.bio,
    profileVisibility,
    isPrivate: profileVisibility === "private",
  };
}

function isPendingFriendRequestStatus(status) {
  const value = String(status || "").toLowerCase();
  if (!value) return true;
  return !["accepted", "rejected", "removed"].includes(value);
}

function normalizeRequestState(outgoingPending, incomingPending) {
  if (outgoingPending) return "outgoing_pending";
  if (incomingPending) return "incoming_pending";
  return "none";
}

async function getRelationshipContext(viewerId, targetUserId) {
  if (!viewerId || !targetUserId || Number(viewerId) === Number(targetUserId)) {
    return { isFriend: false, requestState: "none" };
  }

  try {
    const [friendRows, outgoingRows, incomingRows] = await Promise.all([
      socialModel.myFriends(viewerId),
      socialModel.prevFriendReqst(targetUserId, viewerId),
      socialModel.prevFriendReqst(targetUserId, viewerId, true),
    ]);

    const isFriend = (friendRows || []).some((row) => Number(row?.friend_id) === Number(targetUserId));
    if (isFriend) {
      return { isFriend: true, requestState: "none" };
    }

    const outgoingPending = (outgoingRows || []).some((row) => (
      String(row?.type || "").toLowerCase() === "friend_request"
      && isPendingFriendRequestStatus(row?.friend_status)
    ));
    const incomingPending = (incomingRows || []).some((row) => (
      String(row?.type || "").toLowerCase() === "friend_request"
      && isPendingFriendRequestStatus(row?.friend_status)
    ));

    return {
      isFriend: false,
      requestState: normalizeRequestState(outgoingPending, incomingPending),
    };
  } catch {
    return { isFriend: false, requestState: "none" };
  }
}

export async function searchUser(req, res) {
  const viewerId = req.user?.id;
  const identifier = req.body.identifier || req.body.username || req.body.id || req.body.email;

  const fullUser = await getFullUserByIdentifier(identifier);
  if (!fullUser) {
    return res.status(404).json({ message: "User Not Found" });
  }

  // Block check: if blocked, return as not found
  if (viewerId && viewerId !== fullUser.id) {
    try {
      const blocked = await blockModel.isBlocked(viewerId, fullUser.id);
      if (blocked) {
        return res.status(404).json({ message: "User Not Found" });
      }
    } catch {
      // Fail-closed: if block check fails, hide the user
      return res.status(404).json({ message: "User Not Found" });
    }
  }

  const relationship = await getRelationshipContext(viewerId, fullUser.id);

  let visibility = String(fullUser?.profileVisibility || "public").toLowerCase();
  let canOpenProfile = true;

  if (viewerId && viewerId !== fullUser.id) {
    try {
      const visibilityResult = await canViewUserProfile(viewerId, fullUser.id);
      visibility = String(visibilityResult?.visibility || visibility || "public").toLowerCase();
      canOpenProfile = visibilityResult?.allowed !== false;
    } catch {
      // Fail-closed: deny profile access if visibility check fails
      canOpenProfile = false;
    }
  }

  const isSelf = viewerId && Number(viewerId) === Number(fullUser.id);
  const isFriend = !!relationship?.isFriend;
  const isPrivate = visibility === "private";
  const requestState = isSelf ? "none" : String(relationship?.requestState || "none");
  const payload = {
    ...fullUser,
    profileVisibility: visibility,
    isPrivate,
    isFriend,
    requestState,
    canOpenProfile: !!isSelf || !!isFriend || !isPrivate || !!canOpenProfile,
    redacted: false,
  };

  return res.status(200).json({ message: "Full User Found!", fUser: payload });
}
