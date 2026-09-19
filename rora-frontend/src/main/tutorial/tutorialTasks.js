// The first steps handed over at the end of the tour (or straight away, when
// someone skips it). Each key must match a task the backend derives in
// backend-logic/roraArch/services/onboardingService.js — done-state is never
// recorded by a click here. The server observes the real thing (a membership,
// an owned Verse, a friendship, an invite, a profile picture), so the list can
// never claim something happened that did not, and it catches work done
// anywhere: inside a Verse, on another device, before the tour ever ran.
//
// `action` names a handler in useTutorialActions.js. `needs` names another
// task whose completion makes this one possible; until then the row explains
// what to do first instead of offering a button that leads nowhere.

export const TUTORIAL_TASKS = Object.freeze([
  Object.freeze({
    key: "join-verse",
    title: "Join a Verse",
    body: "Find a community that feels like you in the Library.",
    action: "open-library",
    actionLabel: "Browse the Library",
  }),
  Object.freeze({
    key: "create-verse",
    title: "Make your own Verse",
    body: "Describe it, Rora sets it up, and you bring it to life.",
    action: "create-verse",
    actionLabel: "Create a Verse",
  }),
  Object.freeze({
    key: "add-friend",
    title: "Add a friend",
    body: "Search for someone you know and send them a friend request.",
    action: "find-people",
    actionLabel: "Find people",
  }),
  Object.freeze({
    key: "invite-to-verse",
    title: "Invite someone to a Verse",
    body: "Verses are better with people. Send an invite from a Verse you are in.",
    action: "invite",
    actionLabel: "Invite people",
    needs: Object.freeze(["join-verse", "create-verse"]),
    needsCopy: "Join or make a Verse first, then invite people into it.",
  }),
  Object.freeze({
    key: "setup-profile",
    title: "Make your profile yours",
    body: "Add a picture and a short bio so people know it is you.",
    action: "open-profile",
    actionLabel: "Open my profile",
  }),
]);

export const TUTORIAL_TASK_KEYS = Object.freeze(TUTORIAL_TASKS.map((task) => task.key));
