import { z } from "zod";

import { authCopy } from "@/lib/copy/auth";

const trimmedEmail = z
  .string()
  .trim()
  .min(1, authCopy.errors.emailRequired)
  .email(authCopy.errors.emailInvalid);

export const emailSchema = z.object({
  email: trimmedEmail,
});

export type EmailForm = z.infer<typeof emailSchema>;

export const signInPasswordSchema = z.object({
  email: trimmedEmail,
  password: z.string().min(1, authCopy.errors.passwordRequired),
});

export type SignInPasswordForm = z.infer<typeof signInPasswordSchema>;

export const signUpPasswordSchema = z
  .object({
    fullName: z.string().trim().max(80).optional().default(""),
    email: trimmedEmail,
    password: z.string().min(8, authCopy.errors.passwordMin),
    confirmPassword: z.string().min(1, authCopy.errors.passwordRequired),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: authCopy.errors.passwordMismatch,
  });

export type SignUpPasswordForm = z.input<typeof signUpPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    password: z.string().min(8, authCopy.errors.passwordMin),
    confirmPassword: z.string().min(1, authCopy.errors.passwordRequired),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: authCopy.errors.passwordMismatch,
  });

export type ResetPasswordForm = z.infer<typeof resetPasswordSchema>;
