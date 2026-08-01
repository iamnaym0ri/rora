// Dormant DS-R2 literal preview-loader proof. The missing-preview catalog
// entry deliberately has no mapping and must fail closed.

const TEST_PROBE_LOADERS = Object.freeze({
  "loader.synthetic.channel.nodePreview.v1": () =>
    import("../__fixtures__/previews/channelNodePreviewProbe.mjs"),
  "loader.synthetic.channel.profilePreview.v1": () =>
    import("../__fixtures__/previews/profileCardPreviewProbe.mjs"),
  "loader.synthetic.channel.verseShellPreview.v1": () =>
    import("../__fixtures__/previews/verseShellPreviewProbe.mjs"),
  "loader.synthetic.generic.paletteSurfacePreview.v1": () =>
    import("../__fixtures__/previews/paletteSurfacePreviewProbe.mjs"),
  "loader.synthetic.generic.typographyPreview.v1": () =>
    import("../__fixtures__/previews/typographyPreviewProbe.mjs"),
  "loader.synthetic.minimal.canvasPreview.v1": () =>
    import("../__fixtures__/previews/canvasPreviewProbe.mjs"),
  // DS-RP — switchboard-shaped surface previews plus the whole-composition
  // preview used for preset evidence. Literal specifiers only.
  "loader.synthetic.switchboard.preview.channel_node.v1": () =>
    import("../__fixtures__/previews/switchboardChannelNodePreviewProbe.mjs"),
  "loader.synthetic.switchboard.preview.composer.v1": () =>
    import("../__fixtures__/previews/switchboardComposerPreviewProbe.mjs"),
  "loader.synthetic.switchboard.preview.context_pane.v1": () =>
    import("../__fixtures__/previews/switchboardContextPanePreviewProbe.mjs"),
  "loader.synthetic.switchboard.preview.domain_mast.v1": () =>
    import("../__fixtures__/previews/switchboardDomainMastPreviewProbe.mjs"),
  "loader.synthetic.switchboard.preview.floor.v1": () =>
    import("../__fixtures__/previews/switchboardFloorPreviewProbe.mjs"),
  "loader.synthetic.switchboard.preview.profile_card.v1": () =>
    import("../__fixtures__/previews/switchboardProfileCardPreviewProbe.mjs"),
  "loader.synthetic.switchboard.preview.stage.v1": () =>
    import("../__fixtures__/previews/switchboardStagePreviewProbe.mjs"),
  "loader.synthetic.switchboard.preview.verse_shell.v1": () =>
    import("../__fixtures__/previews/switchboardVerseShellPreviewProbe.mjs"),
  "loader.synthetic.switchboard.compositionPreview.v1": () =>
    import("../__fixtures__/previews/switchboardCompositionPreviewProbe.mjs"),
});

export function createStaticPreviewLoaderMap({ includeTestProbes = false } = {}) {
  const loaders = includeTestProbes ? TEST_PROBE_LOADERS : Object.freeze({});
  return Object.freeze({
    listKeys() {
      return Object.freeze(Object.keys(loaders).sort());
    },
    get(loaderKey) {
      return loaders[loaderKey] || null;
    },
  });
}

