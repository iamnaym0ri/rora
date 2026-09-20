// The first steps handed over at the end of the tour (or straight away, when
// someone skips it). Each key must match a task the backend derives in
// backend-logic/roraArch/services/onboardingService.js — done-state is never
// recorded by a click here. The server observes the real thing (a membership,
// an owned Verse, a friendship, an invite, a profile picture), so the list can
// never claim something happened that did not, and it catches work done
// anywhere: inside a Verse, on another device, before the tour ever ran.
//
// `action` names a handler in TutorialHost.jsx, and every one of them opens
// the real thing (the Library, Verse Studio, the people search, the invite
// sheet, the profile editor) rather than a page the person then has to search.
// `needs` names another task whose completion makes this one possible; until
// then the row explains what to do first instead of offering a button that
// leads nowhere.
//
// `doneTitle` / `doneBody` are what the celebration says when the step is
// observed done: what the person just did, and what it gives them.

export const TUTORIAL_TASKS = Object.freeze([
  Object.freeze({
    key: "join-verse",
    title: "Join a Verse",
    body: "Find a community that feels like you in the Library.",
    action: "open-library",
    actionLabel: "Browse the Library",
    doneTitle: "You joined your first Verse",
    doneBody: "It lives in your Verse Hub now, and its new posts will show up in your Feed.",
  }),
  Object.freeze({
    key: "create-verse",
    title: "Make your own Verse",
    body: "Describe it, Rora sets it up, and you bring it to life.",
    action: "create-verse",
    actionLabel: "Create a Verse",
    doneTitle: "You made a Verse",
    doneBody: "It is yours. Shape it, fill it, and decide who gets in.",
  }),
  Object.freeze({
    key: "add-friend",
    title: "Add a friend",
    body: "Search for someone you know and send them a friend request.",
    action: "find-people",
    actionLabel: "Find people",
    doneTitle: "You reached out to a friend",
    doneBody: "Once they accept, you can message them and bring them into your Verses.",
  }),
  Object.freeze({
    key: "invite-to-verse",
    title: "Invite someone to a Verse",
    body: "Verses are better with people. Send an invite from a Verse you are in.",
    action: "invite",
    actionLabel: "Invite people",
    needs: Object.freeze(["join-verse", "create-verse"]),
    needsCopy: "Join or make a Verse first, then invite people into it.",
    doneTitle: "Your first invite is out",
    doneBody: "Whoever opens that link can step straight into your Verse.",
  }),
  Object.freeze({
    key: "setup-profile",
    title: "Make your profile yours",
    body: "Add a picture and a short bio so people know it is you.",
    action: "open-profile",
    actionLabel: "Edit my profile",
    doneTitle: "Your profile looks like you now",
    doneBody: "A face and a few words: people will know it is you.",
  }),
]);

// The last bow, when every step is done. After it the list is gone for good.
export const FIRST_STEPS_FINALE = Object.freeze({
  title: "You have made Rora yours",
  body: "A Verse, your people, and a profile that looks like you. Your first steps are done, so this list steps aside.",
  actionLabel: "Finish",
});

export const TUTORIAL_TASK_KEYS = Object.freeze(TUTORIAL_TASKS.map((task) => task.key));
