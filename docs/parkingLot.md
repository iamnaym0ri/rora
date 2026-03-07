Codex Commander Script — Verse Hub Recommender V1 Beta UI Alignment (Frontend Instrumentation + Minimal UI Enhancements)

Mission:
Align rora-frontend Verse Hub UI to the upgraded V1 Beta backend 1:1 by fixing the three critical gaps:
1) Impression tracking (missing)
2) Enter event tracking from Overview + Messages + Search (missing)
3) Batch job scheduling guidance + verification hooks (backend job exists but isn’t scheduled)

This is a frontend-first pass. Do NOT modify core backend scoring logic. You may add lightweight “job trigger” endpoints only if absolutely needed and explicitly noted, but prefer scheduling the existing script.

Primary outcome:
- The new recommender actually learns (taste vector + co-occurrence + momentum) because events are fully ingested.
- Frontend remains stable, no spammy event calls, no double counting.
- Codex produces a handoff report describing changes and how to schedule the batch job.

--------------------------------------------------------------------
0) PRE-FLIGHT (MANDATORY SCAN)

Before editing anything, inspect and summarize:

Frontend:
- rora-frontend/src/main/sections/VersesSection.jsx
- rora-frontend/src/main/sections/OverviewSection.jsx
- rora-frontend/src/main/messages/MessagesSection.jsx
- rora-frontend/src/main/MainShell.jsx (verse entry helpers if any)
- rora-frontend/src/main/sections/VersesSection.jsx existing calls:
  - GET /rora/main/verses/hub
  - POST /rora/main/verses/feedback
  - POST /rora/main/verses/join
  - POST /rora/main/verses/like

Backend contract (read-only):
- New endpoint: POST /rora/main/verses/event
Body: { verseKey, eventType, surface?, context? }
Events supported: impression, click, enter, join, dismiss, undismiss, like, unlike, dwell, return

Deliverable:
- “Preflight Findings” section: current event emission coverage, and where entry paths bypass feedback.

--------------------------------------------------------------------
1) BUILD A SINGLE FRONTEND EVENT CLIENT (NO DUPLICATION)

Create a small client helper so every surface uses the same logic and dedupe rules:

Create file:
- rora-frontend/src/main/verses/verseEvents.js

Export functions:
- emitVerseEvent({ verseKey, eventType, surface, context })
- emitVerseImpressionOnce({ verseKey, surface, context, sessionKey? })
- emitVerseEnter({ verseKey, surface, context })
- emitVerseClick({ verseKey, surface, context })
- (optional) emitVerseDwell({ verseKey, surface, seconds, context })

Rules:
- Always call POST /rora/main/verses/event
- Axios must include credentials (cookie session)
- Dedupe: impressions must NOT fire repeatedly on re-render
- Use in-memory Set in module scope + optional sessionStorage key so refresh doesn’t spam
- Rate-limit: if a verseKey impression was emitted in the last 10 minutes, do not emit again (configurable)

Context recommended fields:
- context.bucket (likelyNext/friendRelevant/trending/explore)
- context.rank (position within bucket)
- context.ui (card/list/grid)
- context.source (hub/overview/messages/search)
- context.query (search query if applicable)

--------------------------------------------------------------------
2) FIX CRITICAL GAP #1 — IMPRESSION TRACKING IN VERSESSECTION

Goal:
Whenever Verse cards are shown to the user, emit “impression” events.

Implementation requirement:
Use IntersectionObserver so impressions reflect actual visibility, not just render.

Steps:
2.1 In VersesSection.jsx, for each verse card:
- attach a ref (or use a callback ref)
- observe visibility (>= 0.5 threshold)
- when first becomes visible, call:
  emitVerseImpressionOnce({ verseKey, surface:"versesHub", context:{ bucket, rank } })

2.2 Avoid spam:
- Each verseKey should emit at most once per session per bucket view.
- Do not emit impressions for dismissed verses that are not rendered.

2.3 Testing:
- Open verses hub, scroll, verify impression events are sent once per verse card.
- Confirm no repeated impression posts on state changes.

--------------------------------------------------------------------
3) FIX CRITICAL GAP #2 — ENTER EVENTS FROM OVERVIEW + MESSAGES + SEARCH

Goal:
Every time user enters a verse outside VersesSection, record an “enter” event first.

3.1 OverviewSection enter flow
Find the exact code path that navigates to:
- /verse/:verseKey (often window.location.assign)
Before navigation, call:
- await emitVerseEnter({ verseKey, surface:"overview", context:{ sourcePanel, surfaceHint } })
Then navigate.

Important:
- Do not block navigation for long; set a short timeout (e.g. 350ms max) and proceed even if request fails.
- Use Promise.race([emit, timeout]) so UX remains snappy.

3.2 MessagesSection enter flow
Find Enter Verse button in Look Into thread or any verse entry.
Before navigation:
- await emitVerseEnter({ verseKey, surface:"messages", context:{ threadId, mode:"lookInto" } })
Then navigate.

3.3 Search results enter/click flow
If you have verse search or directory:
- On click of search result verse card:
  emitVerseClick({ verseKey, surface:"search", context:{ query, rank } })
- If click also enters verse directly, also emit enter:
  emitVerseEnter({ verseKey, surface:"search" })

3.4 Validate other entry paths
Search codebase for:
- "/verse/" navigation
- window.location.assign("/verse/")
- navigate(`/verse/${...}`)
Ensure each path emits enter.

Deliverable:
- A checklist of all entry paths confirmed to emit enter.

--------------------------------------------------------------------
4) OPTIONAL BUT RECOMMENDED — USE V1 RESPONSE FIELDS IN UI (MINIMAL)

Not required for learning, but V1 provides richer explainability. Add light UI enhancements with no redesign.

In VersesSection.jsx, for each recommended verse card:
- render 1–3 “reason chips” from:
  - verse.reasons[]
  - verse.matchedTags[] (tag chips)
- optionally show small breakdown indicators:
  - taste/social/momentum/similarity if breakdown values exceed threshold (e.g. >=0.12)
- show likeCount and memberCount if present

Constraints:
- Match Rora Main theme (black, thin borders, no gradients)
- Keep it subtle; do not clutter.

--------------------------------------------------------------------
5) FIX CRITICAL GAP #3 — BATCH JOB SCHEDULING (GUIDANCE + OPTIONAL TRIGGER)

You must explain scheduling clearly in your report.

What the batch job is:
- scripts/computeDailyStats.js aggregates from verse_hub_events:
  - verse_global_stats_daily (momentum)
  - verse_pair_stats_daily (co-occurrence similarity)
This is analogous to a “daily builder” job, like a lightweight cron job.
It is NOT like CLIP embeddings; it’s pure SQL aggregation / counting.

Goal:
Run it on a schedule (daily at minimum; hourly if desired).

You must produce in report:
A) “Recommended schedule”
- daily at 03:00 UTC (or low traffic window)
- optional hourly partial update if engine needs faster adaptation

B) “Where to run it”
Options (choose best for current infra):
Option 1: Railway cron/scheduled job
- Add a Railway “Cron” (if available) that runs:
  node scripts/computeDailyStats.js
- Ensure env vars present: DATABASE_URL or Supabase service role envs used by script

Option 2: GitHub Actions scheduled workflow
- Use cron schedule in GitHub Actions to run the script
- Needs secrets: SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
- Runs daily, posts logs in Actions

Option 3: External cron ping + backend endpoint (only if needed)
- Add backend endpoint: POST /rora/main/verses/recs/compute-daily (admin protected)
- Cron service hits it daily
This is a last resort if Railway doesn’t support cron and you don’t want GitHub Actions.

Deliverable:
- Recommend one option as the default.
- Provide exact steps (human-readable) for setup.
- Do not write raw SQL; just describe what to run and where.

--------------------------------------------------------------------
6) SAFETY / QUALITY REQUIREMENTS

- No spamming: impressions must not fire repeatedly.
- Never block navigation. Event emission should be best-effort.
- Use consistent surface names:
  - "versesHub" | "overview" | "messages" | "search"
- Include bucket+rank context where possible.
- Handle offline/errors silently (console.debug only in dev).
- Ensure axios includes credentials/cookies.

--------------------------------------------------------------------
7) FINAL OUTPUT — REQUIRED CODEX REPORT

At end, output a report with:

1) Summary of gaps fixed (impressions, enter events, search click)
2) Files changed list
3) How impressions are deduped (session + memory)
4) Exact surfaces now emitting events:
   - hub impressions
   - overview enter
   - messages enter
   - search click/enter
5) How to verify quickly:
   - Network tab expected calls to /rora/main/verses/event
   - Example payloads
6) Batch job scheduling section:
   - what the job does (momentum + co-occurrence)
   - recommended schedule
   - recommended deployment option (Railway cron vs GH Actions)
7) Any UI enhancements using v1 fields (reasons/matchedTags/breakdown badges)

Success criteria:
- New user browsing Verse Hub produces impression events.
- Entering verse from Overview/Messages/Search produces enter events.
- Hub recommendations become noticeably more personalized after a handful of interactions (click/enter/join/like/dismiss).
- No event spam in the network tab during scrolling.
End of script.