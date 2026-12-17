import express from "express";
import { validate } from "../middlewares/validate.js";
import { registerSchema } from "../validators/authValidator.js";
import { loginSchema } from "../validators/authValidator.js";
import { getMe, login, register } from "../controllers/authController.js";
import { authenticate } from "../middlewares/authMiddleware.js";
const router = express.Router();

router.post("/register", validate(registerSchema),register);
router.post("/login",validate(loginSchema),login);
router.get("/me", authenticate, getMe);

export default router;