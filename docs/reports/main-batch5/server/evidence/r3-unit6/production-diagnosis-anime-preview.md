# Android #513: `/verses/preview/anime` 404, read-only diagnosis (2026-10-20)

The database read ran in a `READ ONLY` transaction (`transaction_read_only` = `on`). Nothing was written.

| Fact | Read |
|---|---|
| Slug resolution | `anime` resolves to Verse **3**: `active`, `invite_only`, `is_predefined` true, no owner, **0 active recipe instances**. The same holds for `tech` (2) and `car` (4). `aesthetics` (1) is `public`. |
| First generation | Verse 3 is in `FIRST_GENERATION_VERSES` with no recipe, so `getVersePreview` treats it as invite-only first generation. |
| Account 30 (the Android observer) | Personas: `aesthetics` (1) only. Memberships: Verse 1 only. **No Anime persona or membership.** |
| Account 28 (iPhone) | Personas and memberships in 1, 2, 3 and 4 (Tech, Anime and Car member). |
| Containment | None on Verses 1–4. |

**Cause:** the slug lookup succeeded. `versePreviewAccess` answered **`denied`** for a signed-in non-member of an invite-only/first-generation Verse (no invite), and `getVersePreview` turned `denied` into **404 "Verse not found"**.

**The same branch also answered 404** to every non-member preview of an invite-only Verse. So the preview's **Request to join** (B5-3.04.3) could never be reached from the Library.
