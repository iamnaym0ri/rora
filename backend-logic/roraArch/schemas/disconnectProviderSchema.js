import { z } from "zod";

/**
 * Disconnecting a provider is reauthenticated: the password proves the person
 * still has a working way in once the link is gone. See disconnectProvider.
 */
export const disconnectProviderSchema = z.object({
  password: z.string().min(1).max(200),
});
