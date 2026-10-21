import { showcasePresentationStyle } from '../showcasePresentationTokens.js';

// Shared task geometry, dressed by the gallery's existing Studio projection.
export function showcaseCommandStyle(surfaces) {
  return {
    ...showcasePresentationStyle(surfaces),
    '--rd-bg': 'var(--swz-wall-bg, #0d0d10)',
    '--rd-panel': 'var(--swz-wall-panel, #15151a)',
    '--rd-elev': 'var(--swz-wall-elevated, #1f1f27)',
    '--rd-elev2': 'var(--swz-wall-elevated, #1f1f27)',
    '--rd-tx': 'var(--swz-wall-ink, #ecebe6)',
    '--rd-dim': 'var(--swz-wall-dim, #b7b6b2)',
    '--rd-faint': 'var(--swz-wall-dim, #b7b6b2)',
    '--rd-line': 'var(--swz-wall-line, #323237)',
    '--rd-line-s': 'var(--swz-wall-line-strong, #46464c)',
    '--rd-line-xs': 'var(--swz-wall-line, #323237)',
    '--rd-brass': 'var(--swz-verse-title-color, #ecebe6)',
    '--rd-focus': 'var(--swz-verse-title-color, #ecebe6)',
    '--rd-ui': 'var(--swz-interface-font, Inter, sans-serif)',
    '--rd-sans': 'var(--swz-interface-font, Inter, sans-serif)',
    '--rd-mono': 'var(--swz-interface-font, Inter, sans-serif)',
    '--rd-italic': 'var(--swz-verse-title-font, "Cormorant Garamond", serif)',
    '--rdz-ui-font': 'var(--swz-interface-font, Inter, sans-serif)',
    '--rdz-mast-bg': 'var(--swz-wall-bg, #0d0d10)',
    '--rdz-verse-title': 'var(--swz-verse-title-color, #ecebe6)',
    '--rora-font-display': 'var(--swz-verse-title-font, "Cormorant Garamond", serif)',
  };
}
