// VERSE RESOURCES — HC-R2 Open Hours runtime materials.
//
// Host-curated "Open Hours materials" for the recipe-wide `open_hours/main`
// scope, plus an optional second shelf for the ACTIVE cadence's materials
// (`open_hours_cadence/<cadenceId>`). Both are thin configurations of the shared
// RecipeResourceMaterials shelf — this file only wires scope, copy, and (for
// cadence) the ownership-validating attach operations. No new library, storage,
// permission, or report target is created here.
import { useCallback, useMemo } from "react";

import verseResourcesClient from "../../api/verseResources.js";
import RecipeResourceMaterials from "./RecipeResourceMaterials.jsx";

// Cadence create-and-attach: the resource is created verse-scoped (no recipe
// scope) and THEN attached through the ownership-validating cadence route, so a
// new link can never bypass cadence validation via the generic attach-on-create
// path.
function cadenceCreateLink(cadenceId) {
  return async (verseId, { title, url }) => {
    const created = await verseResourcesClient.createResource(verseId, {
      resource_type: "link",
      title,
      url,
      visibility: "members",
    });
    const resourceId = created?.resource?.id;
    if (resourceId) {
      try {
        await verseResourcesClient.attachOpenHoursCadenceResource(verseId, cadenceId, resourceId, {});
      } catch (error) {
        return {
          ...created,
          outcome: {
            state: "partially_applied",
            reason: error?.response?.data?.code || "ATTACH_FAILED",
            message: error?.response?.data?.error
              || "The resource was created in the Verse library, but it could not be attached to this cadence.",
            applied: ["resource_created"],
            notApplied: ["requested_placement_attached"],
          },
        };
      }
    }
    return created;
  };
}

export default function OpenHoursResourceMaterials({ cadence = null }) {
  const cadenceId = cadence?.id != null ? String(cadence.id) : null;
  const cadenceActive = !!cadenceId && String(cadence?.status || "").toLowerCase() !== "archived";
  const loadOpenHoursResources = useCallback(
    (verseId) => verseResourcesClient.listOpenHoursResources(verseId),
    [],
  );
  const loadCadenceResources = useCallback(
    (verseId) => verseResourcesClient.listOpenHoursCadenceResources(verseId, cadenceId),
    [cadenceId],
  );
  const attachCadenceResource = useCallback(
    (verseId, resourceId) => verseResourcesClient.attachOpenHoursCadenceResource(verseId, cadenceId, resourceId, {}),
    [cadenceId],
  );
  const createCadenceLink = useMemo(() => cadenceCreateLink(cadenceId), [cadenceId]);

  return (
    <>
      <RecipeResourceMaterials
        scopeType="open_hours"
        scopeId="main"
        surface="open_hours_resources"
        recipeKey="open_hours"
        dataRole="open-hours-resources"
        variant="open-hours"
        kicker="Open Hours"
        title="Host materials"
        managerEmptyCopy="No Open Hours materials yet. Attach a link, note, or file the room can lean on."
        memberEmptyCopy="No host materials shared yet."
        loadFn={loadOpenHoursResources}
      />

      {cadenceActive && (
        <RecipeResourceMaterials
          scopeType="open_hours_cadence"
          scopeId={cadenceId}
          cadenceId={cadenceId}
          surface="open_hours_cadence_resources"
          recipeKey="open_hours"
          dataRole="open-hours-cadence-resources"
          variant="open-hours"
          kicker="This cadence"
          title="Session materials"
          managerEmptyCopy="No materials tied to this cadence yet."
          memberEmptyCopy="No session materials shared yet."
          loadFn={loadCadenceResources}
          attachExistingFn={attachCadenceResource}
          createLinkFn={createCadenceLink}
          attachmentTransport="declared_endpoint"
          attachmentEndpoint="/verses/{verseId}/open-hours/cadences/{scopeId}/resources/{resourceId}/links"
        />
      )}
    </>
  );
}
