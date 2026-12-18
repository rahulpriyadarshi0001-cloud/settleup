import express from "express";
import { authenticate } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validate.js";
import { createExpenseSchema } from "../validators/expenseValidator.js";
import { scanReceiptSchema } from "../validators/v3Validator.js";
import {
  deleteExpenseHandler,
  updateExpenseHandler,
} from "../controllers/expenseController.js";
import { scanReceiptHandler } from "../controllers/v3Controller.js";

const router = express.Router();

router.use(authenticate);
router.post("/scan-receipt", validate(scanReceiptSchema), scanReceiptHandler);
router.patch("/:expenseId", validate(createExpenseSchema), updateExpenseHandler);
router.delete("/:expenseId", deleteExpenseHandler);

export default router;
