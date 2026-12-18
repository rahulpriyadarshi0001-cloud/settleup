import { z } from "zod";

const positiveInt = z.number().int("Must be a positive integer").positive("Must be > 0");
const nonNegInt = z.number().int("Must be an integer in paise").min(0, "Cannot be negative");

export const createNudgeSchema = z.object({
  toUserId: positiveInt,
  amountPaise: positiveInt,
  message: z.string().trim().max(300).optional(),
});

const baseRecurringFields = {
  title: z.string().trim().min(1, "Title is required").max(100),
  category: z
    .enum(["General", "Food", "Stay", "Travel", "Shopping", "Utilities", "Entertainment"])
    .default("Utilities"),
  amountPaise: positiveInt,
  paidBy: positiveInt.optional(),
  interval: z.enum(["WEEKLY", "MONTHLY"]),
  startNow: z.boolean().optional(),
};

export const createRecurringSchema = z.discriminatedUnion("splitType", [
  z.object({
    ...baseRecurringFields,
    splitType: z.literal("EQUAL"),
    participantIds: z.array(positiveInt).min(1),
  }),
  z.object({
    ...baseRecurringFields,
    splitType: z.literal("EXACT"),
    splits: z.array(z.object({ userId: positiveInt, owedPaise: nonNegInt })).min(1),
  }),
  z.object({
    ...baseRecurringFields,
    splitType: z.literal("PERCENT"),
    splits: z.array(z.object({ userId: positiveInt, percent: z.number().min(0).max(100) })).min(1),
  }),
]);

export const toggleRecurringSchema = z.object({
  isActive: z.boolean(),
});

export const scanReceiptSchema = z.object({
  imageBase64: z.string().max(2_000_000).optional(),
  mimeType: z.string().max(40).optional(),
  rawTextHint: z.string().max(5000).optional(),
});
