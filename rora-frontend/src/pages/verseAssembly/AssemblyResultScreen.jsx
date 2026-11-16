// The summary after a Verse is assembled, and the screen for a Verse whose confirmation was lost.
//
// Release 2.2.19g (owner, 16 Nov): "it should let the user know why each decision was made for their verse on each
// section, each design choice and what their end result is ... show a widget of their verse with the hero image and
// title and the whole background set to the background image ... match the blur styling ... smooth border radius".
// The page reads top to bottom as: this is your Verse (the preview), what Rora made, why it chose what it chose,
// what each section is for, what was adjusted so it reads well, and what happens when you enter. Every sentence the
// server writes (result.explanations) is used when present; otherwise the page explains from the same choices the
// server has always returned, so an older server still gets a complete page.
import { ArrowRight, Check, RefreshCw } from "lucide-react";

import { resultDecisions, resultSections, text } from "./assemblyExplanations.js";

const PRIVACY_COPY = Object.freeze({
  invite_only: "Invite only: people you invite can find it and enter.",
  unlisted: "Unlisted: anyone with the link can enter, and it isn't listed in Verse Library.",
  public: "Public: listed in Verse Library and open to everyone.",
});

function VersePreviewCard({ name, slug, tagline, heroUrl, heroPosition, backgroundUrl, backgroundPosition }) {
  return (
    <div
      className={`vg-donePreview${backgroundUrl ? " has-background" : ""}`}
      style={backgroundUrl ? { backgroundImage: `url(${backgroundUrl})`, backgroundPosition: backgroundPosition || "50% 50%" } : undefined}
      role="img"
      aria-label={`A preview of ${name}`}
    >
      <span className="vg-donePreviewShade" aria-hidden="true" />
      <div
        className={`vg-donePreviewHero${heroUrl ? " has-image" : ""}`}
        style={heroUrl ? { backgroundImage: `url(${heroUrl})`, backgroundPosition: heroPosition || "50% 50%" } : undefined}
        aria-hidden="true"
      >
        <span className="vg-donePreviewHeroShade" />
        <span className="vg-donePreviewTitle">{name}</span>
        {tagline ? <span className="vg-donePreviewTagline">{tagline}</span> : null}
        <span className="vg-donePreviewEnter">Enter Verse</span>
      </div>
      {slug ? <span className="vg-donePreviewAddress" aria-hidden="true">/verse/{slug}</span> : null}
    </div>
  );
}

const positionValue = (position) => (position ? `${Number(position.x) || 0}% ${Number(position.y) || 0}%` : "50% 50%");

/**
 * @param {object} props
 * @param {object} props.result   the create response
 * @param {string} props.privacy  the form's choice
 * @param {object} props.visuals  the form's own images ({ hero, background } with url and position), shown as chosen
 */
export function AssemblyResultScreen({ result, privacy, visuals = {}, onEnter, onReroll }) {
  const name = text(result?.summary?.name) || text(result?.slug) || "Your Verse";
  const slug = text(result?.slug);
  const explanations = result?.explanations || {};
  // The tagline already sits on the preview, so it is not repeated as the summary.
  const summary = text(explanations.summary);
  const decisions = resultDecisions(result);
  const sections = resultSections(result);
  const adjustments = Array.isArray(result?.adjustments) ? result.adjustments.filter((entry) => text(entry)) : [];
  const endResult = text(explanations.endResult);

  return (
    <div className="vg-result vg-done">
      <VersePreviewCard
        name={name}
        slug={slug}
        tagline={text(result?.summary?.tagline)}
        heroUrl={visuals?.hero?.url || ""}
        heroPosition={positionValue(visuals?.hero?.position)}
        backgroundUrl={visuals?.background?.url || ""}
        backgroundPosition={positionValue(visuals?.background?.position)}
      />

      <section className="vg-donePanel vg-doneIntro" aria-labelledby="vg-done-title">
        <span className="vg-resultStatus">
          <span aria-hidden="true"><Check size={13} /></span>
          Assembly complete
        </span>
        <h2 id="vg-done-title">{name}</h2>
        {summary ? <p className="vg-doneSummary">{summary}</p> : null}
        {PRIVACY_COPY[privacy] ? <p className="vg-donePrivacy">{PRIVACY_COPY[privacy]}</p> : null}
      </section>

      {decisions.length ? (
        <section className="vg-donePanel vg-resultChoices" aria-labelledby="vg-result-choices-title">
          <h3 id="vg-result-choices-title">What we chose and why</h3>
          <p className="vg-resultLead">Rora picked each of these from your description. You can change any of them later.</p>
          <dl>
            {decisions.map((decision) => (
              <div key={decision.key}>
                <dt>{decision.title}</dt>
                <dd>
                  <strong>{decision.choice}</strong>
                  {decision.why ? <span>{decision.why}</span> : null}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      <section className="vg-donePanel vg-resultWorks" aria-labelledby="vg-result-blocks-title">
        <h3 id="vg-result-blocks-title">Your starting blocks</h3>
        {sections.length ? (
          <>
            <p className="vg-resultLead">
              {sections.length === 1 ? "Your Verse starts with this section." : `Your Verse starts with these ${sections.length} sections.`}
              {" "}They're empty until you add to them.
            </p>
            <ul>
              {sections.map((section) => (
                <li key={section.label}>
                  <span className="vg-workMark" aria-hidden="true" />
                  <span className="vg-workText">
                    <span className="vg-workTitle">{section.label}</span>
                    {section.purpose ? <span className="vg-workPurpose">{section.purpose}</span> : null}
                    {section.why ? <span className="vg-workWhy">{section.why}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
            <p className="vg-resultEmptyNote">Nothing is published until you add something and choose to publish it.</p>
          </>
        ) : (
          <p className="vg-resultEmptyNote">Your Verse is assembled and ready for its first piece of content.</p>
        )}
      </section>

      {adjustments.length ? (
        <section className="vg-donePanel vg-resultAdjustments" aria-labelledby="vg-result-readability-title">
          <h3 id="vg-result-readability-title">Made easier to read</h3>
          <p className="vg-resultLead">Rora adjusted a few things so your words stay clear on the colours it chose:</p>
          <ul>
            {adjustments.map((entry, index) => <li key={`${index}-${entry}`}>{entry}</li>)}
          </ul>
          <p>You can tune these later in Design Studio.</p>
        </section>
      ) : null}

      <section className="vg-donePanel vg-resultNext" aria-labelledby="vg-result-next-title">
        <h3 id="vg-result-next-title">What happens next</h3>
        <p>
          {endResult || "When you enter, your Command Panel opens on Set up your Verse, where you finish setting it up."}
          {" "}Nothing here is final: you can rename it, change who can see it and reshape it whenever you like.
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
            Not quite right? Rora removes this version and builds a new one from the same description, using the next
            free address.
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * Shown when assembly finished but its confirmation never reached the browser. The Verse is real and the person
 * owns it; what was lost is the description of what was chosen, so this says exactly that. Re-roll is deliberately
 * absent: re-rolling discards a Verse, and offering that against one we cannot describe invites destroying
 * something the person has not even seen yet.
 */
export function RecoveredScreen({ slug, name, privacy, visuals = {}, onEnter }) {
  return (
    <div className="vg-result vg-done">
      <VersePreviewCard
        name={name || slug}
        slug={slug}
        tagline=""
        heroUrl={visuals?.hero?.url || ""}
        heroPosition={positionValue(visuals?.hero?.position)}
        backgroundUrl={visuals?.background?.url || ""}
        backgroundPosition={positionValue(visuals?.background?.position)}
      />
      <section className="vg-donePanel vg-doneIntro">
        <span className="vg-resultStatus">
          <span aria-hidden="true"><Check size={13} /></span>
          Assembly complete
        </span>
        <h2>{name || slug}</h2>
        <p className="vg-doneSummary">
          Your Verse was built. The connection dropped before Rora could show you what it chose, so there is no
          summary this time.
        </p>
        {PRIVACY_COPY[privacy] ? <p className="vg-donePrivacy">{PRIVACY_COPY[privacy]}</p> : null}
      </section>
      <section className="vg-donePanel vg-resultNext" aria-labelledby="vg-result-next-title">
        <h3 id="vg-result-next-title">What happens next</h3>
        <p>Nothing is wrong with the Verse itself. Open it to see what was made, and finish setting it up from your Command Panel.</p>
      </section>
      <div className="vg-resultActions is-single">
        <button type="button" className="vg-primary" onClick={onEnter}>
          Open your Verse <ArrowRight size={16} />
        </button>
      </div>
    </div>
  );
}
