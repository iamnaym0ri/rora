Codex prompt

Overview section only.
Use the current Overview UI screenshot as the “before” state and the blueprint image as the visual target.
Do not re-architect backend.
Do not touch other sections unless a tiny shared renderer/helper change is required.
Use the new Overview foundations already available:

* GET /rora/main/overview/poll?selectedSubId=...&selectedPanelKey=...
* GET /rora/main/overview/panel-data/:verseKey/:panelKey?subaccountId=...
* GET /rora/main/overview/subaccount/:subaccountId/content?contentType=...
* GET /rora/main/overview/subaccount/:subaccountId/profile
* frontend overview polling helpers in src/main/contracts/overviewPolling.js
* existing cockpit/state-panel/renderer/metadata registries

Primary goal:
Transform Overview so it visually and behaviorally matches the blueprint much more closely while using the new poll/panel/content foundations.
This is mostly JSX/CSS/layout/rendering work plus integration with the new Overview endpoints.

Non-negotiable rules

1. Do not keep the current boxed-in blue orbit field look.
2. Do not keep the current generic circular slot look for filled slots.
3. Do not rebuild backend foundations unless a tiny glue fix is truly required.
4. Do not move verse messages into Overview. Messages stay in the Messages section.
5. Aesthetic Verse is the strongest live implementation. Use it as the richest Overview experience.
6. Other verses use capability-gated or fallback rendering when their data is partial/unavailable.

Overview layout corrections

1. Remove the visible border and visible background panel around the orbit/slot field.

* The left orbit field must visually sit on open black background.
* Make the current blue/boxed orbit container transparent and borderless in UI.
* Keep any structural wrapper only if needed for layout, but it must visually disappear.

2. Remove the “Overview Cockpit” title/subtitle block and its visible container.

* The slot/orbit field must expand upward into that freed space.
* The right renderer/detail block must also expand upward to occupy that freed height.
* The overall section should feel more open and blueprint-like, not stacked below a big header.

3. Increase the gap between the left orbit field and the right renderer block by about 20-30%.

4. Add the small top pill from the blueprint above the orbit field/right block area:

* show total subaccounts
* show active count
* compact pill style, not a large banner

Orbit / slot system

1. The center main account remains the anchor.
2. There are exactly 5 visible orbit positions around it.
3. Arrange them according to the blueprint, with connecting lines from center to each slot.
4. The connection lines matter. They should be visually clean and intentional, matching the blueprint composition as closely as possible.
5. The orbit field should feel like a spatial constellation, not a dashboard card.

Slot order / placement
Fill visible slots in blueprint order:

* far left
* top center
* top right
* bottom right
* bottom left
  Then overflow goes into the “+N” control under the center.

Empty slot behavior

* Empty slot default state must be a square/rectangular widget with dashed border and the words “Empty Slot”.
* Do not use the current empty circular placeholder for empty visible slots.

Filled slot behavior
A slot is a verse-aware renderer surface for a subaccount payload.
Each visible slot must inspect the selected subaccount payload/verseKey and render using verse-aware slot rendering.

Implement slot renderer behavior like this:

1. First try verse-specific slot renderer using the existing renderer/metadata system.
2. If there is no strong verse-specific slot renderer yet, use the standard fallback slot widget:

   * pfp
   * username
   * display name
   * followers/following if available
   * faded banner image as widget background if available
   * verse-aware styling if possible
3. If the verse is unfinished/unconstructed and only minimal data exists, use the absolute fallback:

   * black box
   * visible border
   * pfp
   * username only

Important:
Visible slots should not all look like the same circle.
They must adapt to the payload they are given and feel verse-aware.
The current “everything is a circle” look is wrong.

Overflow / more button

1. Under the main center circle, render the overflow control as in the blueprint:

* a circular “more” button
* icon inside
* `+N` label where N is number of hidden subaccounts

2. When clicked, overflow subaccounts render in the right-side renderer/detail block as widget rows.
3. Those overflow rows share consistent row dimensions, but their internal display/styling still adapts to the verse they came from.

Renderer / detail block on the right

This block is not a generic detail card.
It is the Main-side subaccount viewer / quick-operation surface.

Required behavior:

1. Clicking any visible slot or overflow row selects that subaccount and renders it in the right block.
2. The right block should display the selected subaccount as closely as possible to its verse-native look, resized to fit the renderer dimensions.
3. Keep the ellipsis menu at top-right.
4. The bottom island/nav inside the renderer must appear when relevant and switch views inside the renderer.

Aesthetic Verse behavior inside renderer
Since Aesthetic is the only live verse, implement the strongest native behavior here.

For Aesthetic Verse:

* the renderer island at the bottom should show exactly two icons/views:

  * profile
  * activity
* do not include messages here; messages belong to the Messages section / Look Into

Aesthetic profile renderer requirements

* render the subaccount profile in the right block in a compact/mobile-like way
* allow scrolling through the user’s own content
* when a post is clicked, show it in a one-row/detail fashion similar to Instagram single-post viewing
* comments expand downward like Instagram-style thread expansion
* this is a view surface, not a generic text dump

Aesthetic activity renderer requirements

* render activity inside the right block using the new panel-data foundation
* support unread/read state, mark-as-read, etc. as far as existing backend foundations already allow
* clicking an activity notification should prompt the user to enter the verse where appropriate

For non-Aesthetic verses

* use panel registry + capability gate + panel-data endpoint
* if a panel or content source is unavailable, show a clean unavailable/fallback state, not broken empty UI
* still render the subaccount identity and whatever own-data/profile content exists

Panel/data pipeline integration

Use the new Overview polling and panel APIs.

1. Poll GET /overview/poll on an interval using the frontend polling contract:

* active cadence
* idle cadence

2. Pass selectedSubId and selectedPanelKey into the poll request.
3. Use poll response to update:

* visible slots
* overflow
* deactivated
* badges on slots
* active panel data
* DM unread count if useful for badges

4. For explicit panel switching, use:

* GET /overview/panel-data/:verseKey/:panelKey?subaccountId=...
  when needed

5. For own-subaccount browsing, use:

* GET /overview/subaccount/:subaccountId/content
* GET /overview/subaccount/:subaccountId/profile

Live-update behavior

The Overview should now behave like a near-live control plane using polling.
Implement it so:

* badge states refresh automatically
* selected renderer content can refresh
* slot notifications can update without manual page reload
* polling remains lightweight and scoped to Overview only

Badge/notification behavior

1. Use the new badge data from /overview/poll.
2. Render slot-level badge hints according to verse style where possible.
3. Badge semantics:

* some verses may use dot
* some may use count bubble
* some may later use icon-like indicators

4. For now:

* respect backend `signalHint`
* if no verse-specific badge renderer exists, default to:

  * no badge for none
  * red dot for light signal
  * red numeric bubble for count signal

5. Deactivated subaccounts should not show active badges.

Own-subaccount browsing from Main

Overview must support browsing the user’s own subaccount data from Main.

Implement using the new endpoints and renderer block:

* posts
* boards
* activity
* profile data
* other available verse-native own data when supported

Only the user’s own subaccount data is browsable here.
Do not build browsing for other users’ subaccounts in Overview.

Deactivation / quick controls

Keep current deactivate flow, but make it fit the blueprint/detail surface better:

* ellipsis menu top-right
* deactivate option
* collect duration + reason
* reflect deactivated state visually
* red-dot / deactivated indicator should read clearly

Do not add hard delete as a normal action.

CSS / visual correction goals

1. Open black field on the left, not blue boxed panel.
2. Larger, cleaner spatial orbit composition.
3. Perfect or near-perfect slot spacing according to blueprint.
4. Clean connection lines between center and slots.
5. Right renderer block should feel like a serious viewer panel, not a generic side card.
6. Bottom island inside renderer should feel like a small nav control, similar in spirit to the bottom nav island.
7. Slot widgets should feel verse-native, not generic circles.
8. Overflow button under center should match the blueprint much more closely.

Allowed small backend glue
Only if absolutely necessary:

* tiny response-shape enrichment for slot rendering
* tiny panel-data/content/profile helper fixes
* no broad backend rework
* if a truly missing foundation blocks a requested feature, create a concise docs report instead of inventing bad architecture

Success criteria

This pass succeeds if:

* the Overview now visually matches the blueprint much more closely
* the left orbit field is open/black/transparent instead of boxed and blue
* the title/subtitle header block is gone
* the slot system is stabilized and verse-aware
* empty slots are dashed rectangles
* overflow `+N` button behaves like the blueprint
* clicking any slot/overflow row renders the subaccount in the right block
* Aesthetic Verse renderer is significantly more native and useful
* polling-driven badge/live updates are wired
* Overview now behaves much more like a real cross-verse subaccount control surface

Required final report

Return:

1. what JSX/layout changes were made
2. how the slot system was rebuilt
3. how slot renderers/fallbacks work
4. how overflow rendering works
5. how the right renderer panel now works
6. how polling was integrated
7. how badge/live updates are shown
8. what Aesthetic Verse specifically can now do inside Overview
9. any remaining unavailable/capability-gated behavior
