// Variant Layer — Design Studio DS-R5 — FIXTURE-ONLY preview loader map.
//
// The DS-RP synthetic proof family lives here, apart from the production map,
// for one concrete reason: a lazy specifier inside a module that the production
// runtime imports becomes a build input of the shipped bundle even when the
// export around it is never called. Keeping these specifiers in a module the
// runtime never imports is what actually keeps the synthetic preview code out
// of `dist`.
//
// Only the fixture harness and test suites import this file. Every specifier is
// still a literal written in this repository — a Shape Contract can supply a
// stable key and never a path.

import { createProductionPreviewLoaderMap } from "./studioPreviewLoaders.js";

const FIXTURE_PREVIEW_LOADERS = Object.freeze({
  "loader.synthetic.switchboard.preview.verse_shell.v1": () =>
    import("../previews/switchboard/verseShellPreview.jsx"),
  "loader.synthetic.switchboard.preview.domain_mast.v1": () =>
    import("../previews/switchboard/domainMastPreview.jsx"),
  "loader.synthetic.switchboard.preview.floor.v1": () =>
    import("../previews/switchboard/floorPreview.jsx"),
  "loader.synthetic.switchboard.preview.channel_node.v1": () =>
    import("../previews/switchboard/channelNodePreview.jsx"),
  "loader.synthetic.switchboard.preview.stage.v1": () =>
    import("../previews/switchboard/stagePreview.jsx"),
  "loader.synthetic.switchboard.preview.composer.v1": () =>
    import("../previews/switchboard/composerPreview.jsx"),
  "loader.synthetic.switchboard.preview.context_pane.v1": () =>
    import("../previews/switchboard/contextPanePreview.jsx"),
  "loader.synthetic.switchboard.preview.profile_card.v1": () =>
    import("../previews/switchboard/profileCardPreview.jsx"),
  "loader.synthetic.switchboard.compositionPreview.v1": () =>
    import("../previews/switchboard/compositionPreview.jsx"),
  "loader.synthetic.minimal.canvasPreview.v1": () =>
    import("../previews/minimal/canvasPreview.jsx"),
});

/**
 * The full map: the production recipe previews plus the DS-RP synthetic proof
 * family. Fixture and test use only.
 */
export function createStudioPreviewLoaderMap() {
  const production = createProductionPreviewLoaderMap();
  const invocations = [];
  return Object.freeze({
    listKeys() {
      return Object.freeze(
        [...new Set([...production.listKeys(), ...Object.keys(FIXTURE_PREVIEW_LOADERS)])].sort(),
      );
    },
    get(loaderKey) {
      const fixture = FIXTURE_PREVIEW_LOADERS[loaderKey];
      if (typeof fixture === "function") {
        return () => {
          invocations.push(loaderKey);
          return fixture();
        };
      }
      const real = production.get(loaderKey);
      if (typeof real !== "function") return null;
      return () => {
        invocations.push(loaderKey);
        return real();
      };
    },
    invocations() {
      return Object.freeze([...invocations, ...production.invocations()]);
    },
  });
}
