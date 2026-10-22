import { channelHubPresentationStyle } from '../runtime/channelHubPresentationTokens.js';

// Reuse the proven phone page geometry and token slots; every painted role is
// supplied by Channel Hub's compact projection, including unbound defaults.
export function channelHubCommandStyle(surfaces) {
  return {
    ...channelHubPresentationStyle(surfaces),
    '--rd-bg': 'var(--chdz-c-bg, #0c0c0d)',
    '--rd-panel': 'var(--chdz-c-panel, #151516)',
    '--rd-elev': 'var(--chdz-c-elevated, #1a1a1c)',
    '--rd-elev2': 'var(--chdz-c-elevated, #1a1a1c)',
    '--rd-tx': 'var(--chdz-c-text, #eaedf3)',
    '--rd-dim': 'var(--chdz-c-text-dim, #a3abba)',
    '--rd-faint': 'var(--chdz-c-text-mute, #9298ab)',
    '--rd-line': 'var(--chdz-c-line, #252527)',
    '--rd-line-s': 'var(--chdz-c-line-strong, #333336)',
    '--rd-line-xs': 'var(--chdz-c-line-soft, #1c1c1e)',
    '--rd-brass': 'var(--chdz-c-accent, var(--rora-accent, #f07a4b))',
    '--rd-focus': 'var(--chdz-c-accent, var(--rora-accent, #f07a4b))',
    '--rd-ui': 'var(--chdz-ui-font, var(--rora-font-body, sans-serif))',
    '--rd-sans': 'var(--chdz-ui-font, var(--rora-font-body, sans-serif))',
    '--rd-mono': 'var(--chdz-ui-font, var(--rora-font-body, sans-serif))',
    '--rd-italic': 'var(--chdz-verse-title-font, var(--rora-font-display, sans-serif))',
    '--rdz-ui-font': 'var(--chdz-ui-font, var(--rora-font-body, sans-serif))',
    '--rdz-mast-bg': 'var(--chdz-c-stage-mast, var(--rd-bg))',
    '--rdz-verse-title': 'var(--chdz-verse-title-color, var(--rd-tx))',
    '--rora-font-display': 'var(--chdz-verse-title-font, sans-serif)',
  };
}
