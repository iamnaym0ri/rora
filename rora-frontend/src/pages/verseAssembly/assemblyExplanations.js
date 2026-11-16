// Release 2.2.19g: what the completion page explains, from the server's own sentences (result.explanations) when it
// sends them, otherwise from the choices every server has always returned.

export const text = (value) => (typeof value === "string" ? value.trim() : "");

/** The decisions to explain, from the server's explanations or, failing that, its choices. */
export function resultDecisions(result) {
  const listed = Array.isArray(result?.explanations?.decisions) ? result.explanations.decisions : [];
  const fromServer = listed
    .map((entry, index) => ({
      key: text(entry?.key) || `decision-${index}`,
      title: text(entry?.title),
      choice: text(entry?.choice),
      why: text(entry?.why),
    }))
    .filter((entry) => entry.title && entry.choice);
  if (fromServer.length) return fromServer;
  const recipe = result?.choices?.recipe;
  const layout = result?.choices?.layout;
  const preset = result?.choices?.preset;
  const recipeLabel = text(recipe?.label) || text(result?.recipeLabel);
  return [
    recipeLabel ? { key: "kind", title: "Kind of Verse", choice: recipeLabel, why: text(recipe?.reason) } : null,
    layout ? { key: "layout", title: "Layout", choice: text(layout.label), why: text(layout.summary) } : null,
    preset ? { key: "finish", title: "Look and feel", choice: text(preset.label), why: text(preset.description) } : null,
  ].filter((entry) => entry && entry.choice);
}

/** The sections it starts with, each with what it is for and why it is there when the server says. */
export function resultSections(result) {
  const listed = Array.isArray(result?.explanations?.sections) ? result.explanations.sections : [];
  const fromServer = listed
    .map((entry) => ({ label: text(entry?.label), purpose: text(entry?.purpose), why: text(entry?.why) }))
    .filter((entry) => entry.label);
  if (fromServer.length) return fromServer;
  const scaffold = Array.isArray(result?.summary?.scaffold) ? result.summary.scaffold : [];
  return scaffold
    .map((entry) => ({ label: text(entry?.label), purpose: text(entry?.purpose) || text(entry?.description), why: "" }))
    .filter((entry) => entry.label);
}
