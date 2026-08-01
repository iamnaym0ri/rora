import { DesignStudioError } from "./designStudioErrors.js";
import { canViewResource } from "../resources/verseResourcePermissions.js";

function project(row) {
  return Object.freeze({
    resourceId: String(row.id),
    resourceType: "image",
    status: "active",
  });
}

function valid(row, verseId) {
  return !!row
    && String(row.verse_id) === String(verseId)
    && row.resource_type === "image"
    && row.status === "active"
    && String(row.moderation_status || "clean") === "clean";
}

export function createResourceImageAuthority({ readResourceById, readResourcesByIds = null }) {
  if (typeof readResourceById !== "function") {
    throw new TypeError("readResourceById is required");
  }
  const validateOne = async ({ verseId, actorUserId, membership, descriptor }) => {
    const row = await readResourceById({
      verseId,
      resourceId: descriptor?.resourceId,
    });
    if (
      !valid(row, verseId)
      || !canViewResource({ membership, userId: actorUserId }, row)
    ) {
      throw new DesignStudioError("invalid_resource");
    }
    // Deliberately stable and URL-free. Signed/public access is resolved by
    // Resource Core only when a renderer actually needs bytes.
    return project(row);
  };
  return Object.freeze({
    validate: validateOne,
    async validateMany({ verseId, actorUserId, membership, descriptors }) {
      if (!Array.isArray(descriptors) || descriptors.length === 0) return [];
      if (typeof readResourcesByIds !== "function") {
        return Promise.all(descriptors.map((descriptor) =>
          validateOne({ verseId, actorUserId, membership, descriptor })));
      }
      const resourceIds = [...new Set(descriptors.map((entry) => entry?.resourceId))];
      const rows = await readResourcesByIds({ verseId, resourceIds });
      const byId = new Map((rows || []).map((row) => [String(row.id), row]));
      return descriptors.map((descriptor) => {
        const row = byId.get(String(descriptor?.resourceId));
        if (
          !valid(row, verseId)
          || !canViewResource({ membership, userId: actorUserId }, row)
        ) {
          throw new DesignStudioError("invalid_resource");
        }
        return project(row);
      });
    },
  });
}
