Codex Commander Script — Replace Tenor With GIPHY Proxy (Main DM + Look Into) + Smooth Discord-ish GIF UX

Mission
Switch the Messages GIF picker to use the new backend GIPHY proxy routes instead of calling Tenor directly.
Outcome: Users can open the GIF picker in BOTH Main DM and Look Into, search/trending works, click-to-send feels instant, and the sent message persists a {type:"gif", provider:"giphy"} attachment that renders inline like Discord.

Hard constraints
- Do NOT call giphy.com from the browser. Only call:
  /rora/main/gifs/*
- Do NOT store the API key in frontend env.
- Preserve existing message polling/realtime behavior; GIFs should ride the same send flow.
- Keep the UI Rora Main style: black, thin borders, no blue gradients.

--------------------------------------------------------------------------------
0) Preflight Verification (STOP IF INCOMPLETE)
Before changing anything, confirm backend proxy is deployed and reachable from your local frontend target.

A) In dev console or a quick temporary test in code, verify:
- GET /rora/main/gifs/trending?limit=6 returns 200 with { results:[...] }
- GET /rora/main/gifs/search?q=test&limit=6 returns 200 with { results:[...] }
If either returns:
- 401: you’re not authenticated (login first)
- 404: wrong backend deploy/route mount
- 503 provider_not_configured: key not set in backend env
If any of the above persists, STOP and report “Backend proxy not ready for frontend swap”.

B) Verify send endpoints accept gif metadata:
- Main DM: POST /rora/main/messages/send accepts FormData key "gif" (JSON string)
- Look Into: POST /rora/main/messages/look-into/send accepts FormData key "gif" (JSON string)
If not true, STOP and report mismatch.

--------------------------------------------------------------------------------
1) Unify GIF Picker Across Modes (Main DM + Look Into)
Currently:
- GIF button is disabled unless activeMode === "lookInto"
- Main DM send path never appends gif FormData

Fix:
A) MessageComposer.jsx
- Remove the mode gate that disables the GIF button for main DM.
- Button should be enabled when:
  - composer not disabled
  - and GIF proxy is available (see section 3)

B) MessagesSection.jsx
- Ensure send eligibility includes "selectedGif" for BOTH modes.
- Ensure sendMainMessage appends "gif" to FormData when selectedGif exists:
  formData.append("gif", JSON.stringify(selectedGifPayload))

C) Look Into send path already appends gif; keep it but update payload schema to GIPHY’s expected fields.

--------------------------------------------------------------------------------
2) Replace Tenor Fetch With Backend Proxy Calls
Delete/disable the Tenor-specific logic:
- VITE_TENOR_KEY usage
- direct fetch to tenor.googleapis.com

Implement a new GIF data client:
Create: rora-frontend/src/main/messages/lib/gifProviderClient.js

Exports:
- fetchGifTrending({ limit, pos, rating, media }) -> calls:
  GET /rora/main/gifs/trending?limit=..&pos=..&rating=..&media=gif&provider=giphy
- fetchGifSearch({ q, limit, pos, rating, lang, media }) -> calls:
  GET /rora/main/gifs/search?q=..&limit=..&pos=..&rating=..&lang=..&media=gif&provider=giphy

Response normalization:
The backend already returns stable items. Normalize into the picker item shape:
GifPickerItem = {
  provider: "giphy",
  providerId: string,     // maps from result.id
  url: string,            // result.url
  previewUrl: string|null,
  width: number|null,
  height: number|null,
  title: string|null,
  pageUrl: string|null,
  mp4Url: string|null
}

Pagination:
- Use nextPos as returned from backend.
- Track current pos in modal state.
- Provide “Load more” button (optional) OR infinite scroll if already present.

--------------------------------------------------------------------------------
3) “Provider Available” Preflight + Graceful Disable
We don’t want a dead GIF button that throws 503 spam.

Implement a lightweight availability check:
- When opening the modal, do a single trending request with limit=1.
- If it returns 503 provider_not_configured or provider_disabled:
  - Disable GIF UI and show a small inline message: “GIFs unavailable right now.”
  - Do NOT keep retrying in a loop.
- If rate_limited 429:
  - Show “Slow down” message and add a 10s cooldown before allowing another request.

Store availability state in MessagesSection-level state (shared across modes) so it doesn’t re-check every open.

--------------------------------------------------------------------------------
4) Update GifPickerModal UX for GIPHY Proxy
Target behavior: Discord-like, not “developer modal”.

GifPickerModal.jsx changes:
- Replace Tenor search/trending fetch calls with gifProviderClient.
- Add debounced search:
  - 200ms debounce
  - use AbortController to cancel in-flight requests when query changes
  - ignore stale responses (requestId pattern)
- UI sections:
  - top: search input
  - body: grid of preview GIFs (use previewUrl when present)
  - footer: optional paging/load more + provider label (“Powered by GIPHY” tiny text)

Selection:
- On click, return the GifPickerItem to composer.
- Close modal immediately on selection (Discord feel).

Performance:
- Use <img loading="lazy"> for grid.
- Prefer previewUrl for grid; full url for message payload.

--------------------------------------------------------------------------------
5) Send Payload Shape (Must Match Backend Validation)
When user selects a GIF, the message send should append:

gif payload (stringified JSON):
{
  "type": "gif",
  "provider": "giphy",
  "providerId": "<id>",
  "url": "<full gif url>",
  "previewUrl": "<preview url or null>",
  "width": <number or null>,
  "height": <number or null>
}

Notes:
- providerId must be present (backend requires it).
- url must be present.
- Keep exactly one gif per message (UI should enforce: selecting a new gif replaces previous).

Make this work in BOTH:
- sendMainMessage (Main DM)
- sendLookIntoMessage (Look Into)

Also allow “GIF-only send” (no text/files) in both modes.

--------------------------------------------------------------------------------
6) Rendering Reliability for GIF Attachments
Your renderer currently relies on isImageMime OR URL extension.
GIPHY URLs end with .gif, so it should render, but we should harden it:

In message attachment render helper:
- Treat attachment as image-like if:
  - attachment.type === "gif"
  OR mime starts with image/
  OR url ends with .gif/.webp/.png/.jpg

This avoids future provider URL format changes breaking inline GIF rendering.

Also:
- When rendering a gif attachment:
  - Use <img src=attachment.url> for now
  - Optionally add a “click to open” on the image (opens pageUrl if present)

--------------------------------------------------------------------------------
7) Replace Any Tenor-Specific Meta Handling
Anywhere you previously stored:
meta.gif.provider = "tenor"
or mapped tenor IDs
Update mapping:
- provider: "giphy"
- providerId: result.id

If legacy Tenor messages exist:
- Keep renderer compatible:
  - If provider === "tenor", still render url as image if possible.
  - Do not break historical data.

--------------------------------------------------------------------------------
8) UX Details (Discord-ish without copying)
- GIF button sits next to attachments button, same size.
- Modal opens anchored near composer area.
- Grid uses rounded thumbnails, thin border on hover.
- Selection should feel instant: click -> modal closes -> gif pill appears in composer preview row.
- Composer preview row:
  - shows selected GIF thumbnail (previewUrl)
  - “x” remove button

No blue. Use existing main.css patterns.

--------------------------------------------------------------------------------
9) Error Handling
Centralize error mapping:
Create helper in gifProviderClient:
- Map backend errors by code:
  - rate_limited -> show “Too many GIF searches. Try again in a bit.”
  - provider_unavailable/provider_rate_limited -> “GIFs temporarily unavailable.”
  - provider_not_configured/provider_disabled -> “GIFs unavailable.”
  - invalid_* -> generic “GIF search failed.”

UI should:
- show inline error in modal (not just toast spam)
- optionally toast only on selection/send failure

Sending errors:
- If backend returns 400 invalid_gif:
  - clear selectedGif
  - toast: “That GIF couldn’t be sent. Try another.”

--------------------------------------------------------------------------------
10) Manual QA Checklist (Must Do)
A) Main DM:
- Open DM thread
- Open GIF picker
- Trending loads
- Search works
- Select gif -> modal closes
- Send with gif only -> message appears and persists on reload
- Another user in same DM sees gif message

B) Look Into:
- Same checks
- Confirm no regressions in existing look-into send flow

C) Limits:
- Trigger rate limit by spamming search (optional) -> see friendly cooldown
- Backend disabled (set GIPHY_PROXY_ENABLED=0) -> modal shows “unavailable” and button disables

D) Rendering:
- GIF renders inline, not as file link
- Remove gif before sending works

--------------------------------------------------------------------------------
11) Files To Touch (expected)
- rora-frontend/src/main/messages/MessagesSection.jsx
- rora-frontend/src/main/messages/components/MessageComposer.jsx
- rora-frontend/src/main/messages/components/GifPickerModal.jsx
- rora-frontend/src/main/messages/lib/gifProviderClient.js (new)
- rora-frontend/src/main/messages/lib/* (if you place helpers elsewhere)
- rora-frontend/src/main/main.css (small additions for modal/grid/pill)

Remove/stop using:
- VITE_TENOR_KEY in messages (leave env alone, just unused)
- direct calls to tenor.googleapis.com

--------------------------------------------------------------------------------
12) Final Output Required
After implementing, write a short report:

- What changed (Tenor removed, GIPHY proxy used)
- Confirm Main DM + Look Into both support GIF picker + GIF-only send
- Any UI tweaks made for smoothness
- QA results (A-D checklist) with PASS/FAIL

End.