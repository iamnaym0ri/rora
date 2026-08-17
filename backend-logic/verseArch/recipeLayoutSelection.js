// Structural layout selection — the ONE generic seam over the per-recipe
// authorities.
//
// Three recipes carry a creation-time structural layout: Channel Hub, Reader
// and Showcase. Each owns its OWN vocabulary, its own identifier shape, its own
// runtime-flags namespace and its own typed errors, in its own module. That
// separation is deliberate — a Channel Hub layout must never be applicable to a
// Reader instance and vice versa — so this file merges nothing. It only:
//
//   · routes a create-time selection to the authority that owns the recipe;
//   · composes the durable read side into the single generic `recipeState`
//     coordinate the frontend already consumes (`layoutKey`).
//
// It has no I/O, no state and no vocabulary of its own. Adding a third
// layout-bearing recipe means adding its module here and nowhere else.

import {
  isChannelHubLayoutIdentity,
  resolveChannelHubLayoutSelection,
} from "./channelHub/layoutSelection.js";
import {
  isReaderLayoutIdentity,
  resolveReaderLayoutSelection,
} from "./reader/layoutSelection.js";
import {
  isShowcaseLayoutIdentity,
  resolveShowcaseLayoutSelection,
} from "./showcase/layoutSelection.js";

/**
 * Does the recipe identity carry a structural layout coordinate at all?
 * A recipe outside this list has no layout, and a layout value supplied for one
 * is refused by the owning authority at the create boundary.
 */
export function recipeSupportsStructuralLayout(identity) {
  return isChannelHubLayoutIdentity(identity)
    || isReaderLayoutIdentity(identity)
    || isShowcaseLayoutIdentity(identity);
}

/**
 * The DURABLE read side, composed. Each authority answers only for its own
 * recipe and returns `null` for every other instance, so exactly one of them can
 * ever produce a value for a given row.
 *
 * @param {object|null} instance a `verse_recipe_instances` row
 * @returns {{ layoutKey: string|null }}
 */
export function projectRecipeStateLayout(instance) {
  const layoutKey = resolveChannelHubLayoutSelection({ instance })
    ?? resolveReaderLayoutSelection({ instance })
    ?? resolveShowcaseLayoutSelection({ instance });
  return { layoutKey: layoutKey || null };
}
