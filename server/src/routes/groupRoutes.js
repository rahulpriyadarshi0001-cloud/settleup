import express from "express";
import { authenticate } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validate.js";
import { addMemeberSchema, createGroupSchema } from "../validators/groupValidator.js";
import { createExpenseSchema } from "../validators/expenseValidator.js";
import { createSettlementSchema } from "../validators/settlementValidator.js";
import { postMessageSchema } from "../validators/chatValidator.js";
import {
  confirmUpiPaymentSchema,
  createPaymentOrderSchema,
} from "../validators/paymentValidator.js";
import {
  createNudgeSchema,
  createRecurringSchema,
  toggleRecurringSchema,
} from "../validators/v3Validator.js";
import {
  addMemberHandler,
  createGroupHandler,
  createInviteHandler,
  getGroupActivityHandler,
  getGroupByIdHandler,
  getMyGroupsHandler,
} from "../controllers/groupController.js";
import {
  createExpenseHandler,
  getGroupExpensesHandler,
} from "../controllers/expenseController.js";
import {
  createSettlementHandler,
  getGroupBalancesHandler,
} from "../controllers/settlementController.js";
import {
  getGroupMessagesHandler,
  postGroupMessageHandler,
} from "../controllers/chatController.js";
import {
  confirmUpiOrderHandler,
  createPaymentOrderHandler,
  getGroupPaymentsHandler,
} from "../controllers/paymentController.js";
import {
  createNudgeHandler,
  createRecurringHandler,
  deleteRecurringHandler,
  exportGroupCsvHandler,
  getGroupAnalyticsHandler,
  getNudgesHandler,
  getRecurringHandler,
  runDueRecurringHandler,
  toggleRecurringHandler,
} from "../controllers/v3Controller.js";
import { requireGroupMember } from "../middlewares/groupMiddleware.js";

const router = express.Router();
router.use(authenticate);

router.post("/", validate(createGroupSchema), createGroupHandler);
router.get("/", getMyGroupsHandler);
router.get("/:id", requireGroupMember, getGroupByIdHandler);
router.post("/:id/members", requireGroupMember, validate(addMemeberSchema), addMemberHandler);
router.post("/:id/invites", requireGroupMember, createInviteHandler);
router.get("/:id/activity", requireGroupMember, getGroupActivityHandler);

router.get("/:id/expenses", requireGroupMember, getGroupExpensesHandler);
router.post("/:id/expenses", requireGroupMember, validate(createExpenseSchema), createExpenseHandler);
router.get("/:id/expenses/export", requireGroupMember, exportGroupCsvHandler);
router.get("/:id/analytics", requireGroupMember, getGroupAnalyticsHandler);

router.get("/:id/balances", requireGroupMember, getGroupBalancesHandler);
router.post("/:id/settlements", requireGroupMember, validate(createSettlementSchema), createSettlementHandler);

router.get("/:id/payments", requireGroupMember, getGroupPaymentsHandler);
router.post(
  "/:id/payments/create-order",
  requireGroupMember,
  validate(createPaymentOrderSchema),
  createPaymentOrderHandler
);
router.post(
  "/:id/payments/:orderId/confirm-upi",
  requireGroupMember,
  validate(confirmUpiPaymentSchema),
  confirmUpiOrderHandler
);

router.get("/:id/nudges", requireGroupMember, getNudgesHandler);
router.post("/:id/nudges", requireGroupMember, validate(createNudgeSchema), createNudgeHandler);

router.get("/:id/recurring", requireGroupMember, getRecurringHandler);
router.post("/:id/recurring", requireGroupMember, validate(createRecurringSchema), createRecurringHandler);
router.post("/:id/recurring/run-due", requireGroupMember, runDueRecurringHandler);
router.patch(
  "/:id/recurring/:recurringId",
  requireGroupMember,
  validate(toggleRecurringSchema),
  toggleRecurringHandler
);
router.delete("/:id/recurring/:recurringId", requireGroupMember, deleteRecurringHandler);

router.get("/:id/messages", requireGroupMember, getGroupMessagesHandler);
router.post("/:id/messages", requireGroupMember, validate(postMessageSchema), postGroupMessageHandler);

export default router;
