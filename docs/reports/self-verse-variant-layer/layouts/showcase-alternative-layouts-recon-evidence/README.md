# Showcase alternative-layout recon evidence

Date: 2026-08-16  
Recipe: `gallery_showcase.showcase_wall/1`  
Mode: deterministic, read-only browser/source evidence

## What is here

- `showcase-recon.spec.ts` mounts the real compiled Showcase manifest and real
  production `ShowcaseWallBlock`; only HTTP boundaries use deterministic
  fixtures. It is recon-only and outside the production bundle.
- `playwright.config.ts` uses unique port `4187` and writes retained artifacts
  into this directory.
- `generated/measurements.json` is the structured geometry, overflow, heading,
  landmark, focus-target, request, timer, authority, a11y, and Design Studio
  ledger.
- `generated/{target}-{surface}-viewport.png` is the exact viewport record.
- `generated/{target}-{surface}-fullpage.png` expands only the production
  `.sw-scroll` vertical owner to capture the complete destination; horizontal
  breakpoints are unchanged. Geometry is always taken before that expansion.
- `generated/design-studio-*` records canonical base, all eight presets at
  desktop and phone, and a representative custom appearance.
- `playwright-artifacts/` retains traces from harness-development failures as
  well as any final-run artifact. The failures were confined to the recon
  locator/state sequence and are disclosed in the main report.

## Certified targets

`1440x900`, `1280x800`, `1024x768`, `768x1024`, `390x844`, `320x720`, and
`1440x900 at 200%` (the browser-equivalent `720x450` CSS viewport).

Every target has Wall, Works, Series rack, Series detail, Studio Materials,
Artist/About, Work detail with populated discussion, and create Composer
captures. Additional evidence covers owner/member/public, empty, setup, note
dialog, edit Composer, discussion failure, loading, scoped Materials failure,
fatal Works/runtime failure, offline absence, long wall identity, and Design
Studio states.

The long-identity capture is an explicit visual pressure probe: after the real
Wall mounts, the fixture mutates only the rendered heading text to exercise a
longer string. It is not evidence of a server field or limit beyond those
documented in the main report.

## Reproduction

From the repository root:

```bash
npx --prefix rora-frontend playwright test \
  --config docs/reports/self-verse-variant-layer/layouts/showcase-alternative-layouts-recon-evidence/playwright.config.ts
```

The fixture never writes application data, invokes a production database,
creates a Verse, or calls Config Core Apply. The Studio harness is explicitly
local-only; production Apply/reload is verified by the existing generic Apply
convergence/browser authority sources and focused tests cited in the report.
