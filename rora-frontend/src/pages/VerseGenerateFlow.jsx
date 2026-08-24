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
// SCOPE NOTE: generation covers every recipe currently open to new creation:
// Reader, Showcase, and Channel Hub. This is the sole user-facing creation
// flow. The legacy manual Creator remains in the codebase, but is deliberately
// not mounted from here.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router";
import { ArrowRight, Blocks, Check, RefreshCw, X } from "lucide-react";

import axios from "../axios.jsx";
import useBodyScrollLock from "../main/mobile/useBodyScrollLock.js";
import {
  assemblyErrorCopy,
  descriptionCanGenerate,
  generatedRecipeKey,
  rerollSlugCandidate,
} from "./verseGenerateLogic.js";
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
const STAGES = [
  { key: "reading", label: "Understanding what your Verse is for", after: 0 },
  { key: "kind", label: "Selecting the right Verse recipe", after: 900 },
  { key: "shape", label: "Fitting the right blocks together", after: 2600 },
  { key: "framing", label: "Applying the layout and finish", after: 5200 },
  { key: "building", label: "Assembling your Verse", after: 9000 },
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

  const slugCheckRef = useRef(null);
  const rerollBaseSlugRef = useRef("");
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
    && descriptionCanGenerate(description)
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
      if (!replacesVerseId) rerollBaseSlugRef.current = slugOverride || slug;
    } catch (err) {
      const data = err?.response?.data;
      const code = data?.code;
      if (code === "slug_taken") {
        setSlugStatus("taken");
        setError("That address is already taken. Choose another and try again.");
      } else if (code === "generation_unavailable") {
        setError("Verse assembly is not available right now. Try again in a moment.");
      } else if (code === "recipe_unresolved") {
        setError("Could not tell what kind of space that describes. Say what will fill it — writing, work to look at, or people talking.");
      } else if (code === "validation_failed") {
        setError("That description did not produce a usable Verse. Try describing it more concretely — what will fill it, and who it is for.");
      } else if (data?.verseId) {
        // A Verse was created and the generation then failed. Since V2 the
        // server discards it; say which of the two actually happened rather
        // than implying either nothing or a permanent mess.
        setError(data?.discarded
          ? `${assemblyErrorCopy(data.error, "Assembly stopped partway through.")} The incomplete Verse was removed. Try again.`
          : `${assemblyErrorCopy(data.error, "Assembly stopped partway through.")} The Verse was created but is incomplete, and could not be removed automatically — an admin will need to look at it.`);
      } else {
        setError(assemblyErrorCopy(data?.error, "We could not assemble this Verse. Try again in a moment."));
      }
    } finally {
      setGenerating(false);
    }
  }, [description, name, privacy, slug]);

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

  const overlayMount = typeof document !== "undefined"
    ? (document.querySelector(".main-shell-root") || document.body)
    : null;
  const overlayTitle = result
    ? "Your Verse is assembled!"
    : generating
      ? "Assembling your Verse"
      : "Create your new Verse!";

  const overlay = (
    <div className="vc-root vs-root vg-root" role="dialog" aria-modal="true" aria-labelledby="vg-overlay-title">
      <div className="vc-backdrop vs-backdrop" onClick={onClose} />
      <section className="vs-panel vg-panel" data-testid="verse-generate">
        <header className="vs-topbar">
          <h1 id="vg-overlay-title" className="vg-title">{overlayTitle}</h1>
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
  canGenerate, onGenerate,
}) {
  return (
    <div className="vg-form">
      <p className="vg-lede">
        Describe your Verse, such as how it feels, how it should look, and what
        it&apos;s for—then we do the rest!
      </p>

      <div className="vg-row">
        <label className="vg-field">
          <span className="vg-label">Verse title / name</span>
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

      <label className="vg-field vg-descriptionField">
        <span className="vg-label">Tell us about your Verse</span>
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
          <Blocks size={17} /> Assemble my Verse
        </button>
      </div>
    </div>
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
