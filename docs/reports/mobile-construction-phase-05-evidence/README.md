# Phase 5 evidence

| File | What it is |
| --- | --- |
| `apns-responses.json` | Apple's "Handling notification responses from APNs" documentation, fetched verbatim from `developer.apple.com/tutorials/data/...json` on 2026-09-23. sha256 `5e7c25e8c65f5cd275539d85fe71a2ab2fc5250e5b25dafc5cc5630b9a68f696`. This is the source for every APNs status code and reason string in `pushArch/providers/providerClassification.js` — the rendered HTML pages are JavaScript-driven and returned nothing to the available fetch tool |
| `native-build.json` | The Android debug and unsigned-release artefacts compiled from this branch, with sizes and hashes, and what `aapt2` confirmed inside the APK |

The checks these support are listed in [the report](../mobile-construction-phase-05.md) §6.
Nothing here is device or provider evidence: no push was sent and no phone
received anything.
