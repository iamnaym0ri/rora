import { useCallback, useEffect, useState } from "react";
import { Link, useParams, useNavigate } from "react-router";
import axios from "../axios.jsx";
import { useAuth } from "../useAuth.js";
import { MAIN_HOME_PATH } from "../main/utils/mainHome.js";
import { confirmVerseJoined, inviteJoinWasNew } from "../main/utils/verseJoinedToast.js";
import { verseDisplayName } from "../main/utils/verseDisplay.js";
import { resolveVerseEntryPath } from "../main/utils/verseEntryPath.js";
import {
  inviteLoginHref,
  inviteRegisterHref,
  inviteResolvesToPreview,
  versePreviewInvitePath,
} from "../main/utils/inviteDeepLink.js";
import "../index.css";

const PALETTES = {
  dusk:     "linear-gradient(135deg, #2d1b69 0%, #1a3a5c 100%)",
  ember:    "linear-gradient(135deg, #5c3a1a 0%, #3d2b1a 100%)",
  void:     "linear-gradient(135deg, #111111 0%, #1a1a1a 100%)",
  bloom:    "linear-gradient(135deg, #5c1a3a 0%, #3d1a2b 100%)",
  forest:   "linear-gradient(135deg, #1a3d2b 0%, #1a3a3a 100%)",
  slate:    "linear-gradient(135deg, #2a2e35 0%, #1e2a35 100%)",
  midnight: "linear-gradient(135deg, #0d0d2b 0%, #050510 100%)",
  ash:      "linear-gradient(135deg, #2a2a2a 0%, #1e1e1e 100%)",
};

export default function InviteAcceptPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  const [state, setState] = useState("loading"); // loading | valid | error
  const [verse, setVerse] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    if (!token) { setState("error"); setErrorMsg("No invite token provided."); return; }

    (async () => {
      try {
        const res = await axios.get(`/verses/join/${token}`);
        setVerse(res.data?.verse || null);
        setState("valid");
      } catch (err) {
        const code = err?.response?.data?.code || "";
        const msg = err?.response?.data?.error || "This invite is no longer valid.";
        if (code === "INVITE_REVOKED") setErrorMsg("This invite has been revoked.");
        else if (code === "INVITE_EXPIRED") setErrorMsg("This invite has expired.");
        else if (code === "INVITE_EXHAUSTED") setErrorMsg("This invite has reached its usage limit.");
        else if (code === "INVITE_NOT_FOUND") setErrorMsg("This invite was not found.");
        else setErrorMsg(msg);
        setState("error");
      }
    })();
  }, [token]);

  useEffect(() => {
    if (state !== "valid") return undefined;

    let meta = document.querySelector('meta[name="robots"][data-rora-invite-noindex="true"]');
    const created = !meta;
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "robots");
      meta.setAttribute("data-rora-invite-noindex", "true");
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", "noindex, nofollow");

    return () => {
      if (created && meta?.parentNode) {
        meta.parentNode.removeChild(meta);
      }
    };
  }, [state]);

  // THE RESOLVER. An authenticated arrival does not stop here — the invite
  // route validates the token and hands off to the Verse's own preview page,
  // which is where every other route into a Verse resolves and the only surface
  // that shows what is actually being joined.
  //
  // `replace` on purpose: the token has done its job, and leaving it in history
  // means Back re-enters a resolver that immediately forwards again.
  //
  // A `private` Verse is the exception and is NOT forwarded: its preview route
  // answers 404 by design, so this card is the preview, and the accept button
  // below is the whole flow.
  useEffect(() => {
    if (state !== "valid" || authLoading || !user || !verse) return;
    if (!inviteResolvesToPreview(verse)) return;
    const target = versePreviewInvitePath(verse.slug, token);
    if (target) navigate(target, { replace: true });
  }, [authLoading, navigate, state, token, user, verse]);

  const accept = useCallback(async () => {
    // Logged out: hand the token to the canonical `?next=` deep link rather
    // than to a sessionStorage key nothing reads. Login and Register both carry
    // `next` through every arm they have, including both OAuth round trips, so
    // the visitor lands back on this exact route once they have an account.
    if (!user) {
      navigate(inviteLoginHref(token));
      return;
    }

    setAccepting(true);
    try {
      const res = await axios.post(`/verses/join/${token}`);
      const verseRow = res.data?.verse || null;
      const slug = verseRow?.slug;
      if (inviteJoinWasNew(res.data)) confirmVerseJoined(verseDisplayName({ ...(verse || {}), ...(verseRow || {}), name: verseRow?.name || verse?.name }));
      // PHASE 10B-A2 Task 3 — read the declared onboarding posture
      // from the joined verse's manifest. When a `defaultLanding` is
      // declared and differs from the manifest's `defaultSurface`, the
      // post-accept navigation honors `defaultLanding` so the new
      // member lands where the owner expects (e.g. boards-collection
      // archetype lands on /board, chat_community on /messages).
      const manifest =
        (verseRow?.compiled_payload && typeof verseRow.compiled_payload === "object" && verseRow.compiled_payload.manifest)
        || verseRow?.manifest
        || null;
      const onboardingEntry = Array.isArray(manifest?.behaviors)
        ? manifest.behaviors.find((b) => b && b.id === "member.onboardingPosture")
        : null;
      const declaredLanding = onboardingEntry?.policy?.defaultLanding || null;
      const entryPath = resolveVerseEntryPath(verseRow);
      if (declaredLanding && slug) navigate(`/verse/${slug}/${declaredLanding}`);
      else if (entryPath) navigate(entryPath);
      else if (slug) navigate(`/verse/${slug}/feed`);
      else navigate("/main/verses");
    } catch (err) {
      setErrorMsg(err?.response?.data?.error || "Failed to join. Try again.");
      setAccepting(false);
    }
  }, [navigate, token, user, verse]);

  // Hero background
  const heroUi = verse?.hero_ui || {};
  const heroType = heroUi.heroType || "palette";
  const heroValue = heroUi.heroValue || "slate";
  const accentColor = heroUi.accentColor || null;

  const bgStyle = heroType === "image" && heroValue
    ? { backgroundImage: `linear-gradient(to top, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.4) 50%, rgba(0,0,0,0.3) 100%), url(${heroValue})`, backgroundSize: "cover", backgroundPosition: "center" }
    : { background: `${PALETTES[heroValue] || PALETTES.slate}` };

  if (state === "loading") {
    return (
      <div className="invite-page" style={{ background: "#0a0a0a" }}>
        <div className="invite-loading">
          <div className="invite-pulse" />
          <p className="invite-loadingText">Entering…</p>
        </div>
      </div>
    );
  }

  if (state === "error") {
    return (
      <div className="invite-page" style={{ background: "#0a0a0a" }}>
        <div className="invite-error">
          <p className="invite-errorMsg">{errorMsg}</p>
          <button className="invite-homeBtn" onClick={() => navigate(MAIN_HOME_PATH)}>
            Back to Rora
          </button>
        </div>
        <div className="invite-wordmark">rora</div>
      </div>
    );
  }

  return (
    <div className="invite-page" style={bgStyle}>
      <div className="invite-overlay" />

      <div className="invite-content">
        <div className="invite-identity">
          <h1 className="invite-verseName" style={accentColor ? { color: accentColor } : undefined}>
            {verse?.name || "A Verse"}
          </h1>
          {verse?.owner_display_name ? (
            <p className="invite-ownerLabel">a domain by {verse.owner_display_name}</p>
          ) : null}
          {verse?.member_count != null ? (
            <p className="invite-memberCount">
              {verse.member_count} {verse.member_count === 1 ? "person" : "people"} here
            </p>
          ) : null}
        </div>

        <button
          className="invite-acceptBtn"
          onClick={accept}
          disabled={accepting || authLoading}
          style={accentColor ? { background: accentColor } : undefined}
        >
          {accepting ? "Entering…" : user ? "Enter this Verse" : "Sign in to enter"}
        </button>

        {/* Both arms of the deep link, offered rather than implied. Someone who
            has no Rora account cannot use a page that only says "sign in", and
            a signup that drops the invite on the way is the same dead end as
            not offering one. Both hrefs carry `next=/join/<token>`. */}
        {!user && !authLoading ? (
          <p className="invite-authHint">
            You&apos;ll need a Rora account to enter.{" "}
            <Link className="invite-authLink" to={inviteRegisterHref(token)}>Create one</Link>
            {" — "}
            <Link className="invite-authLink" to={inviteLoginHref(token)}>or sign in</Link>.
            We&apos;ll bring you straight back here.
          </p>
        ) : null}
      </div>

      <div className="invite-wordmark">rora</div>
    </div>
  );
}
