import { z } from "zod";
export const registerSchema = z.object({
  name: z.string().trim().min(2,"name must be atleast 2 characters").max(50),
  email:z.string().trim().toLowerCase().email("invalid email address"),
  password: z.string().min(6,"password must be atleast 6 characters").max(100),
});

export const loginSchema = z.object({
  email:z.string().trim().toLowerCase().email("invalid email"),
  password: z.string().min(1,"password is required"),
});