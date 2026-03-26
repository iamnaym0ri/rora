import { z } from "zod";

export const seedAssetEventSchema = z.object({
  verseType: z.string().trim().min(1),
  assetId: z.string().uuid(),
  eventType: z.enum(["view", "open", "like", "save", "hide", "dismiss"]),
  eventValue: z.number().finite().optional(),
  metadata: z.object({}).passthrough().optional(),
});
