// The few window events the first steps use to talk to the rest of Main.
// Kept apart from the host so a section can say "something happened" without
// importing the tutorial itself.

// Asks the shell to put the cursor in its people search (MainShell listens).
export const MAIN_SEARCH_FOCUS_EVENT = "rora:main-search:focus";

// A surface just did something a first step watches for (sent a friend
// request, saved a profile, closed the invite sheet): re-read the list now
// rather than on the next page change, so the celebration is immediate.
export const FIRST_STEPS_REFRESH_EVENT = "rora:first-steps:refresh";

// Overview could not open an invite for the Verse on screen (not one the
// person can invite into): show where to look instead of failing silently.
export const FIRST_STEPS_HINT_EVENT = "rora:first-steps:hint";

export function announceFirstStepProgress() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(FIRST_STEPS_REFRESH_EVENT));
}

export function requestFirstStepHint(hintKey) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(FIRST_STEPS_HINT_EVENT, { detail: hintKey }));
}
