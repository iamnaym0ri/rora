// CROSS-VERSE RESOURCE PACKS — XR-R1 frontend API (axios-bound default).
//
// Thin wrapper that binds the browser-free resourcePacksCore factory to the
// shared axios client and re-exports the pure helpers. Mirrors the
// verseResources.js / verseResourcesCore.js split so the core stays unit-testable
// under node (no axios.jsx import) while components keep importing the default
// instance + helpers from this single module.

import axios from "../axios.jsx";

export {
  IMPORT_MODES,
  IMPORT_MODE_COPY,
  FILE_BACKED_RESOURCE_TYPES,
  isFileBackedResourceType,
  formatAssetSize,
  buildImportPayload,
  buildPreviewParams,
  placementBadgeLabel,
  normalizePack,
  normalizePreview,
  resourcePackErrorInfo,
  createResourcePacksClient,
} from "./resourcePacksCore.js";

import { createResourcePacksClient } from "./resourcePacksCore.js";

const resourcePacksClient = createResourcePacksClient(axios);

export default resourcePacksClient;
