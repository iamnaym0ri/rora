// PHASE 11UX Phase 3 — pure contract tests for the recipe-system slices
// added in Phase 3: Design Primitive v1, mode/variant separation, and
// the per-pair starter defaults.
//
// These run with `node backend-logic/tests/channelHubPhase3Contracts.mjs`.
// Pure compile tests; no DB I/O, no HTTP. The compiler is the source of
// truth — these assertions lock the contract that "two Verses on the
// same recipe + different variants/designProfile differ structurally
// and visually" without needing the full Playwright runtime up.

const { compileVersePayload } = await import("../verseArch/templateCompiler/compiler.cjs");

let passed = 0;
let failed = 0;
const failures = [];

function assert(label, value) {
  if (value === true) {
    passed += 1;
    return;
  }
  failed += 1;
  failures.push(`✗ ${label}`);
}

function baseConfig(overrides = {}) {
  return {
    name: "Test Verse",
    slug: "test-verse",
    tone: "intimate",
    privacy: "public",
    archetype: "chat_community",
    styleProfile: "dense_command",
    hero: { type: "palette", value: "#7c5cff" },
    features: { boards: false, chat_room: true, discovery_rail: false, gathering: false },
    recipe: "channel_hub",
    ...overrides,
  };
}

// ─── Design Primitive v1 ────────────────────────────────────────────────

// 1. Compiler emits resolved designTokens on the manifest runtime.
{
  const r = compileVersePayload("aesthetic_club", baseConfig(), { verseId: 1 });
  assert("design: compile valid (baseline)", r.valid === true);
  const tokens = r.payload?.manifest?.runtime?.designTokens || null;
  assert("design: runtime.designTokens emitted", tokens != null && typeof tokens.accent === "string");
  assert("design: density token present", typeof tokens.densityRow === "string");
  assert("design: typography token present", typeof tokens.fontBody === "string");
}

// 2. Two Verses on same recipe with different designProfile differ visually.
{
  const a = compileVersePayload("aesthetic_club", baseConfig({
    designProfile: { palette: "rora_teal", surface: "midnight", density: "compact" },
  }), { verseId: 10 });
  const b = compileVersePayload("aesthetic_club", baseConfig({
    designProfile: { palette: "sunset", surface: "dawn", density: "spacious" },
  }), { verseId: 11 });
  assert("design: both verses compile", a.valid && b.valid);
  const ta = a.payload.manifest.runtime.designTokens;
  const tb = b.payload.manifest.runtime.designTokens;
  assert("design: two verses differ in accent",       ta.accent !== tb.accent);
  assert("design: two verses differ in bgBase",       ta.bgBase !== tb.bgBase);
  assert("design: two verses differ in densityRow",   ta.densityRow !== tb.densityRow);
}

// 3. Invalid design controls are dropped with explicit warnings.
{
  const r = compileVersePayload("aesthetic_club", baseConfig({
    designProfile: {
      palette: "DOES_NOT_EXIST",        // not in allowed enum
      accent:  "not-a-hex",             // not #RRGGBB
      banner:  "javascript:alert(1)",   // not http(s)
      surface: "INVALID",
      density: "INVALID",
    },
  }), { verseId: 20 });
  assert("design: invalid controls still produce a valid compile", r.valid === true);
  const warnings = r.warnings || [];
  assert("design: palette warning emitted",  warnings.some((w) => /palette/.test(w)));
  assert("design: accent warning emitted",   warnings.some((w) => /accent/.test(w)));
  assert("design: banner warning emitted",   warnings.some((w) => /banner/.test(w)));
  assert("design: surface warning emitted",  warnings.some((w) => /surface/.test(w)));
  assert("design: density warning emitted",  warnings.some((w) => /density/.test(w)));
  // None of the invalid values should appear in the resolved tokens.
  const tokens = r.payload.manifest.runtime.designTokens;
  assert("design: invalid accent dropped — token uses palette default", tokens.accent === "#3DD1B3" || /^#[0-9A-Fa-f]{6}$/.test(tokens.accent));
  const profile = r.payload.manifest.recipe.designProfile || {};
  assert("design: invalid palette not in resolved profile", profile.palette === undefined);
  assert("design: invalid surface not in resolved profile", profile.surface === undefined);
}

// 4. Custom accent (valid hex) overrides palette accent in the token map.
{
  const r = compileVersePayload("aesthetic_club", baseConfig({
    designProfile: { palette: "rora_teal", accent: "#FF00AA" },
  }), { verseId: 30 });
  assert("design: accent override valid hex", r.valid === true);
  assert("design: custom accent reaches tokens", r.payload.manifest.runtime.designTokens.accent === "#FF00AA");
}

// ─── Mode / Variant separation ──────────────────────────────────────────

// 5. The five required (mode, variant) pairs all compile.
{
  const pairs = [
    { variant: "public_community",    expectedMode: "large"  },
    { variant: "private_club",        expectedMode: "medium" },
    { variant: "creator_fan_hub",     expectedMode: "large"  },
    { variant: "friend_group",        expectedMode: "small"  },
    { variant: "study_project_group", expectedMode: "medium" },
  ];
  for (const { variant, expectedMode } of pairs) {
    const r = compileVersePayload("aesthetic_club", baseConfig({ variant }), { verseId: 100 });
    assert(`variant ${variant}: compile valid`, r.valid === true);
    const rec = r.payload.manifest.recipe;
    assert(`variant ${variant}: mode is '${expectedMode}'`, rec.mode && rec.mode.key === expectedMode);
    assert(`variant ${variant}: variant carry-through`, rec.variant && rec.variant.key === variant);
  }
}

// 6. Variant defaults differ structurally — Friend Group is one room,
//    Public Community is many; channels-per-room differs.
{
  const friend = compileVersePayload("aesthetic_club", baseConfig({ variant: "friend_group" }), { verseId: 200 });
  const pub    = compileVersePayload("aesthetic_club", baseConfig({ variant: "public_community" }), { verseId: 201 });
  const friendRooms = friend.payload.manifest.recipe.starterStructure.chatrooms;
  const pubRooms    = pub.payload.manifest.recipe.starterStructure.chatrooms;
  assert("variant friend_group: starter has 1 room",  friendRooms.length === 1);
  assert("variant public_community: starter has 3 rooms", pubRooms.length === 3);
  const friendChs = friendRooms.reduce((s, r) => s + r.channels.length, 0);
  const pubChs    = pubRooms.reduce((s, r) => s + r.channels.length, 0);
  assert("variant public_community has more channels than friend_group", pubChs > friendChs);
}

// 7. Variant settings cannot silently change mode — Friend Group can't
//    silently become Large/Public Community via a mode override.
{
  const r = compileVersePayload("aesthetic_club", baseConfig({
    variant: "friend_group",
    mode: "large",
  }), { verseId: 300 });
  assert("variant cannot change mode: friend_group + large still compiles", r.valid === true);
  assert("variant cannot change mode: actual mode stays small",
    r.payload.manifest.recipe.mode.key === "small");
  const warning = (r.warnings || []).some((w) => /mode 'large'.*friend_group/.test(w));
  assert("variant cannot change mode: explicit warning emitted", warning === true);
}

// 8. Two Verses on the same recipe with different variants render
//    distinct suggested clusters AND distinct token accents.
// Channel Hub v2 variant pass — suggestions are now consumed from the
// canonical renderer-agnostic surface `manifest.recipe.suggestedChannelsResolved`
// so variants that don't emit `channelList` (friend_group → bottomTabs,
// creator_fan_hub → channelPills) still surface their cluster. The renderer
// blocks read the same array via `props.data.suggestedChannels`, which is
// asserted separately below.
{
  const friend = compileVersePayload("aesthetic_club", baseConfig({ variant: "friend_group" }), { verseId: 400 });
  const club   = compileVersePayload("aesthetic_club", baseConfig({ variant: "creator_fan_hub" }), { verseId: 401 });
  const friendResolved = friend.payload.manifest.recipe.suggestedChannelsResolved || [];
  const clubResolved   = club.payload.manifest.recipe.suggestedChannelsResolved || [];
  const friendSlugs = friendResolved.map((s) => s.slug).sort();
  const clubSlugs   = clubResolved.map((s) => s.slug).sort();
  assert("variants: suggested-cluster slugs differ", JSON.stringify(friendSlugs) !== JSON.stringify(clubSlugs));
  assert("variants: friend_group cluster includes 'plans'", friendSlugs.includes("plans"));
  assert("variants: creator_fan_hub cluster includes 'fan-art'", clubSlugs.includes("fan-art"));
  // Renderer-agnostic check: whichever channel-nav block the variant emits
  // (channelList / channelTopTabs / channelPills / bottomTabs) must carry
  // the same suggestion list as the canonical resolved surface.
  const friendNav = friend.payload.routes.messages.features.find((f) =>
    ["channelList", "channelTopTabs", "channelPills", "bottomTabs"].includes(f.type),
  );
  const clubNav = club.payload.routes.messages.features.find((f) =>
    ["channelList", "channelTopTabs", "channelPills", "bottomTabs"].includes(f.type),
  );
  assert("variants: friend_group nav block carries suggestions", Array.isArray(friendNav?.props?.data?.suggestedChannels) && friendNav.props.data.suggestedChannels.some((s) => s.slug === "plans"));
  assert("variants: creator_fan_hub nav block carries suggestions", Array.isArray(clubNav?.props?.data?.suggestedChannels) && clubNav.props.data.suggestedChannels.some((s) => s.slug === "fan-art"));
  const friendAccent = friend.payload.manifest.runtime.designTokens.accent;
  const clubAccent   = club.payload.manifest.runtime.designTokens.accent;
  assert("variants: design accents differ", friendAccent !== clubAccent);
}

// 9. allowedDesignControls reaches the manifest so the design sheet can
//    enumerate options without re-reading the recipe definition.
{
  const r = compileVersePayload("aesthetic_club", baseConfig(), { verseId: 500 });
  const allow = r.payload.manifest.recipe.allowedDesignControls;
  assert("controls: allowedDesignControls present",         allow != null);
  assert("controls: palette enum present",                  Array.isArray(allow.palette) && allow.palette.length > 0);
  assert("controls: accent declared as hex validator",      allow.accent && allow.accent.type === "hex");
  assert("controls: banner declared as url validator",      allow.banner && allow.banner.type === "url");
  assert("controls: density enum includes 'compact'",       Array.isArray(allow.density) && allow.density.includes("compact"));
}

// ─── Report ─────────────────────────────────────────────────────────────
const total = passed + failed;
console.log(`Channel Hub Phase 3 design/mode/variant contract — ${passed}/${total} passed`);
if (failed) {
  console.error("");
  failures.forEach((line) => console.error(`  ${line}`));
  console.error("");
  process.exit(1);
}
