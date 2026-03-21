import { z } from "zod";

export const unlinkConnectorSchema = z.object({
  connectorType: z.enum(["spotify", "gaming", "social", "custom"]),
  connectorKey: z.string().min(1).max(50),
});
