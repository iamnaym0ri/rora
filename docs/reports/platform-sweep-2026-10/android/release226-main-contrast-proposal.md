# Round 2.2.6 Main light contrast proposal (PS-UX-WEB-483)

The broad A07 browser run found inherited Main contrast failures. The Default badge measured 2.66:1 on the candidate and on owner UI base 4f7304b8, below the 4.5:1 normal-text threshold. Messages also reported 1:1 unread text. A separate fixture entered a draft and asserted that Send was enabled: its glyph measured 1.42:1, below 3:1. Both Messages measurements were reproduced on 4f7304b8; see `evidence/release226-final/contrast-messages-baseline.json`.

The original 1.21:1 Send measurement was for a disabled button and is not used as proof of a WCAG violation: inactive controls are exempt under [WCAG 2.2 SC 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html). The enabled-control reproduction removes that ambiguity.

This is a proposal under the standing Main UI freeze. No product styling was changed. The current A07 coordinator note permits precisely named pre-existing failures. No acceptance or deferral is inferred.

A small proposed CSS delta, limited to `html[data-rora-theme="light"]`:

```css
html[data-rora-theme="light"] .main-hero-default-corner-chip {
  background: #3b2d0c;
}
html[data-rora-theme="light"] .main-thread-row-copy p.is-unread {
  color: var(--rora-text-primary);
}
html[data-rora-theme="light"] .main-chat-compose-field .main-chat-send-btn {
  color: #145b32;
}
```

The proposed CSS was applied only inside an isolated mocked browser. Both Verse Hub and Messages pixel-contrast cases passed with zero light-versus-dark regressions; Messages asserted Send enabled and never clicked it. The full fixture receipt is `evidence/release226-final/contrast-fixture-check.json`. Geometry and phone checks are not claimed. Neither this proposal nor the archived visual suite certifies phone touch behavior.

Evidence: `evidence/release226-final/contrast-baseline.json`, `browser-failures-progress.json`. Full browser execution is ongoing in this turn; the final report will state its exact outcome.
