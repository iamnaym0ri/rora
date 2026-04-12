# Verse Library Exit Pill Gap Source Fix Report

Date: 2026-04-11

## Scope
- Very narrow follow-up on the iPad Verse Library `Exit` pill.
- Address the case where editing flex `gap` alone did not visibly reduce the spacing.

## Discovery
- The visible spacing was not coming only from the flex `gap`.
- The icon itself still carried enough effective whitespace that changing `gap` was not producing the visual reduction you expected.

## Fixed
- Reduced the `Exit` pill gap further.
- Widened the pill slightly again.
- Trimmed the icon’s effective right-side space with a small negative right margin.
- Nudged the icon vertically by a fractional amount to better align its centerline with the text.

## Verification
- Ran `npm run build` in `rora-frontend`.
- Result: success.
