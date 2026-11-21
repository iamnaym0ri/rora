import { useEffect, useState } from "react";
import axios from "../../../axios.jsx";
import { nativeSessionBoundary } from "../../../platform/sessionBoundary.js";
import { sharedPostReadPath, validateSharedPostRead } from "./sharedPostRead.js";

// Whether a shared Verse post may show its picture and words in a reply
// (release 2.2.19q, list 01 item 7). A message's shared card is what was true
// when it was sent: the post may since have been deleted or held, and its
// card in the chat then says "This post is no longer available." (the same
// read, SharedFeedPost). One read per shared message for the app session,
// forgotten on a session reset. Until it answers, nothing of the post shows.
const reads = new Map();
nativeSessionBoundary.onReset(() => reads.clear());

const keyOf = (target) => `${nativeSessionBoundary.account() ?? ""}:${target.threadId}:${target.messageId}:${target.contentId}`;

function readAvailability(target) {
  const key = keyOf(target);
  const known = reads.get(key);
  if (known) return known;
  const entry = { status: "checking", promise: null };
  entry.promise = Promise.resolve()
    .then(() => axios.get(sharedPostReadPath(target)))
    .then(({ data }) => {
      const result = validateSharedPostRead(data, target.contentId);
      entry.status = result.access === "member" && result.packet ? "available" : "hidden";
    })
    .catch((error) => {
      entry.status = error?.response?.status === 404 && error?.response?.data?.code === "post_unavailable" ? "gone" : "hidden";
      // Anything but a final answer may be asked again later this session.
      if (entry.status !== "gone") window.setTimeout(() => { if (reads.get(key) === entry) reads.delete(key); }, 60000);
    })
    .then(() => entry.status);
  reads.set(key, entry);
  return entry;
}

/** "checking", "available", "hidden" (not ours to show) or "gone". */
export function useSharedPostAvailability(target) {
  const valid = Boolean(target?.threadId && target?.messageId && target?.contentId);
  const key = valid ? keyOf(target) : "";
  const [state, setState] = useState(() => ({ key, status: valid ? reads.get(key)?.status || "checking" : "hidden" }));
  useEffect(() => {
    if (!valid) return undefined;
    let live = true;
    const entry = readAvailability(target);
    if (entry.status !== "checking") setState({ key, status: entry.status });
    else void entry.promise.then((status) => { if (live) setState({ key, status }); });
    return () => { live = false; };
    // The target is read through its key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, valid]);
  if (!valid) return "hidden";
  return state.key === key ? state.status : reads.get(key)?.status || "checking";
}
