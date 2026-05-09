# Chat Community Channel Hub Pass / Fail Gates

Branch: `phase11ux/chat-community`
Recipe key: `channel_hub`

These gates apply first to Claude Design's blueprint and later to Claude Code's implementation.

## Design Gates

### 1. Real Product Gate

Pass:

- The recipe feels like a complete app-like community product.
- The owner can understand what they created within seconds.
- A member can understand where to read, where to type, and where the community structure lives.

Fail:

- It feels like a generic dashboard.
- It feels like a simple chat page.
- It feels like a collection of empty panels.
- The design could apply unchanged to any archetype.

### 2. Rora-Native Gate

Pass:

- The Verse remains the root social world.
- The design looks premium, composed, dark, and Rora-native.
- Rora identity, owner posture, support posture, and self-verse lifecycle are visible where useful.

Fail:

- It copies Discord branding or exact styling.
- It treats the Verse like a Discord server.
- It hides Rora identity behind generic app chrome.

### 3. Chatroom / Channel Model Gate

Pass:

- The hierarchy `Verse -> chatrooms -> channels -> messages` is explicit.
- Chatrooms and channels have distinct jobs.
- The design supports both a one-channel community and a deeper multi-chatroom community.
- The active channel is visually and behaviorally obvious.

Fail:

- It only designs `chatrooms -> messages` without explaining channel semantics.
- It presents channels as labels with no UX or data implications.
- It does not describe how nested navigation works.

### 4. Navigation Gate

Pass:

- Chatroom/channel navigation is obvious on desktop.
- Tablet behavior is designed.
- Mobile behavior is designed.
- Long lists, active state, private/locked state, and create actions are addressed.

Fail:

- Navigation is buried in a generic panel.
- The active channel is hard to find.
- Mobile navigation is deferred or hand-waved.

### 5. Active Chat Gate

Pass:

- The active channel surface has a clear header, message list, empty state, and composer.
- Primary send/start action is obvious.
- Channel purpose/rules/restrictions have a designed place.
- Loading, error, restricted, and empty states are described.

Fail:

- The center region is just a generic chat box.
- The primary action is hidden.
- The empty channel state is dead or generic.

### 6. Owner Controls Gate

Pass:

- Owner controls are visible and contextual.
- Create chatroom, create channel, invite, edit rules, and restriction concepts are represented.
- Owner setup flow is useful on a brand-new Verse.

Fail:

- Owner controls are hidden in settings only.
- The owner cannot easily create or shape the community.
- Starter suggestions are absent or vague.

### 7. Member Controls Gate

Pass:

- Members can send/start messages, browse channels, understand restrictions, view presence, and act from mobile.
- Member affordances are separate from owner-only controls.

Fail:

- Member actions are unclear.
- Owner-only controls and member controls are mixed without role clarity.

### 8. Empty-State Gate

Pass:

- Empty states feel alive, useful, and specific to Channel Hub.
- Owner first visit, member first visit, empty channel, empty room, empty presence, and restricted channel states are all designed.
- Each empty state has a primary action and, when useful, a secondary action.

Fail:

- Empty panels remain blank.
- Empty copy says only that no content exists.
- Empty states do not move the user toward setup, invite, or first message.

### 9. Restriction / Permission Gate

Pass:

- Age, content type, volume, role, member, invite, and topic restrictions are considered.
- The default UI only exposes what is appropriate, but the design leaves room for restriction indicators and owner controls.
- Composer disabled states and member-facing explanations are described.

Fail:

- Restrictions are ignored.
- Restrictions are listed as future ideas without UX placement.
- Role/private/staff channels have no visible treatment.

### 10. Support-System Gate

Pass:

- Chat/presence service state is considered.
- Degraded or unavailable support states have owner/member-appropriate presentation.
- Internal support details are not overexposed to normal members.

Fail:

- Service availability is ignored.
- Failure states collapse into dead empty panels.

### 11. Implementation Handoff Gate

Pass:

- The blueprint names required blocks, block variants, region contracts, behavior policies, compiler/manifest changes, backend/API changes, data-model expectations, CSS/responsive requirements, and QA screenshots.
- The blueprint distinguishes ideal requirements from staged compatibility options.
- Claude Code can implement from the blueprint without inventing product behavior.

Fail:

- The blueprint is mostly aesthetic direction.
- System requirements are vague.
- Claude Code must guess what to build.

### 12. Predefined Safety Gate

Pass:

- The blueprint explicitly states which concepts are self-verse-only.
- Predefined Verse safety is included in the implementation requirements.
- Aesthetic/predefined regression screenshots and checks are required.

Fail:

- The design assumes all Verse surfaces can consume self-verse-only contracts.
- It omits predefined regression requirements.

## Claude Code Implementation Gates

Claude Code's later implementation must pass these additional gates:

- It treats the Claude Design blueprint as the target spec.
- It implements reusable systems rather than one-off `channel_hub` hacks.
- It explains any blueprint requirement that cannot be implemented and records an exact blocker.
- It preserves existing request/response contracts unless explicitly changed by the blueprint and implementation plan.
- It preserves Supabase-based architecture.
- It does not regress Aesthetic or other predefined Verses.
- It captures screenshots for desktop, tablet, mobile, empty states, and predefined regression.
- It runs the smallest realistic test/build/QA commands.
- It writes a detailed implementation report under `docs/reports/`.

## Automatic Fail Conditions

Any of these blocks acceptance:

- No screenshot evidence.
- Generic dashboard layout.
- Empty rails or dead panels.
- Active channel unclear.
- Channel navigation unclear.
- Primary message action hidden.
- Owner controls hidden.
- Mobile not designed or broken.
- Tablet ignored.
- Restriction model absent.
- Predefined Verse safety absent.
- Implementation hardcodes one screen instead of upgrading reusable systems.
- Claude Code silently approximates nested channels without documenting the chosen architecture path.

