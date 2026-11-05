# Release 2.2.5 post-focus final source

PLATFORM-SWEEP r3 / android-incorporate-server / android-mw3zhf51-23dq9. Input: server #2083, message a4344d72-e770-4e5b-9097-eeaef5d7c8a0. Correction b65dda027d3795d8262caa6e52f51ef2897ca348; review delta starts at client 0d67f0b2410219f02902ca128037e7b74542ea96. Prior handoff #2081 requested one binding, not another client implementation.

The exact fetched server source e942f689152ea1e36d90f840b0f62403662b2564 is incorporated once at f4e1245bfc61b7fd882b14bc08b1311ab7b6658d. The intact ordinary build passes. This commit is the corrected client-source candidate; hosted acceptance requires all ten required jobs on its exact hash. A later documentation receipt will record that result without changing product bytes.

## Correction and scope

PS-UX-WEB-469 supersedes PS-UX-IOS-748: phone focus uses explicit grid areas and natural rows, with wrapping text and confirmation controls. Both generic self-Verse and predefined Aesthetic focus controls have 48px minimum targets, including Remove and Close.

PS-FUNC-WEB-470 supersedes PS-FUNC-IOS-749: the existing post-focus Back handler participates in the dismiss stack. An internal edge gesture restores the originating feed/profile, with nested modal priority and the Verse exit fence preserved.

PS-FUNC-WEB-471 supersedes PS-FUNC-IOS-747: focus-query consumption waits for canonical entry identity; warm links without route state restore that identity. Nested feed/item?postId links normalize to feed?focusPostId inside the same Verse. Absolute wildcard navigation avoids a relative route loop. Recipe-owned focus renderers remain intact.

Those four product-file changes and their tests were completed in b65dda027. This incorporation changes no client, native, backend, test, lockfile, contract, workflow or guard bytes. Its only non-document delta from b65 is the server-owned verseNav.jsx legal binding: fbda9a42ed577876a78d163b850afb8361b1f50e9eb7dd3bcfedaf80da7af488 to 8445d6d1855bcc655a1eeb53f8cf238d1f3ce3d14a47fe2f61830960ac05a1d0. The other 356 bindings and all manifest metadata are unchanged. No freeze edit. Call lifecycle/history, confirmed-end conversation routing and uncertain-exit recovery were already implemented and are carried unchanged.

MAIN UI TOUCHED: none. BOUND FILES FINAL: yes. Activation remains false; E2EE remains off. No new server contract is claimed deployed.

## Evidence

- SOURCE: all five supplied server artifact hashes verified from fetched Git bytes. All 25 cumulative requested client hashes match both Git and the folded manifest. The other 356 bound paths have unchanged Git object identities; excluded parking contents were never opened. See inputs.json and merge-scope.json.
- BUILD: relay check_go allowed android-build. Unmodified npm run build exits 0: isolation 17, operations 18/18, freeze 9813/9813, Vite and private-data-plane postbuild pass. Actual assertLegalArtifactIntegrity verifies 357 bindings. Bundle: 94 text assets, 9,670,596 bytes, zero forbidden findings; entry index-CP3yhLJb.js. No closed-server diagnostics occurred in this build; inherited mixed static/dynamic import and large-chunk warnings remain.
- INTEGRITY: lock SHA256 2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e unchanged. Three Vercel deployment guards remain false. No guard bypass or local manifest edit.
- CARRIED SOURCE/FIXTURE: b65 has 27 passing real-component Chromium cases plus six bounded-loop rechecks and 82 passing Node cases. Coverage includes 360/390/430 widths, 16/32px root text, cold/warm links, both focus variants, edge Back, local removal, other-author/403 negatives and modal priority. Exact old generic files fail five of six selected cases; the old direct cold query passes locally, so its installed failure remains peer evidence. Lint: zero errors, four inherited warnings. These tests were not rerun for a binding-only merge; all client/test bytes match.
- HOSTED CI: required on the exact final candidate. The unchanged infra/release/ciGate.mjs must report ok=true for all ten required jobs; old0d/5f9c results do not cover this source. No exception applies.

## Preservation and remaining acceptance

469/470/471 remain fixed-unverified pending targeted iPhone parity. Scoped installed/live passes for 742/745/746 from iMac #2079 carry on unchanged bytes: canonical Verse138 POST200/post3511 and the normal immediate author row. This is not acceptance of the new focus behavior.

Private post3511 is confirmed cleanup-due. Only iMac removes that exact post through the corrected UI after its authorized install, then proves absence. No substitute post. Both historical account28 unknowns (#2009 and f7fa063d-9353-47aa-8acf-6a7507b1667e) remain unknown and untouched: no resend, cleanup, discard or absence inference. Server reconciliation at release stays separate. Full preservation details are in context.md.

The coordinator schedules remaining targeted parity and corrected release assembly; 5f9c4d93 contains old0d. Replacement assembly also needs all ten green jobs. C731 and remaining phone rows, PS466 development-toolchain advisories, deferred P3s, four full-legal-readiness prerequisites, migrations31-40 and owner release/store steps carry separately.

No phone, social, production, deploy, environment, migration or user email action. SWEEP-SOCIAL ledger delta: zero. All 23 preexisting status entries are preserved, including the two byte-identical racily modified tests. No reset/clean/restore. Skills used: none newly applicable; prior Playwright proof carries. No subagents.

Report: C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-focus-final.md

Evidence: C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-focus-final/
