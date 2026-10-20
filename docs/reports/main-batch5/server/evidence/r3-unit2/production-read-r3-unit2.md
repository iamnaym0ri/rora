# Round 3, unit 2: production read (read-only, 2026-10-20)

This read ran in a `READ ONLY` transaction (`transaction_read_only` = `on`).

**Description locations, over the 63 active Verses** (android audit #485):

| Location | Verses holding a description |
|---|---|
| feed hero `ui.description` | 0 |
| `compiled_payload.description` | 0 |
| `manifest.description` | 0 |
| `manifest.recipe.description` | 0 |
| showcase description that differs from the surface description | **18** (for example 158, 230–236) |

The Verse preview reads `showcase.description || surface.description || (Rora's) built-in` (`verseArch/verseService.js` buildVersePreviewPayload). The card rule now matches it (`roraArch/contracts/verseOwnDescription.js`).
