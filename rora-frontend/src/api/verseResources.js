import axios from "../axios.jsx";

export {
  PUBLIC_FILE_WARNING,
  PRIVATE_FILE_NOTE,
  LEGACY_PUBLIC_FILE_NOTE,
  RESOURCE_STATUSES,
  RESOURCE_TYPES,
  RESOURCE_VISIBILITIES,
  RESOURCE_SCOPE_TYPES,
  isAllowedResourceScope,
  buildCreateResourcePayload,
  buildListResourceParams,
  buildUploadResourceFormData,
  createVerseResourcesClient,
  fileStorageNotice,
  normalizeResourceType,
  normalizeVisibility,
  resourceAccessMode,
  resourceRequiresSignedAccess,
  resourceErrorInfo,
} from "./verseResourcesCore.js";

import { createVerseResourcesClient } from "./verseResourcesCore.js";

const verseResourcesClient = createVerseResourcesClient(axios);

export default verseResourcesClient;
