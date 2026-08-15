# Computed style and region summary

The complete raw ledgers are `closeout/measurements.ndjson` (95 records) and `responsive-a11y/measurements.ndjson` (41 records). Representative computed results:

| Target | Mast / title | Archive title | Document canvas / body | Result |
|---|---|---|---|---|
| 1440 | 104 px / 44.996 px | 38.697 px | 880 / 680 px; 19 px at 68ch | No overflow/collision. |
| 1280 | 104 px / 38.452 px | 33.069 px | 880 / 680 px; 19 px at 68ch | No overflow/collision. |
| 1024 | 104 px / 28 px | 24.08 px | 880 / 680 px; 19 px at 68ch | Featured becomes one column. |
| 768 | 136 px / 28 px | 24.08 px | 721.9 / 618.5 px; about 62ch | Two-row mast; no overflow/collision. |
| 390 | 112 px / 22 px | 18.92 px | 358 / 320 px; 17.5 px at about 36ch | Document/launcher and touch boxes pass; title/actions and nav-label content fail internally (R-11). |
| 320 | responsive ledger: 294 px long-identity mast; closeout baseline: 162 px / 20 px | 17.2 px | 296 / 258 px; 17.5 px at about 29ch | Long identity wraps without document clipping; fine-pointer nav labels overflow their pills (R-11). |
| 200% | 640 CSS-pixel reflow target | Same responsive ramp | Archive and Work `scrollWidth == clientWidth == 640` | No horizontal overflow. |

Other measured constraints:

- Canonical desktop page width is 95%; setup is centered at 1,020 px inside 1,368/1,216 px canvases.
- Topic rail is a 44 px contained scroller; 12/12 chips are keyboard reachable and the fixed All compartment remains opaque.
- Page stride is exact: 734 px at 1440/1024 and 354 px at 390. Wheel, keyboard, resize, reduced motion, and isolated partial-drag samples settle with zero recorded drift.
- Focus is a modal dialog at z-index 1200; background chrome is inert, archive scroll is frozen, exit remains hit-testable, and the exact trigger is restored.
- Fifteen axe targets report zero serious/critical violations. Ink and Paper sampled contrast meet their 4.5:1 or 3:1 thresholds; 58 Ink focus targets had no unauthored or clipped focus ring.
- Real coarse-pointer emulation reports no sub-44 px required controls at phone 390, tablet 768, or Reader View 390. The separate desktop-emulated closeout geometry record intentionally does not assert the touch media query.
- Touch-box size is not label containment: `phone-nav-geometry.json` records all six mast labels overflowing their fine-pointer button content boxes at 390 and 320; `phone-nav-coarse-geometry.json` records five of six overflowing even after the coarse rule makes every button 44 px. At 390 the 127 px official-title box also overlaps the 226 px actions box by 47 px. The nav itself is horizontally scrollable, but the text paints outside adjacent pill boundaries.
