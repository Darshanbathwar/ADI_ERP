import { z } from 'zod';

/* -------------------------------------------------------------------------- */
/*                                  CONSTANTS                                 */
/* -------------------------------------------------------------------------- */

export const ADDRTYPE = [
    "Billing",
    "Shipping",
    "Office",
    "Factory",
];

export const TITLE = [
    "Mr",
    "Mrs",
    "Ms",
    "Dr",
];

/* -------------------------------------------------------------------------- */
/*                             REGULAR EXPRESSIONS                            */
/* -------------------------------------------------------------------------- */

const companyRegex = /^[A-Za-z0-9&.,()\-/' ]+$/;
const addressRegex = /^[A-Za-z0-9,./()#&\- ]+$/;
const personRegex = /^[A-Za-z ]+$/;
const pinCodeRegex = /^[1-9][0-9]{5}$/;
const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[A-Z0-9]{1}Z[A-Z0-9]{1}$/;

/* -------------------------------------------------------------------------- */
/*                              GST CHECKSUM LOGIC                            */
/* -------------------------------------------------------------------------- */

const GST_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function validateGSTChecksum(gstin) {
    let factor = 2;
    let sum = 0;

    const codePoint = (char) => GST_CHARS.indexOf(char);

    for (let i = gstin.length - 2; i >= 0; i--) {
        let addend = factor * codePoint(gstin[i]);

        factor = factor === 2 ? 1 : 2;

        addend = Math.floor(addend / 36) + (addend % 36);

        sum += addend;
    }

    const remainder = sum % 36;

    const checkCode = GST_CHARS[(36 - remainder) % 36];

    return checkCode === gstin[14];
}

/* -------------------------------------------------------------------------- */
/*                                  REUSABLE                                  */
/* -------------------------------------------------------------------------- */

const dropdownSchema = z.object({
    id: z.number().positive(),
    name: z.string().min(1),
});

/* -------------------------------------------------------------------------- */
/*                               CONTACT PERSON                               */
/* -------------------------------------------------------------------------- */

const contactSchema = z.object({
    attnId: z.number().optional(),

    title: z.enum(TITLE),

    name: z
        .string()
        .trim()
        .min(3, "Minimum 3 characters")
        .max(50, "Maximum 50 characters")
        .regex(personRegex, "Invalid name"),

    mobNo: z
        .string().refine(
            (v) => /^\+[1-9]\d{1,14}$/.test(v),
            "Invalid Mobile Number"
        ).optional(),
});

/* -------------------------------------------------------------------------- */
/*                                  ADDRESS                                   */
/* -------------------------------------------------------------------------- */

const addressSchema = z.object({
    addrId: z.number().optional(),

    addrType: z.enum(ADDRTYPE),

    addrLine1: z
        .string()
        .trim()
        .min(10, "Minimum 10 characters")
        .max(100)
        .regex(addressRegex),

    addrLine2: z
        .string()
        .trim()
        .max(100)
        .regex(addressRegex)
        .optional()
        .or(z.literal("")),

    country: dropdownSchema,

    state: dropdownSchema,

    city: dropdownSchema,

    district: z
        .string()
        .trim()
        .min(2)
        .max(50)
        .optional(),

    zipCode: z
        .string()
        .regex(pinCodeRegex, "Invalid PIN Code"),
});

/* -------------------------------------------------------------------------- */
/*                               CUSTOMER SCHEMA                              */
/* -------------------------------------------------------------------------- */

export const customerSchema = z
    .object({
        custName: z
            .string()
            .trim()
            .min(3, "Minimum 3 characters")
            .max(80)
            .regex(companyRegex, "Invalid Company Name"),

        addresses: z
            .array(addressSchema)
            .min(1, "At least one address required"),

        // FIX: Replaced broken regex refine with clean standard email validation
        custEmail: z
            .string()
            .trim()
            .email("Invalid Email")
            .optional()
            .or(z.literal("")),

        attendees: z
            .array(contactSchema)
            .min(1, "At least one contact person"),

        GSTIN: z
            .string()
            .trim()
            .toUpperCase()
            .length(15),
            // .regex(gstRegex, "Invalid GSTIN")
            // .refine(validateGSTChecksum, {
            //     message: "Invalid GST Checksum",
            // }),

        createdAt: z.date().optional()
    })
    .superRefine((data, ctx) => {
        /* ------------------------------------------------------ */
        /* Duplicate Address Type                                 */
        /* ------------------------------------------------------ */

        const used = new Set();

        data.addresses.forEach((address, index) => {
            if (used.has(address.addrType)) {
                ctx.addIssue({
                    code: "custom",
                    message: "Duplicate Address Type",
                    path: [
                        "addresses",
                        index,
                        "addrType", // FIX: Was incorrectly set to 'addressType'
                    ],
                });
            }

            used.add(address.addrType);
        });

        /* ------------------------------------------------------ */
        /* GST State Code Validation                              */
        /* ------------------------------------------------------ */

        if (data.addresses.length > 0) {
            const stateCode = Number(
                data.GSTIN.substring(0, 2)
            );

            // FIX: Added isNaN check to prevent letters from bypassing the check
            if (
                isNaN(stateCode) ||
                stateCode < 1 ||
                stateCode > 38
            ) {
                ctx.addIssue({
                    code: "custom",
                    path: ["GSTIN"],
                    message: "Invalid GST State Code",
                });
            }
        }
    });