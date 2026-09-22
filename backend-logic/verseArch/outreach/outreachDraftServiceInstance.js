// The default outreach draft service, bound to the real authorities.
// Routes, the generate flow and the expiry job import this; tests build their
// own with `makeOutreachDraftService`.

import * as verseModel from "../verseModel.js";
import { discardVerse, DISCARD_ORIGIN } from "../lifecycle/verseLifecycleService.js";
import { outreachDraftModel } from "./outreachDraftModel.js";
import { makeOutreachDraftService } from "./outreachDraftService.js";
import { outreachDraftGuard } from "./outreachDraftGuardInstance.js";

export const outreachDraftService = makeOutreachDraftService({
  model: outreachDraftModel,
  discardVerse: (input) => discardVerse(input),
  fetchVerseById: (id, options) => verseModel.fetchVerseById(id, options),
  fetchVerseBySlug: (slug) => verseModel.fetchVerseBySlug(slug),
  onDraftSetChanged: () => outreachDraftGuard.invalidate(),
  discardOrigin: DISCARD_ORIGIN.OPERATOR_CLEANUP,
});
