import { z } from "zod";

export const ID_TYPES = [
  "NATIONAL_ID",
  "PASSPORT",
  "DRIVERS_LICENSE",
  "UMID",
  "PRC",
  "POSTAL_ID",
  "STUDENT_ID",
  "SSS",
  "TIN",
  "COMPANY_ID",
  "OTHER",
] as const;
export const PURPOSES = ["ATTENDANCE", "DELIVERY", "INTERVIEW", "MEETING", "SCHOOL_VISIT", "OTHER"] as const;
export const AFFILIATIONS = [
  "VISITOR",
  "STUDENT",
  "FACULTY",
  "STAFF",
  "ALUMNI",
  "PARENT",
  "SUPPLIER",
  "GOVERNMENT",
  "OTHER",
] as const;
export const VISIT_TYPES = ["ONE_DAY", "MULTIPLE"] as const;
export const HOST_PREFERENCES = ["SPECIFIC", "ANY"] as const;

const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.")
  .refine((value) => {
    const [y, m, d] = value.split("-").map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  }, "Use a valid date.");

const optionalIsoDate = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value === "" ? undefined : value))
  .pipe(isoDate.optional());

/** Optional text field: trims, converts empty → undefined, enforces max length. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Must be at most ${max} characters.`)
    .optional()
    .transform((value) => (value === "" ? undefined : value));

const requiredText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .max(max, `${label} must be at most ${max} characters.`);

/** Reference to a privately stored photo: a blob pathname under `visitors/`. */
const requiredPhotoPath = z
  .string()
  .trim()
  .min(1, "Upload the front of your ID.")
  .max(300)
  .refine(
    (value) => /^visitors\/[A-Za-z0-9._/-]+$/.test(value),
    "Invalid photo reference."
  );

const optionalPhotoPath = z
  .string()
  .trim()
  .max(300)
  .optional()
  .transform((value) => (value === "" ? undefined : value))
  .refine(
    (value) => value === undefined || /^visitors\/[A-Za-z0-9._/-]+$/.test(value),
    "Invalid photo reference."
  );

/** Department photos are a Blob path or an admin-pasted https image link. */
const optionalDepartmentPhotoPath = z
  .string()
  .trim()
  .max(500)
  .optional()
  .transform((value) => (value === "" ? undefined : value))
  .refine(
    (value) =>
      value === undefined ||
      /^departments\/[A-Za-z0-9._-]+$/.test(value) ||
      /^https:\/\/[^\s]+$/i.test(value),
    "Use an uploaded photo or an https image link."
  );

export const emailField = z
  .string()
  .trim()
  .min(3)
  .max(254)
  .refine((value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value), "Invalid email address.")
  .transform((value) => value.toLowerCase());

const optionalEmail = z
  .string()
  .trim()
  .max(254, "Email must be at most 254 characters.")
  .optional()
  .transform((value) => (value === "" || value === undefined ? undefined : value.toLowerCase()))
  .refine(
    (value) => value === undefined || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    "Invalid email address."
  );

export const loginSchema = z
  .object({
    email: emailField,
    password: z.string().min(1).max(128),
  })
  .strict();

export const registerVisitorSchema = z
  .object({
    firstName: requiredText(100, "First name"),
    middleName: optionalText(100),
    lastName: requiredText(100, "Last name"),
    email: optionalEmail,
    phone: optionalText(32),
    company: optionalText(120),
    affiliation: z.enum(AFFILIATIONS).optional(),
    affiliationOther: optionalText(120),
    dateOfBirth: optionalIsoDate,
    idType: z.enum(ID_TYPES),
    idTypeOther: optionalText(120),
    idNumber: optionalText(64),
    photoUrl: optionalPhotoPath,
    idPhotoUrl: optionalPhotoPath,
    departmentId: z.string().uuid("Invalid department."),
    purpose: z.enum(PURPOSES),
    purposeOther: optionalText(120),
    hostName: optionalText(120),
    hostDepartment: optionalText(120),
    vehicleType: optionalText(64),
    vehicleModel: optionalText(64),
    vehiclePlateNumber: optionalText(64),
    notes: optionalText(500),
  })
  .strict()
  .refine((value) => value.idType !== "OTHER" || Boolean(value.idTypeOther), {
    message: "Please specify the ID type.",
    path: ["idTypeOther"],
  })
  .refine((value) => value.purpose !== "OTHER" || Boolean(value.purposeOther), {
    message: "Please specify the purpose.",
    path: ["purposeOther"],
  });

export type RegisterVisitorInput = z.infer<typeof registerVisitorSchema>;

export const officeStopSchema = z
  .object({
    departmentId: z.string().uuid("Invalid office."),
    purpose: z.enum(PURPOSES),
    purposeOther: optionalText(120),
    hostName: optionalText(120),
    hostPreference: z.enum(HOST_PREFERENCES).default("ANY"),
    notes: optionalText(300),
  })
  .strict()
  .refine((value) => value.purpose !== "OTHER" || Boolean(value.purposeOther), {
    message: "Please specify the purpose.",
    path: ["purposeOther"],
  });

/**
 * Public pre-registration. Email and phone are required because the pass is
 * delivered by email and the guard needs a callback number.
 */
export const publicRegistrationSchema = z
  .object({
    firstName: requiredText(100, "First name"),
    middleName: optionalText(100),
    lastName: requiredText(100, "Last name"),
    email: emailField,
    phone: requiredText(32, "Contact number"),
    idType: z.enum(ID_TYPES),
    idTypeOther: optionalText(120),
    idNumber: optionalText(64),
    affiliation: z.enum(AFFILIATIONS),
    affiliationOther: optionalText(120),
    photoUrl: optionalPhotoPath,
    idPhotoUrl: requiredPhotoPath,
    offices: z
      .array(officeStopSchema)
      .min(1, "Choose at least one office to visit.")
      .max(6, "Choose up to 6 offices."),
    vehicleType: optionalText(64),
    vehicleModel: optionalText(64),
    vehicleColor: optionalText(32),
    vehiclePlateNumber: optionalText(64),
    visitType: z.enum(VISIT_TYPES),
    validFrom: isoDate,
    validUntil: optionalIsoDate,
    agree: z.literal("on", { message: "Please confirm that the details are correct." }),
  })
  .strict()
  .refine((value) => value.idType !== "OTHER" || Boolean(value.idTypeOther), {
    message: "Please specify the ID type.",
    path: ["idTypeOther"],
  })
  .refine((value) => value.affiliation !== "OTHER" || Boolean(value.affiliationOther), {
    message: "Please specify your affiliation.",
    path: ["affiliationOther"],
  });

export type PublicRegistrationInput = z.infer<typeof publicRegistrationSchema>;

export const departmentSchema = z
  .object({
    name: requiredText(100, "Department name"),
    buildingIds: z
      .array(z.string().uuid("Invalid building."))
      .default([])
      .transform((ids) => [...new Set(ids)]),
    contactPerson: optionalText(120),
    contactEmail: optionalText(254),
    photoPaths: z
      .array(optionalDepartmentPhotoPath)
      .max(3, "Add up to 3 photos.")
      .default([])
      .transform((paths) => [
        ...new Set(paths.filter((path): path is string => Boolean(path))),
      ]),
    closingTime: z
      .string()
      .trim()
      .refine(
        (value) => value === "" || /^([01]\d|2[0-3]):[0-5]\d$/.test(value),
        "Enter a valid closing time."
      )
      .optional(),
  })
  .strict();

export const buildingSchema = z.object({ name: requiredText(100, "Building name") }).strict();

export const noticeSchema = z.object({ text: requiredText(200, "Notice") }).strict();

export const campusClosingSchema = z
  .object({
    closingTime: z
      .string()
      .trim()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a valid closing time."),
  })
  .strict();

export const departmentStatusSchema = z
  .object({
    departmentId: z.string().uuid("Invalid department."),
    officeOpen: z.boolean(),
    headInOffice: z.boolean(),
  })
  .strict();

export const CLOSURE_TYPES = ["CLOSED", "ON_LEAVE", "OUT"] as const;
export const CLOSURE_SCOPES = ["HEAD", "OFFICE"] as const;

function clockMinute(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export const closureSchema = z
  .object({
    departmentId: z.string().uuid("Invalid department."),
    startDate: isoDate,
    endDate: isoDate,
    type: z.enum(CLOSURE_TYPES),
    scope: z.enum(CLOSURE_SCOPES),
    allDay: z.boolean(),
    startTime: z.string().trim().max(5).optional().default(""),
    endTime: z.string().trim().max(5).optional().default(""),
  })
  .strict()
  .refine((value) => value.endDate >= value.startDate, {
    message: "End date must be on or after the start date.",
    path: ["endDate"],
  })
  .refine((value) => !(value.scope === "HEAD" && value.type === "CLOSED"), {
    message: "Head availability only supports on leave or out of office.",
    path: ["type"],
  })
  .superRefine((value, ctx) => {
    if (value.allDay) return;
    const start = clockMinute(value.startTime);
    const end = clockMinute(value.endTime);
    if (start === null) {
      ctx.addIssue({ code: "custom", message: "Enter a valid start time.", path: ["startTime"] });
    }
    if (end === null) {
      ctx.addIssue({ code: "custom", message: "Enter a valid end time.", path: ["endTime"] });
    }
    if (start !== null && end !== null && start >= end) {
      ctx.addIssue({ code: "custom", message: "End time must be after the start time.", path: ["endTime"] });
    }
  })
  .transform((value) => ({
    departmentId: value.departmentId,
    startDate: value.startDate,
    endDate: value.endDate,
    type: value.type,
    scope: value.scope,
    allDay: value.allDay,
    startMinute: value.allDay ? null : clockMinute(value.startTime),
    endMinute: value.allDay ? null : clockMinute(value.endTime),
  }));

export const weeklyClosedSchema = z
  .object({
    departmentId: z.string().uuid("Invalid department."),
    weekdays: z
      .array(z.number().int().min(0).max(6))
      .max(7)
      .transform((days) => [...new Set(days)].sort()),
  })
  .strict();

export const uuidSchema = z.string().uuid();

export const qrLookupSchema = z
  .string()
  .trim()
  .min(4)
  .max(64)
  .regex(/^[A-Za-z0-9-]+$/, "Invalid QR code format.");

export const checkinSchema = z
  .object({
    qr: qrLookupSchema.optional(),
    visitId: z.string().uuid().optional(),
    departmentId: z.string().uuid().optional(),
  })
  .strict()
  .refine((value) => Boolean(value.qr || value.visitId), {
    message: "qr or visitId is required",
  });

export const checkoutSchema = z
  .object({
    qr: qrLookupSchema.optional(),
    visitId: z.string().uuid().optional(),
  })
  .strict()
  .refine((value) => Boolean(value.qr || value.visitId), {
    message: "qr or visitId is required",
  });

export const selfCheckinSchema = z
  .object({
    qr: qrLookupSchema,
  })
  .strict();

export const mfaCodeSchema = z
  .object({
    code: z.string().trim().min(6).max(10),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string(),
  })
  .strict();

export const searchQuerySchema = z
  .string()
  .trim()
  .max(100)
  .regex(/^[A-Za-z0-9@._+\- ]*$/, "Invalid search term.");

export const USER_ROLES = ["ADMIN", "STAFF", "SECURITY", "RECEPTIONIST"] as const;

export const createUserSchema = z
  .object({
    email: emailField,
    name: requiredText(120, "Name"),
    role: z.enum(USER_ROLES),
    password: z.string().optional(),
    departmentId: z.string().uuid().optional(),
  })
  .strict();

export const userRoleSchema = z
  .object({
    userId: z.string().uuid(),
    role: z.enum(USER_ROLES),
  })
  .strict();

export const userDepartmentSchema = z
  .object({
    userId: z.string().uuid(),
    departmentId: z.string().uuid().nullable(),
  })
  .strict();

/** Reads a FormData entry as a trimmed string. */
export function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/**
 * Validates a post-login redirect target. Only same-site absolute paths are
 * allowed (blocks open redirects like //evil.com or /\evil.com).
 */
export function safeCallbackUrl(value: string | undefined | null): string | null {
  if (!value) return null;
  if (!value.startsWith("/")) return null;
  if (value.startsWith("//") || value.startsWith("/\\")) return null;
  if (value.includes("\\") || value.includes("\n") || value.includes("\r")) return null;
  return value;
}
