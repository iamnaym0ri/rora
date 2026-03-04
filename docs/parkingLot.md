You are doing a **full backend + data-model sweep** of the **legacy Activity feature in Rora Main**, which is now being **renamed to Inbox**.

Your job is **not** to focus on frontend implementation right now. Your job is to:

1. **Audit the current legacy activity system**
2. **Determine whether the backend logic and database can support the new Inbox behavior**
3. **Identify dead/legacy code, weak foundations, broken assumptions, and architectural debt**
4. **Refactor the logic/data foundation conceptually and in code where needed**
5. **Produce a detailed implementation report** that a second AI agent (Codex) can use to build the frontend Inbox overlay afterward

This is a **foundation pass**. Treat it as preparation for a more complex long-term notifications/inbox system in Rora Main.

---

## Product context

In **Rora Main**, the old **Activity** feature is now being relabeled and evolved into **Inbox**.

Inbox will become the main place where the user receives platform-level notifications over time.

For this pass, Inbox must support these notification categories logically on the backend:

### 1. Friend request notifications

Inbox must be able to receive a notification when another user sends the user a friend request.

Required user actions on that notification:

* **Accept**
* **Reject**

Required state behavior:

* If accepted, the notification should no longer remain in a pending-request state.
* It should become a resolved notification like:

**“You accepted @username’s friend request.”**

Where `@username` is the sender.

Claude must verify and/or set up:

* event creation
* storage shape
* action handling
* idempotency / duplicate protection
* status transitions
* whether the current backend can support inline accept/reject actions safely

### 2. Like notifications

Inbox must be able to receive a notification when someone likes:

* the user’s **post**
* the user’s **tweet**

Notification copy concept:

* **{displayName} liked your post**
* **{displayName} liked your tweet**

Backend concern:
Claude must verify whether current logic can represent:

* actor identity
* target content type
* target content id
* timestamp
* read/unread state
* click target payload

Behavioral note:
When clicked later on the frontend, the actor profile should be viewable. Backend should provide enough data or linkage to support that cleanly.

### 3. Reply/comment notifications

Inbox must be able to receive a notification when someone:

* replies to the user’s **tweet**
* comments on the user’s **post**

Notification copy concept:

* **{displayName} replied to your tweet**
* **{displayName} commented on your post**

Backend concern:
Claude must verify whether current logic can represent:

* actor
* parent content
* child reply/comment
* target content type
* navigation metadata for frontend deep-linking

Future frontend behavior:

* If tweet reply notification is clicked, frontend should be able to navigate to the profile and directly to the relevant tweet with replies showcased
* If post comment notification is clicked, frontend should be able to render the relevant post in the friendList display block and show the correct comment context

You are **not implementing this frontend behavior now**, but the backend/contracts should make it possible.

---

## Main objective

Determine whether the **current backend + database design** for legacy Activity is capable of supporting this Inbox direction.

If not, do the following:

* identify exactly what is missing
* identify what is obsolete
* identify what should be renamed
* identify what should be restructured
* design the new foundation for Inbox so it is extensible for future growth

This feature will become much more complex over time, so do **not** patch it narrowly. Build or propose a shape that can scale.

---

## Important framing

This is **Rora Main Inbox**, not Aesthetic Verse activity.

However, later the frontend Inbox overlay in Rora Main will visually and behaviorally take strong inspiration from the **Aesthetic Verse Activity Overlay**, with these differences:

* **darker theme**
* **no gradients**
* more aligned with **Rora Main feed styling**
* architected to become **more advanced and robust** than the Aesthetic Verse version
* still overlay-based and opened from the **mail icon** near the top UI

You are **not** building that frontend now, but your backend/report must prepare for it.

---

## What to inspect

Do a full sweep of all relevant areas, including but not limited to:

* legacy activity/inbox routes
* controllers
* services
* models
* database tables
* joins / relational assumptions
* friend request handling
* post like logic
* tweet like logic
* comment/reply creation flows
* event creation triggers or service calls
* read/unread handling
* event dedupe logic
* status transitions
* notification payload structure
* naming inconsistencies
* old code paths that still reference “activity” when system direction is now “inbox”
* dead code / partially migrated code / abandoned code
* backend/frontend coupling that will block future overlay development

---

## Specific questions you must answer

### A. Friend requests

* Can current backend create inbox notifications for incoming friend requests?
* Can it support inline accept/reject actions from the notification itself?
* What changes are required for notification status after accept/reject?
* How should resolved friend-request notifications be represented?
* How do we avoid duplicate friend request events or stale pending notifications?

### B. Likes

* Can current logic distinguish between likes on posts vs tweets?
* Can inbox events consistently point to the actor and target content?
* Is there enough metadata for future UI click behavior?
* Where is the event generated, and is it reliable?

### C. Replies/comments

* Can current logic distinguish tweet replies vs post comments?
* Can backend emit enough metadata for precise frontend navigation later?
* Is the relationship between actor, parent content, and reply/comment explicit enough?
* What should be added if not?

### D. Data model / scalability

* Is the current schema future-proof enough for Inbox?
* Should Activity be renamed at the table / model / route / service layer, or only at the surface first?
* What fields are missing for a robust notification/event model?
* How should event types be normalized?
* What status model should Inbox use? Example categories:

  * unread
  * read
  * actionable
  * resolved
  * rejected
* How should archival, dedupe, and future expansion be handled?

### E. Cleanup

* What legacy code should be deleted?
* What legacy code should be preserved temporarily for migration compatibility?
* What naming debt exists?
* What hidden assumptions in the old activity system will break Inbox later?

---

## Expectations for your output

You must produce a **detailed report** with the following sections:

# 1. Executive summary

A concise but concrete summary of:

* what currently exists
* what works
* what does not
* whether current backend can support the Inbox goals
* overall health of the legacy activity system

# 2. Current-state audit

Map the current system:

* files
* routes
* services
* tables
* event sources
* naming inconsistencies
* logic flow

# 3. Capability assessment

For each required Inbox behavior, explicitly state:

* **Supported**
* **Partially supported**
* **Not supported**

Cover:

* friend request notifications
* accept/reject friend request actions
* like notifications for posts
* like notifications for tweets
* reply notifications for tweets
* comment notifications for posts
* read/unread handling
* future deep-link support

# 4. Legacy debt and cleanup findings

List:

* dead code
* outdated patterns
* confusing naming
* brittle assumptions
* places where current code will block future growth

# 5. Recommended Inbox foundation

Design the better backend shape.
Include:

* recommended event model
* recommended table/schema changes
* recommended enum/type taxonomy
* action model for actionable notifications
* idempotency / dedupe strategy
* status transition model
* naming recommendations
* migration strategy from Activity → Inbox

# 6. API/contract recommendations

Define the backend contracts Codex/frontend will need later.
Include recommended payload shapes for:

* inbox list item
* friend request actionable item
* resolved friend request item
* like notification item
* reply/comment notification item
* click target / navigation metadata

These do not need to be final frontend code, but they must be concrete enough for another AI to implement from.

# 7. Implementation plan

Give a phased backend plan:

* Phase 1: cleanup / rename / stabilize
* Phase 2: schema and event foundation
* Phase 3: friend request actionable flow
* Phase 4: likes + replies/comments inbox generation
* Phase 5: frontend handoff readiness

# 8. Codex handoff section

This section is extremely important.

Write a handoff section specifically for a future Codex prompt that explains:

* what frontend assumptions are safe
* what UI contracts are now available
* what remains unimplemented on frontend
* how Rora Main Inbox should heavily reference the **Aesthetic Verse Activity Overlay**
* how Rora Main Inbox must still become **darker, cleaner, no gradients, and more robust**
* how the overlay should be structured to scale as more notification types arrive later

This section should be written so another AI can immediately use it as implementation context.

---

## Coding / architecture guidance

When sweeping and refactoring, optimize for:

* clarity
* extensibility
* future notification growth
* explicit event typing
* reduced legacy ambiguity
* clean separation between backend notification logic and frontend presentation logic

Do not leave the system as a thin patch on top of old Activity assumptions if those assumptions are weak.

If a broad rename from Activity to Inbox is too risky to do in one pass, state that clearly and propose:

* temporary compatibility layer
* staged rename plan
* exact places where aliasing should exist short-term

---

## Deliverable rules

Your final deliverable must be a **report-first output**, not just code.

If you also make code changes, the report must still come first and must clearly explain:

* what you changed
* why you changed it
* what still remains for Codex/frontend

Where uncertainty exists, state it explicitly instead of pretending the system supports something it does not.

Do not give shallow commentary. I need a real audit and a handoff-quality report that another AI can build from immediately.
