// groupRoutes.js
import express from "express";
import { authenticate } from "../middlewares/authMiddleware.js";
import { validate } from "../middlewares/validate.js";
import { addMemeberSchema, createGroupSchema } from "../validators/groupValidator.js";
import { addMemberHandler,createGroupHandler, getGroupByIdHandler, getMyGroupsHandler } from "../controllers/groupController.js";
import { requireGroupMember } from "../middlewares/groupMiddleware.js";
const router = express.Router();

router.use(authenticate); // Protects EVERY route in this file automatically!

router.post("/", validate(createGroupSchema), createGroupHandler);
router.get("/", getMyGroupsHandler);

router.get("/:id",requireGroupMember,getGroupByIdHandler);
router.post("/:id/members",requireGroupMember, validate(addMemeberSchema),addMemberHandler);

export default router;