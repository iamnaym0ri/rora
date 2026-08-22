import { z } from "zod";
import { DATA_CLASS_KEYS } from "../serviceOutlet/serviceOutletContract.js";

// The grant is bounded to classes the outlet actually declares. A request
// naming an unknown class is refused here rather than reaching the contract,
// and the enum is DERIVED from the class registry so registering a new class
// widens this schema with no edit.
export const serviceAttachSchema = z.object({
  grantedClasses: z.array(z.enum(DATA_CLASS_KEYS)).min(1).max(16).optional(),
  reason: z.string().trim().min(1).max(500).nullable().optional(),
});

export const serviceStateChangeSchema = z.object({
  reason: z.string().trim().min(1).max(500).nullable().optional(),
});
