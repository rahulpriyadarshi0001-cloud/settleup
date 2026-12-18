import express from "express";
import { validate } from "../middlewares/validate.js";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from "../validators/authValidator.js";
import {
  forgotPasswordHandler,
  getMe,
  login,
  register,
  resetPasswordHandler,
  updateProfileHandler,
} from "../controllers/authController.js";
import { authenticate } from "../middlewares/authMiddleware.js";

const router = express.Router();

router.post("/register", validate(registerSchema), register);
router.post("/login", validate(loginSchema), login);
router.post("/forgot-password", validate(forgotPasswordSchema), forgotPasswordHandler);
router.post("/reset-password", validate(resetPasswordSchema), resetPasswordHandler);
router.get("/me", authenticate, getMe);
router.patch("/me", authenticate, validate(updateProfileSchema), updateProfileHandler);

export default router;
