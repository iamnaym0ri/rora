# Chat Community Channel Hub Blueprint Template

Use this as the required output format for Claude Design.

## 1. Recipe Identity

- Recipe key:
- User-facing recipe name:
- Alternative display names considered:
- Archetype:
- Branch inspected:
- Blueprint author/session:
- Date:

## 2. Product Description

- One-sentence product description:
- Longer product explanation:
- Ideal community/use case:
- What problem this recipe solves:
- What a new owner should feel after creating it:
- What a new member should understand within the first 10 seconds:

## 3. Emotional And Visual Tone

- Emotional tone:
- Visual tone:
- Density:
- Motion posture:
- Surface/chrome posture:
- What feels premium:
- What makes it Rora-native:
- What prevents it from becoming a Discord clone:
- Visual anti-goals:

## 4. Discord-Inspired Concepts Used

List the concepts borrowed at an abstract product level, not as copied branding:

- Server-like community organization translated into Verse language:
- Chatroom/channel hierarchy:
- Active chat surface:
- Channel header:
- Composer:
- Member/presence rail:
- Pinned/rules/context surface:
- Role/permission indicators:
- Owner/moderator tools:

## 5. Rora-Native Concepts Added

- Verse identity treatment:
- Owner control posture:
- Support-system visibility:
- Manifest/recipe awareness:
- Self-verse lifecycle awareness:
- Rora-specific social-world cues:
- Customization posture:

## 6. Default Starter Structure

Define the starter structure that appears immediately after creation.

Required format:

```text
Chatroom name
  channel-name - purpose - default restriction/posture
```

Include:

- Minimum simple-community default:
- Full recommended default:
- Optional starter channels:
- Channels that should be created automatically:
- Channels that should be suggested but not created:
- Which channel is active by default:
- What appears if there are zero real messages:

## 7. Chatroom / Channel / Message Model

- Ideal hierarchy:
- Difference between chatroom and channel:
- How channels are grouped:
- How messages belong to channels:
- Whether a chatroom can have one channel:
- Whether a channel can be promoted as the visible default:
- How private/staff/locked channels appear:
- How channel purpose/rules appear:
- How active channel state is stored or represented:
- Compatibility expectation if current architecture only supports `chatrooms -> messages`:
- Migration expectation if true nested semantics are needed:

## 8. Desktop Layout

Describe the desktop composition in detail.

Include:

- Overall viewport posture:
- Topbar or identity strip:
- Left navigation region:
- Center active chat region:
- Right member/presence/context region:
- Optional secondary context/pinned surface:
- Header behavior:
- Composer behavior:
- Scroll ownership:
- Empty state placement:
- Owner control placement:
- Member control placement:
- Invite/create action placement:

## 9. Tablet Layout

Include:

- What remains visible:
- What collapses:
- Whether channel nav becomes a drawer, rail, or segmented panel:
- Whether member presence becomes a tab, drawer, or inline strip:
- Header and composer behavior:
- Scroll ownership:
- Touch target expectations:
- What must not overflow:

## 10. Mobile Layout

Include:

- First screen:
- Channel navigation model:
- Chatroom switcher model:
- Active channel header:
- Composer:
- Member/presence access:
- Owner controls access:
- Invite/create actions:
- Empty state:
- Drawer or sheet behavior:
- Sticky regions:
- Scroll ownership:
- Back behavior:
- What must not be hidden:

## 11. Region Map

Define the region contracts.

For each region:

- Region id:
- Product role:
- Priority:
- Density:
- Owned data:
- Accepted block roles:
- Shared data hints:
- Desktop behavior:
- Tablet behavior:
- Mobile behavior:
- Empty-state behavior:
- Failure/loading behavior:

Required consideration:

- Does the existing `left/center/right/topbar` region model suffice?
- If not, what region contract must Claude Code add?

## 12. Block Map

For each block or proposed block variant:

- Block name:
- Existing block or new block:
- Region:
- Purpose:
- Required props:
- Required data:
- Required behavior policy:
- Empty state:
- Loading state:
- Error state:
- Owner/member visibility:
- Reusable beyond `channel_hub`:

Consider these likely blocks:

- Channel navigation / room network block.
- Active channel chat block.
- Channel header block.
- Message composer variant.
- Member/presence rail block.
- Pinned/rules/context block.
- Owner setup/control block.
- Invite/create action block.
- Suggested starter channels block.
- Empty community setup block.

## 13. Channel Navigation Model

- How chatrooms are listed:
- How channels are nested:
- How active channel is indicated:
- How unread/new activity is indicated:
- How locked/private channels are indicated:
- How owner-only controls appear:
- How create channel/chatroom appears:
- How channel search/filter works, if included:
- How long lists behave:
- Keyboard/touch behavior:
- Mobile equivalent:

## 14. Active Chat Surface

- Header contents:
- Channel purpose/rules:
- Message list behavior:
- Message grouping:
- Empty-message state:
- Composer placement:
- Composer actions:
- Attachment/media posture:
- Reply/thread posture, if any:
- Slow mode or restricted state posture:
- Loading/error states:
- Presence cues:

## 15. Member / Presence Surface

- What appears in the member rail:
- Online/active indicators:
- Role grouping:
- Owner/moderator indicators:
- Empty presence state:
- Member search/filter, if included:
- Click/tap behavior:
- Mobile equivalent:
- Privacy/safety considerations:

## 16. Owner Controls

- Always-visible owner controls:
- Contextual owner controls:
- Create chatroom:
- Create channel:
- Edit channel purpose/rules:
- Restriction controls:
- Invite controls:
- Starter-channel suggestions:
- Moderation/admin controls:
- Where controls live on desktop/tablet/mobile:
- Which controls are deferred but must be designed for:

## 17. Member Controls

- Send/start message:
- Browse chatrooms/channels:
- View channel rules:
- Join/leave/follow channel if relevant:
- Invite/share if allowed:
- Report/moderation affordance if relevant:
- Profile/member actions:
- Mobile member actions:

## 18. Invite And Create Actions

- Primary invite action:
- Secondary invite actions:
- Create channel action:
- Create chatroom action:
- Suggested channels action:
- Owner setup action:
- Placement by viewport:
- Empty-state placement:
- Disabled/loading/error states:

## 19. Empty States

Design separate states for:

- Brand-new Verse with no messages:
- Owner's first visit:
- Member's first visit:
- Empty channel:
- Empty chatroom:
- Empty member/presence rail:
- Locked/private channel without access:
- Announcements-only channel:
- Failed or unavailable support/API state:

For each state:

- Message:
- Primary action:
- Secondary action:
- Visual treatment:
- Owner/member differences:
- What system data it requires:

## 20. Starter Channel Recommendations

- Recommended starter chatrooms:
- Recommended starter channels:
- Optional channels by community type:
- Owner customization flow:
- How suggestions appear:
- How accepted suggestions become real structure:
- How ignored suggestions disappear:

## 21. Channel Restriction Model

Cover:

- Age-restricted channels:
- Content-type restrictions:
- Images only:
- Links only:
- Text only:
- Announcements only:
- Media allowed:
- Slow mode:
- Message length limit:
- Upload limit:
- Cooldown:
- Owner-only:
- Moderator-only:
- Members-only:
- Invited-members-only:
- Topic/rules restrictions:

For each relevant restriction:

- Member-facing indicator:
- Composer behavior:
- Owner edit behavior:
- API/data expectation:
- Deferred/staged note if not required for v1:

## 22. Behavior And Algorithm Posture

- Conversation posture:
- Presence posture:
- Onboarding posture:
- Discovery posture:
- Notification/unread posture:
- Feed-support posture:
- Drawer/navigation posture:
- Integrity/moderation posture:
- Support-state posture:
- Which policies are compiler-derived:
- Which policies are owner-mutable:
- Which policies are future-only:

## 23. Support-System Indicators

- What support/state indicators should exist:
- Where service availability appears:
- How degraded chat/presence states appear:
- How owner-visible support details appear:
- How member-visible support details appear:
- What should remain hidden from normal members:

## 24. Data Model Expectations

Describe ideal data needs without implementing them.

- Required entities:
- Chatroom fields:
- Channel fields:
- Message fields:
- Presence fields:
- Permission fields:
- Restriction fields:
- Starter template fields:
- Migration likely needed:
- Compatibility layer possible:
- Open questions for Claude Code:

## 25. Backend / API Expectations

- Required read APIs:
- Required write APIs:
- Create chatroom:
- Create channel:
- Update channel:
- Send message:
- Fetch messages:
- Fetch presence:
- Fetch restrictions:
- Invite/share:
- Permission checks:
- Rate limits:
- Error states:
- Whether current endpoints may be reused:
- Required contract changes:

## 26. Compiler / Manifest Expectations

- New recipe id expectation:
- Manifest fields:
- Runtime fields:
- Region policy fields:
- Behavior policy fields:
- Starter structure fields:
- Block mode safety:
- Validation needs:
- Preview behavior:
- Backward compatibility:
- Predefined Verse isolation:

## 27. Block Prop / Variant Expectations

- New block props:
- New block variants:
- Data shape:
- Behavior shape:
- Empty-state props:
- Restriction props:
- Presence props:
- Owner-control props:
- Mobile props:
- Reusability notes:

## 28. Region Contract Expectations

- Required region roles:
- Accepted block roles:
- Shared data hints:
- Density contracts:
- Priority contracts:
- Collapse behavior:
- Drawer/sheet behavior:
- Scroll ownership contracts:
- Validation needs:

## 29. CSS / Responsive Expectations

- Layout primitives:
- Breakpoints:
- Desktop grid:
- Tablet grid:
- Mobile stack/drawer:
- Height constraints:
- Sticky header:
- Sticky composer:
- Scroll containers:
- Overflow rules:
- Text wrapping:
- Touch targets:
- Contrast:
- Motion/reduced motion:

## 30. Predefined Verse Safety Notes

- Which parts are self-verse-only:
- Which selectors must be scoped:
- Which block props must avoid predefined assumptions:
- Which manifest fields are self-verse-only:
- Aesthetic regression concerns:
- Tech/anime/car predefined concerns:
- Required regression checks:

## 31. Screenshot / QA Expectations

Required screenshot matrix:

- Desktop 1440 x 900, default empty owner state.
- Desktop 1440 x 900, populated representative state.
- Tablet 834 x 1112, active channel.
- Tablet 834 x 1112, navigation open.
- Mobile 390 x 844, active channel.
- Mobile 390 x 844, channel navigation open.
- Mobile 390 x 844, owner controls access.
- Locked/restricted channel state.
- Aesthetic/predefined regression screenshot.

Required checks:

- No horizontal overflow.
- No hidden primary action.
- No empty rails.
- Active channel is obvious.
- Channel navigation is obvious.
- Owner controls visible.
- Member controls visible.
- Empty states useful.
- Rora-native identity visible.

## 32. Pass / Fail Gates For Claude Code

Define what implementation must satisfy.

Required:

- Product fidelity:
- Layout fidelity:
- Chatroom/channel model fidelity:
- Owner/member control fidelity:
- Empty-state fidelity:
- Responsive fidelity:
- Manifest/compiler fidelity:
- Backend/API fidelity:
- Predefined safety:
- Screenshot evidence:

Automatic blockers:

- Generic dashboard.
- Empty black boxes.
- Active channel unclear.
- Channel navigation unclear.
- Primary action hidden.
- Owner controls hidden.
- Mobile not designed.
- Predefined regression.
- Blueprint requirements silently ignored.

## 33. Deferred Items

List any design ideas intentionally deferred:

- Deferred idea:
- Why deferred:
- What system would be needed:
- How to avoid blocking v1:

## 34. Open Questions For Claude Code

List concrete implementation questions:

- Question:
- Files to inspect:
- Likely options:
- Recommended decision criteria:

## 35. Final Blueprint Summary

- Most important design decision:
- Most important system requirement:
- Highest implementation risk:
- Minimum faithful v1:
- What must not be compromised:

