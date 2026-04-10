Investigate the right-side preview details panel blur on `/main/aesthetics/preview` by cross-referencing it against the other blur/glass elements that already work on the same page. Do NOT solve this from scratch and do NOT redesign anything.

Context:
- The correct structural render is Brave normal mode
- Navbar blur works
- Bottom section nav blur works
- Other glass surfaces on this page work
- The right details panel is the only one failing visually
- In DevTools, `backdrop-filter` is no longer crossed out on the right panel, but the panel still does not visually blur
- That means this is now likely a “wrong painted surface / pseudo-element / compositing / transparency” issue, not just a simple overridden property
- Keep the existing layout and current preview wrapper strategy intact unless comparison proves that the right card is missing part of the working blur pattern

Primary goal:
Find the exact difference between the broken right details card and the working blurred components on the same page, then apply the smallest possible patch by reusing the working blur implementation pattern.

Files / targets to inspect:
- `rora-frontend/src/pages/VersePreviewPage.jsx`
- `rora-frontend/src/main/main.css`

Target nodes:
- Broken panel:
  - `article.main-myverses-showcaseInfoCard.is-preview-page`
- Compare against working blurred nodes on the same page, including at minimum:
  - `.main-verse-hero-column.is-owned-showcase`
  - `.main-hero-box.is-owned-showcase`
  - top navbar glass surface
  - bottom section nav glass surface

What I want you to do:

1) Identify the exact visible painted surface for each working blurred component.
Do not stop at the outer wrapper.
For each working blur component, determine:
- which node actually paints the translucent background
- where `backdrop-filter` lives
- whether blur is on the element itself or on `::before` / `::after`
- whether `overflow: hidden`, `isolation`, `position: relative`, `z-index`, and `pointer-events` are part of the pattern
- whether the blur surface uses `content: ""` on a pseudo-element
- whether the pseudo-element has `position: absolute` and `inset: 0`

2) Compare that exact pattern against:
- `article.main-myverses-showcaseInfoCard.is-preview-page`
- its `::before`
- its `::after`
- its parent `aside.main-myverses-showcaseRail.is-preview-page`
- the immediate preview wrappers around it

3) Produce a direct diff table in your reasoning for:
- working blur node
- broken blur node
- missing properties
- mismatched DOM layering
- mismatched background alpha
- mismatched pseudo-element setup
- mismatched clipping / isolation / stacking context

4) Specifically verify whether the current right-panel blur implementation actually paints anything.
I want you to check all of the following:
- does `::before` exist in computed styles
- does it have `content: ""`
- does it have nonzero size
- does it cover the full panel with `inset: 0`
- does it sit behind the content and inside the clipping surface
- does it have the translucent fill
- does it have both `backdrop-filter` and `-webkit-backdrop-filter`
- is it being hidden by a stacking-context or z-index issue
- is the article itself fully transparent while the intended blur layer never actually paints

5) Verify whether the right panel’s background/translucency is strong enough to show blur.
If the blur technically exists but the painted surface is too transparent, too opaque, or missing fill entirely, call that out explicitly.

6) Check for Chromium/Brave-specific pitfalls by comparing the broken node to the working blurred nodes on the same page:
- ancestor `transform`
- ancestor `filter`
- ancestor `contain`
- `overflow` clipping differences
- stacking context differences
- `isolation` differences
- pseudo-element differences
- transparent background on the host element with no actual painted blur layer

7) Apply the smallest possible fix by reusing the exact implementation pattern from the working blurred components.
Priority:
- do not redesign
- do not touch unrelated layout
- do not restore wrapper blur unless absolutely necessary
- prefer matching the exact blur surface strategy used by the working navbar / bottom nav / hero glass

8) After patching, verify manually in source that the broken right panel now matches the working blur pattern in all key ways:
- visible painted surface exists
- blur layer exists
- pseudo-element exists if used
- clipping works
- content stays above blur
- no layout shift

Important:
Do not give me a theory-only answer.
I want the actual cause in code:
- exact selector
- exact node
- exact missing or mismatched property/pseudo-element/layer
- exact minimal patch

Strong suspicion to test first:
Because `backdrop-filter` is present but still visually does nothing, check whether the new right-panel blur surface was moved to `::before` but the pseudo-element is incomplete or not actually painting.
Specifically verify:
- missing `content: ""`
- missing `position: absolute`
- missing `inset: 0`
- wrong z-index
- no translucent background on the blur surface
- blur applied to host element while a different layer is visually on top

Deliverables:
1. Root cause summary
2. Exact cross-reference against the working blurred components
3. Minimal patch
4. Why the property exists but the effect still does not show
5. Regression check summary