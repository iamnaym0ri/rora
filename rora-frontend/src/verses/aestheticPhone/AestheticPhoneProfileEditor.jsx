import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Clock, ImagePlus, RotateCcw, UserRound } from "lucide-react";
import axios from "../../axios.jsx";
import NativeFileInput from "../../platform/NativeFileInput.jsx";
import { unusableFileError, unusableFileMessage } from "../../platform/mediaRefusal.js";
import { nativeSessionBoundary } from "../../platform/sessionBoundary.js";
import { confirmRora, failRora } from "../../platform/confirmRora.js";
import InfoLink from "../../pages/legal/InfoLink.jsx";
import { useVerse } from "../../verseContext.js";
import { getAtPath, safeUrl } from "./aestheticPhoneUtils.js";
import ErrorToast from "../../platform/ErrorToast.jsx";
import {
  announceAestheticProfileSaved,
  profileMediaUploadResult,
  readPendingProfileMedia,
  rememberPendingProfileMedia,
  settlePendingProfileMedia,
  subscribePendingProfileMedia,
  watchPendingProfileMedia,
} from "./aestheticProfileActions.js";

// Release 2.2.17 (owner item 11): the Aesthetic profile editor.
//  - A new banner or picture uploads at once and is SUBMITTED: the server keeps
//    it in a pending slot until its checks release it (verseProfileMediaAdmission.js),
//    so the tile shows the member's own preview marked "Checking" instead of
//    snapping back to the old picture. While the editor is open it looks for
//    the release and says when the picture is live.
//  - Text fields save with the obvious Save; a held field alone is locked and
//    explained in place; a taken username is said under the username.
//  - Release 2.2.18 (owner item 15): a picture being checked is watched until it is decided, even after the editor
//    closes (aestheticProfileActions.js), and "Checking" comes back after an app restart from the server's own
//    pending view. The editor is shaped like the profile: the banner, with the round picture over its edge.
const FIELD_LABELS = { username: "username", displayName: "display name", bio: "bio" };
const REFUSED_MEDIA = "That picture wasn't approved. Choose another one.";

function makePreview(file) {
  try { return typeof URL !== "undefined" && URL.createObjectURL ? URL.createObjectURL(file) : ""; } catch { return ""; }
}
function dropPreview(url) {
  try { if (url && url.startsWith("blob:")) URL.revokeObjectURL(url); } catch { /* already gone */ }
}

export default function AestheticPhoneProfileEditor({ model, verseType, verseId, accountId }) {
  const { userSubAccount, patchUserSubAccount } = useVerse();
  const subAccId = userSubAccount?.id ?? null;
  const ownerKey = `${accountId ?? ""}:${subAccId ?? ""}:${verseType}`;
  const ownerRef = useRef(ownerKey);
  ownerRef.current = ownerKey;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const liveMedia = useCallback((kind) => {
    const profile = userSubAccount?.profiledata || userSubAccount?.profileData || {};
    return typeof profile?.[kind] === "string" ? profile[kind] : "";
  }, [userSubAccount]);

  // Profile text fields the person has typed in (see `field` below).
  const [touchedFields, setTouchedFields] = useState(() => new Set());
  const [uploading, setUploading] = useState({});
  const [mediaError, setMediaError] = useState({});
  const [uploadPreview, setUploadPreview] = useState({});
  const [, setPendingTick] = useState(0);

  const pendingFor = (kind) => settlePendingProfileMedia(ownerKey, kind, liveMedia(kind));
  const pendingKinds = ["pfp", "banner"].filter((kind) => pendingFor(kind));

  // Watch a pending picture until it is decided (aestheticProfileActions.js). It keeps watching if the editor
  // closes; when it goes live the profile refreshes and the island says so.
  const watchArgs = useRef({});
  watchArgs.current = { verseType, verseId, subAccId, patchUserSubAccount };
  const startWatch = useCallback((owner, kind) => {
    const { verseType: type, verseId: id, subAccId: persona, patchUserSubAccount: patch } = watchArgs.current;
    if (persona == null) return;
    const params = { verseType: type, verseId: id };
    watchPendingProfileMedia({
      owner,
      kind,
      get: async () => (await axios.get("/verses/settings", { params }))?.data || {},
      readLive: async () => {
        const profile = (await axios.get(`/verses/users/subacc/${persona}`, { params }))?.data?.user?.profiledata || {};
        return typeof profile?.[kind] === "string" ? profile[kind] : "";
      },
      onReleased: (live) => {
        if (live) patch?.((prev) => (prev ? { ...prev, profiledata: { ...(prev.profiledata || {}), [kind]: live } } : prev));
        confirmRora(kind === "pfp" ? "Your new picture is live" : "Your new banner is live");
        announceAestheticProfileSaved({ kind, released: true });
      },
      onRefusedUnseen: () => failRora(kind === "pfp" ? "Your new picture wasn't approved" : "Your new banner wasn't approved"),
    });
  }, []);

  const uploadMedia = useCallback(async (kind, file) => {
    if (!file || uploading[kind]) return;
    const owner = ownerRef.current;
    const generation = nativeSessionBoundary.capture();
    const current = () => mounted.current && ownerRef.current === owner && nativeSessionBoundary.current(generation);
    const preview = makePreview(file);
    setUploading((prev) => ({ ...prev, [kind]: true }));
    setMediaError((prev) => ({ ...prev, [kind]: "" }));
    setUploadPreview((prev) => ({ ...prev, [kind]: preview }));
    let keepPreview = false;
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("kind", kind);
      form.append("verseType", verseType);
      if (verseId != null) form.append("verseId", String(verseId));
      const response = await axios.post("/verses/settings/profile-media", form);
      if (!current()) return;
      const result = profileMediaUploadResult(response);
      const noun = kind === "pfp" ? "Picture" : "Banner";
      if (result.status === "pending") {
        const previous = readPendingProfileMedia(owner, kind);
        if (previous?.preview && previous.preview !== preview) dropPreview(previous.preview);
        rememberPendingProfileMedia(owner, kind, { preview: preview || safeUrl(result.url), liveAtUpload: liveMedia(kind), state: result.state });
        keepPreview = true;
        setPendingTick((tick) => tick + 1);
        startWatch(owner, kind);
        confirmRora(`${noun} uploaded. It shows once it's checked.`);
        announceAestheticProfileSaved({ kind, pending: true });
      } else if (result.status === "live") {
        // Already cleared (no check needed): it goes in with Save, like the text fields.
        if (!model.setValue(`profile.${kind}`, safeUrl(result.url))) {
          setMediaError((prev) => ({ ...prev, [kind]: "Wait for your other changes to finish saving, then choose the picture again." }));
        }
      } else if (result.status === "refused") {
        setMediaError((prev) => ({ ...prev, [kind]: REFUSED_MEDIA }));
      } else {
        setMediaError((prev) => ({ ...prev, [kind]: "The upload couldn't be confirmed. Try again." }));
      }
    } catch (error) {
      if (!current()) return;
      setMediaError((prev) => ({
        ...prev,
        [kind]: unusableFileError(error)
          ? unusableFileMessage(error.response.data.code)
          : error?.response
            ? (error.response.data?.error || "Could not upload this picture. Try again.")
            : "Couldn't reach Rora. Check your connection and try again.",
      }));
    } finally {
      if (current()) {
        setUploading((prev) => ({ ...prev, [kind]: false }));
        setUploadPreview((prev) => ({ ...prev, [kind]: "" }));
      }
      if (!keepPreview) dropPreview(preview);
    }
  }, [liveMedia, model, startWatch, uploading, verseId, verseType]);

  // What the watcher finds shows here at once; a refusal is said under the picture.
  useEffect(() => subscribePendingProfileMedia((detail) => {
    if (!mounted.current || detail.owner !== ownerRef.current) return;
    if (detail.outcome === "refused") setMediaError((prev) => ({ ...prev, [detail.kind]: REFUSED_MEDIA }));
    setPendingTick((tick) => tick + 1);
  }), []);

  // After an app restart the in-memory note is gone, but the server still knows: a slot it is still checking shows
  // "Checking" again (with the member's own preview), and the watch resumes.
  useEffect(() => {
    if (subAccId == null) return undefined;
    let cancelled = false;
    const owner = ownerKey;
    (async () => {
      try {
        const pending = (await axios.get("/verses/settings", { params: { verseType, verseId } }))?.data?.pendingProfileMedia || {};
        if (cancelled || ownerRef.current !== owner) return;
        let restored = false;
        for (const kind of ["pfp", "banner"]) {
          const view = pending?.[kind];
          const state = String(view?.admission?.state || "").toLowerCase();
          if (!readPendingProfileMedia(owner, kind) && (state === "checking" || state === "awaiting_review")) {
            rememberPendingProfileMedia(owner, kind, { preview: safeUrl(view.previewUrl), liveAtUpload: liveMedia(kind), state });
            restored = true;
          }
          if (readPendingProfileMedia(owner, kind)) startWatch(owner, kind);
        }
        if (restored) setPendingTick((tick) => tick + 1);
      } catch { /* the editor still works; a pending picture just isn't shown as pending */ }
    })();
    return () => { cancelled = true; };
  // Once per open (and per persona): later changes come through the watcher.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerKey, subAccId]);

  // A field that was waiting for review and is free again: once the saved
  // settings were re-read, an unchanged draft means it was approved; a draft
  // that still differs means it was not, and is said in place.
  const heldFields = model.heldFields;
  const heldBefore = useRef(new Set());
  const [released, setReleased] = useState({});
  const heldKey = [...heldFields].sort().join(",");
  useEffect(() => {
    const now = new Set(heldKey ? heldKey.split(",") : []);
    const freed = [...heldBefore.current].filter((field) => !now.has(field));
    heldBefore.current = now;
    if (freed.length) setReleased((prev) => ({ ...prev, ...Object.fromEntries(freed.map((field) => [field, model.settings])) }));
  // `model.settings` is read at the moment a field is freed, by design.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heldKey]);
  const reviewOutcome = (field) => {
    const at = released[field];
    if (!at || at === model.settings) return null;
    const draftValue = getAtPath(model.draft, `profile.${field}`) ?? "";
    const savedValue = getAtPath(model.settings, `profile.${field}`) ?? "";
    return draftValue === savedValue ? null : "unapproved";
  };

  // A new account's settings carry only the defaults' EMPTY profile strings until its first save (the server returns
  // stored settings merged with defaults), so the fields came up empty although the persona has a username and a name
  // (A16 2.2.17 dev; owner item 11: "I doubt I can even change my username or display name"). A field the person has
  // not touched shows the stored value, or the live persona's when the stored one is empty; a touched field shows
  // exactly what they typed (so clearing it works). Only touched fields enter the draft, so nothing else is sent.
  const liveText = (name) => {
    const profile = userSubAccount?.profiledata || userSubAccount?.profileData || {};
    const raw = name === "displayName" ? (profile.displayName ?? profile.display_name ?? profile.name) : profile[name];
    return typeof raw === "string" ? raw : "";
  };
  const field = (name, { multiline = false } = {}) => {
    const storedRaw = getAtPath(model.settings, `profile.${name}`);
    const stored = typeof storedRaw === "string" ? storedRaw : "";
    const draftRaw = getAtPath(model.draft, `profile.${name}`);
    const value = touchedFields.has(name) ? (typeof draftRaw === "string" ? draftRaw : "") : (stored || liveText(name));
    const held = heldFields.has(name);
    const error = model.fieldErrors?.[name] || "";
    const outcome = held ? null : reviewOutcome(name);
    const savedValue = stored || liveText(name);
    const id = `av-profile-${name}`;
    const describedBy = [error && `${id}-error`, held && `${id}-held`, outcome && `${id}-review`].filter(Boolean).join(" ") || undefined;
    const Input = multiline ? "textarea" : "input";
    return (
      <label className="av-phone-settings-row av-phone-profile-field" data-held={held ? "true" : "false"} data-invalid={error ? "true" : "false"}>
        <span>{name === "displayName" ? "Display name" : name === "username" ? "Username" : "Bio"}</span>
        <Input
          id={id}
          value={value}
          rows={multiline ? 4 : undefined}
          readOnly={held}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={describedBy}
          autoCapitalize={name === "username" ? "none" : undefined}
          autoCorrect={name === "username" ? "off" : undefined}
          spellCheck={name === "username" ? false : undefined}
          onChange={(event) => {
            const next = event.target.value;
            setTouchedFields((current) => (current.has(name) ? current : new Set(current).add(name)));
            model.setValue(`profile.${name}`, next);
          }}
        />
        {error ? <em className="av-phone-profile-field__error" id={`${id}-error`} role="alert"><AlertCircle size={13} aria-hidden="true" />{error}</em> : null}
        {held ? (
          <em className="av-phone-profile-field__note" id={`${id}-held`}>
            <Clock size={13} aria-hidden="true" />
            <span>
              Your new {FIELD_LABELS[name]} is waiting for review. It shows on your profile once approved; the rest of your profile can still be changed.{" "}
              <InfoLink to="/community-guidelines">Community guidelines</InfoLink>
            </span>
          </em>
        ) : null}
        {outcome === "unapproved" ? (
          <em className="av-phone-profile-field__note is-warning" id={`${id}-review`}>
            <AlertCircle size={13} aria-hidden="true" />
            <span>This {FIELD_LABELS[name]} wasn&apos;t approved. Edit it, or undo it, before saving.</span>
            <button type="button" onClick={() => model.setValue(`profile.${name}`, savedValue)}>
              <RotateCcw size={13} aria-hidden="true" />Undo
            </button>
          </em>
        ) : null}
      </label>
    );
  };

  const mediaTile = (kind) => {
    const pending = pendingFor(kind);
    const preview = uploadPreview[kind] || pending?.preview || "";
    const draftValue = getAtPath(model.draft, `profile.${kind}`) || "";
    const unsaved = draftValue !== (getAtPath(model.settings, `profile.${kind}`) || "");
    // The released picture lives on the persona row; an unsaved draft value shows until saved.
    const shown = preview || safeUrl(unsaved ? draftValue : liveMedia(kind) || draftValue);
    const busy = Boolean(uploading[kind]);
    const state = busy ? "uploading" : pending ? (pending.state === "awaiting_review" ? "review" : "checking") : "idle";
    const isAvatar = kind === "pfp";
    return (
      <div
        className={isAvatar ? "av-phone-settings-media__avatar" : "av-phone-settings-media__banner"}
        data-state={state}
        data-role={isAvatar ? "settings-avatar-tile" : "settings-banner-tile"}
      >
        <span className="av-phone-settings-media__frame">
          {shown ? <img src={shown} alt="" draggable={false} /> : isAvatar ? <UserRound size={30} aria-hidden="true" /> : null}
        </span>
        {state !== "idle" ? (
          <span className="av-phone-settings-media__status" role="status">
            {busy ? <i className="av-phone-settings-media__spinner" aria-hidden="true" /> : <Clock size={12} aria-hidden="true" />}
            {busy ? "Uploading" : state === "review" ? "In review" : "Checking"}
          </span>
        ) : null}
        <label aria-disabled={busy ? "true" : undefined}>
          <ImagePlus size={isAvatar ? 15 : 16} aria-hidden="true" />
          <span className="av-phone-settings-media__labelText">{isAvatar ? "Change picture" : "Change banner"}</span>
          <NativeFileInput
            type="file"
            accept="image/*"
            disabled={busy}
            aria-label={isAvatar ? "Choose a new profile picture" : "Choose a new banner"}
            onChange={(event) => {
              const file = event.target.files?.[0] || null;
              event.target.value = "";
              void uploadMedia(kind, file);
            }}
          />
        </label>
      </div>
    );
  };

  const mediaErrors = ["banner", "pfp"].map((kind) => mediaError[kind]).filter(Boolean);
  return (
    <>
      <div className="av-phone-settings-media" data-role="settings-profile-media">
        {mediaTile("banner")}
        {mediaTile("pfp")}
      </div>
      {pendingKinds.length ? (
        <p className="av-phone-settings-media__note" role="status">
          {pendingKinds.some((kind) => pendingFor(kind)?.state === "awaiting_review")
            ? "A new picture is with a reviewer before it appears on your profile. Your current one stays until then."
            : "New pictures are checked before they appear on your profile. Your current one stays until then."}
        </p>
      ) : null}
      {/* 2.2.19h: an upload failure is a 5-second toast; a picture that wasn't approved stays said under the picture. */}
      {["banner", "pfp"].map((kind) => (
        <ErrorToast key={kind} message={mediaError[kind] === REFUSED_MEDIA ? "" : mediaError[kind]} id={`aesthetic-profile-${kind}-error`} />
      ))}
      {mediaErrors.filter((message) => message === REFUSED_MEDIA).map((message) => (
        <p key={message} className="av-phone-settings-media__error" role="alert">
          <AlertCircle size={13} aria-hidden="true" />{message}
        </p>
      ))}
      {field("username")}
      {field("displayName")}
      {field("bio", { multiline: true })}
    </>
  );
}
