import { z } from "zod";
import { BLOOD_GROUPS, COMPONENTS } from "./compatibility";
import { config } from "./config";
import { DECLINE_REASONS } from "./decline-reasons";
import { INDIA } from "./geo";
import { indianMobile } from "./phone";

const id = z.number().int().positive().max(2_147_483_647);
const need = {
  bloodGroup: z.enum(BLOOD_GROUPS, "Choose a blood group"),
  component: z.enum(COMPONENTS, "Choose what is needed"),
  units: z.number("Enter the units needed").int("Units must be a whole number").min(1, "At least 1 unit")
    .max(config.maxUnits, `At most ${config.maxUnits} units online. Call the blood bank for more.`),
};
const outside = "That location is outside India. Type a city or PIN code instead.";

export const searchSchema = z.object({
  ...need,
  latitude: z.number().min(INDIA.minLat, outside).max(INDIA.maxLat, outside),
  longitude: z.number().min(INDIA.minLng, outside).max(INDIA.maxLng, outside),
  beyondKm: z.number().min(0).max(5000).optional(),
});

export const reserveSchema = z.object({
  ...need,
  patientName: z.string().trim().min(2, "Enter the patient's name").max(80, "Name is too long")
    .regex(/^[\p{L}\p{M}][\p{L}\p{M}\s.'’-]*$/u, "Use letters only in the patient's name"),
  contactPhone: z.string().max(20).transform((value, ctx) => {
    const phone = indianMobile(value);
    if (!phone) ctx.addIssue({ code: "custom", message: "Enter a 10-digit Indian mobile number" });
    return phone ?? "";
  }),
  urgency: z.enum(["EMERGENCY", "NORMAL"]),
  locationLabel: z.string().trim().min(1).max(120),
  hospital: z.string().trim().max(120, "Hospital name is too long")
    .regex(/^[\p{L}\p{M}\d\s.,'’&()/-]*$/u, "Use letters and numbers only in the hospital name").default(""),
  stockId: id,
});

export const pointSchema = searchSchema.pick({ latitude: true, longitude: true });

export const placeSchema = z.object({
  query: z.string().trim().min(2, "Type a city or 6-digit PIN code").max(80)
    .regex(/^[\p{L}\p{M}\d\s.,'()-]+$/u, "Type a city or 6-digit PIN code")
    .refine((q) => !/^\d+$/.test(q) || /^[1-9]\d{5}$/.test(q), "A PIN code has 6 digits"),
});

const code = z.string().regex(/^[2-9A-Z]{5}-[2-9A-Z]{5}$/);
export const cancelSchema = z.object({ code });
export const statusSchema = z.object({ codes: z.array(code).max(10) });

export const emailSchema = z.object({ email: z.string().trim().max(200).pipe(z.email()).transform((e) => e.toLowerCase()) });
export const codeSchema = emailSchema.extend({ code: z.string().transform((c) => c.replace(/\s/g, "")).pipe(z.string().regex(/^\d{6}$/)) });

/** bcrypt ignores everything after 72 bytes, so longer passwords are refused. */
export const newPasswordSchema = codeSchema.extend({
  password: z.string().min(8, "Use at least 8 characters for the password")
    .refine((p) => Buffer.byteLength(p) <= 72, "That password is too long"),
});

export const loginSchema = z.object({ email: z.email().max(200).toLowerCase(), password: z.string().min(1).max(72) });
export const staffActionSchema = z.object({
  id: z.coerce.number().pipe(id), action: z.enum(["confirm", "decline", "complete", "release"]),
  reason: z.enum(DECLINE_REASONS).optional(), agreed: z.literal("on").optional(),
}).refine((v) => v.action !== "decline" || v.reason, "Choose a reason for declining.");
const count = z.string().regex(/^\d{1,5}$/).transform(Number);
export const stockSchema = z.object({
  component: z.enum(COMPONENTS), bloodGroup: z.enum(BLOOD_GROUPS), units: count, previous: count,
});
