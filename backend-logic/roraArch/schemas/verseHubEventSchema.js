import { z } from "zod";

const verseEventTypes = [
  "impression",
  "click",
  "enter",
  "join",
  "dismiss",
  "undismiss",
  "like",
  "unlike",
  "dwell",
  "return",
];

export const verseHubEventSchema = z.object({
  verseKey: z.string().trim().min(1, "verseKey is required"),
  eventType: z.enum(verseEventTypes),
  surface: z.string().trim().min(1).max(64).optional(),
  context: z.object({}).passthrough().optional(),
});
