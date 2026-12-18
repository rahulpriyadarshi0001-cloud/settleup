import { z } from "zod";

export const createTicketSchema = z.object({
  category: z.enum(["BUG", "EXPENSE_DISPUTE", "FEATURE", "ACCOUNT", "OTHER"]),
  subject: z.string().trim().min(3, "Subject must be at least 3 characters").max(120),
  message: z.string().trim().min(10, "Please describe the issue (at least 10 characters)").max(2000),
});
