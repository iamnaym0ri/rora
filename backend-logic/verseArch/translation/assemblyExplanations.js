// Release 2.2.19g (owner brief B4): what the completion page explains, in the 201 body as `explanations`.
//
// "why each decision was made for their verse on each section, each design choice and what their end result
// is". The sentences come from the assembly calls themselves (each deciding call writes its own one-line why,
// and the writing call explains the sections it named), already filtered to plain words by the planner. Where
// a sentence is missing or was dropped, the kind's, layout's or look's own description stands in, so every
// decision still says something true. No internal names: decisions are titled the way the person sees them.
import { findLayout, findPreset } from "./core/choiceSpace.mjs";

const clean = (value, max = 600) => {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  return text.length > max ? "" : text;
};

/**
 * @param {object} input
 * @param {object} input.adapter      the kind of Verse the planner chose
 * @param {object} input.plan         the validated plan
 * @param {object} input.choiceSpace  the choice space it was validated against
 * @param {object} [input.explanation] the planner's `explanation` (plain sentences)
 * @param {string} [input.name]       the Verse's name
 */
export function composeExplanations({ adapter, plan, choiceSpace, explanation = {}, name = "" }) {
  const verseName = clean(name, 120) || "Your Verse";
  const layout = findLayout(choiceSpace, plan?.structure?.layoutId);
  const preset = findPreset(choiceSpace, plan?.presentation?.presetKey);
  const kindWhy = clean(explanation.kindWhy)
    || clean(adapter?.classification?.ownerReason)
    || clean(adapter?.classification?.summary);
  const finishWhy = [clean(explanation.finishWhy) || clean(preset?.description), clean(explanation.overridesWhy)]
    .filter(Boolean).join(" ");

  const decisions = [
    adapter ? { key: "kind", title: "Kind of Verse", choice: clean(adapter.label, 80), why: kindWhy } : null,
    layout ? { key: "layout", title: "Layout", choice: clean(layout.label, 80), why: clean(explanation.layoutWhy) || clean(layout.summary) } : null,
    preset ? { key: "finish", title: "Look and feel", choice: clean(preset.label, 80), why: finishWhy } : null,
  ].filter((entry) => entry && entry.choice);

  // One entry per section the Verse actually starts with, in its order. The writing call's explanation is
  // matched by label; a section it did not explain still appears, with what is known.
  const explained = new Map((Array.isArray(explanation.sections) ? explanation.sections : [])
    .map((entry) => [String(entry?.label || "").trim().toLowerCase(), entry]));
  const scaffold = Array.isArray(plan?.content?.scaffold) ? plan.content.scaffold : [];
  const sections = scaffold
    .map((entry) => {
      const label = clean(entry?.label, 120);
      const said = explained.get(label.toLowerCase());
      return { label, purpose: clean(said?.purpose), why: clean(said?.why) };
    })
    .filter((entry) => entry.label);

  return {
    summary: clean(explanation.summary) || clean(plan?.content?.description),
    decisions,
    sections,
    endResult: clean(explanation.endResult) || `${verseName} is set up and ready for you to add to.`,
  };
}
