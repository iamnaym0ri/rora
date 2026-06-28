import { z } from "zod";

export const seedAssetEventSchema = z.object({
  verseType: z.string().trim().min(1),
  // Optional self-verse instance id — see feedEventSchema; lets the handler
  // resolve the subaccount via Mode 2 for self-verse instances.
  verseId: z.union([z.number().int().positive(), z.string().min(1)]).optional(),
  assetId: z.string().uuid(),
  eventType: z.enum(["view", "open", "like", "save", "hide", "dismiss"]),
  eventValue: z.number().finite().optional(),
  metadata: z.object({}).passthrough().optional(),
});
