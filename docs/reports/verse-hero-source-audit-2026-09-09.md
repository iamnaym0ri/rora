# Verse hero source lookup

Date: 2026-09-09

## Conclusion

The original Pinterest/source links were not found in the checked database records. Internet searches for the stored filenames did not establish a verified source match. The correct status for these four hero images remains **reuse rights unverified**, not **proven non-reusable**.

Their current delivery restriction comes from Rora's missing-review rule for independent assets. No image-specific reuse prohibition was established by this investigation, and no image-specific permission was established either.

## Database evidence

All queries ran in read-only transactions. No records or delivery permissions were changed.

| Verse | Stored hero path under `rora-media` | Stored background path | Original source/permission evidence |
| --- | --- | --- | --- |
| Aesthetic | `verse/aesthetics/displayImages/AestheticHero.jpg` | `verse/aesthetics/displayImages/AestheticBackGrnd.jpg` | Not found |
| Anime | `verse/anime/displayImages/AnimeHero.jpg` | `verse/anime/displayImages/AnimeBackGrnd.jpg` | Not found |
| Car | `verse/car/displayImages/CarHero.jpg` | `verse/car/displayImages/CarBackGrnd.jpg` | Not found |
| Tech | `verse/tech/displayImages/TechHero.jpg` | `verse/tech/displayImages/TechBackGrnd.jpg` | Not found |

For all four heroes:

- `verse_metadata.hero_image_url` and `hero_background_url` are null. `assets.heroPath` and `assets.backgroundPath` contain the Rora object keys listed above, rather than original-source URLs. The fallback configuration contains local `/defaults/` paths.
- `owned_media_objects.legacy_urls` is empty. Its provenance value is `historical-inventory-classified:2026-09-08/verse-display-asset`, an inventory classification rather than a creator or license record.
- There is no matching `media_delivery_reviews` row: no recorded rights basis, evidence reference, or review expiry.
- `storage.objects.user_metadata` is empty. The object metadata contains file size, content type, ETag, and storage timestamps, with no original Pin/source URL.
- Exact hero/background path lookups found no matching `verse_seed_assets`, `verse_builder_feature_sources`, or `verse_resources` source records.
- The seed-asset catalog contains 3,340 records, but none identified Pinterest through the checked source-platform, source-URL, or source-page-URL fields.

The backend constructs browser-facing media URLs from those object keys. Such a Rora delivery URL identifies Rora's stored copy; it does not identify the website or creator from which the image was downloaded.

## Project-file and web checks

The original local fallback files `grunge.jpg`, `anime.jpg`, `car.jpg`, and `tech.jpg` contain no detected embedded HTTP URLs or source/credit markers. They have different byte sizes from the stored hero objects, so their appearance was not treated as proof of an exact match to the production heroes.

Web searches used the exact stored names `AestheticHero.jpg`, `AnimeHero.jpg`, `CarHero.jpg`, and `TechHero.jpg`. Generic name collisions appeared, including an Arduino rendering project named TechHero and a fashion editorial using CarHero. A filename collision does not establish that either is Rora's source. No returned page was accepted as a verified creator or licensing record for the Rora files. These were text searches, not a completed reverse-image identification of the stored originals.

Pinterest's [copyright guidance](https://help.pinterest.com/en/article/copyright) says that permission may need to come from the copyright holder and that Pinterest cannot identify the copyright owner of a given Pin. Its [Terms of Service](https://policy.pinterest.com/en/terms-of-service) also address content ownership, user-content licensing, and uploaders' responsibility to have rights. Those general documents do not identify the creator or establish the applicable permission for these four particular files.

## What would resolve the uncertainty

An original Pin/source-page link, a creator/license record, or a reliable visual identification of the actual stored image is still needed. Once a source is identified, review the permission covering Rora's intended website display, any attribution requirements, and any restrictions on commercial use or modification. A source link alone is identification evidence, not automatically permission.

The owner selected keeping the original images. They have not been replaced, reclassified, or made publicly deliverable by this audit. The already committed UX fixes for the terms flash and cache-progress notices are separate from this unresolved source review.
