import useCreatorSwipeBack from '../main/mobile/useCreatorSwipeBack.js';
import NativeFileInput from "../platform/NativeFileInput.jsx";
// Translation Layer V1 — the describe-first Creator.
//
// Seven inputs: name, address, who can see it, three optional visual assets, and a
// description. Everything the
// old Creator asked the user to decide — layout, preset, palette, fonts, feed
// family, navbar, regions, drawer, style profile — is now either a catalog
// default or chosen by the platform from the description. There is no layout
// picker and no preset picker here on purpose. The visual assets are direct
// user-authored presentation, not inferred architecture.
//
// Privacy stays a control, and always will. It is a genuine consequential
// decision about who can see a person's writing, and it is never inferred from
// prose. It is also the one field with no representation in the generation plan
// at all, so a description that says "make this public" cannot make it public.
//
// SCOPE NOTE: generation covers every recipe currently open to new creation:
// Reader, Showcase, and Channel Hub. This is the sole user-facing creation
// flow. The legacy manual Creator remains in the codebase, but is deliberately
// not mounted from here.

import { notifyVerseHubChanged } from "../api/verseHubInvalidation.js";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router";
import { ArrowLeft, ArrowRight, Blocks, Check, ImagePlus, Info, Move, RefreshCw, X } from "lucide-react";

import axios from "../axios.jsx";
import MainSurfaceModal from "../main/components/MainSurfaceModal.jsx";
import InfoLink from "./legal/InfoLink.jsx";
import useBodyScrollLock from "../main/mobile/useBodyScrollLock.js";
import useMobileViewport from "../main/mobile/useMobileViewport.js";
import useKeyboardInset from "../main/mobile/useKeyboardInset.js";
import useModalFocus from "../main/mobile/useModalFocus.js";
import useFormFieldReveal from "../main/mobile/useFormFieldReveal.js";
import { focusMainEditableOnPress } from "../main/mobile/focusMainEditable.js";
import { useDismissLayer } from "../platform/useDismissLayer.js";
import {
  assemblyErrorCopy,
  descriptionCanGenerate,
  descriptionLooksThin,
  isDescriptionGuidance,
  generatedRecipeKey,
  rerollSlugCandidate,
} from "./verseGenerateLogic.js";
import "../index.css";
import "../verse-generate.css";
// Track A / A2a — operator-only outreach draft mode. The switch appears only
// when the SERVER says this account may build drafts (flag on + allowlist).
import { draftFormReady, useOutreachCapability } from "../draftPreview/outreach/outreachApi.js";
import OutreachDraftForm from "../draftPreview/outreach/OutreachDraftForm.jsx";
import OutreachDraftResult from "../draftPreview/outreach/OutreachDraftResult.jsx";
import "../draftPreview/outreach/outreach.css";

// Moved from the old Creator rather than reinvented: this is the exact slug
// shape the backend pattern accepts, and the exact 40-character cap the builder
// schema enforces. Rewriting it would have been a silent behaviour change.
function slugify(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 40);
}

const DESCRIPTION_MAX = 1000;
const DEFAULT_IMAGE_POSITION = Object.freeze({ x: 50, y: 50 });

function clampPosition(value) {
  return Math.max(0, Math.min(100, Number(value) || 0));
}

function positionValue(position) {
  return `${clampPosition(position?.x).toFixed(1)}% ${clampPosition(position?.y).toFixed(1)}%`;
}

// V2: the Verse lifecycle authority exists, so a reroll now DISCARDS the Verse
// it replaces and there is no separate client-side reroll count (the generate
// route still has its normal hourly rate limit). One thing it cannot reuse is
// the address: `verses.slug` carries a global unique index and a discarded Verse
// keeps its row, so its address stays reserved. Freeing it would mean writing
// `verses.slug` outside the canonical writer, which this layer does not do. So a
// reroll takes the next free address and says so.
const REROLL_SLUG_ATTEMPTS = 25;

// V2: the KIND of Verse is chosen by the description, so the placeholder shows
// one of each — an archive, a gallery, a community — rather than three flavours
// of the same thing.
const PLACEHOLDER = `A quiet archive for essays about coastal erosion — field notes, survey data, and letters from the people who live there.

Try: "A gallery for four years of still-life photographs made in one kitchen." · "A community for people restoring old bicycles, with channels for parts and progress." · "An independent journal of restaurant writing from one city."`;

// This is several model and resolver steps, not one request-shaped pause.
// Naming the work sets the expectation that something is being decided rather
// than merely loaded; the timings stage the explanation, not promise an SLA.
//
// The timings are matched to the measured calls rather than chosen for pace,
// and the first two carry a specific obligation.
//
// A description the assembler cannot build from is refused by the FIRST call —
// measured at 3.2s and 5.9s. The old clock reached "Fitting the right blocks
// together" at 2.6s, so a refusal always arrived after the screen had already
// claimed construction was underway, which is exactly what made a plain request
// for more detail read as a build that collapsed halfway.
//
// So nothing may claim to be building until past the point a refusal can still
// arrive: the construction stages start at 7s, comfortably beyond the slowest
// refusal seen, and a refused description is therefore always answered while
// the screen still says the recipe is being chosen — which is the truth.
const STAGES = [
  { key: "reading", label: "Understanding what your Verse is for", after: 0 },
  { key: "kind", label: "Selecting the right Verse recipe", after: 900 },
  { key: "shape", label: "Fitting the right blocks together", after: 7000 },
  { key: "framing", label: "Applying the layout and finish", after: 13000 },
  { key: "building", label: "Assembling your Verse", after: 18000 },
];

// Assembly is four model calls plus resolver steps, recipe seeding and any
// images the person attached — measured at 20-41s in production and historically
// up to 75s. The global axios default is 12s, which is right for ordinary
// requests and fatal here: the browser abandoned the request while the server
// went on to finish, so the person was told it failed and then found the Verse
// sitting in their Verses afterwards. This one request carries its own deadline,
// set well above the server's worst case rather than near it. Cloudflare fronts
// the API and ends a hung connection around 100s, so the edge, not the client,
// is the real ceiling — which is the right place for it.
const GENERATE_TIMEOUT_MS = 180_000;

// How long to keep looking for a Verse whose confirmation we lost. Generous,
// because the server is usually still assembling when this starts: 10 × 3s
// covers the slowest assembly measured, and every attempt is one cheap lookup.
const RECOVERY_POLL_ATTEMPTS = 10;
const RECOVERY_POLL_INTERVAL_MS = 3_000;

function useStage(active) {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    if (!active) {
      setStage(0);
      return undefined;
    }
    const timers = STAGES.map((entry, index) =>
      (entry.after === 0 ? null : setTimeout(() => setStage(index), entry.after)))
      .filter(Boolean);
    return () => timers.forEach(clearTimeout);
  }, [active]);
  return stage;
}

export default function VerseGenerateFlow({ onClose, onOpenOutreachDrafts = null, returnFocus }) {
  const navigate = useNavigate();
  useBodyScrollLock(true);
  // Android's system Back leaves the creator the way its back arrow does.
  // The dialog has no Escape handling, so without this Back did nothing.
  useDismissLayer(true, onClose);
  const { isPhone } = useMobileViewport();
  const rootRef = useRef(null);
  const panelRef = useRef(null);
  const bodyRef = useRef(null);
  const openerRef = useRef(typeof document === "undefined" ? null : document.activeElement);
  // Shared measurement includes iOS offsetTop and Android's native cover.
  // innerHeight alone shrinks as iOS pans, even with the same keyboard open.
  const { keyboardOpen } = useKeyboardInset({ enabled: isPhone, targetRef: rootRef });
  useFormFieldReveal({ enabled: isPhone, scrollerRef: bodyRef, keyboardOpen });
  useModalFocus({ active: true, containerRef: panelRef, onEscape: onClose, returnFocus: returnFocus || (() => openerRef.current) });
  useLayoutEffect(() => {
    rootRef.current?.querySelector('[data-create-initial-focus]')?.focus({ preventScroll: true });
  }, []);
  const outreachEnabled = useOutreachCapability();
  const [mode, setMode] = useState("verse");
  const draftMode = outreachEnabled && mode === "outreach";
  const [draftName, setDraftName] = useState("");
  const [draftRecipe, setDraftRecipe] = useState("");
  const [draftDescription, setDraftDescription] = useState("");
  const [draftResult, setDraftResult] = useState(null);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManual, setSlugManual] = useState(false);
  const [slugStatus, setSlugStatus] = useState(null);
  const [privacy, setPrivacy] = useState("invite_only");
  const [description, setDescription] = useState("");
  const [heroVisual, setHeroVisual] = useState(null);
  const [backgroundVisual, setBackgroundVisual] = useState(null);
  const [searchVisual, setSearchVisual] = useState(null);

  const [generating, setGenerating] = useState(false);
  useCreatorSwipeBack(panelRef, onClose, !generating, rootRef);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [recovered, setRecovered] = useState(null);
  const [guidance, setGuidance] = useState(null);

  const slugCheckRef = useRef(null);
  const rerollBaseSlugRef = useRef("");
  const stage = useStage(generating);

  useEffect(() => () => {
    if (heroVisual?.url) URL.revokeObjectURL(heroVisual.url);
  }, [heroVisual?.url]);

  useEffect(() => () => {
    if (backgroundVisual?.url) URL.revokeObjectURL(backgroundVisual.url);
  }, [backgroundVisual?.url]);

  useEffect(() => () => {
    if (searchVisual?.url) URL.revokeObjectURL(searchVisual.url);
  }, [searchVisual?.url]);

  const selectVisual = useCallback((setter, file) => {
    if (!file) return;
    setter({ file, url: URL.createObjectURL(file), position: { ...DEFAULT_IMAGE_POSITION } });
  }, []);

  useEffect(() => {
    if (!slugManual) setSlug(slugify(name));
  }, [name, slugManual]);

  // Same debounce and same endpoint as the old Creator: a 404 from
  // `/verses/resolve/:slug` is what "available" means.
  useEffect(() => {
    if (slugCheckRef.current) clearTimeout(slugCheckRef.current);
    if (!slug || slug.length < 2) {
      setSlugStatus(null);
      return undefined;
    }
    setSlugStatus("checking");
    slugCheckRef.current = setTimeout(async () => {
      try {
        await axios.get(`/verses/resolve/${slug}`);
        setSlugStatus("taken");
      } catch {
        setSlugStatus("available");
      }
    }, 400);
    return () => {
      if (slugCheckRef.current) clearTimeout(slugCheckRef.current);
    };
  }, [slug]);

  const canGenerate = useMemo(() => (
    name.trim().length >= 2
    && slug.length >= 2
    && slugStatus !== "taken"
    && descriptionCanGenerate(description)
    && !generating
  ), [description, generating, name, slug, slugStatus]);

  // Did the server finish after we stopped listening?
  //
  // `/verses/resolve/:slug` answers 404 while an address is free and 200 once it
  // is taken, and it filters archived and discarded Verses — so a hit here means
  // the Verse this attempt asked for exists and is live. Polled rather than
  // asked once, because losing the response does not stop the server: assembly
  // is very often still running when the client gives up.
  const findCreatedVerse = useCallback(async (candidateSlug) => {
    if (!candidateSlug) return { verseId: null, answered: false };
    // `answered` separates the two silences. A 404 is a real answer — the
    // address is still free, so nothing was created. A probe that never reached
    // the server answers nothing, and must not be reported as though it had:
    // "it wasn't created" and "we couldn't check" are different sentences, and
    // only one of them is safe to act on.
    let answered = false;
    for (let attempt = 0; attempt < RECOVERY_POLL_ATTEMPTS; attempt += 1) {
      try {
        const res = await axios.get(`/verses/resolve/${candidateSlug}`, { timeout: 15_000 });
        const verseId = res?.data?.verseId ?? null;
        if (verseId) return { verseId, answered: true };
      } catch (probeError) {
        if (Number(probeError?.response?.status) === 404) answered = true;
      }
      await new Promise((resolve) => { setTimeout(resolve, RECOVERY_POLL_INTERVAL_MS); });
    }
    return { verseId: null, answered };
  }, []);

  const generate = useCallback(async ({ slugOverride = null, replacesVerseId = null } = {}) => {
    setGenerating(true);
    setError("");
    setRecovered(null);
    setGuidance(null);
    try {
      const fields = {
        name: name.trim(),
        slug: slugOverride || slug,
        privacy,
        description: description.trim(),
        ...(replacesVerseId ? { replacesVerseId } : {}),
      };
      let payload = fields;
      if (heroVisual?.file || backgroundVisual?.file || searchVisual?.file) {
        payload = new FormData();
        Object.entries(fields).forEach(([key, value]) => payload.append(key, String(value)));
        if (heroVisual?.file) {
          payload.append("heroImage", heroVisual.file);
          payload.append("heroImagePosition", positionValue(heroVisual.position));
        }
        if (backgroundVisual?.file) {
          payload.append("backgroundImage", backgroundVisual.file);
          payload.append("backgroundImagePosition", positionValue(backgroundVisual.position));
        }
        if (searchVisual?.file) {
          payload.append("searchImage", searchVisual.file);
        }
      }
      const response = await axios.post("/verses/generate", payload, {
        timeout: GENERATE_TIMEOUT_MS,
      });
      setResult(response.data);
      if (!replacesVerseId) rerollBaseSlugRef.current = slugOverride || slug;
    } catch (err) {
      const data = err?.response?.data;
      const code = data?.code;
      if (isDescriptionGuidance(code)) {
        // Not a failure. The assembler read the description and is asking for
        // something, so it is shown as a question with the words kept and the
        // field waiting — never as a red alert, which reads as "Rora broke"
        // when the only thing that happened is that it needs more to go on.
        setGuidance({
          code,
          message: (code === "validation_failed" || code === "recipe_unresolved")
            ? "That description did not give us enough to build from. Try saying it more concretely — what will fill it, and who it is for."
            : assemblyErrorCopy(data?.error, "Tell us a little more and we can build it."),
        });
      } else if (code === "slug_taken") {
        setSlugStatus("taken");
        setError("That address is already taken. Choose another and try again.");
      } else if (code === "legal_acceptance_required") {
        // Not a creation failure at all — the account gate. Without this the
        // person is told assembly broke, when what is actually being asked is
        // that they read the updated policy.
        setError("Review and accept the updated Terms and Privacy Policy, then assemble your Verse.");
      } else if (code === "rate_limited") {
        // The window is an hour. "Try again in a moment" is simply untrue here.
        setError(assemblyErrorCopy(data?.error, "You have assembled several Verses recently. Try again later."));
      } else if (code === "generation_unavailable") {
        setError("Verse assembly is not available right now. Try again in a moment.");
      } else if (data?.verseId) {
        // A Verse was created and the generation then failed. Since V2 the
        // server discards it; say which of the two actually happened rather
        // than implying either nothing or a permanent mess.
        setError(data?.discarded
          ? `${assemblyErrorCopy(data.error, "Assembly stopped partway through.")} The incomplete Verse was removed. Try again.`
          : `${assemblyErrorCopy(data.error, "Assembly stopped partway through.")} The Verse was created but is incomplete, and could not be removed automatically — an admin will need to look at it.`);
      } else if (err?.roraServiceError?.mayHaveCompleted) {
        // No trustworthy verdict. This is deliberately NOT limited to requests
        // that got no response at all: a gateway 502/504 — Cloudflare ending a
        // slow assembly is the obvious one — carries a response, says nothing
        // about what the server did, and reached this branch's older form only
        // to fall past it into a flat "could not assemble". The server does not
        // stop when the connection does, so before saying anything, go and look.
        // Telling someone assembly failed while their Verse sits in their
        // account is the worst answer available, and "try again" only sends
        // them into `slug_taken` against the Verse this attempt just created.
        const attemptedSlug = slugOverride || slug;
        const { verseId, answered } = await findCreatedVerse(attemptedSlug);
        if (verseId) {
          notifyVerseHubChanged();
          setRecovered({ slug: attemptedSlug, verseId });
        } else if (answered) {
          setError("We lost the connection before your Verse was confirmed, and it was not created. Try again.");
        } else {
          setError("We could not confirm whether your Verse was created. Check your Verses before trying again — a second attempt would need a different address.");
        }
      } else {
        setError(assemblyErrorCopy(data?.error, "We could not assemble this Verse. Try again in a moment."));
      }
    } finally {
      setGenerating(false);
    }
  }, [backgroundVisual, description, findCreatedVerse, heroVisual, name, privacy, searchVisual, slug]);

  // Outreach draft build. JSON only — draft mode never uploads an image.
  const generateDraft = useCallback(async () => {
    setGenerating(true);
    setError("");
    setGuidance(null);
    try {
      const response = await axios.post("/verses/generate", {
        mode: "outreach_draft",
        name: draftName.trim(),
        recipeHint: draftRecipe,
        description: draftDescription.trim(),
      }, { timeout: GENERATE_TIMEOUT_MS });
      if (response?.data?.draft?.previewPath) setDraftResult(response.data.draft);
      else setError("The draft was built but its link did not arrive. Check Outreach drafts.");
    } catch (err) {
      const data = err?.response?.data;
      const code = data?.code;
      if (isDescriptionGuidance(code)) {
        setGuidance({
          code,
          message: (code === "validation_failed" || code === "recipe_unresolved")
            ? "That description did not give us enough to build from. Say how the community is organised and what it shares."
            : assemblyErrorCopy(data?.error, "Tell us a little more about how the community works."),
        });
      } else if (code === "draft_record_failed") {
        setError(assemblyErrorCopy(data?.error, "The draft could not be recorded. Try again."));
      } else if (code === "rate_limited" || code === "generation_unavailable" || code === "draft_store_unavailable"
        || code === "outreach_drafts_forbidden" || code === "recipe_required" || code === "moderation_failed") {
        setError(assemblyErrorCopy(data?.error, "The draft could not be built right now."));
      } else if (err?.roraServiceError?.mayHaveCompleted) {
        // The server keeps building after a lost connection, and the draft's
        // address is generated server-side, so the drafts list is where to look.
        setError("We lost the connection before the draft was confirmed. Check Outreach drafts before building it again.");
      } else {
        setError(assemblyErrorCopy(data?.error, "We could not build this draft. Try again in a moment."));
      }
    } finally {
      setGenerating(false);
    }
  }, [draftDescription, draftName, draftRecipe]);

  // The reroll address. `-2`, `-3`, … off the ORIGINAL base the person chose,
  // using the same "404 from /verses/resolve/:slug means free" contract the
  // form uses. The suffix always gets space inside the 40-character limit.
  const nextFreeSlug = useCallback(async (base) => {
    for (let n = 2; n < REROLL_SLUG_ATTEMPTS + 2; n += 1) {
      const candidate = rerollSlugCandidate(base, n);
      try {
        await axios.get(`/verses/resolve/${candidate}`);
      } catch {
        return candidate;
      }
    }
    return null;
  }, []);

  const reroll = useCallback(async () => {
    const priorVerseId = result?.verseId ?? null;
    setGenerating(true);
    const candidate = await nextFreeSlug(rerollBaseSlugRef.current || slug);
    if (!candidate) {
      setGenerating(false);
      setError("Could not find a free address for another attempt. Change the address and try again.");
      return;
    }
    setSlug(candidate);
    setSlugManual(true);
    setResult(null);
    await generate({ slugOverride: candidate, replacesVerseId: priorVerseId });
  }, [generate, nextFreeSlug, result, slug]);

  const enterVerse = useCallback(() => {
    if (!result?.navigateTo) return;
    onClose?.();
    navigate(result.navigateTo, {
      state: {
        freshCreation: true,
        openCommandPanelSetup: true,
        recipeKey: generatedRecipeKey(result),
      },
    });
  }, [navigate, onClose, result]);

  const enterRecovered = useCallback(() => {
    if (!recovered?.slug) return;
    onClose?.();
    // The bare address, not a surface: the plan that named a default surface
    // is exactly what was lost, so let the Verse open where it opens.
    navigate(`/verse/${recovered.slug}`, {
      state: { freshCreation: true, openCommandPanelSetup: true },
    });
  }, [navigate, onClose, recovered]);

  const overlayMount = typeof document !== "undefined"
    ? (document.querySelector(".main-shell-root") || document.body)
    : null;
  const overlayTitle = draftResult
    ? "Outreach draft ready"
    : draftMode
      ? (generating ? "Building the outreach draft" : "Build an outreach draft")
      : result
        ? "Your Verse is assembled!"
        : recovered
          ? "Your Verse was created"
          : generating
            ? "Assembling your Verse"
            : "Create your new verse";

  const overlay = (
    <div ref={rootRef} className="vc-root vs-root vg-root" role="dialog" aria-modal="true" aria-labelledby="vg-overlay-title" data-keyboard-open={keyboardOpen ? "true" : undefined}>
      <div className="vc-backdrop vs-backdrop" onClick={onClose} />
      <section ref={panelRef} className="vs-panel vg-panel" data-testid="verse-generate">
        {/* Full-screen on a phone, so the way out is a back arrow on the left;
            the windowed creator keeps its close button on the right. */}
        <header className="vs-topbar">
          {isPhone ? (
            <button type="button" className="vs-close vg-back" onClick={onClose} aria-label="Back">
              <ArrowLeft size={19} />
            </button>
          ) : null}
          <h1 id="vg-overlay-title" className="vg-title">{overlayTitle}</h1>
          {/* About AI setup sits at the far right of the title while the form
              shows (owner, 7 Nov; it was beside Assemble at the bottom). */}
          {!draftResult && !(draftMode && !generating) && !result && !recovered && !generating ? <AISetupInfo /> : null}
          {isPhone ? null : (
            <button type="button" className="vs-close" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          )}
        </header>

        <main ref={bodyRef} className="vg-body" data-field-reveal={isPhone ? "contained" : undefined} onMouseDownCapture={focusMainEditableOnPress} onClickCapture={focusMainEditableOnPress}>
          {error ? <div className="vs-error vg-error" role="alert">{error}</div> : null}

          {guidance && !generating && !result ? (
            <div className="vg-guide" role="status">
              <span className="vg-guideMark" aria-hidden="true"><Blocks size={15} /></span>
              <p>{guidance.message}</p>
            </div>
          ) : null}

          {outreachEnabled && !generating && !result && !recovered && !draftResult ? (
            <div className="od-modeSwitch" role="radiogroup" aria-label="What to build">
              {[["verse", "A Verse"], ["outreach", "Outreach draft"]].map(([key, label]) => (
                <button key={key} type="button" role="radio" aria-checked={mode === key}
                  className={mode === key ? "is-on" : ""}
                  onClick={() => { setMode(key); setError(""); setGuidance(null); }}>
                  {label}
                </button>
              ))}
            </div>
          ) : null}

          {draftResult ? (
            <OutreachDraftResult
              draft={draftResult}
              onDone={onClose}
              onOpenDrafts={onOpenOutreachDrafts ? () => { onClose?.(); onOpenOutreachDrafts(); } : null}
            />
          ) : draftMode && !generating ? (
            <OutreachDraftForm
              name={draftName}
              setName={setDraftName}
              recipeKey={draftRecipe}
              setRecipeKey={setDraftRecipe}
              description={draftDescription}
              setDescription={(value) => { setDraftDescription(value); setGuidance(null); }}
              canSubmit={draftFormReady({ name: draftName, recipeKey: draftRecipe, description: draftDescription })}
              onSubmit={generateDraft}
            />
          ) : result
            ? (
              <ResultScreen
                result={result}
                onEnter={enterVerse}
                onReroll={reroll}
              />
            )
            : recovered
              ? <RecoveredScreen slug={recovered.slug} onEnter={enterRecovered} />
              : generating
                ? <GeneratingScreen stage={stage} />
                : (
                <Form
                  name={name}
                  setName={setName}
                  slug={slug}
                  setSlug={(value) => { setSlugManual(true); setSlug(slugify(value)); }}
                  slugStatus={slugStatus}
                  privacy={privacy}
                  setPrivacy={setPrivacy}
                  description={description}
                  setDescription={setDescription}
                  heroVisual={heroVisual}
                  backgroundVisual={backgroundVisual}
                  searchVisual={searchVisual}
                  onSelectHero={(file) => selectVisual(setHeroVisual, file)}
                  onSelectBackground={(file) => selectVisual(setBackgroundVisual, file)}
                  onSelectSearch={(file) => selectVisual(setSearchVisual, file)}
                  onClearHero={() => setHeroVisual(null)}
                  onClearBackground={() => setBackgroundVisual(null)}
                  onClearSearch={() => setSearchVisual(null)}
                  onHeroPosition={(position) => setHeroVisual((current) => (
                    current ? { ...current, position } : current
                  ))}
                  onBackgroundPosition={(position) => setBackgroundVisual((current) => (
                    current ? { ...current, position } : current
                  ))}
                    canGenerate={canGenerate}
                    onGenerate={() => generate()}
                    onDescriptionEdited={() => setGuidance(null)}
                  />
                )}
        </main>
      </section>
    </div>
  );

  return overlayMount ? createPortal(overlay, overlayMount) : overlay;
}

function Form({
  name, setName, slug, setSlug, slugStatus,
  privacy, setPrivacy, description, setDescription,
  heroVisual, backgroundVisual, searchVisual,
  onSelectHero, onSelectBackground, onSelectSearch,
  onClearHero, onClearBackground, onClearSearch,
  onHeroPosition, onBackgroundPosition,
  canGenerate, onGenerate, onDescriptionEdited,
}) {
  return (
    <div className="vg-form">
      <p className="vg-lede">
        Describe your Verse, such as how it feels, how it should look, and what
        it&apos;s for—then we do the rest!
      </p>

      <section className="vg-form-section vg-identity-section" aria-labelledby="vg-identity-title">
        <div className="vg-section-heading">
          <span className="vg-section-index" aria-hidden="true">1</span>
          <span>
            <h2 id="vg-identity-title">Name and address</h2>
            <p>How your Verse identifies itself across Rora.</p>
          </span>
        </div>

        <div className="vg-row">
          <label className="vg-field">
            <span className="vg-label">Verse title / name</span>
            <input
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="The Salt Line"
              maxLength={40}
              data-create-initial-focus
            />
          </label>

          <label className="vg-field">
            <span className="vg-labelLine">
              <span className="vg-label">Verse address</span>
              <small className="vg-desktopMeta">Appears on browser</small>
            </span>
            <div className="vg-slug">
              <span className="vg-slugPrefix">/verse/</span>
              <input
                type="text"
                value={slug}
                onChange={(event) => setSlug(event.target.value)}
                placeholder="the-salt-line"
                maxLength={40}
              />
            </div>
            <span className="vg-hint" aria-live="polite">
              {slugStatus === "checking" ? "Checking…" : null}
              {slugStatus === "available" ? <span className="is-ok">Available</span> : null}
              {slugStatus === "taken" ? <span className="is-error">Already taken</span> : null}
            </span>
          </label>
        </div>
      </section>

      <section className="vg-form-section vg-permissions-section" aria-labelledby="vg-permissions-title">
        <div className="vg-section-heading">
          <span className="vg-section-index" aria-hidden="true">2</span>
          <span>
            <h2 id="vg-permissions-title">Permissions</h2>
            <p>Choose who can discover and enter this Verse.</p>
          </span>
        </div>

        <fieldset className="vg-field vg-privacy">
          <legend className="vg-sr-only">Who can see it</legend>
          <div className="vg-toggle" role="radiogroup" aria-label="Who can see it">
            {[
              { value: "invite_only", label: "Invite only", note: "Only people you invite" },
              { value: "unlisted", label: "Unlisted", note: "Anyone with the link" },
              { value: "public", label: "Public", note: "Listed and open" },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={privacy === option.value}
                className={privacy === option.value ? "is-on" : ""}
                onClick={() => setPrivacy(option.value)}
              >
                <strong>{option.label}</strong>
                <small>{option.note}</small>
              </button>
            ))}
          </div>
        </fieldset>
      </section>

      <VerseVisualPreview
        name={name}
        heroVisual={heroVisual}
        backgroundVisual={backgroundVisual}
        searchVisual={searchVisual}
        onSelectHero={onSelectHero}
        onSelectBackground={onSelectBackground}
        onSelectSearch={onSelectSearch}
        onClearHero={onClearHero}
        onClearBackground={onClearBackground}
        onClearSearch={onClearSearch}
        onHeroPosition={onHeroPosition}
        onBackgroundPosition={onBackgroundPosition}
      />

      <label className="vg-field vg-descriptionField">
        <span className="vg-label">Lastly, tell us about your Verse!</span>
        <textarea
          value={description}
          onChange={(event) => {
            setDescription(event.target.value.slice(0, DESCRIPTION_MAX));
            onDescriptionEdited?.();
          }}
          placeholder={PLACEHOLDER}
          rows={7}
        />
        <span className="vg-descriptionFoot">
          <span className="vg-hint vg-thin">
            {descriptionLooksThin(description)
              ? "A sentence or two works best — what will fill it, and who it is for."
              : ""}
          </span>
          <span className="vg-hint vg-count">
            {description.length} / {DESCRIPTION_MAX}
          </span>
        </span>
      </label>

      <div className="vg-actions vg-assembly-actions">
        <button type="button" className="vg-primary vg-assemble" onClick={onGenerate} disabled={!canGenerate}>
          <Blocks size={17} /> Assemble my Verse
        </button>
      </div>
    </div>
  );
}

function AISetupInfo() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  // A sibling of the creator lets the existing modal focus contract make
  // that whole layer inert, including its Escape listener, on every viewport.
  const host = triggerRef.current?.closest('.vc-root')?.parentElement;
  return <>
    <button ref={triggerRef} type="button" className="vg-ai-setup-info"
      aria-label="About AI setup" aria-haspopup="dialog" aria-expanded={open}
      onClick={() => setOpen(true)}><Info size={18} aria-hidden="true" /></button>
    {open && host ? createPortal(<MainSurfaceModal open title="About AI setup"
      onClose={() => setOpen(false)} overlayClassName="vg-ai-setup-overlay">
      {/* Owner, 7 Nov: say why and how, plainly. The facts stay the Privacy
          Policy's (shared/legal/catalog.json, "AI-assisted Verse setup"). */}
      <div className="vg-ai-setup-copy">
        <p>Rora is still small, so instead of running its own AI it uses OpenAI to plan your Verse. OpenAI reads the description you write and helps choose the kind of Verse and the building blocks that fit it.</p>
        <p className="vg-ai-setup-heading">How Assemble works</p>
        <ol>
          <li>It reads what your Verse is for.</li>
          <li>It picks the kind of Verse that suits it, like a reading archive, a gallery wall or a community with channels.</li>
          <li>It chooses the blocks and fits them together, then Rora applies the layout and builds your Verse. You can keep shaping it afterwards.</li>
        </ol>
        <p className="vg-ai-setup-heading">What OpenAI receives</p>
        <p>Your description and the setup drafts made from it. Your Verse&apos;s name, your account details, your private messages and any images you add are not sent. By default OpenAI doesn&apos;t use this to train its models, and it may keep it for up to 30 days to check for abuse. So write only what you&apos;re happy to have used for this setup.</p>
      </div>
      <InfoLink to="/privacy">Privacy Policy</InfoLink>
    </MainSurfaceModal>, host) : null}
  </>;
}

function VisualUploadButton({ label, visual, onSelect, onClear }) {
  // Tapping the slot picks or replaces the image; once one is chosen, Remove
  // clears it (the images are optional). The file input comes before the
  // button so it stays the label's control, and Remove stops the label from
  // also opening the picker.
  return (
    <label className={`vg-visual-picker${visual ? " has-image" : ""}`}>
      <ImagePlus size={16} aria-hidden="true" />
      <span>{label}</span>
      <NativeFileInput
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={(event) => {
          onSelect(event.target.files?.[0] || null);
          event.target.value = "";
        }}
      />
      {visual && onClear ? (
        <button
          type="button"
          className="vg-visual-remove"
          aria-label={`Remove ${label} image`}
          onClick={(event) => { event.preventDefault(); event.stopPropagation(); onClear(); }}
        >
          <X size={12} aria-hidden="true" />
          Remove
        </button>
      ) : <small>Optional</small>}
    </label>
  );
}

function DraggableVisual({ visual, className, label, onPosition, children }) {
  const dragRef = useRef(null);
  const movePosition = useCallback((event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const x = clampPosition(drag.origin.x + ((event.clientX - drag.startX) / drag.width) * 100);
    const y = clampPosition(drag.origin.y + ((event.clientY - drag.startY) / drag.height) * 100);
    onPosition({ x, y });
  }, [onPosition]);
  const endDrag = useCallback((event) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  }, []);

  return (
    <div
      className={`${className}${visual ? " has-image" : ""}`}
      style={visual ? {
        backgroundImage: `url(${visual.url})`,
        backgroundPosition: positionValue(visual.position),
      } : undefined}
      role="img"
      aria-label={visual ? `${label}; drag to reposition` : `${label} not selected`}
      tabIndex={visual ? 0 : -1}
      onPointerDown={visual ? (event) => {
        event.stopPropagation();
        const bounds = event.currentTarget.getBoundingClientRect();
        dragRef.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          width: Math.max(1, bounds.width),
          height: Math.max(1, bounds.height),
          origin: { ...visual.position },
        };
        event.currentTarget.setPointerCapture?.(event.pointerId);
      } : undefined}
      onPointerMove={visual ? movePosition : undefined}
      onPointerUp={visual ? endDrag : undefined}
      onPointerCancel={visual ? endDrag : undefined}
      onKeyDown={visual ? (event) => {
        const delta = event.shiftKey ? 10 : 2;
        const next = { ...visual.position };
        if (event.key === "ArrowLeft") next.x -= delta;
        else if (event.key === "ArrowRight") next.x += delta;
        else if (event.key === "ArrowUp") next.y -= delta;
        else if (event.key === "ArrowDown") next.y += delta;
        else return;
        event.preventDefault();
        onPosition({ x: clampPosition(next.x), y: clampPosition(next.y) });
      } : undefined}
    >
      {children}
      {visual ? <span className="vg-visual-dragHint"><Move size={12} /> Drag to position</span> : null}
    </div>
  );
}

function VerseVisualPreview({
  name, heroVisual, backgroundVisual, searchVisual,
  onSelectHero, onSelectBackground, onSelectSearch,
  onClearHero, onClearBackground, onClearSearch,
  onHeroPosition, onBackgroundPosition,
}) {
  return (
    <section className="vg-visuals vg-form-section" aria-labelledby="vg-visuals-title">
      <div className="vg-visuals-head">
        <div className="vg-section-heading">
          <span className="vg-section-index" aria-hidden="true">3</span>
          <span>
            <h2 id="vg-visuals-title">Set the scene</h2>
            <p>Choose the images people see inside your Verse and while finding it, or add them later.</p>
          </span>
        </div>
        <div className="vg-visual-pickers">
          <VisualUploadButton label="Hero" visual={heroVisual} onSelect={onSelectHero} onClear={onClearHero} />
          <VisualUploadButton label="Background" visual={backgroundVisual} onSelect={onSelectBackground} onClear={onClearBackground} />
          <VisualUploadButton label="Verse banner" visual={searchVisual} onSelect={onSelectSearch} onClear={onClearSearch} />
        </div>
      </div>

      <DraggableVisual
        visual={backgroundVisual}
        className="vg-visual-preview"
        label="Verse background preview"
        onPosition={onBackgroundPosition}
      >
        <div className="vg-visual-preview-shade" aria-hidden="true" />
        <div className="vg-visual-preview-mobile-title" aria-hidden="true">
          <strong>{name.trim() || "Your Verse"}</strong>
        </div>
        <DraggableVisual
          visual={heroVisual}
          className="vg-visual-preview-hero"
          label="Verse hero preview"
          onPosition={onHeroPosition}
        >
          {!heroVisual ? <span>Hero image</span> : null}
          <div className="vg-visual-preview-copy">
            <strong>{name.trim() || "Your Verse"}</strong>
          </div>
          <span className="vg-visual-preview-enter" aria-hidden="true">Enter Verse</span>
        </DraggableVisual>
      </DraggableVisual>

      <div className="vg-search-preview-block">
        <div className="vg-search-preview-heading">
          <span>Verse banner preview</span>
          <small>Shown in navbar and Verse Library results</small>
        </div>
        <div
          className={`vg-search-preview${searchVisual ? " has-image" : ""}`}
          style={searchVisual ? { backgroundImage: `url(${searchVisual.url})` } : undefined}
          role="img"
          aria-label={searchVisual ? "Verse search image preview" : "Verse search image not selected"}
        >
          <span className="vg-search-preview-shade" aria-hidden="true" />
          {!searchVisual ? <span className="vg-search-preview-empty">Verse banner image or GIF</span> : null}
          <strong>{name.trim() || "Your Verse"}</strong>
        </div>
      </div>
    </section>
  );
}

function GeneratingScreen({ stage }) {
  return (
    <div className="vg-working" role="status" aria-live="polite">
      <div className="vg-workingMark" aria-hidden="true">
        <Blocks size={24} />
      </div>
      <p className="vg-workingEyebrow">Block by block</p>
      <ol className="vg-stages">
        {STAGES.map((entry, index) => (
          <li
            key={entry.key}
            className={index < stage ? "is-done" : index === stage ? "is-active" : ""}
          >
            <span className="vg-stageMark">{index < stage ? <Check size={13} /> : null}</span>
            {entry.label}
          </li>
        ))}
      </ol>
      <p className="vg-workingNote">
        We&apos;re arranging the block architecture around your description. This
        can take a little while.
      </p>
    </div>
  );
}

/**
 * Shown when assembly finished but its confirmation never reached the browser.
 *
 * The Verse is real and the person owns it; what was lost is the description of
 * what the assembler chose, which only the create response carried. So this
 * says exactly that — it does not imply failure, and it does not pretend to
 * know the picks. Re-roll is deliberately absent: re-rolling discards a Verse,
 * and offering that against one we cannot describe invites destroying something
 * the person has not even seen yet.
 */
function RecoveredScreen({ slug, onEnter }) {
  return (
    <div className="vg-result">
      <div className="vg-resultHero">
        <span className="vg-resultStatus">
          <span aria-hidden="true"><Check size={13} /></span>
          Assembly complete
        </span>
        <h2>{slug}</h2>
        <p className="vg-resultAddress">/verse/{slug}</p>
        <p className="vg-resultShape">
          Your Verse was built, but its confirmation never reached this screen,
          so we cannot show you what was chosen for it.
        </p>
        <p className="vg-resultSummary">
          Nothing is wrong with the Verse itself — open it and look around.
        </p>
      </div>
      <div className="vg-resultActions">
        <button type="button" className="vg-primary" onClick={onEnter}>
          Open your Verse
        </button>
      </div>
    </div>
  );
}

function ResultScreen({ result, onEnter, onReroll }) {
  const recipe = result?.choices?.recipe;
  const layout = result?.choices?.layout;
  const preset = result?.choices?.preset;
  const scaffold = result?.summary?.scaffold || [];
  const adjustments = Array.isArray(result?.adjustments) ? result.adjustments : [];
  const recipeLabel = recipe?.label || result?.recipeLabel || "";

  return (
    <div className="vg-result">
      <div className="vg-resultHero">
        <span className="vg-resultStatus">
          <span aria-hidden="true"><Check size={13} /></span>
          Assembly complete
        </span>
        <h2>{result?.summary?.name || result?.slug}</h2>
        {result?.slug ? <p className="vg-resultAddress">/verse/{result.slug}</p> : null}
        <p className="vg-resultShape">
          {layout && preset
            ? (
              <>
                A <strong>{layout.label}</strong> structure
                {recipeLabel ? <> for your {recipeLabel.toLowerCase()},</> : ","}
                {" finished in "}<strong>{preset.label}</strong>.
              </>
            )
            : "Your Verse is assembled."}
        </p>
        {result?.summary?.tagline ? (
          <p className="vg-resultSummary">{result.summary.tagline}</p>
        ) : null}
      </div>

      <section className="vg-resultChoices" aria-labelledby="vg-result-choices-title">
        <h3 id="vg-result-choices-title">What we chose and why</h3>
        <dl>
          {recipeLabel ? (
            <div>
              <dt>Kind</dt>
              <dd>
                <strong>{recipeLabel}</strong>
                {recipe?.reason ? <span>{recipe.reason}</span> : null}
              </dd>
            </div>
          ) : null}
          {layout ? (
            <div>
              <dt>Layout</dt>
              <dd>
                <strong>{layout.label}</strong>
                {layout.summary ? <span>{layout.summary}</span> : null}
              </dd>
            </div>
          ) : null}
          {preset ? (
            <div>
              <dt>Finish</dt>
              <dd>
                <strong>{preset.label}</strong>
                {preset.description ? <span>{preset.description}</span> : null}
              </dd>
            </div>
          ) : null}
        </dl>
      </section>

      <div className={`vg-resultDetails${adjustments.length ? "" : " is-single"}`}>
        {adjustments.length ? (
          <section className="vg-resultAdjustments" aria-label="Readability adjustments">
            <h3>Readability refinements</h3>
            <ul>
              {adjustments.map((entry, index) => (
                <li key={`${index}-${entry}`}>{entry}</li>
              ))}
            </ul>
            <p>You can tune these values later in Design Studio.</p>
          </section>
        ) : null}

        <section className="vg-resultWorks" aria-labelledby="vg-result-blocks-title">
          <h3 id="vg-result-blocks-title">Your starting blocks</h3>
          {scaffold.length > 0 ? (
            <>
              <ul>
                {scaffold.map((entry) => (
                  <li key={entry.label}>
                    <span className="vg-workTitle">{entry.label}</span>
                  </li>
                ))}
              </ul>
              <p className="vg-resultEmptyNote">
                These blocks are ready for your content. Nothing is published until
                you fill them and choose to publish.
              </p>
            </>
          ) : (
            <p className="vg-resultEmptyNote">
              Your Verse is assembled and ready for its first piece of content.
            </p>
          )}
        </section>
      </div>

      <div className="vg-resultActions">
        <button type="button" className="vg-primary" onClick={onEnter}>
          Enter Verse <ArrowRight size={16} />
        </button>
        <div className="vg-rerollControl">
          <button type="button" className="vg-rerollButton" onClick={onReroll}>
            <RefreshCw size={15} />
            Assemble a different version
          </button>
          <p>
            This version will be removed, and the next assembly will use the
            next available address.
          </p>
        </div>
      </div>
    </div>
  );
}
