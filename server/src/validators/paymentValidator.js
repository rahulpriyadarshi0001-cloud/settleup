import { z } from "zod";

const positiveInt = z.number().int("Must be a positive integer").positive("Must be > 0");

export const createPaymentOrderSchema = z.object({
  toUser: positiveInt,
  amountPaise: positiveInt,
  provider: z.enum(["UPI_INTENT", "RAZORPAY"]).default("UPI_INTENT"),
});

export const confirmUpiPaymentSchema = z.object({
  utrRef: z
    .string()
    .trim()
    .min(4, "Enter a valid UPI Reference / UTR (at least 4 characters)")
    .max(64)
    .optional(),
});
