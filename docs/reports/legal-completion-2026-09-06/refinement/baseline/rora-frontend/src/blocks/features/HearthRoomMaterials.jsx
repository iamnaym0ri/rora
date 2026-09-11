// VERSE RESOURCES — HC-R2 Hearth runtime materials.
//
// A compact, host-curated "room materials" rail for the recipe-wide
// `hearth/main` scope. Hearth is ambient/social, so this is intentionally soft
// and small — it must never feel like a sterile file cabinet, and must not
// compete with Pinned Drop, Soft Composer, or Presence. It is a thin
// configuration of the shared RecipeResourceMaterials shelf; no new library,
// storage, permission, or report target is created here. Resources are kept
// distinct from Hearth drops and pins in both copy and data model.
import { useCallback } from "react";

import verseResourcesClient from "../../api/verseResources.js";
import RecipeResourceMaterials from "./RecipeResourceMaterials.jsx";

export default function HearthRoomMaterials() {
  const loadResources = useCallback(
    (verseId) => verseResourcesClient.listHearthResources(verseId),
    [],
  );
  return (
    <RecipeResourceMaterials
      scopeType="hearth"
      scopeId="main"
      surface="hearth_resources"
      recipeKey="hearth"
      dataRole="hearth-resources"
      variant="hearth"
      compact
      kicker="By the hearth"
      title="Room materials"
      managerEmptyCopy="No room materials yet. Keep a few host references close by."
      memberEmptyCopy="No room materials shared yet."
      loadFn={loadResources}
    />
  );
}
