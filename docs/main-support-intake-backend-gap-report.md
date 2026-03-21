# Main Support Intake Backend Gap Report

## Scope

This note covers the richer main-surface support UX added in `rora-frontend/src/main/support`.

## Current frontend behavior

The new support UI now collects:

- guided bug routing context:
  - `origin_architecture`
  - `verse_type`
  - coarse section selection
  - optional specific area detail
  - bug category
  - freeform description
  - optional steps to reproduce
- structured feedback UX:
  - freeform product sentiment
  - half-star rating
  - surface context (`main` vs `verse`)
  - optional verse selection

## Current backend contract

### Bug report endpoint

`POST /rora/main/moderation/bug-report`

Accepted fields today:

- `title`
- `description`
- `category`
- `steps_to_reproduce`
- `affected_area`
- `verse_type`
- `origin_architecture`

This is sufficient for the new bug-report UI. The frontend currently maps:

- guided section + optional specific area -> `affected_area`
- surface selection -> `origin_architecture`
- verse selection -> `verse_type`
- generated UX title -> `title`
- user explanation + structured routing notes -> `description`

### Feedback endpoint

`POST /rora/main/moderation/feedback`

Accepted fields today:

- `category`
- `subject`
- `body`
- `verse_type`
- `origin_architecture`

This does **not** have a dedicated structured rating field.

## Temporary frontend mapping for feedback

To ship the UX without blocking on backend work, the frontend currently maps:

- rating -> encoded into `subject`
- rating + context -> encoded into the top of `body`
- surface selection -> `origin_architecture`
- verse selection -> `verse_type`
- user-written feedback -> remainder of `body`

This keeps the flow functional, but it is not ideal for downstream analytics, filtering, or prioritization.

## Backend additions recommended

For full parity with the new UX, the feedback submission contract should add:

- `rating`
  - numeric
  - support half-star increments
- `surface_section`
  - short enum or string for where the feedback applies
- `surface_detail`
  - optional fine-grained location string

For bug reports, parity is already acceptable, but these additions would improve triage quality:

- `expected_behavior`
- `client_context`
  - viewport
  - platform
  - active route / section
- `attachments`
  - screenshots or supporting media from public users

## Recommendation

No frontend blocker remains for the guided bug-report UX.

A follow-up backend pass should add a structured `rating` field to public feedback submissions so:

- feedback can be filtered by sentiment without parsing text
- the admin portal can aggregate ratings cleanly
- downstream product analytics can use the rating signal directly
