import express from "express";
import { authenticate } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validate.js";
import { addMemeberSchema, createGroupSchema } from "../validators/groupValidator.js";
import { createExpenseSchema } from "../validators/expenseValidator.js";
import {
  addMemberHandler,
  createGroupHandler,
  getGroupByIdHandler,
  getMyGroupsHandler,
} from "../controllers/groupController.js";
import { createExpenseHandler } from "../controllers/expenseController.js";
import { requireGroupMember } from "../middlewares/groupMiddleware.js";
const router = express.Router();
router.use(authenticate);
router.post("/", validate(createGroupSchema), createGroupHandler);
router.get("/", getMyGroupsHandler);
router.get("/:id", requireGroupMember, getGroupByIdHandler);
router.post("/:id/members", requireGroupMember, validate(addMemeberSchema), addMemberHandler);
router.post("/:id/expenses", requireGroupMember, validate(createExpenseSchema), createExpenseHandler);
export default router;