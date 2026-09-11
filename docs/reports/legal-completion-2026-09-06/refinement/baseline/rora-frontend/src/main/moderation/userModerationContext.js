import { createContext, useContext } from "react";

/**
 * The one place the product asks to block, restrict or report a person.
 *
 * These two decisions can be reached from a DM header, a profile, a member
 * list, a comment, a Verse chat row and Settings — six surfaces that used to
 * mean six different confirmations, or none. The context makes the modal a
 * platform primitive: a caller anywhere says WHO, and the provider owns the
 * copy, the consequences, the request and the outcome.
 *
 * `openBlock` and `openReport` both resolve when the modal closes, so a caller
 * that needs to react (drop the thread out of the rail, navigate away) can
 * await the result instead of guessing.
 */
export const UserModerationContext = createContext(null);

const NOOP_RESULT = Promise.resolve(null);

/**
 * Falls back to a no-op rather than throwing when no provider is mounted.
 *
 * The Verse runtime renders inside the same tree as Main, but harnesses and
 * fixture pages mount single blocks in isolation — and a chat row that throws
 * on render because a provider is missing is a worse failure than one whose
 * report button quietly does nothing in a fixture.
 */
export function useUserModeration() {
  return useContext(UserModerationContext) || {
    openBlock: () => NOOP_RESULT,
    openReport: () => NOOP_RESULT,
    available: false,
  };
}
