# Darker galaxy and brighter stars — September 6, 2026

Status: complete.

## Implementation

Updated the shared authentication background in `rora-frontend/src/pages/auth/Galaxy.jsx` and `Galaxy.css`. Login and signup use the same component, so both receive this adjustment.

- Kept the base background pure black and shortened the shader's star halo falloff to reduce the diffuse colored haze.
- Added a smooth cutoff for very faint scattered light so empty space renders black while bright star centers retain their color and intensity.
- Increased default glow intensity from 0.16 to 0.20 and twinkle intensity from 0.20 to 0.26. The pink/purple palette, star density, motion speed, and interaction settings remain unchanged.
- Brightened the static fallback stars while retaining their black background.

## Verification

- Both existing targeted Playwright checks passed: WebGL rendering/pointer interaction/context loss, and login/navigation without WebGL.
- Direct Chromium checks passed on login and signup at 1440×900 and 390×844. The canvas rendered, the base computed to black, and neither page had global overflow. No browser errors were observed.
- Visually inspected the rendered background. Compared deterministic reduced-motion screenshots at 1440×900, sampling the unobstructed left 650px: pure-black pixels increased from 0.63% to 87.28%, mean maximum-channel brightness fell from 4.72 to 0.93 out of 255, and bright star pixels (maximum channel at least 128) increased from 106 to 168. This confirms a darker field with brighter highlights rather than uniformly dimming the scene.
- Targeted ESLint and whitespace verification passed.

No partial or deferred work. No audit mismatch. Form layouts, authentication behavior, and backend code were unchanged.
