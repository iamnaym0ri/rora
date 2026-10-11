# Bundled zoom policy verification

Source233e00c47cd90f2b9936176c47b56907a5d6ef57; frontend1b3396484a3ed399fc8a663796d5d90e06a1df57. Added policy is the two-file delta in `additional-runtime.patch`, on top of2844af36's unchanged header fixes.

`verify.mjs` imports the real mobile Vite configuration and Capacitor CLI loader, then uses the generated viewport in a disposable Chromium mobile fixture. Copy it to `.c7-zoom-proof.mjs` at the frontend root of a complete source checkout with dependencies. Run there:

```powershell
$env:RORA_MOBILE_ALLOW_PLACEHOLDERS='1'
node .c7-zoom-proof.mjs
```

This process-local flag allows an isolated configuration probe without production build credentials; it does not deploy, sync, build or install. Create `output/playwright/zoom-policy/` first. All browser network requests are intercepted, with only the synthetic localhost document fulfilled. Nothing listens on port4186. It does not access phones or real accounts.

Final `verification.json`: unrestricted control responds to raw two-touch pinch (scale1.7891); bundled viewport stays1 after pinch and double-tap. Normal tap activates and one-finger scrolling reaches235px. Website source HTML is unchanged. Native config explicitly resolves `zoomEnabled:false` with no overriding platform value.

Initial/second probe scripts and limit receipts preserve unsuccessful harness attempts. Synthetic gesture helpers produced no useful control movement; raw touch events resolve those measurement problems. These failures are not runtime defects.

Physical Android and iOS pinch/double-tap, keyboard focus and gesture checks remain pending on a reviewed combined installation. No claim about overriding OS accessibility magnification or proving actual WKWebView behavior is made. The previous13 header cases carry by byte-identical source; no baseline rerun was needed.
