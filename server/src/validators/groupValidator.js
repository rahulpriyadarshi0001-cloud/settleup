import { z } from "zod";
export const createGroupSchema = z.object({
  name: z.string().trim().min(2,"Group name must be atleast 2 characters").max(80),
});

export const addMemeberSchema = z.object({
  email:z.string().trim().toLowerCase().email("Invalid email adress"),
});
