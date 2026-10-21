# Unit B installed fixture

This opt-in fixture mounts the product app, Main Hub, Reader and Command Panel with synthetic owner data. It has two separate Verse IDs with the existing Scholarly Slate and Ivory Dossier V2 configurations. No product entrypoint imports it.

Generate data from the existing browser fixtures with esbuild (platform node, format esm, packages external), entry `tests/fixtures/verse-b6-device-data.ts`, output `tests/fixtures/.b6-device-generator.mjs`, then run the output from the frontend directory. The generated module needs this directory depth for the compiler's relative require. Both generated files are disposable; keep them out of commits.

Build using the normal approved mobile environment but explicit Vite config `tests/fixtures/verse-b6-device.vite.mjs`, after the mandatory command-panel check. Sync Android, then set **only the generated** `android/app/src/main/assets/capacitor.config.json` server hostname to `b6-reader-fixture.local` before Gradle. Do not edit the source Capacitor config. The fixture refuses to run at the production WebView origin. For iPhone use its equivalent isolated hostname in a development artifact only; the iMac owns that packaging.

Safety: CSP allows same-origin connections only; axios reads static fixture responses, external fetch/XHR throws, realtime constructors are inert, writes are rejected except synthetic presence/activity. Native notification plugins are stubbed to prevent rebind/clear. Native App, keyboard, safe-area and hardware Back remain real. LocalStorage and IndexedDB belong to the fixture hostname, separate from the legitimate account. The fixture journal is not preservation evidence for the legitimate account.

Use native inputs and current target inspection. Never press live mutation controls. Return to the exact ordinary APK after fixture observation; verify its hash and source, absence of fixture markers/assets/hostname, and legitimate preservation again. No fixture artifact can be a release artifact.
