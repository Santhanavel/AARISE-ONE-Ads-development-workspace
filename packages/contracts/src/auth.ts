import { z } from "zod";

export const RegisterRequestSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters")
    .max(128, "Password must not exceed 128 characters"),
  fullName: z.string().trim().min(2).max(120),
});
export type RegisterRequest = z.infer<typeof RegisterRequestSchema>;

export const LoginRequestSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(128),
  totpCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "TOTP code must be 6 digits")
    .optional(),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const VerifyMfaRequestSchema = z.object({
  totpCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "TOTP code must be 6 digits"),
});
export type VerifyMfaRequest = z.infer<typeof VerifyMfaRequestSchema>;
