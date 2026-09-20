// One-step pointers for the first-steps list, on the same layer and anchors
// as the tour (TutorialLayer), so the contract test covers their targets too.
//
// A first step opens the real thing (the Library, Verse Studio, the people
// search, the invite sheet, the profile editor). A pointer is only for the one
// case where that cannot be done for the person: inviting needs a Verse that
// is theirs to invite into, and when the Verse on screen is not one, Overview
// asks for this pointer instead of failing silently.

export const TUTORIAL_HINTS = Object.freeze({
  invite: Object.freeze({
    id: "hint-invite",
    kind: "spotlight",
    section: "overview",
    target: Object.freeze(["overview-invite", "overview-cards"]),
    title: "Invite someone into a Verse",
    body: Object.freeze([
      "Pick a Verse you own, or a public one, then choose Invite or Share. Send it to a friend on Rora, or copy the link anywhere.",
    ]),
    primaryLabel: "Got it",
  }),
});

export function getTutorialHint(key) {
  return Object.prototype.hasOwnProperty.call(TUTORIAL_HINTS, key) ? TUTORIAL_HINTS[key] : null;
}
