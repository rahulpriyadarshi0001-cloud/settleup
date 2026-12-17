import express from "express";
import { authenticate } from "../middlewares/authMiddleware.js";
import { deleteExpenseHandler } from "../controllers/expenseController.js";

const router = express.Router();

router.use(authenticate);
router.delete("/:expenseId", deleteExpenseHandler);

export default router;
