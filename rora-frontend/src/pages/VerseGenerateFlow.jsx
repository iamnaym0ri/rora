// Translation Layer V1 — the describe-first Creator.
//
// Four inputs: name, address, who can see it, and a description. Everything the
// old Creator asked the user to decide — layout, preset, palette, fonts, feed
// family, navbar, regions, drawer, style profile — is now either a catalog
// default or chosen by the platform from the description. There is no layout
// picker and no preset picker here on purpose: if a fifth form control appears,
// this screen has stopped being describe-first.
//
// Privacy stays a control, and always will. It is a genuine consequential
// decision about who can see a person's writing, and it is never inferred from
// prose. It is also the one field with no representation in the generation plan
// at all, so a description that says "make this public" cannot make it public.
//
// SCOPE NOTE — read before assuming this replaced the old Creator:
// generation currently exists for `editorial_journal.reader` only. The five
// other creatable recipes (Channel Hub, Showcase, Collection Atlas, Discovery
// Loop, hybrid club) have no translation adapter, so the multi-step Verse
// Studio is still reachable through "Build one by hand" below. Deleting it
// would have removed the only way to create those Verses.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router";
import { ArrowRight, Check, RefreshCw, Sparkles, X } from "lucide-react";

import axios from "../axios.jsx";
import useBodyScrollLock from "../main/mobile/useBodyScrollLock.js";
import VerseCreatorFlow from "./VerseCreatorFlow.jsx";
import "../index.css";
import "../verse-generate.css";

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

// V2: the Verse lifecycle authority exists, so a reroll now DISCARDS the Verse
// it replaces and there is no cap. One thing it still cannot reuse is the
// address: `verses.slug` carries a global unique index and a discarded Verse
// keeps its row, so its address stays reserved. Freeing it would mean writing
// `verses.slug` outside the canonical writer, which this layer does not do. So a
// reroll takes the next free address and says so.
const REROLL_SLUG_ATTEMPTS = 25;

// V2: the KIND of Verse is chosen by the description, so the placeholder shows
// one of each — an archive, a gallery, a community — rather than three flavours
// of the same thing.
const PLACEHOLDER = `A quiet archive for essays about coastal erosion — field notes, survey data, and letters from the people who live there.

Try: "A gallery for four years of still-life photographs made in one kitchen." · "A community for people restoring old bicycles, with channels for parts and progress." · "An independent journal of restaurant writing from one city."`;

// The wait is six to eight seconds of real work. Naming the work is more
// honest than a spinner, and it sets the expectation that something is being
// decided rather than merely loaded.
const STAGES = [
  { key: "reading", label: "Reading your description", after: 0 },
  { key: "kind", label: "Working out what kind of space this is", after: 900 },
  { key: "shape", label: "Choosing a shape and finish", after: 2600 },
  { key: "framing", label: "Writing the framing", after: 5200 },
  { key: "building", label: "Building the Verse", after: 9000 },
];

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

export default function VerseGenerateFlow({ onClose }) {
  const navigate = useNavigate();
  useBodyScrollLock(true);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManual, setSlugManual] = useState(false);
  const [slugStatus, setSlugStatus] = useState(null);
  const [privacy, setPrivacy] = useState("invite_only");
  const [description, setDescription] = useState("");

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [handBuild, setHandBuild] = useState(false);

  const slugCheckRef = useRef(null);
  const stage = useStage(generating);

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
    && description.trim().length >= 12
    && !generating
  ), [description, generating, name, slug, slugStatus]);

  const generate = useCallback(async ({ slugOverride = null, replacesVerseId = null } = {}) => {
    setGenerating(true);
    setError("");
    try {
      const response = await axios.post("/verses/generate", {
        name: name.trim(),
        slug: slugOverride || slug,
        privacy,
        description: description.trim(),
        // Names the Verse the previous attempt produced. The server discards it
        // before generating, owner-gated; naming another person's Verse does
        // nothing at all.
        ...(replacesVerseId ? { replacesVerseId } : {}),
      });
      setResult(response.data);
    } catch (err) {
      const data = err?.response?.data;
      const code = data?.code;
      if (code === "slug_taken") {
        setSlugStatus("taken");
        setError("That address is already taken. Choose another and try again.");
      } else if (code === "generation_unavailable") {
        setError("Generation is not switched on for this server yet. You can still build a Verse by hand.");
      } else if (code === "recipe_unresolved") {
        setError("Could not tell what kind of space that describes. Say what will fill it — writing, work to look at, or people talking.");
      } else if (code === "validation_failed") {
        setError("That description did not produce a usable Verse. Try describing it more concretely — what will fill it, and who it is for.");
      } else if (data?.verseId) {
        // A Verse was created and the generation then failed. Since V2 the
        // server discards it; say which of the two actually happened rather
        // than implying either nothing or a permanent mess.
        setError(data?.discarded
          ? `${data.error || "Generation failed partway through."} The incomplete Verse was removed. Try again.`
          : `${data.error || "Generation failed partway through."} The Verse was created but is incomplete, and could not be removed automatically — an admin will need to look at it.`);
      } else {
        setError(data?.error || "Generation failed. Try again in a moment.");
      }
    } finally {
      setGenerating(false);
    }
  }, [description, name, privacy, slug]);

  // The reroll address. `-2`, `-3`, … off the base the person chose, using the
  // same "404 from /verses/resolve/:slug means free" contract the form uses.
  const nextFreeSlug = useCallback(async (base) => {
    const root = String(base || "").replace(/-\d+$/, "") || "verse";
    for (let n = 2; n < REROLL_SLUG_ATTEMPTS + 2; n += 1) {
      const candidate = `${root}-${n}`.slice(0, 40);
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
    const candidate = await nextFreeSlug(slug);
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
      state: { freshCreation: true, openCommandPanelSetup: true, recipeKey: "reader" },
    });
  }, [navigate, onClose, result]);

  const overlayMount = typeof document !== "undefined"
    ? (document.querySelector(".main-shell-root") || document.body)
    : null;

  if (handBuild) {
    return <VerseCreatorFlow onClose={onClose} />;
  }

  const overlay = (
    <div className="vc-root vs-root vg-root" role="dialog" aria-modal="true" aria-label="Describe a Verse">
      <div className="vc-backdrop vs-backdrop" onClick={onClose} />
      <section className="vs-panel vg-panel" data-testid="verse-generate">
        <header className="vs-topbar">
          <div>
            <span>New Verse</span>
            <strong>{result ? "Your Verse is ready" : "Describe it"}</strong>
          </div>
          <button type="button" className="vs-close" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>

        <main className="vg-body">
          {error ? <div className="vs-error vg-error" role="alert">{error}</div> : null}

          {result
            ? (
              <ResultScreen
                result={result}
                onEnter={enterVerse}
                onReroll={reroll}
              />
            )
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
                  canGenerate={canGenerate}
                  onGenerate={() => generate()}
                  onHandBuild={() => setHandBuild(true)}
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
  canGenerate, onGenerate, onHandBuild,
}) {
  return (
    <div className="vg-form">
      <p className="vg-lede">
        Say what this Verse is for. The rest — how it reads, how it looks, and what
        it opens with — is chosen for you.
      </p>

      <div className="vg-row">
        <label className="vg-field">
          <span className="vg-label">Name</span>
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="The Salt Line"
            maxLength={40}
            autoFocus
          />
        </label>

        <label className="vg-field">
          <span className="vg-label">Address</span>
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

      <fieldset className="vg-field vg-privacy">
        <legend className="vg-label">Who can see it</legend>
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

      <label className="vg-field">
        <span className="vg-label">What is it for</span>
        <textarea
          value={description}
          onChange={(event) => setDescription(event.target.value.slice(0, DESCRIPTION_MAX))}
          placeholder={PLACEHOLDER}
          rows={7}
        />
        <span className="vg-hint vg-count">
          {description.length} / {DESCRIPTION_MAX}
        </span>
      </label>

      <div className="vg-actions">
        <button type="button" className="vg-primary" onClick={onGenerate} disabled={!canGenerate}>
          <Sparkles size={16} /> Generate this Verse
        </button>
        <button type="button" className="vg-quiet" onClick={onHandBuild}>
          Build one by hand instead
        </button>
      </div>
    </div>
  );
}

function GeneratingScreen({ stage }) {
  return (
    <div className="vg-working" role="status" aria-live="polite">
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
      <p className="vg-workingNote">This takes a few seconds. Leaving this screen cancels nothing.</p>
    </div>
  );
}

function ResultScreen({ result, onEnter, onReroll }) {
  const layout = result?.choices?.layout;
  const preset = result?.choices?.preset;
  const scaffold = result?.summary?.scaffold || [];
  const recipeLabel = result?.recipeLabel || "";

  return (
    <div className="vg-result">
      <div className="vg-resultHead">
        <h2>{result?.summary?.name || result?.slug}</h2>
        <p className="vg-resultShape">
          {layout && preset
            ? (
              <>
                A <strong>{layout.label}</strong>
                {recipeLabel ? <> {recipeLabel.toLowerCase()}</> : null}
                , finished in <strong>{preset.label}</strong>.
              </>
            )
            : "Your Verse is ready."}
        </p>
        {layout?.summary ? <p className="vg-resultSummary">{layout.summary}</p> : null}
      </div>

      <div className="vg-resultWorks">
        {scaffold.length > 0 ? (
          <>
            <h3>Ready and empty</h3>
            <ul>
              {scaffold.map((entry) => (
                <li key={entry.label}>
                  <span className="vg-workTitle">{entry.label}</span>
                </li>
              ))}
            </ul>
            <p className="vg-resultEmptyNote">
              Nothing is published yet. What is behind these is yours alone until
              you fill it and publish.
            </p>
          </>
        ) : (
          <p className="vg-resultEmptyNote">
            It is set up and empty, waiting for the first thing you put in it.
          </p>
        )}
      </div>

      <div className="vg-actions">
        <button type="button" className="vg-primary" onClick={onEnter}>
          Enter Verse <ArrowRight size={16} />
        </button>
        <button type="button" className="vg-quiet" onClick={onReroll}>
          <RefreshCw size={14} />
          {" Try a different one"}
        </button>
      </div>

      {/* Still stated rather than hidden — but the cost is now only the
          address, not a permanent Verse nobody can remove. */}
      <p className="vg-rerollNote">
        Trying again replaces this one. The Verse above is removed, and the new
        one takes the next free address.
      </p>
    </div>
  );
}
