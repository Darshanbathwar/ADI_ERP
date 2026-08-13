import { z } from 'zod';

export const user = z.object({
    uid: z
        .number()
        .min(0, "Invalid User Id"),
    email: z
        .string()
        .trim()
        .email({ message: 'Invalid Email' }) // FIX: Used native .email() and changed 'error' to 'message'
        .or(z.literal('Admin')),
});