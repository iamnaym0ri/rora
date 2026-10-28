# Isolated browser observation, 28 October 2026

Method: Playwright CLI, own session `ps-android-audit`, opened about:blank. All context requests intercepted and fulfilled with synthetic HTML. No request reached Rora or an external origin. Setup: `resource-url-browser.js`, then fresh snapshot and `click e2` on **Open synthetic resource**.

The synthetic page at https://sweep.invalid/ started with localStorage `sweep-proof=unchanged`. Its click handler used the production sink shape `window.open(url, '_blank', 'noopener,noreferrer')` with a harmless JavaScript URL that would set that synthetic value to `executed` if run.

Observed CLI result after the click at 2026-10-28T23:03:21Z:

```json
{"proof":"unchanged","origin":"https://sweep.invalid"}
```

Tabs: synthetic page and about:blank. Console: 0 errors, 0 warnings. **No JavaScript execution was demonstrated.** This is a local browser/sink fixture, not the mounted full app, a server mutation, or a phone proof. The pure validators accepting unsafe schemes are separately reproduced in `resource-url-validation.json`. Do not classify this as a demonstrated data-exposure exploit.

Own browser session closed. The attempted final CLI result-file redirect used a wrong relative report path and failed before execution; the observation above records the preceding successful CLI result. The underlying setup and native browser click are reproducible. No screenshots or real account data were captured.
