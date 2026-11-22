import { useSharedPost } from "./sharedPostCache.js";

// Whether a shared Verse post may show its picture and words in a reply
// (release 2.2.19q, list 01 item 7). A message's shared card is what was true
// when it was sent: the post may since have been deleted or held, and its
// card in the chat then says "This post is no longer available." Refinement
// list 02 A1: the same cached read as the chat's card (sharedPostCache.js),
// per account and post, for the app session, forgotten on a session reset.
// Until it answers, nothing of the post shows.

/** "checking", "available", "hidden" (not ours to show) or "gone". */
export function availabilityOf(entry) {
  if (!entry) return "checking";
  if (entry.status === "available" || entry.status === "gone" || entry.status === "checking") return entry.status;
  return "hidden";
}

export function useSharedPostAvailability(target) {
  const valid = Boolean(target?.threadId && target?.messageId && target?.contentId);
  const { entry } = useSharedPost(valid ? target : null);
  return valid ? availabilityOf(entry) : "hidden";
}
