import { z } from "zod";

// Release 2.2.18 (owner item 20): POST /verses/presence/heartbeat.
export const presenceHeartbeatSchema = z.object({
  verseType: z.string().min(1).max(50),
  verseId: z.union([z.number().int().positive(), z.string().min(1).max(40)]).nullish(),
  state: z.enum(["active", "idle"]),
});
