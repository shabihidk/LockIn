import { describe, expect, it } from "vitest";
import { salvageDirectLookup, salvageUniversityIntel } from "../partial-parse";

const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";
const HALLUCINATED = "99999999-9999-4999-8999-999999999999";

describe("salvageUniversityIntel", () => {
  it("passes cleanly on valid payload", () => {
    const res = salvageUniversityIntel(
      {
        shared: {
          admissions_url: "https://www.tum.de/en/studies/application",
          portal_type: "centralized_system",
          centralized_portal_name: "Uni-Assist",
          intakes: [
            {
              label: "Winter",
              start_month: 10,
              open_date: "2027-04-01",
              close_date: "2027-05-31",
              notes: null,
            },
          ],
          application_fee_amount: 75,
          application_fee_currency: "EUR",
          programs: [
            {
              name: "M.Sc. Informatics",
              degree_level: "master",
              field_of_study: "Computer Science",
              language_of_instruction: "English",
              duration_months: 24,
              program_url: "https://www.tum.de/informatics",
            },
          ],
          source_urls: ["https://www.tum.de/en/studies/application"],
        },
        assessments: [
          {
            user_id: U1,
            best_matching_programs: [
              { name: "M.Sc. Informatics", degree_level: "master", fit_note: "Strong CS match" },
            ],
            tuition_category: "international",
            tuition_annual_amount: 12000,
            tuition_currency: "EUR",
            gpa_requirement: "2.5 German scale",
            english_requirement: "IELTS 6.5",
            nationality_requirement: "Non-EU tuition",
            credential_evaluation: "VPD",
            eligibility_tag: "likely_eligible",
            eligibility_rationale: "GPA and IELTS satisfy published minimums.",
            source_urls: ["https://www.tum.de/tuition"],
          },
        ],
      },
      [U1, U2]
    );

    expect(res.status).toBe("success");
    expect(res.droppedFields).toEqual([]);
    expect(res.data?.assessments).toHaveLength(1);
  });

  it("drops invalid tuition currency atomically without discarding assessment, and drops invalid program_url only", () => {
    const res = salvageUniversityIntel(
      {
        shared: {
          admissions_url: "https://www.tum.de/admissions",
          portal_type: "direct_portal",
          centralized_portal_name: null,
          intakes: [],
          application_fee_amount: 75,
          application_fee_currency: "EUR",
          programs: [
            {
              name: "M.Sc. Data Engineering",
              degree_level: "master",
              field_of_study: "Data Science",
              language_of_instruction: "English",
              duration_months: 24,
              program_url: "http://insecure.tum.de/de", // invalid scheme -> dropped to null
            },
          ],
          source_urls: ["https://www.tum.de/admissions"],
        },
        assessments: [
          {
            user_id: U1,
            best_matching_programs: [],
            tuition_category: "international",
            tuition_annual_amount: 12000,
            tuition_currency: "EURO", // invalid ISO-3 -> drops tuition pair atomically
            gpa_requirement: "3.0/4.0",
            english_requirement: "IELTS 6.5",
            nationality_requirement: null,
            credential_evaluation: null,
            eligibility_tag: "borderline",
            eligibility_rationale: "Check module credits.",
            source_urls: ["https://www.tum.de/tuition"],
          },
          {
            user_id: HALLUCINATED, // stripped!
            best_matching_programs: [],
            tuition_category: "international",
            tuition_annual_amount: 12000,
            tuition_currency: "EUR",
            gpa_requirement: null,
            english_requirement: null,
            nationality_requirement: null,
            credential_evaluation: null,
            eligibility_tag: "verify_manually",
            eligibility_rationale: null,
            source_urls: ["https://www.tum.de/tuition"],
          },
        ],
      },
      [U1, U2]
    );

    expect(res.status).toBe("partial");
    expect(res.data?.shared?.programs?.[0].name).toBe("M.Sc. Data Engineering");
    expect(res.data?.shared?.programs?.[0].program_url).toBeNull();
    expect(res.data?.assessments).toHaveLength(1);
    expect(res.data?.assessments[0].user_id).toBe(U1);
    expect(res.data?.assessments[0].tuition_annual_amount).toBeUndefined();
    expect(res.data?.assessments[0].tuition_currency).toBeUndefined();
    expect(res.data?.assessments[0].gpa_requirement).toBe("3.0/4.0");
    expect(res.droppedFields).toContain("assessments[0].tuition");
    expect(res.droppedFields).toContain("assessments[1].user_id");
  });

  it("aborts with failed status when zero usable fields or source_urls survive", () => {
    const res = salvageUniversityIntel(
      {
        shared: {
          admissions_url: "http://bad.example.com",
          source_urls: [],
        },
        assessments: [],
      },
      [U1]
    );

    expect(res.status).toBe("failed");
    expect(res.data).toBeNull();
  });
});

describe("salvageDirectLookup", () => {
  it("handles found=false cleanly and salvages valid institution with bad optional admissions_url", () => {
    const notFound = salvageDirectLookup({ found: false });
    expect(notFound.status).toBe("success");
    expect(notFound.data?.found).toBe(false);

    const partial = salvageDirectLookup({
      found: true,
      name: "CODE University of Applied Sciences",
      country_id: "de",
      city_name: "Berlin",
      website_url: "https://code.berlin",
      domains: ["code.berlin"],
      admissions_url: "http://code.berlin/admissions", // invalid -> dropped to null
      source_urls: ["https://code.berlin"],
    });
    expect(partial.status).toBe("partial");
    expect(partial.data?.country_id).toBe("DE");
    expect(partial.data?.admissions_url).toBeNull();
  });
});
