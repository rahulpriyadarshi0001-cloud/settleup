import { z } from "zod";

export const createExpenseSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(100),
  amountPaise: z.number().int("Amount must be integer paise").positive("Amount must be > 0"),
  paidBy: z.number().int().positive().optional(),
  splitType: z.literal("EQUAL"),
  participantIds: z.array(z.number().int().positive()).min(1, "At least 1 participant required"),
});