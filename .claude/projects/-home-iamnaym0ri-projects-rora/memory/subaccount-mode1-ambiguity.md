---
name: subaccount-mode1-ambiguity
description: All self-verses share versetype 'aesthetic_club'; Mode-1 subaccount lookup (versetype-only, no verseId) is unsafe — always thread verseId
metadata:
  type: project
---

Every self-verse (reader/editorial, hybrid_club, hero-image, etc.) is stored with `verses.template_key = 'aesthetic_club'`, and so is its `verse_sub_accounts.versetype`. The recipe lives in `compiled_payload.manifest` (`manifest.recipe.id`, e.g. "reader"; `manifest.verseType` is the literal string `"self_verse"`), NOT in template_key. So one user accumulates one subaccount PER self-verse instance, all keyed `versetype='aesthetic_club'` (a power user had 17).

Consequence: `verseModel.fetchSubAccountUser(userId, verseType)` **Mode-1** (no verseId) does `WHERE user_id AND versetype` → many rows for self-verse types. Before the 2026-06-27 fix `.maybeSingle()` threw `PGRST116` ("multiple rows") → **500** on every legacy Mode-1 caller (tracker, watch, feed events, getMessages, profile). A verseType with 0 matching rows (e.g. the manifest's `self_verse`/`reader`) returned null → **404 "No subaccount found for verseType"** — the symptom the user hit clicking pfp/account on reader verses.

Rules:
- **Self-verses MUST resolve the subaccount via Mode-2** = pass `verseId`; the lookup then goes membership→subaccount_id and ignores versetype. Predefined verses (aesthetics/anime/tech/car) have exactly 1 row per (user, versetype) so Mode-1 is safe for them only.
- Mode-1 is now hardened to return null + warn on multiple matches instead of throwing (no wrong-instance guess). Graceful, but the endpoint still won't work — the real fix is threading verseId from the frontend (every runtime call already knows it via `useVerse().verseId`).
- Diagnostic pattern that nailed this: drive the real handlers with a mock req/res against live Supabase (read-only probe under scripts/probes) rather than guessing from code.

Relates to [[self-verse-verification-gap]] (no-DB contracts let wrong-scope bugs ship) and [[self-verse-recipe-construction-plan]] (aesthetic_club = base template, not a recipe).
