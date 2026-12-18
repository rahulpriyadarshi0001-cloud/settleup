import {
  confirmUpiOrder,
  createPaymentOrder,
  getGroupPaymentOrders,
  verifyAndProcessRazorpayWebhook,
} from "../services/paymentService.js";

export const createPaymentOrderHandler = async (req, res, next) => {
  try {
    const idempotencyKey = req.header("Idempotency-Key") || null;
    const result = await createPaymentOrder({
      groupId: Number(req.params.id),
      fromUser: req.user.id,
      toUser: req.body.toUser,
      amountPaise: req.body.amountPaise,
      provider: req.body.provider,
      idempotencyKey,
    });

    res.status(result.idempotentHit ? 200 : 201).json({
      success: true,
      message: result.idempotentHit
        ? "Existing payment order returned (idempotent)"
        : "Payment order created",
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

export const confirmUpiOrderHandler = async (req, res, next) => {
  try {
    const result = await confirmUpiOrder({
      groupId: Number(req.params.id),
      orderId: Number(req.params.orderId),
      requesterId: req.user.id,
      utrRef: req.body.utrRef,
    });

    res.status(200).json({
      success: true,
      message: result.alreadyPaid ? "Order already marked as paid" : "UPI payment confirmed and settled",
      data: result,
    });
  } catch (err) {
    next(err);
  }
};

export const getGroupPaymentsHandler = async (req, res, next) => {
  try {
    const orders = await getGroupPaymentOrders(Number(req.params.id));
    res.status(200).json({
      success: true,
      data: { orders },
    });
  } catch (err) {
    next(err);
  }
};

export const razorpayWebhookHandler = async (req, res, next) => {
  try {
    const signature = req.header("x-razorpay-signature");
    const result = await verifyAndProcessRazorpayWebhook({
      rawBody: req.rawBody,
      signature,
      payload: req.body,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
};
