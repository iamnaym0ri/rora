/**
 * Channel Hub account serialization + normalization — pure tests for
 * `serializeChannelHubAccount` + `normalizeChannelHubAccountProfile` in
 * `verseArch/verseService.js`. Blueprint §6, §11, §12.2 (docs/parking2.md).
 *
 * Run with:
 *   node tests/channelHubAccountSerialization.mjs
 *
 * Scope:
 *   - Non-self viewer only sees `publicFields` projection.
 *   - Self viewer sees the full surface (banner/bio/links + user_id).
 *   - Opaque identifierMode hides the `ch-{verseId}-{userId}` shape.
 *   - `normalizeChannelHubAccountProfile` enforces caps and drops
 *     disallowed optional fields.
 *   - Forbidden metadata keys (identifier/accountKind/recipe) are
 *     preserved from current profile, never client-overwritten.
 *   - changedFields[] reflects exactly the keys that diverged.
 */

process.env.SUPABASE_URL = process.env.SUPABASE_URL || "https://example.invalid";
process.env.SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY || "test_service_role_key_placeholder";

const {
  isChannelHubSubaccountScopedToVerse,
  normalizeChannelHubAccountProfile,
  serializeChannelHubAccount,
} = await import(
  "../verseArch/verseService.js"
);

const results = [];
let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (!condition) throw new Error(message || "Assertion failed");
}
function check(name, fn) {
  try {
    fn();
    results.push({ name, status: "PASS" });
    passed++;
  } catch (error) {
    results.push({ name, status: "FAIL", error: error.message });
    failed++;
  }
}

const creatorPolicy = {
  style: "creator_card",
  requiredFields: ["displayName", "pfp", "metadata.identifier"],
  optionalFields: ["banner", "bio", "links"],
  editableFields: ["displayName", "pfp", "banner", "bio", "links"],
  publicFields:   ["displayName", "pfp", "metadata.identifier", "banner", "bio", "links"],
  caps: { displayName: { max: 80 }, bio: { max: 400 }, links: { max: 6, labelMax: 60, urlMax: 300 } },
  metadata: { identifierMode: "default" },
  badges: { allowed: [], self_editable: [] },
  allowedAccountStyles: ["creator_card"],
};
const compactPolicy = {
  style: "discord_compact",
  requiredFields: ["displayName", "pfp", "metadata.identifier"],
  optionalFields: [],
  editableFields: ["displayName", "pfp"],
  publicFields:   ["displayName", "pfp", "metadata.identifier"],
  caps: { displayName: { max: 80 }, bio: { max: 400 }, links: { max: 6, labelMax: 60, urlMax: 300 } },
  metadata: { identifierMode: "default" },
  badges: { allowed: [], self_editable: [] },
  allowedAccountStyles: ["discord_compact"],
};
const anonymousPolicy = { ...creatorPolicy, metadata: { identifierMode: "opaque" } };
const badgePolicy = {
  ...creatorPolicy,
  badges: { allowed: ["owner", "mod"], self_editable: [] },
};

const richSubAccount = {
  id: 42,
  user_id: 9000,
  profiledata: {
    displayName: "Naym",
    pfp: "https://example.invalid/a.png",
    banner: "https://example.invalid/b.png",
    bio: "Bio text",
    links: [{ label: "Site", url: "https://example.invalid" }],
    metadata: { accountKind: "channel_hub_member", recipe: "channel_hub", identifier: "ch-7-9000" },
  },
};

// ── Serialization ──────────────────────────────────────────────────────

check("non-self viewer sees only publicFields under creator_card", () => {
  const out = serializeChannelHubAccount({
    subaccount: richSubAccount,
    membership: { role: "member", status: "active" },
    policy: creatorPolicy,
    viewerRole: "member",
    isSelf: false,
  });
  assert(out.displayName === "Naym", "displayName must always be public");
  assert(out.banner, "banner is in publicFields under creator_card");
  assert(out.bio === "Bio text", "bio is in publicFields under creator_card");
  assert(Array.isArray(out.links) && out.links.length === 1, "links should be public");
  assert(out.user_id === undefined, "non-self viewer must not see user_id");
});

check("non-self viewer under compact policy gets no banner/bio/links", () => {
  const out = serializeChannelHubAccount({
    subaccount: richSubAccount,
    membership: { role: "member", status: "active" },
    policy: compactPolicy,
    viewerRole: "member",
    isSelf: false,
  });
  assert(out.banner === undefined, "banner should be hidden under compact policy");
  assert(out.bio === undefined, "bio should be hidden under compact policy");
  assert(out.links === undefined, "links should be hidden under compact policy");
});

check("self viewer sees full surface including user_id", () => {
  const out = serializeChannelHubAccount({
    subaccount: richSubAccount,
    membership: { role: "member", status: "active" },
    policy: compactPolicy,
    viewerRole: "member",
    isSelf: true,
  });
  assert(out.user_id === 9000, "self viewer should see user_id");
  assert(out.bio === "Bio text", "self viewer should see bio even under compact policy");
  assert(out.banner !== undefined, "self viewer should see banner");
});

check("opaque identifierMode rewrites readable identifier", () => {
  const out = serializeChannelHubAccount({
    subaccount: richSubAccount,
    membership: { role: "member", status: "active" },
    policy: anonymousPolicy,
    viewerRole: "member",
    isSelf: false,
  });
  assert(out.metadata.identifier.startsWith("ch-anon-"), `opaque identifier should start with ch-anon-: ${out.metadata.identifier}`);
  assert(!out.metadata.identifier.includes("9000"), "opaque identifier must not leak userId");
});

check("owner badge is derived from verse ownership", () => {
  const out = serializeChannelHubAccount({
    verse: { owner_user_id: 9000 },
    subaccount: richSubAccount,
    membership: { role: "owner", status: "active" },
    policy: badgePolicy,
    viewerRole: "member",
    isSelf: false,
  });
  assert(Array.isArray(out.badges) && out.badges.includes("owner"), "owner badge should be present");
});

check("mod badge is derived from active moderator role", () => {
  const out = serializeChannelHubAccount({
    verse: { owner_user_id: 9999 },
    subaccount: richSubAccount,
    membership: { role: "moderator", status: "active" },
    policy: badgePolicy,
    viewerRole: "member",
    isSelf: false,
  });
  assert(out.badges.length === 1 && out.badges[0] === "mod", `expected mod badge: ${JSON.stringify(out.badges)}`);
});

check("owner badge supersedes mod badge", () => {
  const out = serializeChannelHubAccount({
    verse: { owner_user_id: 9000 },
    subaccount: richSubAccount,
    membership: { role: "admin", status: "active" },
    policy: badgePolicy,
    viewerRole: "member",
    isSelf: false,
  });
  assert(JSON.stringify(out.badges) === JSON.stringify(["owner"]), `owner should supersede mod: ${JSON.stringify(out.badges)}`);
});

check("badge policy filters derived badges", () => {
  const out = serializeChannelHubAccount({
    verse: { owner_user_id: 9000 },
    subaccount: richSubAccount,
    membership: { role: "owner", status: "active" },
    policy: { ...badgePolicy, badges: { allowed: ["mod"], self_editable: [] } },
    viewerRole: "member",
    isSelf: false,
  });
  assert(out.badges.length === 0, `owner badge should be filtered: ${JSON.stringify(out.badges)}`);
});

check("inactive membership returns no badges", () => {
  const out = serializeChannelHubAccount({
    verse: { owner_user_id: 9000 },
    subaccount: richSubAccount,
    membership: { role: "owner", status: "left" },
    policy: badgePolicy,
    viewerRole: "member",
    isSelf: false,
  });
  assert(Array.isArray(out.badges) && out.badges.length === 0, "inactive member should not carry badges");
});

// ── Normalization ──────────────────────────────────────────────────────

check("normalize applies caps and drops disallowed optional fields", () => {
  const current = { displayName: "Old", pfp: null, metadata: { identifier: "ch-7-9000" } };
  const patch = {
    displayName: "x".repeat(120), // gets truncated to 80
    bio: "y".repeat(800),         // dropped — bio not in optionalFields
    banner: "https://example.invalid/b.png", // dropped — banner not in compact policy
  };
  const out = normalizeChannelHubAccountProfile({ currentProfile: current, patch, policy: compactPolicy });
  assert(out.nextProfile.displayName.length === 80, "displayName cap = 80 chars");
  assert(out.nextProfile.bio === undefined, "bio dropped under compact policy");
  assert(out.nextProfile.banner === undefined, "banner dropped under compact policy");
  assert(out.changedFields.includes("displayName"), "changedFields must include displayName");
  assert(!out.changedFields.includes("banner"), "changedFields must not include banner when ignored");
});

check("normalize preserves forbidden metadata keys", () => {
  const current = {
    displayName: "Old",
    pfp: null,
    metadata: { identifier: "ch-7-9000", accountKind: "channel_hub_member", recipe: "channel_hub" },
  };
  const patch = {
    metadata: { identifier: "ch-forged", accountKind: "rogue", recipe: "hijack", mood: "calm" },
  };
  const out = normalizeChannelHubAccountProfile({ currentProfile: current, patch, policy: creatorPolicy });
  assert(out.nextProfile.metadata.identifier === "ch-7-9000", "identifier must not be overwritten");
  assert(out.nextProfile.metadata.accountKind === "channel_hub_member", "accountKind must not be overwritten");
  assert(out.nextProfile.metadata.recipe === "channel_hub", "recipe must not be overwritten");
  assert(out.nextProfile.metadata.mood === "calm", "variant metadata key should pass through");
});

check("normalize flags media + links changes separately", () => {
  const current = {
    displayName: "Naym",
    pfp: null,
    banner: null,
    links: [],
    metadata: { identifier: "ch-7-9000" },
  };
  const patch = {
    pfp: "https://example.invalid/a.png",
    links: [{ label: "site", url: "https://example.invalid" }],
  };
  const out = normalizeChannelHubAccountProfile({ currentProfile: current, patch, policy: creatorPolicy });
  assert(out.mediaChanged === true, "pfp change must set mediaChanged");
  assert(out.linksChanged === true, "links change must set linksChanged");
  assert(out.changedFields.includes("pfp"), "changedFields must include pfp");
  assert(out.changedFields.includes("links"), "changedFields must include links");
});

check("normalize returns no-op when nothing changed", () => {
  const current = { displayName: "Naym", pfp: null, metadata: { identifier: "ch-7-9000" } };
  const out = normalizeChannelHubAccountProfile({ currentProfile: current, patch: { displayName: "Naym" }, policy: compactPolicy });
  assert(out.changedFields.length === 0, "changedFields must be empty for unchanged value");
});

check("normalize drops unsafe media and link URLs", () => {
  const current = { displayName: "Naym", pfp: null, banner: null, links: [], metadata: { identifier: "ch-7-9000" } };
  const out = normalizeChannelHubAccountProfile({
    currentProfile: current,
    patch: {
      pfp: "javascript:alert(1)",
      banner: "data:text/html,<svg>",
      links: [
        { label: "bad", url: "javascript:alert(1)" },
        { label: "ok", url: "https://example.invalid/safe" },
      ],
    },
    policy: creatorPolicy,
  });
  assert(out.nextProfile.pfp === null, "unsafe pfp must not persist");
  assert(out.nextProfile.banner === null, "unsafe banner must not persist");
  assert(out.nextProfile.links.length === 1, "only safe link should remain");
  assert(out.nextProfile.links[0].url === "https://example.invalid/safe", "safe link URL should remain");
});

check("serializer strips legacy unsafe URLs before projection", () => {
  const out = serializeChannelHubAccount({
    subaccount: {
      id: 43,
      user_id: 9001,
      profiledata: {
        displayName: "Unsafe",
        pfp: "javascript:alert(1)",
        banner: "data:text/html,<svg>",
        links: [
          { label: "bad", url: "javascript:alert(1)" },
          { label: "ok", url: "/safe-profile" },
        ],
        metadata: { identifier: "ch-7-9001" },
      },
    },
    membership: { role: "member", status: "active" },
    policy: creatorPolicy,
    viewerRole: "member",
    isSelf: false,
  });
  assert(out.pfp === null, "unsafe pfp should be hidden");
  assert(out.banner === null, "unsafe banner should be hidden");
  assert(out.links.length === 1 && out.links[0].url === "/safe-profile", "unsafe links should be filtered");
});

check("deactivated read scope helper rejects cross-verse subaccounts", () => {
  assert(isChannelHubSubaccountScopedToVerse({
    verseId: 7,
    subaccount: { id: 42, verse_id: 7 },
    membership: null,
  }) === true, "same-verse subaccount row should pass");
  assert(isChannelHubSubaccountScopedToVerse({
    verseId: 7,
    subaccount: { id: 42, verse_id: 8 },
    membership: null,
  }) === false, "different verse_id should fail");
  assert(isChannelHubSubaccountScopedToVerse({
    verseId: 7,
    subaccount: { id: 42, user_id: 9000, verse_id: 7 },
    membership: { verse_id: 7, user_id: 9000, subaccount_id: 42 },
  }) === true, "consistent historical membership should pass");
  assert(isChannelHubSubaccountScopedToVerse({
    verseId: 7,
    subaccount: { id: 42, user_id: 9000, verse_id: 8 },
    membership: { verse_id: 7, user_id: 9000, subaccount_id: 42 },
  }) === false, "historical membership cannot override a foreign subaccount Verse");
});

// ── Moderation redaction (§7.8) ─────────────────────────────────────────

const flaggedSubAccount = {
  id: 84,
  user_id: 9001,
  profiledata: {
    displayName: "Flagged Name",
    pfp: "https://example.invalid/p.png",
    banner: "https://example.invalid/b.png",
    bio: "Flagged bio",
    links: [{ label: "site", url: "https://example.invalid" }],
    metadata: { accountKind: "channel_hub_member", recipe: "channel_hub", identifier: "ch-7-9001" },
  },
  moderation_state: {
    bio:    { status: "under_review" },
    links:  { status: "blocked" },
    banner: { status: "flagged" },
  },
};

check("non-mod non-self viewer gets flagged fields redacted to empty", () => {
  const out = serializeChannelHubAccount({
    subaccount: flaggedSubAccount,
    membership: { role: "member", status: "active" },
    policy: creatorPolicy,
    viewerRole: "member",
    isSelf: false,
  });
  assert(out.bio === "", `bio should be redacted: got ${JSON.stringify(out.bio)}`);
  assert(Array.isArray(out.links) && out.links.length === 0, "links should be redacted");
  assert(out.banner === null, `banner should be redacted: got ${out.banner}`);
  assert(out.moderation && out.moderation.bio?.status === "under_review", "moderation snapshot must surface");
  assert(out.moderation.links?.status === "blocked", "links moderation flag must surface");
});

check("moderator viewer sees flagged content alongside moderation snapshot", () => {
  const out = serializeChannelHubAccount({
    subaccount: flaggedSubAccount,
    membership: { role: "mod", status: "active" },
    policy: creatorPolicy,
    viewerRole: "mod",
    isSelf: false,
  });
  assert(out.bio === "Flagged bio", "moderator should see real bio");
  assert(Array.isArray(out.links) && out.links.length === 1, "moderator should see real links");
  assert(out.banner, "moderator should see real banner");
  assert(out.moderation && out.moderation.bio?.status === "under_review", "moderation snapshot still surfaces");
});

check("self viewer sees own flagged content + moderation snapshot", () => {
  const out = serializeChannelHubAccount({
    subaccount: flaggedSubAccount,
    membership: { role: "member", status: "active" },
    policy: creatorPolicy,
    viewerRole: "member",
    isSelf: true,
  });
  assert(out.bio === "Flagged bio", "self should see own bio");
  assert(out.moderation.bio?.status === "under_review", "self should see moderation snapshot to resolve");
});

// ── parking3 §15.7: extraFields[] ────────────────────────────────────

const extraFieldsPolicy = {
  ...creatorPolicy,
  extraFields: [
    { key: "team_handle", label: "Team", type: "text",  editable: true,  public: true },
    { key: "favorite_color", label: "Color", type: "chip", editable: true, public: false },
    { key: "homepage", label: "Homepage", type: "url", editable: true, public: true },
  ],
};

const subAccountWithExtras = {
  id: 77,
  user_id: 9001,
  profiledata: {
    displayName: "Naym",
    pfp: "https://example.invalid/a.png",
    metadata: {
      accountKind: "channel_hub_member",
      recipe: "channel_hub",
      identifier: "ch-7-9001",
      team_handle: "@design-ops",
      favorite_color: "amber",
      homepage: "https://naym.example.com",
    },
  },
};

check("extraFields[] expose public metadata to non-self viewers", () => {
  const out = serializeChannelHubAccount({
    subaccount: subAccountWithExtras,
    membership: { role: "member", status: "active" },
    policy: extraFieldsPolicy,
    viewerRole: "member",
    isSelf: false,
  });
  assert(out.metadata.team_handle === "@design-ops", "public extra text should appear");
  assert(out.metadata.homepage === "https://naym.example.com", "public url extra should appear");
  assert(out.metadata.favorite_color === undefined, "private extra must be hidden for non-self");
});

check("extraFields[] always expose private metadata to self viewer", () => {
  const out = serializeChannelHubAccount({
    subaccount: subAccountWithExtras,
    membership: { role: "member", status: "active" },
    policy: extraFieldsPolicy,
    viewerRole: "member",
    isSelf: true,
  });
  assert(out.metadata.team_handle === "@design-ops", "self should see text extra");
  assert(out.metadata.favorite_color === "amber", "self should see private extra");
});

check("extraFields[] strip unsafe URL extras", () => {
  const unsafeSub = {
    ...subAccountWithExtras,
    profiledata: {
      ...subAccountWithExtras.profiledata,
      metadata: {
        ...subAccountWithExtras.profiledata.metadata,
        homepage: "javascript:alert(1)",
      },
    },
  };
  const out = serializeChannelHubAccount({
    subaccount: unsafeSub,
    membership: { role: "member", status: "active" },
    policy: extraFieldsPolicy,
    viewerRole: "member",
    isSelf: false,
  });
  assert(out.metadata.homepage === null, "unsafe url extra should be null after normalization");
});

check("normalize honors extraFields allowlist for metadata writes", () => {
  const result = normalizeChannelHubAccountProfile({
    currentProfile: {
      displayName: "Naym",
      pfp: "https://example.invalid/a.png",
      metadata: {
        identifier: "ch-7-9001",
        accountKind: "channel_hub_member",
        recipe: "channel_hub",
      },
    },
    patch: {
      metadata: {
        team_handle: "@new-handle",
        not_allowed_key: "should-be-dropped",
      },
    },
    policy: extraFieldsPolicy,
  });
  assert(result.nextProfile.metadata.team_handle === "@new-handle", "declared extra should write");
  assert(result.nextProfile.metadata.not_allowed_key === undefined, "undeclared metadata key must be dropped");
  assert(result.changedFields.includes("metadata"), "metadata change should be flagged");
});

check("normalize url extra normalizes unsafe input to null", () => {
  const result = normalizeChannelHubAccountProfile({
    currentProfile: {
      displayName: "Naym",
      pfp: "https://example.invalid/a.png",
      metadata: { identifier: "ch-7-9001", accountKind: "channel_hub_member", recipe: "channel_hub" },
    },
    patch: { metadata: { homepage: "javascript:alert(1)" } },
    policy: extraFieldsPolicy,
  });
  assert(result.nextProfile.metadata.homepage === null, "unsafe url should normalize to null on write");
});

for (const r of results) {
  const tag = r.status === "PASS" ? "✓" : "✗";
  console.log(`${tag} ${r.name}${r.error ? `\n    ${r.error}` : ""}`);
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
