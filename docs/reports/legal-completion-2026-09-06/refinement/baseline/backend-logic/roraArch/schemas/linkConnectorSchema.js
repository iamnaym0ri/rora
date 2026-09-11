import { z } from "zod";

export const linkConnectorSchema = z.object({
  connectorType: z.enum(["spotify", "gaming", "social", "custom"]),
  connectorKey: z.string().min(1).max(50),
  displayName: z.string().max(100).optional(),
  externalUsername: z.string().max(100).optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});
