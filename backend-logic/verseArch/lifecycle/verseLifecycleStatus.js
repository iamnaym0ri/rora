// =====================================================================
// Verse lifecycle — status vocabulary (Translation Layer V2, workstream A)
// =====================================================================
//
// `verses.status` is a plain `text` column: NOT NULL, DEFAULT 'active', with
// NO check constraint, enum type or domain (A0 recon, 2026-08-18). Every value
// below is therefore writable with no DDL — this module is the single place the
// vocabulary is written down, not a schema.
//
// Two independent families already existed before this module:
//
//   BIRTH (ID-first, Gate G / D-028) — `provisioning`, `failed`. Hidden while a
//   Verse is being born. Owned by `configCore/idFirstFinalize.js`; a creation
//   path legitimately READS its own `provisioning` row, so these are NOT
//   terminal and are NOT filtered by the model-layer default.
//
//   TERMINAL — a Verse that has left circulation. `archived` was already in
//   production (verse 208) and already named by `fetchDiscoverUserVerses`'s
//   exclusion list alongside the never-used `deleted` / `removed`. V2 adds
//   `discarded`.
//
// ARCHIVED vs DISCARDED — both terminal, both hidden, same mechanism. The
// difference is intent, and it is the reason `discarded` is a distinct value
// rather than a boolean column (which would have needed a migration):
//
//   archived  — the owner chose to put it away. Restorable, and it appears in
//               the owner's archived list.
//   discarded — the platform threw it away: a failed generation, or the Verse a
//               reroll replaced. Never restorable by the owner, never listed,
//               and never named as a concept in the product surface.
//
// Nothing here hard-deletes. V2 has no hard delete at all.

export const VERSE_STATUS = Object.freeze({
  ACTIVE: "active",
  ARCHIVED: "archived",
  DISCARDED: "discarded",
});

// Every status that means "this Verse must not resolve, list, or serve".
// `deleted` / `removed` are carried from the pre-existing discovery exclusion
// list: no code writes them and no row holds them, but a read path that honours
// four of the five and leaks the fifth is worse than useless.
export const TERMINAL_VERSE_STATUSES = Object.freeze([
  "archived",
  "discarded",
  "deleted",
  "removed",
]);

// The ID-first birth statuses, restated here ONLY so the two families can be
// reasoned about in one place. `idFirstFinalize.js` remains their authority.
export const HIDDEN_BIRTH_STATUSES = Object.freeze(["provisioning", "failed"]);

// PostgREST `in` list literal, e.g. `("archived","discarded",…)`. Built from the
// array so the filter and the vocabulary can never drift apart.
export const TERMINAL_STATUS_IN_LIST =
  `(${TERMINAL_VERSE_STATUSES.map((s) => `"${s}"`).join(",")})`;

export function isTerminalVerseStatus(status) {
  return TERMINAL_VERSE_STATUSES.includes(String(status || "").trim().toLowerCase());
}

export function isActiveVerseStatus(status) {
  return String(status || "").trim().toLowerCase() === VERSE_STATUS.ACTIVE;
}
