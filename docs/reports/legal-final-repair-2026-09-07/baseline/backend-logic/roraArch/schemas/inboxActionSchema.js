import { z } from "zod";
import { INBOX_EVENT_TYPES } from "../contracts/inboxEventVocabulary.js";

// Every action any actionable event accepts, derived from the one vocabulary.
// The handler still checks the action against the SPECIFIC event's list — this
// is the edge filter, not the authority.
const ALL_ACTIONS = [...new Set(
  Object.values(INBOX_EVENT_TYPES).flatMap((definition) => definition.actions || [])
)];

export const inboxActionSchema = z.object({
  eventId: z.union([z.string().min(1), z.number().int().positive()]),
  action: z.enum(ALL_ACTIONS),
});
