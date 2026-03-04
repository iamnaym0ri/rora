You are doing the **next frontend upgrade pass** for **Rora Main Inbox**.

This is **not** the original rebuild.
The backend/foundation work has already been done in a separate V2 pass.

Your job now is to:

1. **finish the remaining frontend migration off legacy**
2. **consume the new backend contracts correctly**
3. **upgrade the Inbox overlay toward a more serious Discord-grade foundation**
4. **implement precise notification focus behavior**
5. **remove remaining old Activity-era frontend dependence where safe**

Do not redo the backend.
Do not invent unsupported backend behavior.
Do not regress the theme.
Do not drift away from Rora Main’s CSS language.

This is a **frontend execution + migration + UX hardening pass**.

---

# 0. Current state you must assume

The backend/foundation is now upgraded and safe to target.

## Safe backend contracts

### Inbox endpoints

* `GET /rora/main/inbox`
* `GET /rora/main/inbox/unread-count`
* `POST /rora/main/inbox/read`
* `POST /rora/main/inbox/read-all`
* `POST /rora/main/inbox/dismiss`
* `POST /rora/main/inbox/action`

### `/rora/main/inbox` response

This is now **cursor-based**, not offset-based.

Example response:

```json
{
  "events": [...],
  "hasMore": true,
  "nextCursor": "2026-03-04T09:30:15.123Z"
}
```

Supported filters now include:

* `all`
* `unread`
* `requests`
* `social`
* `content`
* `mentions`

### Important event metadata now available

Every inbox event may now include:

* `nav_target`
* `focus_target`
* `bucket`
* `source_domain`
* `group_key`
* `body_preview`

### `focus_target` contract

This is critical and must now be used on the frontend.

```typescript
interface FocusTarget {
  surface: string;               // "feed" | "profile" | "messages"
  entityType: string;            // "post" | "tweet" | "user" | "comment"
  entityId: string;
  action?: string;               // "highlight" | "scroll_to_comment" | "open_thread"
  view?: string;                 // "comments" | "replies"
  focusCommentId?: string;
  focusParentCommentId?: string;
}
```

### `/rora/main/inbox/action`

This is now fully functional.
For friend request accept/reject, it now correctly performs:

* social graph mutation
* friendship creation
* inbox event resolution
* sender notification emission where appropriate
* idempotent duplicate-safe handling

So the frontend should trust and use this endpoint as the real source of truth for inbox friend request actions.

---

# 1. Main goal

Turn the current Rora Main Inbox overlay from a solid v1 into a more serious **v1.5 system surface** by:

* fully using the new contracts
* finishing the legacy migration on the frontend
* improving organization and event behavior
* making notification clicks take the user to the correct target context
* making the overlay more useful, more coherent, and closer to Discord-grade structure
* without inventing fake capabilities the backend does not yet support

---

# 2. Non-negotiable priorities

## A. Precise focus behavior

This is the single most important feature in this pass.

Inbox clicks must stop behaving like:

* “go somewhere vaguely relevant”

and start behaving like:

* “open the exact thing this notification is about”

You must use:

* `nav_target`
* `focus_target`

to implement the strongest possible native behavior using existing Main primitives.

For example:

* profile-related event -> open that user profile
* like on a post/tweet -> open or focus that exact post/tweet
* comment/reply event -> open the content in comments/replies mode and scroll to the exact comment when possible
* highlight the target item when appropriate

Do not just keep routing content events to the generic feed section and call it done.

---

## B. Finish frontend legacy migration

The report shows the remaining blocker is mainly the profile friend flow.

You must inspect and migrate:

* `friendActions.js`
* `ProfileSection.jsx`
* any other remaining frontend areas that still depend on old Activity-era friend flow logic

Goal:

* stop relying on old split accept/reject choreography where possible
* make current friend-request acceptance/rejection flows align with the new inbox foundation
* eliminate unnecessary dependency on the legacy Activity frontend path

You must also determine whether `/activity` can now be safely removed from the frontend.
If so, remove it cleanly.
If not, isolate it and document the blocker precisely.

---

## C. Upgrade inbox organization

The backend now supports bucket filters.

You must upgrade the UI to support a more mature inbox structure using:

* `All`
* `Unread`
* `Requests`
* `Social`
* `Content`

You may expose `Mentions` only if done honestly and elegantly.
Do not overemphasize it if it has no actual data yet.

This organization should feel more like a real inbox system and less like one scrolling pile of activity.

---

## D. Improve row richness

Use the new metadata for better rows.

At minimum:

* show `body_preview` where useful for comments/replies
* improve event row hierarchy
* make requests/social/content events feel distinct
* preserve a compact disciplined layout
* keep the theme aligned with Rora Main

Do not overdecorate.
Use the information to make the rows more useful.

---

## E. Cursor pagination polish

The data hook is already cursor-based.
You must make the frontend behavior feel complete:

* stable load-more or infinite loading
* no duplicate rows
* proper reset on tab/filter change
* correct handling when items are read/dismissed/acted on
* good end-of-list behavior
* good empty states for each bucket/filter

---

# 3. Styling rules

This is still Rora Main.
Do not wreck the theme.

## Required visual language

* black / near-black surfaces
* restrained thin white or soft-gray borders
* flat dark panels
* subtle hover changes
* crisp typography
* minimal accent use
* controlled iconography
* no pastel spillover from Verse UI
* no bright gradients
* no loud Discord clone styling
* no fake futuristic cyber sludge

The Inbox should feel:

* sharp
* mature
* native to Main
* slightly more serious and utility-driven than the current version

## Design reference balance

Use:

* Aesthetic Verse overlay for structural DNA
* Discord Inbox for organizational seriousness
* Rora Main CSS for actual visual identity

Do not literally clone either reference.
Make it feel like Rora Main evolved upward.

---

# 4. What you need to build / improve

## A. Inbox filter bar upgrade

Upgrade the overlay filter system to support:

* All
* Unread
* Requests
* Social
* Content
* Mentions only if elegant and non-misleading

The filter UI should feel coherent and scalable.
If counts can be shown cleanly without unsupported backend work, do so carefully.
If not, do not fake them.

---

## B. Precise click handling with `focus_target`

In the code path where inbox item clicks are handled, implement real focus behavior.

Expected behavior:

* read `nav_target`
* read `focus_target`
* navigate to the right Main section/surface
* after that surface is ready, apply the correct focus action

Use the strongest native primitives available in the app.

Examples:

* `highlight` -> scroll into view + briefly highlight target post
* `scroll_to_comment` -> open comments view and scroll to the specified comment
* `open_thread` -> open thread mode if such primitive already exists or can be built cleanly

If exact feed/post/thread primitives do not exist yet, build the safest clean bridging state needed, but do not invent a fragile mess.
Prefer reusable state contracts over ad hoc timeouts unless absolutely necessary.

---

## C. Profile friend flow migration

Inspect `friendActions.js` and `ProfileSection.jsx`.

Bring profile friend interactions into alignment with the new inbox-era architecture.

At minimum:

* verify how send / accept / reject actions currently work from the profile surface
* remove dependency on old Activity-specific accept/reject choreography where possible
* make sure the profile flow no longer blocks removal of legacy Activity frontend code

Be explicit in your report about what was fully migrated versus what still requires backend changes.

---

## D. Legacy Activity removal or hard isolation

Inspect:

* `/activity` route
* `Activity.jsx`
* any buttons/links still pointing there
* any legacy deprecation banner code
* any now-unused styles/imports tied only to that page

If safe:

* remove `/activity`
* remove `Activity.jsx`
* clean up associated styling and dead references

If not fully safe:

* isolate it behind explicit fallback logic
* remove all primary UX references to it
* document exactly why it remains

The desired outcome is that Rora Main users no longer meaningfully use legacy Activity.

---

## E. Richer row presentation

Improve `MainInboxItem` and related row rendering so the inbox feels more like a robust message center.

At minimum support:

* primary message
* optional `resolved_message`
* optional `body_preview`
* actor avatar
* event icon / event-type identity
* timestamp
* unread indicator
* action buttons for requests
* dismiss / mark read affordances
* correct behavior under different filters

Use row layouts that can later support grouping.
Do not hardcode yourself into a dead end.

---

## F. Grouping-ready list composition

The backend now stores `group_key`, but query-level aggregation is not implemented yet.

So do **not** fake grouped notification math.

But do make the list composition more mature by supporting:

* date separators (Today, Yesterday, Earlier, etc.) if done cleanly
* clear visual spacing/grouping by time
* structure that can later host aggregated items without rewriting the whole list system

---

## G. Better empty/loading/error states per filter

Make empty states more meaningful by filter.

Examples:

* no unread
* no requests
* no content activity
* no social updates

Keep them elegant and minimal, not cheesy.

Also make loading/error states feel more intentional and polished.

---

# 5. Architecture expectations

You must keep the codebase clean.

## Maintain or improve:

* dedicated inbox hook/data layer
* event registry / config system
* reusable inbox item component structure
* overlay shell component
* clean style scoping
* separation between rendering and behavior

## Avoid:

* giant monolithic component logic
* scattering navigation hacks across random files
* duplicated event rendering branches
* hardcoding one-off behavior that blocks future grouping or new event types

If a small helper layer is needed for focus handling or inbox navigation bridging, add it cleanly.

---

# 6. Things you must NOT fake

Do not pretend the backend already supports things it does not.

Do not fake:

* real mention detection
* aggregated/grouped event responses
* notification preference enforcement if the backend doesn’t yet apply it
* cross-verse inbox spillover
* real-time push events
* friend removal event behavior if backend emitter is not wired yet

You may scaffold for these, but do not ship deceptive UI that implies they’re fully live.

---

# 7. Files / areas you should inspect

At minimum inspect:

* `src/main/MainShell.jsx`
* `src/main/main.css`
* `src/main/inbox/useMainInbox.js`
* `src/main/inbox/inboxEventRegistry.js`
* `src/main/components/MainInboxOverlay.jsx`
* `src/main/components/MainInboxItem.jsx`
* `src/main/actions/friendActions.js`
* `src/main/sections/ProfileSection.jsx`
* `src/pages/Activity.jsx`
* `src/main.jsx`
* any existing feed/post/profile navigation helpers or state contracts
* any existing post detail / comment focus / profile open flows already present in Main

Use the V2 backend report as the source of truth for contracts and migration status.

---

# 8. Success criteria

This pass is successful only if:

1. Inbox clicks can take the user to the **exact intended content/profile context**
2. The new bucket filters are properly reflected in UI
3. The overlay feels more organized and serious
4. Profile friend flows are no longer meaningfully tied to old Activity-era logic
5. Legacy `/activity` is removed or reduced to a truly non-primary fallback
6. Row rendering uses `body_preview` and improved metadata well
7. Cursor-based loading feels solid in the UI
8. The result is clearly closer to Discord-grade inbox foundations
9. The design still looks like **Rora Main**, not Discord cosplay and not Verse spillover

---

# 9. Required final report

When finished, return a detailed report with these sections:

## 1. What you changed

List all files added/modified/removed and exactly what changed.

## 2. Inbox behavior upgrades

Explain what improved in filtering, focus behavior, row rendering, list organization, and actions.

## 3. Focus/navigation implementation

Explain exactly how `nav_target` and `focus_target` are now used.
Be specific.

## 4. Legacy migration status

State what old Activity/frontend legacy code was removed, preserved, or still blocked.

## 5. Profile friend flow migration

Explain what changed in `friendActions.js` / `ProfileSection.jsx`, and whether this fully unblocks legacy frontend removal.

## 6. Styling notes

Explain how you kept the result aligned with Rora Main’s design system.

## 7. Remaining limitations

State honestly what still depends on future backend work, such as mentions, aggregation, notification preferences, real-time push, verse spillover, etc.

Do not give a shallow summary.
Be concrete.

---

# 10. Final instruction

Do this as a **serious inbox maturation pass**.

The backend foundation is now strong enough.
Your job is to make the frontend actually cash that in.

Finish the migration.
Use the new contracts properly.
Tighten the organization.
Make notification clicks intelligent.
And leave the Inbox in a state where the next phase can focus on aggregation, mentions, preferences, and real-time behavior instead of cleaning up old messes.
