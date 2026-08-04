# Global Design Studio production-refinement recon evidence

Captured 2026-08-02 from repository revision `9ba86246ee5c6268e1ccfb835d26352107c189ee`.

This is a new, recon-only evidence packet. It does not replace or regenerate any accepted DS-R3, DS-RP, DS-R5, or Channel Hub evidence. All browser content is deterministic fixture content. The packet contains no cookies, request headers, access tokens, private profiles, real messages, or production identifiers other than the already documented public canary coordinate and frozen contract binding.

No production request, Design Studio dry-run, Apply, rollback, binding lifecycle transition, SQL statement, profile write, or Resource mutation was performed.

## Machine-readable evidence

- `geometry-overflow-accessibility-ledger.json` — sixteen exact viewport/state captures: DOM geometry, scroll dimensions, overflow owners, scroll containers, touch targets, rendered text sizes, focus traversal, action reachability, browser errors, external font requests, and axe results.
- `state-journey-ledger.json` — all eight production surfaces plus Presets, canonical base plus all ten official presets, all twenty declared preview states, all seven declared frames, phone preset geometry, and safe failure scenes.
- `contract-registry-parity.json` — frozen identity, byte parity, surface/property/control/applicability catalog, presets, production registry counts, transport contract, profile vocabulary counts, and interactive picker drift.
- `logical-probes.json` — isolated in-memory rollback, preview-envelope, and target-authority failure-path probes. No HTTP or database call was made.
- `verification-results.md` — commands, outcomes, isolation notes, warnings, and exclusions.

## Screenshot coverage

There are 52 PNGs under `screenshots/`:

- Fourteen exact matrix screenshots: Presets and `channel_node` editing at 1920×1080, 1440×900, 1280×800, 1024×768, 768×1024, 390×844, and 320×568.
- One 200% zoom-equivalent screenshot: physical 1440×900 / CSS 720×450.
- One 1440×900 reduced-motion screenshot.
- Nine surface-journey screenshots: Presets plus every frozen Channel Hub surface.
- Eleven preset screenshots: canonical base plus Basalt, Ember Court, Foundry, Kiosk, Meridian, Midnight, Porcelain, Signal, Terrace, and Vellum.
- Eight state screenshots: default, selected, unread, dense, private, empty, posting-disabled, and one hidden-declared-state sample (`unsupported`). All twenty states were inspected in the machine ledger.
- Two phone preset-entry screenshots at 390×844 and 320×568.
- Six calm failure screenshots: unknown control, unsupported preview, loader failure, Resource unavailable, contrast failure, and offline.

Filename prefixes are stable evidence keys: `viewport-*`, `journey-surface-*`, `journey-preset-*`, `journey-state-*`, `journey-phone-*`, and `journey-failure-*`.

## Reading order

1. Read the parent recon report for verdicts and causal ledgers.
2. Use `geometry-overflow-accessibility-ledger.json` for exact measurement disputes.
3. Use `state-journey-ledger.json` for declaration/materialization and journey disputes.
4. Use `contract-registry-parity.json` and `logical-probes.json` for the logic closure.
5. Open the matching screenshot only after selecting a ledger record; screenshots are symptoms, while the report ranks owning causes.
