import { z } from "zod";

export const cancelFriendRequestSchema = z.object({
  receiverUsername: z.string().min(1),
});
