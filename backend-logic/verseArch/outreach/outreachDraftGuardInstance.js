// The default exclusion guard, bound to the real draft table and flags.
//
// Kept apart from the service instance on purpose: `verseModel.js` imports
// this guard for discovery, and the service instance imports `verseModel.js`.
// This file imports neither, so there is no cycle to resolve at load time.

import { outreachDraftModel } from "./outreachDraftModel.js";
import { makeOutreachDraftGuard } from "./outreachDraftGuard.js";
import { outreachDraftsEnabled, outreachOperatorIds } from "./outreachDraftFlags.js";

export const outreachDraftGuard = makeOutreachDraftGuard({
  loadCoordinates: () => outreachDraftModel.listExcludedDraftCoordinates(),
  findDraft: (input) => outreachDraftModel.findUnclaimedDraftForVerse(input),
  enabled: () => outreachDraftsEnabled(),
  operatorIds: () => outreachOperatorIds(),
});

export { verseIdInList } from "./outreachDraftGuard.js";
