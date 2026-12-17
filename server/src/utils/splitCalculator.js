import AppError from "./AppError.js";

const ensureUniqueParticipants = (userIds) => {
  if (!Array.isArray(userIds) || userIds.length === 0) {
    throw new AppError("At least one participant is required", 400);
  }
  const uniqueIds = [...new Set(userIds)];
  if (uniqueIds.length !== userIds.length) {
    throw new AppError("Duplicate participant IDs are not allowed", 400);
  }
  return uniqueIds;
};

export const calculateEqualSplits = (amountPaise, participantIds) => {
  const uniqueIds = ensureUniqueParticipants(participantIds);
  const n = uniqueIds.length;
  const baseShare = Math.floor(amountPaise / n);
  const remainder = amountPaise % n;

  return uniqueIds.map((userId, index) => ({
    userId,
    owedPaise: index < remainder ? baseShare + 1 : baseShare,
  }));
};

export const calculateExactSplits = (amountPaise, splits) => {
  if (!Array.isArray(splits) || splits.length === 0) {
    throw new AppError("Splits array is required for EXACT split", 400);
  }

  ensureUniqueParticipants(splits.map((s) => s.userId));

  let total = 0;
  const normalized = splits.map(({ userId, owedPaise }) => {
    if (!Number.isInteger(owedPaise) || owedPaise < 0) {
      throw new AppError("Each exact split must be a non-negative integer in paise", 400);
    }
    total += owedPaise;
    return { userId, owedPaise };
  });

  if (total !== amountPaise) {
    throw new AppError(
      `Exact splits sum (${total} paise) must equal total amount (${amountPaise} paise)`,
      400
    );
  }

  return normalized;
};

export const calculatePercentSplits = (amountPaise, splits) => {
  if (!Array.isArray(splits) || splits.length === 0) {
    throw new AppError("Splits array is required for PERCENT split", 400);
  }

  ensureUniqueParticipants(splits.map((s) => s.userId));

  // Convert percentage to integer basis points (100% = 10000 bps) to avoid float drift
  let totalBps = 0;
  const bpsItems = splits.map(({ userId, percent }) => {
    if (typeof percent !== "number" || Number.isNaN(percent) || percent < 0 || percent > 100) {
      throw new AppError("Each percentage must be between 0 and 100", 400);
    }
    const bps = Math.round(percent * 100);
    if (Math.abs(percent * 100 - bps) > 1e-6) {
      throw new AppError("Percentage supports at most 2 decimal places", 400);
    }
    totalBps += bps;
    return { userId, bps };
  });

  if (totalBps !== 10000) {
    throw new AppError(
      `Percentages must add up to 100% (currently ${(totalBps / 100).toFixed(2)}%)`,
      400
    );
  }

  let allocated = 0;
  const result = bpsItems.map(({ userId, bps }) => {
    const owedPaise = Math.floor((amountPaise * bps) / 10000);
    allocated += owedPaise;
    return { userId, bps, owedPaise };
  });

  // Distribute remaining paise deterministically across non-zero percentage participants
  let remainder = amountPaise - allocated;
  for (let i = 0; i < result.length && remainder > 0; i++) {
    if (result[i].bps > 0) {
      result[i].owedPaise += 1;
      remainder -= 1;
    }
  }

  return result.map(({ userId, owedPaise }) => ({ userId, owedPaise }));
};

export const computeExpenseSplits = ({ amountPaise, splitType, participantIds, splits }) => {
  switch (splitType) {
    case "EQUAL":
      return calculateEqualSplits(amountPaise, participantIds);
    case "EXACT":
      return calculateExactSplits(amountPaise, splits);
    case "PERCENT":
      return calculatePercentSplits(amountPaise, splits);
    default:
      throw new AppError(`Unsupported split type: ${splitType}`, 400);
  }
};
