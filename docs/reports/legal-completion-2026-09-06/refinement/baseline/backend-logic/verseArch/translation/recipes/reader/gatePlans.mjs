// Translation Layer V2 — the three hand-written gate plans.
//
// These are written BY HAND, not by a model. That is the whole point of the
// gate: prove the resolver end-to-end with zero model uncertainty, so that when
// generation is added later, any failure is known to be a generation problem
// and not a pipeline problem.
//
// They are chosen to be maximally separating: three different layouts, three
// different presets, three different tones and palettes, and three different
// override strategies (none / one accent / several). If all three render and
// look visibly distinct, the expressive range is real rather than asserted.
//
// V2: the works are GONE. A gate plan now proves configuration, framing and
// EMPTY containers — which is the whole of what generation is allowed to
// produce. The three scaffold strategies (several / a few / none) are as
// deliberate as the three override strategies: an archive with no shelves must
// resolve exactly as cleanly as one with four.

export const GATE_PLANS = Object.freeze([
  Object.freeze({
    key: "broadsheet-press",
    identity: Object.freeze({
      name: "The Salt Line",
      slug: "the-salt-line",
      privacy: "invite_only",
    }),
    plan: Object.freeze({
      planVersion: 1,
      contractBinding: { recipe: "editorial_journal.reader", contractHash: null },
      structure: {
        layoutId: "reader.layout.broadsheet.v1",
        tone: "expressive",
        heroPalette: "ember",
      },
      presentation: {
        presetKey: "reader.preset.independentPress.v1",
        overrides: [],
      },
      content: {
        tagline: "Dispatches from a retreating coast",
        description:
          "A working archive of shoreline survey notes, erosion reports and correspondence from fifteen winters on the same twelve kilometres of coast.",
        identity: {
          displayName: "Wren Alcott",
          bio: "Field notes and survey records from one stretch of coast. Kept for the people who live behind it and the people who plan for it.",
        },
        scaffold: [
          { label: "Erosion" },
          { label: "Structures" },
          { label: "Surveys" },
          { label: "Correspondence" },
        ],
      },
    }),
  }),

  Object.freeze({
    key: "reading-room-slate",
    identity: Object.freeze({
      name: "Quiet Machines",
      slug: "quiet-machines",
      privacy: "unlisted",
    }),
    plan: Object.freeze({
      planVersion: 1,
      contractBinding: { recipe: "editorial_journal.reader", contractHash: null },
      structure: {
        layoutId: "reader.layout.reading_room.v1",
        tone: "archival",
        heroPalette: "mono",
      },
      presentation: {
        presetKey: "reader.preset.scholarlySlate.v1",
        overrides: [
          { surfaceKey: "archive_identity", propertyKey: "displayNameScale", value: 0.72 },
        ],
      },
      content: {
        tagline: "Notes on systems that are supposed to be boring",
        description:
          "A reading room for papers, notes and postmortems about scheduling, storage and the unglamorous parts of distributed systems.",
        identity: {
          displayName: "H. Nakagawa",
          bio: "A reading room for the unglamorous parts of systems work. Papers, notes and postmortems, filed where they can be found again.",
        },
        scaffold: [
          { label: "Scheduling", key: "scheduling" },
          { label: "Storage", key: "storage" },
          { label: "Queues", key: "queues" },
        ],
      },
    }),
  }),

  Object.freeze({
    key: "ink-archive-ivory",
    identity: Object.freeze({
      name: "The Long Field",
      slug: "the-long-field",
      privacy: "invite_only",
    }),
    plan: Object.freeze({
      planVersion: 1,
      contractBinding: { recipe: "editorial_journal.reader", contractHash: null },
      structure: {
        layoutId: "reader.layout.ink_archive.v1",
        tone: "intimate",
        heroPalette: "none_black",
      },
      presentation: {
        presetKey: "reader.preset.ivoryDossier.v1",
        overrides: [
          { surfaceKey: "top_mast", propertyKey: "mastBackground", value: "#DED3BC" },
          { surfaceKey: "works", propertyKey: "workTitleFontFamily", value: "newsreader" },
          {
            surfaceKey: "curator_card",
            propertyKey: "cardBackground",
            value: { mode: "solid", color: "#E8E0CE" },
          },
        ],
      },
      content: {
        tagline: "One farm, written down",
        description:
          "Season records, weather notes and the accumulated small decisions of a single upland farm, kept so the next person does not have to guess.",
        identity: {
          displayName: "Maeve Corrigan",
          bio: "Season records and working notes from one upland farm. Kept so the next person does not have to start from nothing.",
        },
        // Deliberately EMPTY. A description that does not obviously divide into
        // shelves should produce none — and the resolver must handle it.
        scaffold: [],
      },
    }),
  }),
]);

/**
 * Bind a fixture to the live contract hash at run time.
 *
 * The fixtures carry `contractHash: null` on purpose: binding the real hash at
 * run time is what makes `contractBinding` a genuine assertion rather than a
 * copied constant that would silently go stale after a contract rotation.
 */
export function bindGatePlan(gatePlan, contractHash) {
  return {
    ...gatePlan.plan,
    contractBinding: { ...gatePlan.plan.contractBinding, contractHash },
  };
}
