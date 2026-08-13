import { z } from 'zod';
import { user } from './User.schema.js'; // Updated to .js

export const loginSchema = z.object({
    email: z
        .string()
        .trim()
        .email({ message: 'Invalid Email' }) // FIX: Used Zod's native email validator
        .or(z.literal('Admin')),
    password: z
        .string()
        .trim()
        .min(8, "Password should contain minimum 8 character")
        .max(15, "Password should contain maximum 15 character")
        .superRefine((val, ctx) => {
            // Uppercase check
            if (!/[A-Z]/.test(val)) {
                ctx.addIssue({
                    code: "custom",
                    message: "Password must contain at least 1 uppercase letter",
                });
            }

            // Lowercase check
            if (!/[a-z]/.test(val)) {
                ctx.addIssue({
                    code: "custom",
                    message: "Password must contain at least 1 lowercase letter",
                });
            }

            // Number check
            if (!/[0-9]/.test(val)) {
                ctx.addIssue({
                    code: "custom",
                    message: "Password must contain at least 1 number",
                });
            }

            // Special character check
            if (!/[!@#$%^&*(),.?":{}|<>_\-+=/\\[\];']/g.test(val)) {
                ctx.addIssue({
                    code: "custom",
                    message: "Password must contain at least 1 special character",
                });
            }

            // No spaces check
            if (/\s/.test(val)) {
                ctx.addIssue({
                    code: "custom",
                    message: "Password should not contain spaces",
                });
            }
        }),
});

export const loginSuccessSchema = z.object({
    token: z.string(),
    data: user
});

export const loginErrorSchema = z.object({
    error: z.string()
});

const baseSchema = z.object({
    email: loginSchema.shape.email,
    password: loginSchema.shape.password,
    cpassword: z.string(),
    otpCode: z
        .string()
        .length(6, { message: 'Invalid OTP' }) // FIX: Changed 'error' to 'message'
});

export const fgPassSchema = baseSchema.refine(
    ({ password, cpassword }) => password === cpassword,
    {
        message: 'Confirm password does not match', // FIX: Changed 'error' to 'message'
        path: ['cpassword'],
        when(payload) {     // run if password & cpassword are valid
            return baseSchema
                .pick({ password: true, cpassword: true })
                .safeParse(payload.value).success;
        },
    }
);