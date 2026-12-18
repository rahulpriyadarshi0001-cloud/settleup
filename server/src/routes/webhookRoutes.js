import express from "express";
import { razorpayWebhookHandler } from "../controllers/paymentController.js";

const router = express.Router();

// Razorpay calls this without a user JWT; authenticates via X-Razorpay-Signature HMAC
router.post("/razorpay", razorpayWebhookHandler);

export default router;
