import express from "express";
import { validate } from "../middlewares/validate.js";
import { registerSchema } from "../validators/authValidator.js";
import { loginSchema } from "../validators/authValidator.js";
import { register , login } from "../controllers/authController.js";
import { authenticate } from "../middlewares/authMiddleware.js";
const router = express.Router();

router.post("/register", validate(registerSchema),register);
router.post("/login",validate(loginSchema),login);

router.get("/me",authenticate,(req,res) => {
  res.status(200).json({success:true, data: { user: req.user}});
});

export default router;