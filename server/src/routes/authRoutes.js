import express from "express";
import { validate } from "../middlewares/validate.js";
import { registerSchema } from "../validators/authValidator.js";
import { loginSchema } from "../validators/authValidator.js";
import { register , login } from "../controllers/authController.js";
const router = express.Router();

router.post("/register", validate(registerSchema),register);
router.post("/login",validate(loginSchema),login);
export default router;