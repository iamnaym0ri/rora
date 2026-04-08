
---

## Refined Codex Brief

You are making a **targeted frontend correction pass** for Rora’s new share system.

This is **not** a broad redesign of the share architecture.
The backend share system already works. Links resolve. Public routes exist. Shareability is already handled.

Your job is to fix **what happens when a user clicks a shared Rora link**, and make that experience match the product vision.

There are **two different categories of shared links** and they must behave differently:

1. **Shared content links**

   * Rora Main content
   * Aesthetic Verse content

2. **Shared profile links**

   * Rora Main profile pages

The current implementation technically works, but the landing experience is wrong.

---

# PRIMARY GOAL

Make the share-entry experience feel intentional, polished, and aligned with Rora.

Right now the shared-content landing pages look foreign to Rora and have weak UI/UX.

For shared content, the founder has now decided that **users should not be able to view user-generated content without an account**.

So the system needs to change accordingly.

---

# IMAGE REFERENCE ORDER

The image order matters. Use them exactly like this:

* **Image 1** = current bad shared landing page for a **Rora Main content link**
* **Image 2** = current bad shared landing page for an **Aesthetic Verse content link**
* **Image 3** = current shared landing page for a **Rora profile link**
* **Image 4** = Discord example showing the difference between a raw Rora link and a rich preview card (Pinterest example demonstrates the desired preview-card behavior in chat)
* **Image 5** = the actual in-app **Rora profile page** that the shared profile flow should resemble

Do not confuse these images.

---

# PART 1 — SHARED CONTENT LINKS

This applies to:

* shared Rora Main posts/tweets
* shared Aesthetic Verse posts

## Current problem

When a shared content link is clicked, the user lands on the current public share page shown in **Image 1** and **Image 2**.

Those pages:

* do not feel like Rora
* do not feel polished
* do not match the desired flow anymore

## New required behavior

When a user clicks a **shared content link**, they should **not** land on the current public content preview page.

Instead:

### If the visitor is not authenticated

* they should be sent directly to the **Rora login/signup entry flow**
* they should not be allowed to view the shared user content first
* this applies especially strongly to Verse content

### If the visitor already has an active authenticated session

* they should deep-link directly into the actual content destination inside Rora

### If the visitor signs up or logs in from the share entry

* the system must preserve the target
* after auth completes, the user should be redirected **all the way to the actual content**
* this deep-link should resolve into the proper destination, especially for Aesthetic Verse content

This deep-linking behavior is one of the most important parts of this pass.

## Important note

Do **not** keep the current public content landing page behavior for shared content links.
The product decision has changed.

Shared content links are now:

* **auth gate first**
* then **deep-link into content after login/signup**

---

# PART 2 — CONTENT LINK PREVIEW CARDS IN CHAT / EXTERNAL PLATFORMS

This is related but separate.

## Current problem

When a Rora content link is pasted into chat or another platform, it shows as a plain raw link.

In **Image 4**, the Rora links are just plain links, while the Pinterest link expands into a rich preview card.

## Required behavior

Rora content links should generate a rich preview card when pasted into supported chat/platform environments.

For content links, the preview card should show:

* a content image if the shared content has one
* title / object label if appropriate
* creator / source context if supported by the existing metadata contract
* polished preview behavior similar in spirit to what Pinterest is doing in Image 4

This is especially important for:

* Rora Main content links
* Aesthetic Verse content links

The point is:

* the raw link should unfurl into a content preview card
* it should feel like a legitimate shareable object from a polished platform

Do not change backend metadata contracts unless frontend work absolutely requires consuming what already exists differently.
This pass is mainly about the frontend/share-entry experience, but if there is existing metadata wiring already available, use it correctly.

---

# PART 3 — SHARED PROFILE LINKS

This applies to:

* Rora Main profile share links

## Current problem

The current shared profile landing shown in **Image 3** is not the desired experience.

## New required behavior

Shared profile links should **not** behave like shared content links.

When a user clicks a **shared profile link**, they should land on a page that behaves like the actual Rora profile page.

Use **Image 5** as the behavioral and visual reference.

### Required profile-share behavior

The shared profile page should feel like the real Rora profile page:

* same overall structure
* same profile identity presentation
* same content feed presentation
* same scrollable experience
* same sense that the user is “inside” a real Rora profile

But with **three important differences**:

### Difference 1 — Auth buttons in the top-right island

On the top-right island, include:

* a **Sign Up** button
* a **Log In** button

These must still look like they belong to Rora’s theme and shell.

### Difference 2 — View allowed, interaction blocked

The visitor should be allowed to:

* scroll the profile
* view the profile
* look at the public content on the page

But they should **not** be allowed to interact with anything.

### Difference 3 — Any attempted interaction triggers auth prompt

The moment the visitor tries to do anything interactive on the page, a popup/auth prompt should appear asking them to:

* sign up
* or log in

And this applies to **anything interactive**, meaning:

* clicking content
* clicking follow/message-style actions
* clicking into deeper profile interactions
* any engagement action

So the profile share page is:

* **viewable**
* **scrollable**
* but **not interactable until authenticated**

That is different from shared content links, which should now auth-gate immediately.

---

# PART 4 — UX DISTINCTION BETWEEN CONTENT SHARES AND PROFILE SHARES

Codex must preserve this distinction clearly:

## Shared content links

* unauthenticated user → go to login/signup flow immediately
* authenticated user → deep-link to content
* after auth → deep-link to exact content
* no public content viewing first

## Shared profile links

* unauthenticated user → may view and scroll the profile page
* but all interactions are locked behind auth prompt
* authenticated user → should be able to enter the normal profile experience

Do not blur these two cases together.

---

# PART 5 — VISUAL / THEMATIC REQUIREMENTS

Do not change Rora’s theme.

All new or modified surfaces must:

* match polished Rora Main
* feel like real Rora
* use existing visual language
* not introduce random gradients, colors, or foreign UI patterns
* not look like generic landing pages

### For content-share auth entry

Even though shared content now routes to auth, the path should still feel deliberate and premium, not jarring.

### For shared profile page

The page should look like the actual Rora profile shell, not like a stripped public microsite.

---

# PART 6 — IMPLEMENTATION PRIORITIES

Implement in this order:

### 1. Shared content link flow correction

* replace current public content landing behavior
* unauthenticated users go to login/signup
* authenticated users deep-link into the actual content
* after auth, deep-link must persist and complete correctly

### 2. Shared profile link behavior correction

* make shared profile links render like the real Rora profile page
* preserve scroll/view access
* block all interaction behind auth prompt
* add Sign Up / Log In controls in the top-right island

### 3. Interaction-gating system for shared profile view

* detect attempted interaction
* show auth prompt immediately
* do not allow real interaction unless logged in

### 4. Share-preview/unfurl presentation validation

* make sure content links produce rich preview-card behavior where supported
* especially for image-based content

---

# PART 7 — THINGS NOT TO DO

Do NOT:

* redesign the entire share architecture
* change backend shareability rules
* make shared content publicly viewable again
* weaken the distinction between content shares and profile shares
* create a new visual style
* turn shared profiles into static public landing cards instead of real profile-like pages

---

# PART 8 — SUCCESS CONDITION

This pass is successful if:

### Content links

* no longer land on the weak pages from Image 1 and Image 2
* auth-gate correctly
* deep-link correctly after login/signup
* feel intentional

### Profile links

* behave like the real profile page shown in Image 5
* allow viewing and scrolling
* block interaction behind auth prompt
* include Sign Up / Log In in the top-right island

### Link previews

* shared Rora links show rich preview-card behavior where supported
* especially for content links
* no more plain dead-looking raw-link behavior where the metadata contract already supports preview

---

If you want, I can also turn this into an even more **Codex-agent-style task brief** with sections like:

* Files to inspect first
* Expected routes to modify
* Verification checklist
* Report format for `agent_docs`
