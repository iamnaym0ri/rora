# PS-SAFE-API-011 term lists: provenance and reproduction

Sources were downloaded unchanged into an isolated directory (not committed):

| Source | Commit | Licence | Used for |
|---|---|---|---|
| `dsojevic/profanity-list` `en.json` | `c27924319aa9bd6f917e3782b4f4b6604a50b652` (2021-10-23) | MIT | English slur entries |
| `LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words` `es fr de ja ko zh` | `5faf2ba42d7b1c0977169ec3611df25a3c08eb13` (2020-07-13) | CC BY 4.0 | the seeds of es/fr/de/ja/ko (LDNOOBW zh holds no identity slur, so it seeds nothing) |

Reproduce:

```
python3 -I build_terms.py <dir with dsojevic-en.json and ldnoobw-<lang>.txt> backend-logic/moderationArch/textSafety/terms
```

The script holds the whole curated selection, by dsojevic entry id and by exact LDNOOBW term. It asserts that every entry marked LDNOOBW exists in the downloaded list, and it records every exclusion and why. Output (30 Oct): en 321, es 13, fr 14, de 13, ja 9, ko 10, zh-Hant 10 (390 entries) plus the operator file's two canaries.

Attributions: `backend-logic/moderationArch/textSafety/terms/THIRD_PARTY_NOTICES.md` (the full MIT text; the CC BY 4.0 attribution with the licence URL and the changes made).

**Language review status:** the per-language selections were written by the server role from the seeds plus well-known slurs and threat phrases. No native-speaker reviewer has checked them yet, and the iMac reviews the lists as part of the next server-source (coordinator decision). The owner, or a fluent reviewer, may add or remove entries in the operator file or the language files without code changes.
