import {
  createProfileImageResource,
  discardProfileImageResource,
  resolveProfileImageRenditions,
  validateProfileImageResources,
} from "../../resources/verseResourceService.js";
import {
  PROFILE_MEDIA_RENDITIONS,
  parseStoredProfileResourceDescriptor,
} from "./profileMedia.js";

const SLOTS = Object.freeze([
  { field: "pfp", key: "avatar", rendition: PROFILE_MEDIA_RENDITIONS.AVATAR },
  { field: "banner", key: "banner", rendition: PROFILE_MEDIA_RENDITIONS.BANNER },
]);

function collectDocumentDescriptors(document) {
  const descriptors = [];
  const positions = [];
  for (const slot of SLOTS) {
    const descriptor = parseStoredProfileResourceDescriptor(document?.[slot.field], {
      rendition: slot.rendition,
    });
    if (!descriptor) continue;
    descriptors.push(descriptor);
    positions.push({ ...slot, descriptor });
  }
  return { descriptors, positions };
}

function collectPatchDescriptors(patch) {
  const descriptors = [];
  for (const [field, value] of Object.entries(patch || {})) {
    if (field !== "identity.avatar" && field !== "identity.banner") continue;
    if (value?.availability !== "available") continue;
    descriptors.push({ resourceId: value.resourceId, renditionKey: value.renditionKey });
  }
  return descriptors;
}

export const profileResourceAuthority = Object.freeze({
  async validateMutation({ verseId, actorUserId, patch }) {
    const descriptors = collectPatchDescriptors(patch);
    if (descriptors.length === 0) return { ok: true };
    return validateProfileImageResources({ verseId, userId: actorUserId }, descriptors);
  },

  async resolveProjection({ verseId, viewerUserId, document }) {
    const collected = collectDocumentDescriptors(document);
    if (collected.descriptors.length === 0) return {};
    const result = await resolveProfileImageRenditions(
      { verseId, userId: viewerUserId },
      collected.descriptors,
    );
    if (!result.ok) return {};

    const resolved = {};
    result.renditions.forEach((rendition, index) => {
      const position = collected.positions[index];
      if (!position || !rendition?.src) return;
      resolved[position.key] = {
        availability: "available",
        descriptor: {
          resourceId: rendition.resourceId,
          renditionKey: rendition.renditionKey,
          src: rendition.src,
          ...(position.descriptor.focalPoint ? { focalPoint: position.descriptor.focalPoint } : {}),
        },
      };
    });
    return resolved;
  },

  upload({ verseId, actorUserId, slot, file, idempotencyKey }) {
    return createProfileImageResource(
      { verseId, userId: actorUserId },
      { slot, file, idempotencyKey },
    );
  },

  discard({ verseId, actorUserId, resourceId }) {
    return discardProfileImageResource({ verseId, userId: actorUserId }, resourceId);
  },
});

export const __testables = { collectDocumentDescriptors, collectPatchDescriptors };
