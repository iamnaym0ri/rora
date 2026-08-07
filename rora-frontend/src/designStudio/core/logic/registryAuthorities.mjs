import {
  DESIGN_STUDIO_REGISTRY_CATALOG,
  createDesignStudioRegistryCatalog,
} from "../registryCatalog.mjs";

// Every real Channel Hub profile route is authenticated, so no shipped payload
// field has a `public` audience.
const AUTHENTICATED = Object.freeze({ audiences: Object.freeze(["member", "self"]) });

function definitionEligible(definition, eligibility) {
  if (eligibility === "test") return true;
  return definition.testOnly !== true
    && definition.status !== "testOnly"
    && definition.status !== "deprecated";
}

function valueSchemaCompatible(definition, valueSchema) {
  if (!definition.supportedValueKinds.includes(valueSchema?.kind)) return false;
  if (valueSchema.kind === "number" || valueSchema.kind === "length") {
    return definition.supportedUnits.includes(valueSchema.unit);
  }
  return true;
}

// Factory only. DS-R2 intentionally creates no backend singleton and current
// production entrypoints import no authority from this dormant module.
export function createDesignStudioRegistryAuthorities({
  catalog = DESIGN_STUDIO_REGISTRY_CATALOG,
  eligibility = "test",
} = {}) {
  const validatedCatalog = createDesignStudioRegistryCatalog(catalog);
  const controls = new Map(validatedCatalog.controlDefinitions.map((entry) => [entry.key, entry]));
  const previews = new Map(validatedCatalog.previewDefinitions.map((entry) => [entry.key, entry]));
  const renderers = new Map(validatedCatalog.rendererDefinitions.map((entry) => [entry.key, entry]));
  const payloads = new Map(validatedCatalog.profilePayloadDefinitions.map((entry) => [
    `${entry.key}@${entry.version}`,
    entry,
  ]));

  return Object.freeze({
    catalog: validatedCatalog,
    contractRegistryAuthority: Object.freeze({
      supports(contract) {
        return contract?.compatibility?.controlRegistryVersion
            === validatedCatalog.controlRegistryVersion
          && contract?.compatibility?.previewRegistryVersion
            === validatedCatalog.previewRegistryVersion
          && validatedCatalog.shapeContractSchemaVersions
            .includes(contract?.identity?.contractSchemaVersion)
          && validatedCatalog.presentationCapabilityVersions
            .includes(contract?.identity?.presentationCapabilityVersion);
      },
    }),
    controlKeyAuthority: Object.freeze({
      has(key, valueSchema) {
        const definition = controls.get(key);
        return !!definition
          && definitionEligible(definition, eligibility)
          && valueSchemaCompatible(definition, valueSchema);
      },
    }),
    previewKeyAuthority: Object.freeze({
      has(key, recipeKey, surfaceKey) {
        const definition = previews.get(key);
        return !!definition
          && definitionEligible(definition, eligibility)
          && definition.recipeCompatibility.includes(recipeKey)
          && definition.surfaceCompatibility.includes(surfaceKey);
      },
    }),
    rendererKeyAuthority: Object.freeze({
      has(key, recipeKey) {
        const definition = renderers.get(key);
        return !!definition
          && (eligibility === "test" || definition.testOnly !== true)
          && definition.recipeCompatibility.includes(recipeKey);
      },
    }),
    profilePayloadAuthority: Object.freeze({
      supports(contractKey, version, fields) {
        const definition = payloads.get(`${contractKey}@${version}`);
        if (!definition || (eligibility !== "test" && definition.testOnly)) return false;
        const viewers = Array.isArray(fields?.viewers) ? fields.viewers : [];
        const required = Array.isArray(fields?.required) ? fields.required : [];
        const optional = Array.isArray(fields?.optional) ? fields.optional : [];
        return viewers.every((viewer) => definition.viewers.includes(viewer))
          && required.every((field) => definition.requiredFields.includes(field))
          && optional.every((field) =>
            definition.requiredFields.includes(field)
            || definition.optionalFields.includes(field));
      },
    }),
    // The complete safe profile vocabulary a Shape Contract may name.
    //
    // The first three are the generic, audience-open field keys the synthetic
    // DS-R1…DS-RP contracts declare; they are unchanged.
    //
    // The remainder are the REAL shipped Channel Hub payload paths, written
    // exactly as the safe serializer emits them (`identity.displayName`, not a
    // blueprint candidate name), so a contract cannot claim a field the
    // renderer does not consume or omit one it does. Every profile route is
    // authenticated, so none of them has a `public` audience.
    //
    // Deliberately ABSENT, and refused if a contract names them:
    //   · `viewer.relationship`, `viewer.editableFields`, `viewer.availableActions`
    //     — server-derived authority. A Shape Contract must never become the
    //     place that decides who may edit or act on a profile.
    //   · the envelope coordinates (`kind`, `version`, `verseId`,
    //     `subaccountId`) — transport identity, not presentation fields.
    //   · everything the safe projection never emits: email, auth identity,
    //     session/provider data, policy reasons, storage buckets/paths/keys,
    //     signed URLs, moderation internals, or Config Core state.
    safeProfileVocabulary: Object.freeze({
      display_name: Object.freeze({ audiences: Object.freeze(["self", "member", "public"]) }),
      avatar: Object.freeze({ audiences: Object.freeze(["self", "member", "public"]) }),
      bio: Object.freeze({ audiences: Object.freeze(["self", "member", "public"]) }),
      // The Reader's curator projection emits a bounded list of `{label, url}`
      // pairs. It is ordinary profile CONTENT — sanitized to absolute http/https
      // on both write and read, and refused as a presentation property by
      // `isForbiddenProfilePresentationProperty` never being asked, because the
      // Reader contract's `profileSurface.mutablePropertyKeys` is empty.
      links: Object.freeze({ audiences: Object.freeze(["self", "member", "public"]) }),

      // identity — always-present name plus policy-gated identifier and the
      // availability/descriptor pair for each Resource-backed medium.
      "identity.displayName": AUTHENTICATED,
      "identity.publicIdentifier": AUTHENTICATED,
      "identity.avatarAvailability": AUTHENTICATED,
      "identity.avatarDescriptor": AUTHENTICATED,
      "identity.bannerAvailability": AUTHENTICATED,
      "identity.bannerDescriptor": AUTHENTICATED,

      // content — every entry is omittable; absence is a complete state.
      "content.bio": AUTHENTICATED,
      "content.bioAvailability": AUTHENTICATED,
      "content.music": AUTHENTICATED,
      "content.musicAvailability": AUTHENTICATED,

      // membership context — labels and live context, never capability.
      "membership.membershipState": AUTHENTICATED,
      "membership.displayRole": AUTHENTICATED,
      "membership.joinedAt": AUTHENTICATED,
      "membership.presence": AUTHENTICATED,

      // appearance — the member's own subaccount canvas. Naming it here does
      // NOT make it Verse presentation state: the Channel Hub contract's
      // `profileSurface.mutablePropertyKeys` stays empty and no Config Core
      // operation can reach it.
      "appearance.appearanceSource": AUTHENTICATED,
      "appearance.profileBackgroundPaint": AUTHENTICATED,

      // freshness / concurrency.
      "freshness.generatedAt": AUTHENTICATED,
      "freshness.profileRevision": AUTHENTICATED,
    }),
  });
}
