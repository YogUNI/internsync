import { z } from "zod";

import { authCopy } from "@/lib/copy/auth";

export const emailSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, authCopy.errors.emailRequired)
    .email(authCopy.errors.emailInvalid),
});

export type EmailForm = z.infer<typeof emailSchema>;