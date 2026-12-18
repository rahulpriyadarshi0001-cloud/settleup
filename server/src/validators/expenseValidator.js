import { z } from "zod";

const positiveInt = z.number().int("Must be a positive integer").positive("Must be > 0");
const nonNegInt = z.number().int("Must be an integer in paise").min(0, "Cannot be negative");

const EXPENSE_CATEGORIES = [
  "General",
  "Food",
  "Stay",
  "Travel",
  "Shopping",
  "Utilities",
  "Entertainment",
];

const CURRENCY_CODES = ["INR", "USD", "EUR", "GBP", "AED", "THB", "SGD", "JPY"];

const receiptUrlSchema = z
  .string()
  .trim()
  .max(2_000_000, "Receipt file exceeds maximum supported size")
  .refine(
    (v) =>
      v === "" ||
      v.startsWith("https://") ||
      /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(v),
    "Receipt must be an HTTPS URL or PNG/JPEG/WEBP image"
  )
  .nullable()
  .optional();

const baseExpenseFields = {
  title: z.string().trim().min(1, "Title is required").max(100),
  amountPaise: positiveInt,
  paidBy: positiveInt.optional(),
  category: z.enum(EXPENSE_CATEGORIES).default("General"),
  currencyCode: z.enum(CURRENCY_CODES).default("INR"),
  receiptUrl: receiptUrlSchema,
};

export const createExpenseSchema = z.discriminatedUnion("splitType", [
  z.object({
    ...baseExpenseFields,
    splitType: z.literal("EQUAL"),
    participantIds: z.array(positiveInt).min(1, "At least 1 participant required"),
  }),
  z.object({
    ...baseExpenseFields,
    splitType: z.literal("EXACT"),
    splits: z
      .array(
        z.object({
          userId: positiveInt,
          owedPaise: nonNegInt,
        })
      )
      .min(1, "At least 1 split entry required"),
  }),
  z.object({
    ...baseExpenseFields,
    splitType: z.literal("PERCENT"),
    splits: z
      .array(
        z.object({
          userId: positiveInt,
          percent: z.number().min(0, "Percent cannot be negative").max(100, "Percent cannot exceed 100"),
        })
      )
      .min(1, "At least 1 split entry required"),
  }),
]);
