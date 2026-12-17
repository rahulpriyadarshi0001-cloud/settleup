import { z } from "zod";

const positiveInt = z.number().int("Must be a positive integer").positive("Must be > 0");

export const createSettlementSchema = z
  .object({
    fromUser: positiveInt.optional(),
    toUser: positiveInt,
    amountPaise: positiveInt,
  })
  .refine((data) => !data.fromUser || data.fromUser !== data.toUser, {
    message: "Cannot record a settlement with yourself",
    path: ["toUser"],
  });
