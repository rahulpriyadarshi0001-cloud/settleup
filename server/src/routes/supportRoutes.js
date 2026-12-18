import express from "express";
import { authenticate } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validate.js";
import { createTicketSchema } from "../validators/supportValidator.js";
import {
  createSupportTicketHandler,
  getMySupportTicketsHandler,
} from "../controllers/supportController.js";

const router = express.Router();

router.use(authenticate);
router.get("/tickets", getMySupportTicketsHandler);
router.post("/tickets", validate(createTicketSchema), createSupportTicketHandler);

export default router;
