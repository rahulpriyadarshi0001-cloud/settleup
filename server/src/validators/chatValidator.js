import { z } from "zod";

export const postMessageSchema = z.object({
  body: z.string().trim().min(1, "Message cannot be empty").max(1500, "Message too long"),
  replyToExpenseId: z.number().int().positive().nullable().optional(),
});
