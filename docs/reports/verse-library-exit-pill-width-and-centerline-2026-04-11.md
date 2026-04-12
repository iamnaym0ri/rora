# Verse Library Exit Pill Width And Centerline Report

Date: 2026-04-11

## Scope
- Narrow iPad Verse Library exit-pill follow-up only.
- Fix remaining vertical alignment feel and widen the pill further left/right.

## Problem
- The Verse Library `Exit` pill still felt short horizontally.
- The icon and label still did not feel fully centered on the same visual y-axis.

## Fixed
- Removed the base `fit-content` width/height constraint from the `Exit` pill.
- Tightened the internal flex centering so the icon and label share the same centerline more reliably.
- Increased the iPad browse-mode `Exit` pill width and horizontal padding.
- Increased the inner gap and nudged the icon/text sizing up slightly again.

## Verification
- Ran `npm run build` in `rora-frontend`.
- Result: success.
