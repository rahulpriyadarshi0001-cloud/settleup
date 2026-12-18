import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(50),
  email: z.string().trim().toLowerCase().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters").max(100),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Invalid email"),
  password: z.string().min(1, "Password is required"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Invalid email address"),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(10, "Invalid reset token"),
  password: z.string().min(6, "New password must be at least 6 characters").max(100),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(50).optional(),
  upiId: z
    .string()
    .trim()
    .max(80)
    .refine(
      (val) => val === "" || /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z]{2,32}$/.test(val),
      "Enter a valid UPI ID (e.g. rahul@okaxis)"
    )
    .nullable()
    .optional(),
});
