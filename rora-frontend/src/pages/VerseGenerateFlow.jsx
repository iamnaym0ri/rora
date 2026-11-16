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
import { ArrowRight, Blocks, Check, ChevronLeft, EllipsisVertical, FilePen, ImagePlus, Info, Move, RefreshCw, Trash2, X } from "lucide-react";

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
import { nativeSessionBoundary } from "../platform/sessionBoundary.js";
import AssemblyProgressScreen from "./verseAssembly/AssemblyProgressScreen.jsx";
import VerseDraftsView from "./verseDrafts/VerseDraftsView.jsx";
import { draftHasContent, newDraftId } from "./verseDrafts/verseDraftLogic.js";
import { draftRecord, restoredFile, verseDraftStore } from "./verseDrafts/verseDraftStore.js";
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

// The assembly screen's steps, their wording and their timings live in
// verseAssembly/assemblyProgress.js (release 2.2.19e), which keeps the rule that
// nothing claims to be building before a refused description can still arrive.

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

// Release 2.2.19e: the address check answers what Assemble will answer. The
// server's availability route applies Assemble's own rule (an address held by any
// Verse row, finished or not, is in use). An older server without that route
// falls back to `/verses/resolve/:slug`, where only a 404 means free: that
// lookup hides Verses that are not live, and before 2.2.19e every error, even
// a dropped connection, was read as "Available".
async function checkVerseAddress(candidate) {
  try {
    const res = await axios.get(`/verses/address-availability/${encodeURIComponent(candidate)}`, { timeout: 10_000 });
    if (typeof res?.data?.available === "boolean") return res.data.available ? "available" : "taken";
  } catch (error) {
    const status = Number(error?.response?.status);
    if (status && status !== 404) return "unknown";
  }
  try {
    await axios.get(`/verses/resolve/${encodeURIComponent(candidate)}`, { timeout: 10_000 });
    return "taken";
  } catch (error) {
    return Number(error?.response?.status) === 404 ? "available" : "unknown";
  }
}

// What a draft is compared by: the words and choices, plus each image's file
// identity and position (never its bytes). Opening a draft and leaving it
// untouched therefore changes nothing, not even the day it is listed under.
function draftSignature(fields) {
  const image = (visual) => (visual?.file
    ? [visual.file.name, visual.file.size, visual.file.type, visual.file.lastModified, visual.position?.x, visual.position?.y]
    : null);
  return JSON.stringify([
    fields.name, fields.slugManual ? fields.slug : "", fields.slugManual, fields.privacy, fields.description,
    image(fields.visuals?.hero), image(fields.visuals?.background), image(fields.visuals?.search),
  ]);
}

const PRIVACY_COPY = Object.freeze({
  invite_only: "Invite only: people you invite can find it and enter.",
  unlisted: "Unlisted: anyone with the link can enter, and it isn't listed in Verse Library.",
  public: "Public: listed in Verse Library and open to everyone.",
});

// A stored draft image back in the form's own shape ({ file, url, position }).
function visualFromDraft(image) {
  const file = restoredFile(image);
  if (!file) return null;
  return { file, url: URL.createObjectURL(file), position: image.position || { ...DEFAULT_IMAGE_POSITION } };
}

function prefersReducedMotion() {
  try { return window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true; } catch { return false; }
}

export default function VerseGenerateFlow({ onClose, onOpenOutreachDrafts = null, returnFocus }) {
  const navigate = useNavigate();
  useBodyScrollLock(true);
  // Release 2.2.19e: leaving Create Verse keeps what the person has so far as a
  // draft. Every way out (back arrow, Close, Android Back, the edge swipe, the
  // backdrop) goes through closeCreator, which saves first. `saveDraftRef` is
  // filled in once the draft machinery below exists.
  const saveDraftRef = useRef(() => Promise.resolve(false));
  const closeCreator = useCallback(() => {
    saveDraftRef.current();
    onClose?.();
  }, [onClose]);
  const [view, setView] = useState("form");
  const [menuOpen, setMenuOpen] = useState(false);
  const [draftSelectMode, setDraftSelectMode] = useState(false);
  const [draftSelected, setDraftSelected] = useState(() => new Set());
  const backToForm = useCallback(() => {
    setView("form");
    setDraftSelectMode(false);
    setDraftSelected(new Set());
  }, []);
  // Android's system Back leaves the creator the way its back arrow does.
  // The dialog has no Escape handling, so without this Back did nothing.
  // Layers registered later sit above it: Back closes the menu first, then the
  // Drafts page, and only then the creator.
  useDismissLayer(true, closeCreator);
  useDismissLayer(view === "drafts", backToForm);
  useDismissLayer(menuOpen, () => setMenuOpen(false));
  const { isPhone } = useMobileViewport();
  const rootRef = useRef(null);
  const panelRef = useRef(null);
  const bodyRef = useRef(null);
  const openerRef = useRef(typeof document === "undefined" ? null : document.activeElement);
  // Shared measurement includes iOS offsetTop and Android's native cover.
  // innerHeight alone shrinks as iOS pans, even with the same keyboard open.
  const { keyboardOpen } = useKeyboardInset({ enabled: isPhone, targetRef: rootRef });
  useFormFieldReveal({ enabled: isPhone, scrollerRef: bodyRef, keyboardOpen });
  useModalFocus({
    active: true,
    containerRef: panelRef,
    onEscape: () => {
      if (menuOpen) setMenuOpen(false);
      else if (view === "drafts") backToForm();
      else closeCreator();
    },
    returnFocus: returnFocus || (() => openerRef.current),
  });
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
  useCreatorSwipeBack(panelRef, closeCreator, !generating && view === "form", rootRef);
  // Release 2.2.19f (owner): the Drafts page swipes back to the form. The list
  // slides away and the form takes its place; a swipe may start on a draft row.
  const draftsPaneRef = useRef(null);
  useCreatorSwipeBack(draftsPaneRef, backToForm, view === "drafts", rootRef, ".vs-topbar button, .vs-topbar a");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [recovered, setRecovered] = useState(null);
  const [guidance, setGuidance] = useState(null);
  // The assembly screen: which address is being built, live upload bytes when
  // images go up, when the request finished sending, and whether the screen is
  // building, checking on a dropped connection, or done.
  const [assemblingSlug, setAssemblingSlug] = useState("");
  const [upload, setUpload] = useState(null);
  const [sentAt, setSentAt] = useState(null);
  const [assemblyPhase, setAssemblyPhase] = useState("working");

  const [drafts, setDrafts] = useState(null);
  const [draftsFailed, setDraftsFailed] = useState(false);
  const [draftCount, setDraftCount] = useState(0);
  const [draftSaved, setDraftSaved] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const draftIdRef = useRef(null);
  const draftCreatedRef = useRef(null);
  const draftSignatureRef = useRef(null);
  const draftDoneRef = useRef(false);
  const draftQueueRef = useRef(Promise.resolve(false));
  const fieldsRef = useRef(null);
  fieldsRef.current = {
    name, slug, slugManual, privacy, description,
    visuals: { hero: heroVisual, background: backgroundVisual, search: searchVisual },
  };

  // A new screen (Drafts, the assembly, the summary) starts at its top, not at
  // wherever the long form had been scrolled to.
  const screenKey = view === "drafts" ? "drafts" : result ? "result" : recovered ? "recovered" : generating ? "working" : "form";
  useEffect(() => {
    if (screenKey !== "form") bodyRef.current?.scrollTo?.({ top: 0 });
  }, [screenKey]);

  const slugCheckRef = useRef(null);
  const slugCheckSeqRef = useRef(0);
  const rerollBaseSlugRef = useRef("");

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

  // Same debounce as the old Creator. checkVerseAddress answers what Assemble
  // will answer, and an answer for an address the person has since changed is
  // dropped rather than shown against the new one.
  useEffect(() => {
    if (slugCheckRef.current) clearTimeout(slugCheckRef.current);
    const sequence = ++slugCheckSeqRef.current;
    if (!slug || slug.length < 2) {
      setSlugStatus(null);
      return undefined;
    }
    setSlugStatus("checking");
    slugCheckRef.current = setTimeout(async () => {
      const status = await checkVerseAddress(slug);
      if (sequence === slugCheckSeqRef.current) setSlugStatus(status);
    }, 400);
    return () => {
      if (slugCheckRef.current) clearTimeout(slugCheckRef.current);
    };
  }, [slug]);

  // ---------------------------------------------------------------- drafts ---
  // Saves run one after another, so a later save can never be overtaken by an
  // earlier one, and a removal queued after a save always wins.
  const queueDraftWork = useCallback((work) => {
    draftQueueRef.current = draftQueueRef.current.then(work).catch(() => false);
    return draftQueueRef.current;
  }, []);

  // Keep the form as a draft. Resolves true when the form is safely in Drafts.
  const saveDraft = useCallback(() => queueDraftWork(async () => {
    const account = nativeSessionBoundary.account();
    if (!account || draftDoneRef.current) return false;
    const snapshot = fieldsRef.current;
    const fields = {
      name: snapshot.name, slug: snapshot.slug, slugManual: snapshot.slugManual,
      privacy: snapshot.privacy, description: snapshot.description, images: snapshot.visuals,
    };
    if (!draftHasContent(fields)) {
      // Emptied by hand: there is nothing left to keep.
      const id = draftIdRef.current;
      draftIdRef.current = null;
      draftCreatedRef.current = null;
      draftSignatureRef.current = null;
      if (id) await verseDraftStore.remove(account, [id]);
      return false;
    }
    const signature = draftSignature(snapshot);
    if (draftIdRef.current && signature === draftSignatureRef.current) return true;
    if (!draftIdRef.current) {
      draftIdRef.current = newDraftId();
      draftCreatedRef.current = Date.now();
    }
    const record = await draftRecord({
      id: draftIdRef.current,
      createdAt: draftCreatedRef.current,
      fields: snapshot,
      visuals: snapshot.visuals,
    });
    await verseDraftStore.put(account, record);
    draftSignatureRef.current = signature;
    return true;
  }), [queueDraftWork]);
  saveDraftRef.current = saveDraft;

  // The Verse exists now, so its draft has done its job.
  const finishDraft = useCallback(() => {
    draftDoneRef.current = true;
    return queueDraftWork(async () => {
      const id = draftIdRef.current;
      draftIdRef.current = null;
      draftCreatedRef.current = null;
      draftSignatureRef.current = null;
      const account = nativeSessionBoundary.account();
      if (id && account) await verseDraftStore.remove(account, [id]);
      return true;
    });
  }, [queueDraftWork]);

  // Autosave while the form is being filled in, and on every way out: leaving
  // the creator (closeCreator), the page being torn down, and the app going to
  // the background, where a phone may end it without warning.
  useEffect(() => {
    if (draftMode || generating || result || recovered || view !== "form") return undefined;
    const timer = setTimeout(() => { saveDraft(); }, 800);
    return () => clearTimeout(timer);
  }, [backgroundVisual, description, draftMode, generating, heroVisual, name, privacy, recovered, result, saveDraft, searchVisual, slug, slugManual, view]);

  useEffect(() => {
    const onHidden = () => { if (document.visibilityState === "hidden") saveDraft(); };
    const onPageHide = () => { saveDraft(); };
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", onPageHide);
      saveDraft();
    };
  }, [saveDraft]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    let live = true;
    verseDraftStore.list(nativeSessionBoundary.account())
      .then((rows) => { if (live) setDraftCount(rows.length); })
      .catch(() => {});
    return () => { live = false; };
  }, [menuOpen]);

  const openDrafts = useCallback(async () => {
    setMenuOpen(false);
    setView("drafts");
    setDrafts(null);
    setDraftsFailed(false);
    setDraftSelectMode(false);
    setDraftSelected(new Set());
    await saveDraft();
    try {
      setDrafts(await verseDraftStore.list(nativeSessionBoundary.account()));
    } catch {
      setDraftsFailed(true);
    }
  }, [saveDraft]);

  const clearForm = useCallback(() => {
    draftIdRef.current = null;
    draftCreatedRef.current = null;
    draftSignatureRef.current = null;
    setName("");
    setSlug("");
    setSlugManual(false);
    setPrivacy("invite_only");
    setDescription("");
    setHeroVisual(null);
    setBackgroundVisual(null);
    setSearchVisual(null);
    setError("");
    setGuidance(null);
  }, []);

  // Fill the form with a draft, exactly as it was left.
  const openDraft = useCallback(async (draft) => {
    await saveDraft();
    if (draft?.id && draft.id === draftIdRef.current) { backToForm(); return; }
    const account = nativeSessionBoundary.account();
    const stored = await verseDraftStore.get(account, draft?.id).catch(() => null);
    const source = stored || draft;
    if (!source) { backToForm(); return; }
    const visuals = {
      hero: visualFromDraft(source.images?.hero),
      background: visualFromDraft(source.images?.background),
      search: visualFromDraft(source.images?.search),
    };
    const slugValue = source.slugManual ? slugify(source.slug) : slugify(source.name);
    draftIdRef.current = source.id;
    draftCreatedRef.current = source.createdAt || Date.now();
    draftSignatureRef.current = draftSignature({
      name: source.name || "", slug: slugValue, slugManual: Boolean(source.slugManual),
      privacy: source.privacy || "invite_only", description: source.description || "", visuals,
    });
    setName(source.name || "");
    setSlugManual(Boolean(source.slugManual));
    setSlug(slugValue);
    setPrivacy(source.privacy || "invite_only");
    setDescription(source.description || "");
    setHeroVisual(visuals.hero);
    setBackgroundVisual(visuals.background);
    setSearchVisual(visuals.search);
    setError("");
    setGuidance(null);
    backToForm();
    bodyRef.current?.scrollTo?.({ top: 0 });
  }, [backToForm, saveDraft]);

  const deleteSelectedDrafts = useCallback(async () => {
    const ids = [...draftSelected];
    if (!ids.length) return;
    const account = nativeSessionBoundary.account();
    const removingOpen = ids.includes(draftIdRef.current);
    const done = await queueDraftWork(async () => { await verseDraftStore.remove(account, ids); return true; });
    if (!done) { setDraftsFailed(true); return; }
    // A deleted draft that is open in the form leaves with it; otherwise the
    // next autosave would quietly bring it back.
    if (removingOpen) clearForm();
    setDrafts((current) => (current || []).filter((entry) => !ids.includes(entry.id)));
    setDraftSelected(new Set());
    setDraftSelectMode(false);
  }, [clearForm, draftSelected, queueDraftWork]);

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
    setAssemblyPhase("working");
    setAssemblingSlug(slugOverride || slug);
    setUpload(null);
    setSentAt(null);
    // Keep the form safe before anything is sent: a dropped connection or a
    // phone closing the app mid-assembly must not cost the person their work.
    setDraftSaved(false);
    if (!replacesVerseId) {
      draftDoneRef.current = false;
      saveDraft().then((saved) => setDraftSaved(Boolean(saved)));
    }
    let uploadFallback = null;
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
      // Images are the one part of assembly that can be measured, so the
      // screen shows them going up byte by byte. A transport that reports no
      // upload progress at all is taken as sent after a few seconds, so the
      // assembly steps never wait on a signal that will not come.
      const multipart = typeof FormData !== "undefined" && payload instanceof FormData;
      let reported = false;
      let sent = false;
      const markSent = () => { if (!sent) { sent = true; setSentAt(Date.now()); } };
      if (multipart) {
        const total = [heroVisual?.file, backgroundVisual?.file, searchVisual?.file]
          .reduce((sum, file) => sum + (Number(file?.size) || 0), 0);
        setUpload({ loaded: 0, total: Math.max(1, total) });
        uploadFallback = setTimeout(() => {
          if (reported) return;
          setUpload((current) => (current ? { loaded: current.total, total: current.total } : current));
          markSent();
        }, 3_000);
      }
      const response = await axios.post("/verses/generate", payload, {
        timeout: GENERATE_TIMEOUT_MS,
        ...(multipart ? {
          onUploadProgress: (event) => {
            reported = true;
            const total = Number(event?.total) || 0;
            const loaded = Number(event?.loaded) || 0;
            if (total) setUpload({ loaded: Math.min(loaded, total), total });
            if (total && loaded >= total) markSent();
          },
        } : {}),
      });
      clearTimeout(uploadFallback);
      finishDraft();
      // A short beat on the finished screen, so the last step and the overall
      // bar are seen to complete before the summary replaces them.
      setAssemblyPhase("done");
      await new Promise((resolve) => { setTimeout(resolve, prefersReducedMotion() ? 150 : 700); });
      setResult(response.data);
      if (!replacesVerseId) rerollBaseSlugRef.current = slugOverride || slug;
    } catch (err) {
      clearTimeout(uploadFallback);
      // Back on the form: whatever is there is a draft again.
      draftDoneRef.current = false;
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
        setAssemblyPhase("checking");
        const { verseId, answered } = await findCreatedVerse(attemptedSlug);
        if (verseId) {
          notifyVerseHubChanged();
          finishDraft();
          setRecovered({ slug: attemptedSlug, verseId });
        } else if (answered) {
          // The lookup only sees finished Verses, so all it can say is that
          // no usable Verse came of this attempt.
          setError("The connection dropped before your Verse was finished, so it wasn't created. Your details are still here. Try again.");
        } else {
          setError("We couldn't confirm whether your Verse was created. Check your Verses before trying again. Your details are still here.");
        }
      } else {
        setError(assemblyErrorCopy(data?.error, "We could not assemble this Verse. Try again in a moment."));
      }
    } finally {
      setGenerating(false);
    }
  }, [backgroundVisual, description, findCreatedVerse, finishDraft, heroVisual, name, privacy, saveDraft, searchVisual, slug]);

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
  // using the form's own address check. The suffix always gets space inside the
  // 40-character limit. An address that cannot be checked is skipped.
  const nextFreeSlug = useCallback(async (base) => {
    for (let n = 2; n < REROLL_SLUG_ATTEMPTS + 2; n += 1) {
      const candidate = rerollSlugCandidate(base, n);
      if (await checkVerseAddress(candidate) === "available") return candidate;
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
  const formHeader = !draftResult && !(draftMode && !generating) && !result && !recovered && !generating;
  const overlayTitle = view === "drafts"
    ? "Drafts"
    : draftResult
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
      <div className="vc-backdrop vs-backdrop" onClick={closeCreator} />
      <section ref={panelRef} className="vs-panel vg-panel" data-testid="verse-generate" data-view={view}>
        {/* Full-screen on a phone, so the way out is a back arrow on the left;
            the windowed creator keeps its close button on the right. The
            Drafts page has a back arrow on every viewport: it returns to the
            form, and Close still leaves the creator. */}
        <header className="vs-topbar">
          {view === "drafts" ? (
            <button type="button" className="vs-close vg-back vg-draftsBack" onClick={backToForm} aria-label="Back to Create Verse">
              <ChevronLeft size={28} aria-hidden="true" />
            </button>
          ) : isPhone ? (
            <button type="button" className="vs-close vg-back" onClick={closeCreator} aria-label="Back">
              <ChevronLeft size={28} aria-hidden="true" />
            </button>
          ) : null}
          <h1 id="vg-overlay-title" className="vg-title">{overlayTitle}</h1>
          {/* Release 2.2.19e (owner): the info button became this menu, holding
              Drafts and About AI setup. It sits where the info button sat, at
              the far right of the title while the form shows (owner, 7 Nov). */}
          {view === "form" && formHeader ? (
            <CreateVerseMenu
              open={menuOpen}
              onToggle={() => setMenuOpen((current) => !current)}
              onDismiss={() => setMenuOpen(false)}
              draftCount={draftCount}
              onDrafts={openDrafts}
              onAbout={() => { setMenuOpen(false); setAboutOpen(true); }}
            />
          ) : null}
          {view === "drafts" && drafts?.length ? (
            <button
              type="button"
              className={`vg-draftsDeleteToggle${draftSelectMode ? " is-active" : ""}`}
              aria-label={draftSelectMode ? "Cancel selection" : "Select drafts to delete"}
              title={draftSelectMode ? "Cancel selection" : "Select drafts to delete"}
              aria-pressed={draftSelectMode}
              onClick={() => { setDraftSelectMode((current) => !current); setDraftSelected(new Set()); }}
            >
              <Trash2 size={16} aria-hidden="true" />
            </button>
          ) : null}
          {isPhone ? null : (
            <button type="button" className="vs-close" onClick={closeCreator} aria-label="Close">
              <X size={18} />
            </button>
          )}
        </header>
        {aboutOpen && rootRef.current?.parentElement
          ? createPortal(<AISetupModal onClose={() => setAboutOpen(false)} />, rootRef.current.parentElement)
          : null}

        <main ref={bodyRef} className="vg-body" data-field-reveal={isPhone ? "contained" : undefined} onMouseDownCapture={focusMainEditableOnPress} onClickCapture={focusMainEditableOnPress}>
          {view === "drafts" ? (
            <div ref={draftsPaneRef} className="vg-draftsPane">
            <VerseDraftsView
              drafts={drafts}
              failed={draftsFailed}
              selectMode={draftSelectMode}
              selectedIds={draftSelected}
              onToggle={(id) => setDraftSelected((current) => {
                const next = new Set(current);
                if (next.has(id)) next.delete(id); else next.add(id);
                return next;
              })}
              onSelectAll={() => setDraftSelected(new Set((drafts || []).map((entry) => entry.id)))}
              onDeselectAll={() => setDraftSelected(new Set())}
              onDeleteSelected={deleteSelectedDrafts}
              onOpen={openDraft}
              onStartNew={backToForm}
              openId={draftIdRef.current}
            />
            </div>
          ) : null}

          {view === "drafts" ? null : <>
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
              onDone={closeCreator}
              onOpenDrafts={onOpenOutreachDrafts ? () => { closeCreator(); onOpenOutreachDrafts(); } : null}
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
                privacy={privacy}
                onEnter={enterVerse}
                onReroll={reroll}
              />
            )
            : recovered
              ? <RecoveredScreen slug={recovered.slug} name={name.trim()} privacy={privacy} onEnter={enterRecovered} />
              : generating
                ? (
                  <AssemblyProgressScreen
                    name={name.trim()}
                    slug={assemblingSlug}
                    upload={upload}
                    sentAt={sentAt}
                    phase={assemblyPhase}
                    draftSaved={draftSaved}
                  />
                )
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
          </>}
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
              {slugStatus === "unknown" ? <span className="is-unknown">Couldn&apos;t check right now. Assemble will check it again.</span> : null}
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

// Release 2.2.19e (owner: "replace the info button with an elipsis button that
// will contain the drafts option and the info button instead"). A small black
// menu under the button, like a post's more menu: a tap outside, Escape or
// Android's Back closes it (the creator routes Escape and Back here first).
function CreateVerseMenu({ open, onToggle, onDismiss, draftCount, onDrafts, onAbout }) {
  const rootRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => { if (!rootRef.current?.contains(event.target)) onDismiss(); };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [onDismiss, open]);
  useEffect(() => {
    if (open) rootRef.current?.querySelector(".vg-menuItem")?.focus({ preventScroll: true });
  }, [open]);
  return (
    <div className={`vg-menu${open ? " is-open" : ""}`} ref={rootRef}>
      <button
        type="button"
        className="vg-menuButton"
        aria-label="More options"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={onToggle}
      >
        <EllipsisVertical size={20} aria-hidden="true" />
      </button>
      {open ? (
        <div className="vg-menuList" role="menu" aria-label="Create Verse options">
          <button type="button" role="menuitem" className="vg-menuItem" onClick={onDrafts}>
            <FilePen size={16} aria-hidden="true" />
            <span>Drafts</span>
            {draftCount ? <span className="vg-menuCount" aria-label={`${draftCount} saved`}>{draftCount}</span> : null}
          </button>
          <button type="button" role="menuitem" className="vg-menuItem" onClick={onAbout} aria-haspopup="dialog">
            <Info size={16} aria-hidden="true" />
            <span>About AI setup</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

// Portalled as a sibling of the creator, so the existing modal focus contract
// makes that whole layer inert, including its Escape listener, on every viewport.
function AISetupModal({ onClose }) {
  return (
    <MainSurfaceModal open title="About AI setup" onClose={onClose} overlayClassName="vg-ai-setup-overlay">
      {/* Owner, 7 Nov: say why and how, plainly. The facts stay the Privacy
          Policy's (shared/legal/catalog.json, "AI-assisted Verse setup").
          Release 2.2.19g: Anthropic replaces OpenAI (Privacy Policy r15).
          Anthropic's Commercial Terms (B): it may not train models on customer
          content; its privacy center: API inputs and outputs are deleted within
          30 days, except to enforce its Usage Policy or as the law requires. */}
      <div className="vg-ai-setup-copy">
        <p>Rora is still small, so instead of running its own AI it uses Claude, an AI made by Anthropic, to plan your Verse. Claude reads the description you write and helps choose the kind of Verse and the building blocks that fit it.</p>
        <p className="vg-ai-setup-heading">How Assemble works</p>
        <ol>
          <li>It reads what your Verse is for.</li>
          <li>It picks the kind of Verse that suits it, like a reading archive, a gallery wall or a community with channels.</li>
          <li>It chooses the blocks and fits them together, then Rora applies the layout and builds your Verse. You can keep shaping it afterwards.</li>
        </ol>
        <p className="vg-ai-setup-heading">What Anthropic receives</p>
        <p>Your description and the setup drafts made from it. Your Verse&apos;s name, your account details, your private messages and any images you add are not sent. Anthropic doesn&apos;t use this to train its models, and it deletes it within 30 days unless it has to keep it longer to enforce its usage rules or because the law requires it. So write only what you&apos;re happy to have used for this setup.</p>
      </div>
      <InfoLink to="/privacy">Privacy Policy</InfoLink>
    </MainSurfaceModal>
  );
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
function RecoveredScreen({ slug, name, privacy, onEnter }) {
  return (
    <div className="vg-result">
      <div className="vg-resultHero">
        <span className="vg-resultStatus">
          <span aria-hidden="true"><Check size={13} /></span>
          Assembly complete
        </span>
        <h2>{name || slug}</h2>
        <p className="vg-resultAddress">/verse/{slug}</p>
        <p className="vg-resultShape">
          Your Verse was built. The connection dropped before Rora could show
          you what it chose, so there is no summary this time.
        </p>
        {PRIVACY_COPY[privacy] ? <p className="vg-resultPrivacy">{PRIVACY_COPY[privacy]}</p> : null}
      </div>
      <section className="vg-resultNext" aria-labelledby="vg-result-next-title">
        <h3 id="vg-result-next-title">What happens next</h3>
        <p>
          Nothing is wrong with the Verse itself. Open it to see what was made,
          and finish setting it up from your Command Panel.
        </p>
      </section>
      <div className="vg-resultActions is-single">
        <button type="button" className="vg-primary" onClick={onEnter}>
          Open your Verse <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
}

// Release 2.2.19e (owner: the completion page "could be refined ... especially
// the data display and explanation to the user"). It answers, in order: is it
// ready and where does it live, what did Rora choose and why, what does it start
// with, and what happens when you enter.
function ResultScreen({ result, privacy, onEnter, onReroll }) {
  const recipe = result?.choices?.recipe;
  const layout = result?.choices?.layout;
  const preset = result?.choices?.preset;
  const scaffold = result?.summary?.scaffold || [];
  const adjustments = Array.isArray(result?.adjustments) ? result.adjustments : [];
  const recipeLabel = recipe?.label || result?.recipeLabel || "";
  const choices = [
    recipeLabel ? { key: "kind", term: "Kind of Verse", value: recipeLabel, why: recipe?.reason } : null,
    layout ? { key: "layout", term: "Layout", value: layout.label, why: layout.summary } : null,
    preset ? { key: "finish", term: "Look and feel", value: preset.label, why: preset.description } : null,
  ].filter(Boolean);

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
        {PRIVACY_COPY[privacy] ? <p className="vg-resultPrivacy">{PRIVACY_COPY[privacy]}</p> : null}
      </div>

      {choices.length ? (
        <section className="vg-resultChoices" aria-labelledby="vg-result-choices-title">
          <h3 id="vg-result-choices-title">What we chose and why</h3>
          <p className="vg-resultLead">Rora picked these from your description. You can change any of them later.</p>
          <dl>
            {choices.map((choice) => (
              <div key={choice.key}>
                <dt>{choice.term}</dt>
                <dd>
                  <strong>{choice.value}</strong>
                  {choice.why ? <span>{choice.why}</span> : null}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      <div className={`vg-resultDetails${adjustments.length ? "" : " is-single"}`}>
        <section className="vg-resultWorks" aria-labelledby="vg-result-blocks-title">
          <h3 id="vg-result-blocks-title">Your starting blocks</h3>
          {scaffold.length > 0 ? (
            <>
              <p className="vg-resultLead">
                {scaffold.length === 1 ? "Your Verse starts with this section." : `Your Verse starts with these ${scaffold.length} sections.`}
                {" "}They are empty until you add to them.
              </p>
              <ul>
                {scaffold.map((entry) => (
                  <li key={entry.label}>
                    <span className="vg-workMark" aria-hidden="true" />
                    <span className="vg-workTitle">{entry.label}</span>
                  </li>
                ))}
              </ul>
              <p className="vg-resultEmptyNote">
                Nothing is published until you add something and choose to publish it.
              </p>
            </>
          ) : (
            <p className="vg-resultEmptyNote">
              Your Verse is assembled and ready for its first piece of content.
            </p>
          )}
        </section>

        {adjustments.length ? (
          <section className="vg-resultAdjustments" aria-labelledby="vg-result-readability-title">
            <h3 id="vg-result-readability-title">Made easier to read</h3>
            <p className="vg-resultLead">Rora adjusted a few things so your words stay clear on the colours it chose:</p>
            <ul>
              {adjustments.map((entry, index) => (
                <li key={`${index}-${entry}`}>{entry}</li>
              ))}
            </ul>
            <p>You can tune these later in Design Studio.</p>
          </section>
        ) : null}
      </div>

      <section className="vg-resultNext" aria-labelledby="vg-result-next-title">
        <h3 id="vg-result-next-title">What happens next</h3>
        <p>
          When you enter, your Command Panel opens on Set up your Verse, where
          you finish setting it up. Nothing here is final: you can rename it,
          change who can see it and reshape it whenever you like.
        </p>
      </section>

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
            Not quite right? Rora removes this version and builds a new one from
            the same description, using the next free address.
          </p>
        </div>
      </div>
    </div>
  );
}
