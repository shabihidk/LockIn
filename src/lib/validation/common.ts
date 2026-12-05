import { z } from "zod";

export type ActionErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "VALIDATION_ERROR"
  | "CITY_REQUIRED"
  | "PARTNER_ACTIVE_TRACK"
  | "PROGRAM_MISMATCH"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INTERNAL";

export type ActionResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      code: ActionErrorCode;
      message: string;
      meta?: Record<string, unknown>;
    };

export function normalizeText(input: string | null | undefined): string | null {
  if (!input) return null;
  const stripped = input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\p{P}\p{S}\s]+/gu, " ")
    .trim();
  return stripped.length > 0 ? stripped : null;
}

export function extractDomain(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const host = new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
    return host.includes(".") ? host : null;
  } catch {
    return null;
  }
}

export const UuidSchema = z.string().uuid();
export const IsoCountrySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, "Expected 2-letter ISO country code");

export const IsoCurrencySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{3}$/, "Expected 3-letter ISO currency code");

export const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");

export const HttpUrlSchema = z
  .string()
  .trim()
  .url()
  .max(2048)
  .refine((u) => /^https?:\/\//i.test(u), "URL must start with http:// or https://");

export const DegreeLevelSchema = z.enum([
  "foundation",
  "diploma",
  "certificate",
  "bachelor",
  "master",
  "phd",
  "other",
]);

export const EnglishTestTypeSchema = z.enum([
  "ielts_academic",
  "toefl_ibt",
  "pte_academic",
  "duolingo",
  "cambridge",
  "other",
  "none",
]);

export const ApplicationStatusSchema = z.enum([
  "not_applying",
  "not_started",
  "researching",
  "in_progress",
  "submitted",
  "offer_received",
  "waitlisted",
  "rejected",
]);

export const PortalTypeSchema = z.enum([
  "direct_portal",
  "centralized_system",
  "email_other",
]);

export const ChecklistItemKeySchema = z.enum([
  "sop",
  "cv",
  "transcripts",
  "lor",
  "english_test",
  "fee_paid",
  "portal_reference_id",
  "custom",
]);

export const UpdateProfileSchema = z
  .object({
    displayName: z.string().trim().min(1).max(60),
    passportCountryId: IsoCountrySchema.nullable().optional(),
    residenceCountryId: IsoCountrySchema.nullable().optional(),
    currentDegreeLevel: DegreeLevelSchema.nullable().optional(),
    currentDegreeName: z.string().trim().max(150).nullable().optional(),
    currentInstitution: z.string().trim().max(200).nullable().optional(),
    gpa: z.number().min(0).max(1000).nullable().optional(),
    gpaScaleMin: z.number().min(0).max(1000).nullable().optional(),
    gpaScaleMax: z.number().min(0).max(1000).nullable().optional(),
    gpaHigherIsBetter: z.boolean().optional(),
    gpaScaleLabel: z.string().trim().max(80).nullable().optional(),
    targetDegreeLevel: DegreeLevelSchema.nullable().optional(),
    targetFields: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
    englishTestType: EnglishTestTypeSchema.nullable().optional(),
    englishOverallScore: z.number().min(0).max(200).nullable().optional(),
    englishSubscores: z.record(z.string(), z.number().min(0).max(200)).nullable().optional(),
    englishTestDate: IsoDateSchema.nullable().optional(),
    englishValidUntil: IsoDateSchema.nullable().optional(),
    maxAnnualTuition: z.number().min(0).max(10_000_000).nullable().optional(),
    livingBudgetMonthly: z.number().min(0).max(1_000_000).nullable().optional(),
    budgetCurrency: IsoCurrencySchema.nullable().optional(),
    referenceCurrency: IsoCurrencySchema.optional(),
  })
  .strict()
  .refine(
    (p) =>
      p.gpaScaleMin == null ||
      p.gpaScaleMax == null ||
      p.gpaScaleMin < p.gpaScaleMax,
    "GPA scale min must be less than max"
  )
  .refine(
    (p) =>
      p.gpa == null ||
      ((p.gpaScaleMin == null || p.gpa >= p.gpaScaleMin) &&
        (p.gpaScaleMax == null || p.gpa <= p.gpaScaleMax)),
    "GPA must fall within the configured scale"
  )
  .refine(
    (p) =>
      p.englishTestDate == null ||
      p.englishValidUntil == null ||
      p.englishValidUntil >= p.englishTestDate,
    "English validity date must be on or after test date"
  );

export const CreateManualUniversitySchema = z
  .object({
    name: z.string().trim().min(2).max(250),
    countryId: IsoCountrySchema,
    cityId: UuidSchema.nullable().optional(),
    newCityName: z.string().trim().min(1).max(120).nullable().optional(),
    websiteUrl: HttpUrlSchema.nullable().optional(),
  })
  .strict()
  .refine((d) => Boolean(d.cityId || d.newCityName), "Select a city or enter a new city name");

export const SetUniversityCitySchema = z
  .object({
    universityId: UuidSchema,
    cityId: UuidSchema.nullable().optional(),
    newCityName: z.string().trim().min(1).max(120).nullable().optional(),
  })
  .strict()
  .refine((d) => Boolean(d.cityId || d.newCityName), "Select a city or enter a new city name");

export const AddCustomProgramSchema = z
  .object({
    universityId: UuidSchema,
    name: z.string().trim().min(2).max(250),
    degreeLevel: DegreeLevelSchema.nullable().optional(),
    fieldOfStudy: z.string().trim().max(120).nullable().optional(),
    languageOfInstruction: z.string().trim().max(80).nullable().optional(),
    durationMonths: z.number().int().min(1).max(120).nullable().optional(),
    programUrl: HttpUrlSchema.nullable().optional(),
  })
  .strict();

export const EditableTableSchema = z.enum([
  "universities",
  "university_programs",
  "university_profile_assessments",
  "country_relocation_guides",
  "city_relocation_guides",
  "country_visa_assessments",
]);

export const UpdateManualFieldSchema = z
  .object({
    table: EditableTableSchema,
    recordId: z.string().min(1),
    fields: z.record(z.string(), z.unknown()).refine(
      (obj) => Object.keys(obj).length > 0 && Object.keys(obj).length <= 20,
      "Must supply between 1 and 20 fields"
    ),
    lockVerified: z.boolean().optional(),
  })
  .strict();

export const ShortlistUniversitySchema = z
  .object({
    universityId: UuidSchema,
    priorityRank: z.number().int().min(1).max(1000).nullable().optional(),
    sharedNotes: z.string().trim().max(20000).nullable().optional(),
  })
  .strict();

export const SetCityAndShortlistSchema = z
  .object({
    universityId: UuidSchema,
    cityId: UuidSchema.nullable().optional(),
    newCityName: z.string().trim().min(1).max(120).nullable().optional(),
    priorityRank: z.number().int().min(1).max(1000).nullable().optional(),
    sharedNotes: z.string().trim().max(20000).nullable().optional(),
  })
  .strict()
  .refine((d) => Boolean(d.cityId || d.newCityName), "Select a city or enter a new city name");

export const RemoveShortlistItemSchema = z
  .object({
    shortlistItemId: UuidSchema,
  })
  .strict();

export const UpdateCityPlanSchema = z
  .object({
    id: UuidSchema,
    priorityRank: z.number().int().min(1).max(1000).nullable().optional(),
    sharedNotes: z.string().trim().max(20000).nullable().optional(),
    campusTransitNotes: z.string().trim().max(5000).nullable().optional(),
  })
  .strict();

export const UpdateShortlistItemSchema = z
  .object({
    id: UuidSchema,
    priorityRank: z.number().int().min(1).max(1000).nullable().optional(),
    sharedNotes: z.string().trim().max(20000).nullable().optional(),
    campusDistanceNotes: z.string().trim().max(5000).nullable().optional(),
  })
  .strict();

export const UpsertMyApplicationSchema = z
  .object({
    shortlistItemId: UuidSchema,
    status: ApplicationStatusSchema,
    programId: UuidSchema.nullable().optional(),
    programUrl: HttpUrlSchema.nullable().optional(),
    portalUrl: HttpUrlSchema.nullable().optional(),
    portalType: PortalTypeSchema.nullable().optional(),
    portalReferenceId: z.string().trim().max(120).nullable().optional(),
    targetIntake: z.string().trim().max(60).nullable().optional(),
    deadline: IsoDateSchema.nullable().optional(),
    sharedNotes: z.string().trim().max(10000).nullable().optional(),
  })
  .strict();

export const DeleteMyApplicationSchema = z
  .object({
    applicationId: UuidSchema,
  })
  .strict();

export const ToggleChecklistItemSchema = z
  .object({
    itemId: UuidSchema,
    isDone: z.boolean(),
  })
  .strict();

export const AddChecklistItemSchema = z
  .object({
    applicationId: UuidSchema,
    itemKey: z.enum(["lor", "custom"]),
    label: z.string().trim().min(1).max(120),
    dueDate: IsoDateSchema.nullable().optional(),
  })
  .strict();

export const DeleteChecklistItemSchema = z
  .object({
    itemId: UuidSchema,
  })
  .strict();

export const SavePrivateNotesSchema = z
  .object({
    applicationId: UuidSchema,
    body: z.string().max(20000),
  })
  .strict();

export const DocumentCategorySchema = z.enum([
  "cv_resume",
  "transcript",
  "sop",
  "lor",
  "english_test",
  "passport_id",
  "other",
]);

export const AllowedDocumentMimeSchema = z.enum([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/png",
  "image/jpeg",
]);

export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024; // 10 MB

export const CreateDocumentRecordSchema = z
  .object({
    category: DocumentCategorySchema,
    title: z.string().trim().min(1).max(160),
    fileName: z.string().trim().min(1).max(255),
    filePath: z.string().trim().min(3).max(512),
    mimeType: AllowedDocumentMimeSchema,
    fileSizeBytes: z.number().int().min(1).max(MAX_DOCUMENT_BYTES),
    isSharedWithPartner: z.boolean().optional(),
    notes: z.string().trim().max(5000).nullable().optional(),
  })
  .strict();

export const ToggleDocumentShareSchema = z
  .object({
    documentId: UuidSchema,
    isSharedWithPartner: z.boolean(),
  })
  .strict();

export const DeleteDocumentSchema = z
  .object({
    documentId: UuidSchema,
  })
  .strict();

export const GetDocumentSignedUrlSchema = z
  .object({
    documentId: UuidSchema,
  })
  .strict();
