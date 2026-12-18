import { getGroupBalances, recordSettlement } from "../services/settlementService.js";

export const getGroupBalancesHandler = async (req, res, next) => {
  try {
    const data = await getGroupBalances(Number(req.params.id));
    res.status(200).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
};

export const createSettlementHandler = async (req, res, next) => {
  try {
    const settlement = await recordSettlement({
      groupId: Number(req.params.id),
      requesterId: req.user.id,
      fromUser: req.body.fromUser || req.user.id,
      toUser: req.body.toUser,
      amountPaise: req.body.amountPaise,
    });

    res.status(201).json({
      success: true,
      message: "Settlement recorded successfully",
      data: { settlement },
    });
  } catch (err) {
    next(err);
  }
};
