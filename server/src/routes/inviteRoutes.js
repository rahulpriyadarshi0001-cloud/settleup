import express from "express";
import { authenticate } from "../middlewares/authMiddleware.js";
import {
  acceptInviteHandler,
  getInvitePreviewHandler,
} from "../controllers/inviteController.js";

const router = express.Router();

router.get("/:token", getInvitePreviewHandler);
router.post("/:token/join", authenticate, acceptInviteHandler);

export default router;
