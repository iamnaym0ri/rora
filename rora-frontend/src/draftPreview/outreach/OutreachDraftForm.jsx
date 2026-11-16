// Outreach draft mode of the Verse generate flow (Track A / A2a, operator only).
//
// Three inputs and nothing else: the community's PUBLIC name, the recipe, and a
// STRUCTURAL description — how the community works, never its content. No
// address (the server generates a neutral one), no privacy choice (every
// draft is invite-only), and no images (recipe-default visuals only). Nothing
// about a prospect beyond its public name is ever entered here.

import { Blocks } from "lucide-react";
import { DRAFT_DESCRIPTION_MAX, DRAFT_NAME_MAX, OUTREACH_RECIPE_OPTIONS } from "./outreachApi.js";

export default function OutreachDraftForm({
  name, setName, recipeKey, setRecipeKey, description, setDescription, canSubmit, onSubmit,
}) {
  return (
    <div className="vg-form od-form" data-testid="outreach-draft-form">
      <p className="vg-lede">
        Build a private draft for a community you have found but not yet contacted. It is
        invite-only, hidden everywhere on Rora, reached only by its preview link, and
        expires after 30 days.
      </p>

      <section className="vg-form-section" aria-labelledby="od-name-title">
        <div className="vg-section-heading">
          <span className="vg-section-index" aria-hidden="true">1</span>
          <span>
            <h2 id="od-name-title">The community</h2>
            <p>Its public name only. Nothing else about the community is stored in Rora.</p>
          </span>
        </div>
        <label className="vg-field">
          <span className="vg-label">Community&apos;s public name</span>
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value.slice(0, DRAFT_NAME_MAX))}
            placeholder="The Salt Line Writers"
            maxLength={DRAFT_NAME_MAX}
            autoFocus
          />
        </label>
      </section>

      <section className="vg-form-section" aria-labelledby="od-recipe-title">
        <div className="vg-section-heading">
          <span className="vg-section-index" aria-hidden="true">2</span>
          <span>
            <h2 id="od-recipe-title">Recipe</h2>
            <p>The kind of Verse this community would live in.</p>
          </span>
        </div>
        <fieldset className="vg-field vg-privacy">
          <legend className="vg-sr-only">Recipe</legend>
          <div className="vg-toggle" role="radiogroup" aria-label="Recipe">
            {OUTREACH_RECIPE_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                role="radio"
                aria-checked={recipeKey === option.key}
                className={recipeKey === option.key ? "is-on" : ""}
                onClick={() => setRecipeKey(option.key)}
              >
                <strong>{option.label}</strong>
                <small>{option.note}</small>
              </button>
            ))}
          </div>
        </fieldset>
      </section>

      <label className="vg-field vg-descriptionField">
        <span className="vg-label">How does the community work?</span>
        <textarea
          value={description}
          onChange={(event) => setDescription(event.target.value.slice(0, DRAFT_DESCRIPTION_MAX))}
          placeholder="A photography collective that walks one stretch of coast every week, shares a few frames from each walk, and groups them by season."
          rows={6}
        />
        <span className="vg-descriptionFoot">
          <span className="vg-hint vg-thin">
            Describe its structure, never its content: no posts, art, logos or member names.
          </span>
          <span className="vg-hint vg-count">{description.length} / {DRAFT_DESCRIPTION_MAX}</span>
        </span>
      </label>

      <p className="vg-hint">
        The description is sent to Anthropic&apos;s Claude to plan the draft. The draft uses recipe-default
        visuals; images are not accepted.
      </p>
      <div className="vg-actions">
        <button type="button" className="vg-primary" onClick={onSubmit} disabled={!canSubmit}>
          <Blocks size={17} /> Build outreach draft
        </button>
      </div>
    </div>
  );
}
