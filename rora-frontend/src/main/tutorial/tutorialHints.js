// One-step spotlights for the first-steps list. A task button that only
// changed page would leave a newcomer on a busy screen with no idea which
// control mattered; a hint shows the control, says one sentence about it, and
// gets out of the way. Same layer and anchors as the tour (TutorialLayer), so
// the contract test covers these targets too.
//
// `bodyByViewport` exists because the same task is reached differently: on a
// desktop the edit button hides behind the profile's ⋮ menu, on a phone it is
// right there.

export const TUTORIAL_HINTS = Object.freeze({
  "find-people": Object.freeze({
    id: "hint-find-people",
    kind: "spotlight",
    section: "feed",
    target: Object.freeze(["main-search"]),
    title: "Find people you know",
    body: Object.freeze([
      "Search for someone by name. Tap Add friend beside them, or open their profile and send a friend request from there.",
    ]),
    primaryLabel: "Start searching",
  }),
  invite: Object.freeze({
    id: "hint-invite",
    kind: "spotlight",
    section: "overview",
    target: Object.freeze(["overview-invite", "overview-cards"]),
    title: "Invite someone into a Verse",
    body: Object.freeze([
      "Pick one of your Verses here, then choose Invite. You can send the invite to a friend on Rora or share the link anywhere.",
    ]),
    primaryLabel: "Got it",
  }),
  "setup-profile": Object.freeze({
    id: "hint-setup-profile",
    kind: "spotlight",
    section: "profile",
    target: Object.freeze(["profile-edit", "profile-identity"]),
    title: "Make your profile yours",
    body: Object.freeze([
      "Open your profile actions and choose Edit profile to add a picture and a short bio.",
    ]),
    bodyByViewport: Object.freeze({
      phone: Object.freeze(["Tap Edit profile to add a picture and a short bio, so people know it is you."]),
    }),
    primaryLabel: "Got it",
  }),
});

export function getTutorialHint(key) {
  return Object.prototype.hasOwnProperty.call(TUTORIAL_HINTS, key) ? TUTORIAL_HINTS[key] : null;
}
