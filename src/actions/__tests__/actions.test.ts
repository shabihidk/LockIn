import { beforeEach, describe, expect, it, vi } from "vitest";
import { computeChecklistProgress, filterActiveApplications } from "@/lib/domain/applications";
import {
  CreateDocumentRecordSchema,
  UpdateProfileSchema,
  UpsertMyApplicationSchema,
} from "@/lib/validation/common";

const mockRequireAllowedUser = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  requireAllowedUser: (...args: unknown[]) => mockRequireAllowedUser(...args),
}));

import { upsertMyApplication } from "../applications";
import { createDocumentRecord, getDocumentSignedUrl } from "../documents";
import { removeShortlistItem, shortlistUniversity } from "../shortlist";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const UNI_ID = "22222222-2222-4222-8222-222222222222";
const SL_ID = "33333333-3333-4333-8333-333333333333";
const PROG_ID = "44444444-4444-4444-8444-444444444444";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("validation schemas", () => {
  it("rejects invalid GPA scale and out-of-range GPA", () => {
    const badScale = UpdateProfileSchema.safeParse({
      displayName: "Shabih",
      gpa: 3.5,
      gpaScaleMin: 4,
      gpaScaleMax: 1,
    });
    expect(badScale.success).toBe(false);

    const outOfRange = UpdateProfileSchema.safeParse({
      displayName: "Shabih",
      gpa: 4.5,
      gpaScaleMin: 0,
      gpaScaleMax: 4,
    });
    expect(outOfRange.success).toBe(false);
  });

  it("rejects password fields on application upsert (.strict())", () => {
    const withPassword = UpsertMyApplicationSchema.safeParse({
      shortlistItemId: SL_ID,
      status: "in_progress",
      portalReferenceId: "APP-2027-99",
      portalPassword: "secret",
    });
    expect(withPassword.success).toBe(false);
  });

  it("rejects invalid English date range", () => {
    const badDates = UpdateProfileSchema.safeParse({
      displayName: "Shifa",
      englishTestDate: "2026-06-01",
      englishValidUntil: "2025-06-01",
    });
    expect(badDates.success).toBe(false);
  });
});

describe("shortlistUniversity & removeShortlistItem", () => {
  it("maps SQLSTATE LI001 to CITY_REQUIRED with universityId and countryId", async () => {
    const fakeSupabase = {
      rpc: vi.fn().mockResolvedValue({
        data: null,
        error: { code: "LI001", message: "CITY_REQUIRED" },
      }),
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { country_id: "DE" },
              error: null,
            }),
          }),
        }),
      }),
    };

    mockRequireAllowedUser.mockResolvedValue({
      ok: true,
      supabase: fakeSupabase,
      user: { id: USER_ID },
    });

    const res = await shortlistUniversity({ universityId: UNI_ID });
    expect(res).toEqual({
      ok: false,
      code: "CITY_REQUIRED",
      message: "Set this university's city before adding it to a City Plan.",
      meta: { universityId: UNI_ID, countryId: "DE" },
    });
  });

  it("returns PARTNER_ACTIVE_TRACK when RLS silently deletes 0 rows and item still exists", async () => {
    const fakeSupabase = {
      from: vi.fn().mockReturnValue({
        delete: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            select: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        }),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: { id: SL_ID }, error: null }),
          }),
        }),
      }),
    };

    mockRequireAllowedUser.mockResolvedValue({
      ok: true,
      supabase: fakeSupabase,
      user: { id: USER_ID },
    });

    const res = await removeShortlistItem({ shortlistItemId: SL_ID });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("PARTNER_ACTIVE_TRACK");
  });

  it("returns NOT_FOUND when 0 rows deleted and item does not exist", async () => {
    const fakeSupabase = {
      from: vi.fn().mockReturnValue({
        delete: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            select: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        }),
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
          }),
        }),
      }),
    };

    mockRequireAllowedUser.mockResolvedValue({
      ok: true,
      supabase: fakeSupabase,
      user: { id: USER_ID },
    });

    const res = await removeShortlistItem({ shortlistItemId: SL_ID });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("NOT_FOUND");
  });

  it("succeeds when delete returns the removed shortlist row ID", async () => {
    const fakeSupabase = {
      from: vi.fn().mockReturnValue({
        delete: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            select: vi.fn().mockResolvedValue({ data: [{ id: SL_ID }], error: null }),
          }),
        }),
      }),
    };

    mockRequireAllowedUser.mockResolvedValue({
      ok: true,
      supabase: fakeSupabase,
      user: { id: USER_ID },
    });

    const res = await removeShortlistItem({ shortlistItemId: SL_ID });
    expect(res).toEqual({ ok: true, data: { shortlistItemId: SL_ID } });
  });
});

describe("upsertMyApplication", () => {
  it("maps SQLSTATE LI003 to PROGRAM_MISMATCH", async () => {
    const fakeSupabase = {
      from: vi.fn().mockReturnValue({
        upsert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: null,
              error: { code: "LI003", message: "PROGRAM_MISMATCH" },
            }),
          }),
        }),
      }),
    };

    mockRequireAllowedUser.mockResolvedValue({
      ok: true,
      supabase: fakeSupabase,
      user: { id: USER_ID },
    });

    const res = await upsertMyApplication({
      shortlistItemId: SL_ID,
      status: "researching",
      programId: PROG_ID,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("PROGRAM_MISMATCH");
  });
});

describe("Not Applying & checklist invariants", () => {
  it("excludes not_applying tracks and sorts active tracks by nearest deadline", () => {
    const rows = [
      { id: "a", status: "not_applying" as const, deadline: "2026-12-01" },
      { id: "b", status: "in_progress" as const, deadline: "2027-03-15" },
      { id: "c", status: "not_started" as const, deadline: null },
      { id: "d", status: "researching" as const, deadline: "2027-01-10" },
    ];

    const active = filterActiveApplications(rows);
    expect(active.map((r) => r.id)).toEqual(["d", "b", "c"]);
  });

  it("computes checklist completion percentage accurately", () => {
    expect(computeChecklistProgress([])).toEqual({ done: 0, total: 0, percent: 0 });
    expect(
      computeChecklistProgress([
        { is_done: true },
        { is_done: false },
        { is_done: true },
        { is_done: false },
      ])
    ).toEqual({ done: 2, total: 4, percent: 50 });
  });
});

describe("user_documents validation & actions", () => {
  it("enforces 10 MB max size and allowed MIME types on CreateDocumentRecordSchema", () => {
    const tooLarge = CreateDocumentRecordSchema.safeParse({
      category: "cv_resume",
      title: "Huge File",
      fileName: "cv.pdf",
      filePath: `${USER_ID}/cv.pdf`,
      mimeType: "application/pdf",
      fileSizeBytes: 11 * 1024 * 1024,
    });
    expect(tooLarge.success).toBe(false);

    const badMime = CreateDocumentRecordSchema.safeParse({
      category: "other",
      title: "Executable",
      fileName: "run.exe",
      filePath: `${USER_ID}/run.exe`,
      mimeType: "application/x-msdownload",
      fileSizeBytes: 1024,
    });
    expect(badMime.success).toBe(false);
  });

  it("rejects file paths outside caller's <user_id>/ storage folder", async () => {
    mockRequireAllowedUser.mockResolvedValue({
      ok: true,
      supabase: {},
      user: { id: USER_ID },
    });

    const res = await createDocumentRecord({
      category: "passport_id",
      title: "Passport",
      fileName: "passport.pdf",
      filePath: "99999999-9999-4999-8999-999999999999/passport.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 50_000,
    });
    expect(res).toEqual({
      ok: false,
      code: "FORBIDDEN",
      message: "Document path must belong to your private storage folder.",
    });
  });

  it("generates short-lived signed URLs for accessible documents", async () => {
    const DOC_ID = "55555555-5555-4555-8555-555555555555";
    const fakeSupabase = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockResolvedValue({
              data: {
                id: DOC_ID,
                file_path: `${USER_ID}/cv.pdf`,
                file_name: "cv.pdf",
              },
              error: null,
            }),
          }),
        }),
      }),
      storage: {
        from: vi.fn().mockReturnValue({
          createSignedUrl: vi.fn().mockResolvedValue({
            data: { signedUrl: "https://example.supabase.co/storage/v1/object/sign/..." },
            error: null,
          }),
        }),
      },
    };

    mockRequireAllowedUser.mockResolvedValue({
      ok: true,
      supabase: fakeSupabase,
      user: { id: USER_ID },
    });

    const res = await getDocumentSignedUrl({ documentId: DOC_ID });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.fileName).toBe("cv.pdf");
      expect(res.data.signedUrl).toContain("sign/");
    }
  });
});
