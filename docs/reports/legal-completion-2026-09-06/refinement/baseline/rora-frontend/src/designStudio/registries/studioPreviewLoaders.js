// Variant Layer — Design Studio — PRODUCTION literal preview loader map.
//
// Every specifier below is a string literal written in this repository. A Shape
// Contract can only ever supply a stable *key*; it can never supply a path, a
// URL, an expression or a module. An unmapped key resolves to null and the
// canvas degrades to a calm unsupported state instead of guessing.
//
// Loading is lazy: construction imports nothing, and selecting one surface pulls
// exactly one chunk.
//
// DS-R5 boundary: this module contains ONLY real, production-eligible recipe
// previews. The DS-RP proof family lives in `studioFixturePreviewLoaders.js`,
// which the shipped runtime never imports — a lazy specifier inside a module
// the runtime DOES import becomes a build input of the production bundle even
// when it is never called, so the separation is what actually keeps the proof
// modules out of `dist`.

const PRODUCTION_PREVIEW_LOADERS = Object.freeze({
  "loader.channelHub.preview.verse_shell.v1": () =>
    import("../previews/channelHub/verseShellPreview.jsx"),
  "loader.channelHub.preview.domain_mast.v1": () =>
    import("../previews/channelHub/domainMastPreview.jsx"),
  "loader.channelHub.preview.floor.v1": () =>
    import("../previews/channelHub/floorPreview.jsx"),
  "loader.channelHub.preview.channel_node.v1": () =>
    import("../previews/channelHub/channelNodePreview.jsx"),
  "loader.channelHub.preview.stage.v1": () =>
    import("../previews/channelHub/stagePreview.jsx"),
  "loader.channelHub.preview.composer.v1": () =>
    import("../previews/channelHub/composerPreview.jsx"),
  "loader.channelHub.preview.context_pane.v1": () =>
    import("../previews/channelHub/contextPanePreview.jsx"),
  "loader.channelHub.preview.profile_overlay.v1": () =>
    import("../previews/channelHub/profileOverlayPreview.jsx"),
  "loader.channelHub.compositionPreview.v1": () =>
    import("../previews/channelHub/compositionPreview.jsx"),
  // The real Reader recipe. Eight surface previews plus one whole-composition
  // preview — the composition is where a preset is actually judged, because a
  // Reader theme has to hold together across the mast, the identity, the
  // curator card, the rail and the works index at once.
  "loader.reader.preview.reader_shell.v1": () =>
    import("../previews/reader/readerShellPreview.jsx"),
  "loader.reader.preview.top_mast.v1": () =>
    import("../previews/reader/readerMastPreview.jsx"),
  "loader.reader.preview.archive_identity.v1": () =>
    import("../previews/reader/readerIdentityPreview.jsx"),
  "loader.reader.preview.topic_rail.v1": () =>
    import("../previews/reader/readerTopicRailPreview.jsx"),
  "loader.reader.preview.curator_card.v1": () =>
    import("../previews/reader/readerCuratorPreview.jsx"),
  "loader.reader.preview.featured_work.v1": () =>
    import("../previews/reader/readerFeaturedPreview.jsx"),
  "loader.reader.preview.works.v1": () =>
    import("../previews/reader/readerWorksPreview.jsx"),
  "loader.reader.preview.discussion.v1": () =>
    import("../previews/reader/readerDiscussionPreview.jsx"),
  "loader.reader.compositionPreview.v1": () =>
    import("../previews/reader/readerCompositionPreview.jsx"),
  // The real Showcase recipe. Literal specifiers keep contract data from ever
  // selecting a path; each selected key invokes exactly one lazy import.
  "loader.showcase.preview.showcase_shell.v1": () =>
    import("../previews/showcase/showcaseShellPreview.jsx"),
  "loader.showcase.preview.home_rail.v1": () =>
    import("../previews/showcase/homeRailPreview.jsx"),
  "loader.showcase.preview.rail_sections.v1": () =>
    import("../previews/showcase/railSectionsPreview.jsx"),
  "loader.showcase.preview.wall_canvas.v1": () =>
    import("../previews/showcase/wallCanvasPreview.jsx"),
  "loader.showcase.preview.verse_identity.v1": () =>
    import("../previews/showcase/verseIdentityPreview.jsx"),
  "loader.showcase.preview.featuring_heading.v1": () =>
    import("../previews/showcase/featuringHeadingPreview.jsx"),
  "loader.showcase.preview.works_heading.v1": () =>
    import("../previews/showcase/worksHeadingPreview.jsx"),
  "loader.showcase.preview.work_plate.v1": () =>
    import("../previews/showcase/workPlatePreview.jsx"),
  "loader.showcase.preview.work_detail_story.v1": () =>
    import("../previews/showcase/workDetailStoryPreview.jsx"),
  "loader.showcase.preview.series.v1": () =>
    import("../previews/showcase/seriesPreview.jsx"),
  "loader.showcase.preview.artist.v1": () =>
    import("../previews/showcase/artistPreview.jsx"),
  "loader.showcase.preview.studio_materials.v1": () =>
    import("../previews/showcase/studioMaterialsPreview.jsx"),
  "loader.showcase.preview.composer.v1": () =>
    import("../previews/showcase/composerPreview.jsx"),
  "loader.showcase.preview.work_discussion.v1": () =>
    import("../previews/showcase/workDiscussionPreview.jsx"),
  "loader.showcase.preview.composition.v1": () =>
    import("../previews/showcase/compositionSurfacePreview.jsx"),
  "loader.showcase.compositionPreview.v1": () =>
    import("../previews/showcase/compositionPreview.jsx"),
});

export function createProductionPreviewLoaderMap() {
  const invocations = [];
  return Object.freeze({
    listKeys() {
      return Object.freeze(Object.keys(PRODUCTION_PREVIEW_LOADERS).sort());
    },
    get(loaderKey) {
      const loader = PRODUCTION_PREVIEW_LOADERS[loaderKey];
      if (typeof loader !== "function") return null;
      return () => {
        invocations.push(loaderKey);
        return loader();
      };
    },
    // Test-visible proof that one requested preview loads one chunk.
    invocations() {
      return Object.freeze([...invocations]);
    },
  });
}
