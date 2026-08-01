import { configCoreModel } from "../configCore/configCoreModel.js";
import { getActiveRecipeInstanceForVerse } from "../services/recipeInstanceService.js";
import {
  getActiveMembership,
  getResourceById,
  listResourcesForVerse,
} from "../resources/verseResourceModel.js";

export const designStudioModel = Object.freeze({
  readVerseOwnership: configCoreModel.readVerseOwnership,
  readVerseConfigFull: configCoreModel.readVerseConfigFull,
  readVerseConfigRevision: configCoreModel.readVerseConfigRevision,
  readVerseBuilderState: configCoreModel.readVerseBuilderState,
  readActiveRecipeInstance: getActiveRecipeInstanceForVerse,
  readActiveMembership: getActiveMembership,
  readResourceById: getResourceById,
  readResourcesByIds: async ({ verseId, resourceIds }) => {
    const pages = [];
    for (let offset = 0; offset < resourceIds.length; offset += 100) {
      pages.push(listResourcesForVerse({
        verseId,
        resourceIds: resourceIds.slice(offset, offset + 100),
        statuses: ["active"],
        resourceType: "image",
        includeRemoved: false,
        limit: Math.min(100, resourceIds.length - offset),
      }));
    }
    return (await Promise.all(pages)).flat();
  },
});
