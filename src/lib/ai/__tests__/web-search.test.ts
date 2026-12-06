import { describe, expect, it, vi } from "vitest";
import { runGroundedAiJob } from "../runner";
import {
  buildCityScanQueries,
  buildDirectLookupQueries,
  buildRelocationQueries,
  buildUniversityRefreshQueries,
  canonicalizeSearchUrl,
  filterGroundedSourceUrls,
  searchWebWithTavily,
  WebSearchError,
} from "../web-search";
import type { Database } from "@/lib/db/types";

type UserProfileRow = Database["public"]["Tables"]["user_profiles"]["Row"];

const U1 = "11111111-1111-4111-8111-111111111111";

describe("Tavily web search helper", () => {
  it("calls Tavily REST API with basic depth, deduplicates canonical URLs, caps content, and counts queriesExecuted", async () => {
    const fetchMock = vi.fn().mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as { query: string };
      if (body.query.includes("admissions")) {
        return new Response(
          JSON.stringify({
            results: [
              {
                title: "Admissions Portal",
                url: "https://www.tum.de/en/studies/application/",
                content: "A".repeat(250),
              },
              {
                title: "Tuition Overview",
                url: "https://tum.de/en/studies/fees",
                content: "Tuition details here",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          results: [
            {
              title: "Admissions Duplicate with UTM",
              url: "https://tum.de/en/studies/application?utm_source=google",
              content: "Duplicate snippet",
            },
            {
              title: "Master Informatics",
              url: "https://www.cit.tum.de/en/cit/studies/degree-programs/master-informatics/",
              content: "IELTS 6.5 required",
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const res = await searchWebWithTavily(
      ["TUM admissions portal", "TUM master computer science requirements"],
      {
        apiKey: "test-tavily-key",
        fetchFn: fetchMock as unknown as typeof fetch,
        maxContentCharsPerResult: 120,
      }
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [, firstInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((firstInit.headers as Record<string, string>).Authorization).toBe(
      "Bearer test-tavily-key"
    );
    expect(JSON.parse(String(firstInit.body))).toEqual({
      query: "TUM admissions portal",
      search_depth: "basic",
      max_results: 5,
      include_answer: false,
      include_images: true,
    });

    expect(res.queriesExecuted).toBe(2);
    expect(res.results).toHaveLength(3);
    expect(res.images).toEqual([]);
    expect(res.results[0].content).toHaveLength(120);
    expect(
      canonicalizeSearchUrl("https://www.tum.de/en/studies/application/?utm_medium=cpc#top")
    ).toBe("https://tum.de/en/studies/application");
  });

  it("extracts deduplicated HTTPS images from Tavily string and object entries while skipping HTTP", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          results: [
            {
              title: "Campus",
              url: "https://tum.de/campus",
              content: "Campus overview",
            },
          ],
          images: [
            "http://insecure.example.edu/campus.jpg",
            "https://www.tum.de/media/campus.jpg",
            { url: "https://tum.de/media/campus.jpg?utm_source=tavily" },
            { url: "https://upload.wikimedia.org/wikipedia/commons/tum.jpg" },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const res = await searchWebWithTavily(["TUM campus"], {
      apiKey: "test-tavily-key",
      fetchFn: fetchMock as unknown as typeof fetch,
    });

    expect(res.images).toEqual([
      "https://www.tum.de/media/campus.jpg",
      "https://upload.wikimedia.org/wikipedia/commons/tum.jpg",
    ]);
  });

  it("strips hallucinated source_urls while keeping verbatim retrieved URLs", () => {
    const retrieved = [
      "https://www.tum.de/en/studies/application/",
      "https://www.cit.tum.de/en/cit/studies/degree-programs/master-informatics/",
    ];

    const aiOutput = {
      shared: {
        admissions_url: "https://www.tum.de/en/studies/application/",
        source_urls: [
          "https://www.tum.de/en/studies/application/",
          "https://hallucinated.example.edu/admissions",
          "https://www.tum.de/en/studies/application/",
        ],
      },
      assessments: [
        {
          user_id: U1,
          source_urls: [
            "https://made-up.tum.de/fake-tuition",
            "https://www.cit.tum.de/en/cit/studies/degree-programs/master-informatics/",
          ],
        },
      ],
    };

    const filtered = filterGroundedSourceUrls(aiOutput, retrieved);

    expect(filtered.shared.source_urls).toEqual([
      "https://www.tum.de/en/studies/application/",
    ]);
    expect(filtered.assessments[0].source_urls).toEqual([
      "https://www.cit.tum.de/en/cit/studies/degree-programs/master-informatics/",
    ]);
  });

  it("maps Tavily 429 cleanly to UPSTREAM_RATE_LIMIT and logs via runner without touching cache", async () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn().mockResolvedValue(
      new Response("Too Many Requests", { status: 429 })
    );

    await expect(
      searchWebWithTavily(["University of Munich admissions"], {
        apiKey: "test-tavily-key",
        fetchFn: fetchMock as unknown as typeof fetch,
      })
    ).rejects.toMatchObject({
      name: "WebSearchError",
      code: "UPSTREAM_RATE_LIMIT",
      status: 429,
      queriesExecuted: 0,
    });

    expect(consoleSpy).toHaveBeenCalledWith(
      "[tavily] Search failed",
      expect.objectContaining({ status: 429 })
    );
    consoleSpy.mockRestore();

    const rpcCalls: Array<{ fn: string; args: unknown }> = [];
    const rpcSpy = vi.fn().mockImplementation(async (fn: string, args: unknown) => {
      rpcCalls.push({ fn, args });
      if (fn === "reserve_ai_call") return { data: 105, error: null };
      return { data: null, error: null };
    });

    const jobResult = await runGroundedAiJob({
      operation: "university_refresh",
      targetRef: "uni-429",
      estimatedQueries: 3,
      authFn: async () => ({
        ok: true,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        supabase: { rpc: rpcSpy } as any,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        user: { id: U1 } as any,
      }),
      execute: async () => {
        throw new WebSearchError(
          "UPSTREAM_RATE_LIMIT",
          "Tavily web search rate limit or quota reached (429).",
          429,
          1
        );
      },
    });

    expect(jobResult.status).toBe(503);
    expect(jobResult.body.ok).toBe(false);
    if (!jobResult.body.ok) {
      expect(jobResult.body.code).toBe("UPSTREAM_RATE_LIMIT");
    }

    const completion = rpcCalls.find((c) => c.fn === "complete_ai_call");
    expect(completion?.args).toEqual({
      p_id: 105,
      p_outcome: "failed",
      p_grounded_queries: 1,
      p_prompt_tokens: null,
      p_output_tokens: null,
      p_error_code: "UPSTREAM_RATE_LIMIT",
    });
  });

  it("builds dynamic refresh and direct-lookup queries from runtime inputs", () => {
    const fakeProfile = {
      user_id: U1,
      display_name: "Applicant A",
      target_degree_level: "master",
      target_fields: ["Computer Science", "Data Science"],
    } as unknown as UserProfileRow;

    const refreshQueries = buildUniversityRefreshQueries({
      university: {
        name: "Technical University of Munich",
        countryId: "DE",
        countryName: "Germany",
        cityName: "Munich",
        domains: ["tum.de"],
      },
      profiles: [fakeProfile],
    });

    expect(refreshQueries).toHaveLength(3);
    expect(refreshQueries[0]).toContain("site:tum.de");
    expect(refreshQueries[1]).toContain("master");
    expect(refreshQueries[1]).toContain("Computer Science");

    const lookupQueries = buildDirectLookupQueries({
      query: "Constructor University",
      city: "Bremen",
      countryId: "DE",
    });
    expect(lookupQueries.length).toBeGreaterThanOrEqual(1);
    expect(lookupQueries.length).toBeLessThanOrEqual(2);
  });

  it("builds 1-2 targeted city-scan queries and scoped relocation queries", () => {
    const cityQueries = buildCityScanQueries({
      cityName: "Bremen",
      admin1Name: "Bremen",
      countryName: "Germany",
      countryId: "DE",
    });
    expect(cityQueries.length).toBeGreaterThanOrEqual(1);
    expect(cityQueries.length).toBeLessThanOrEqual(2);
    expect(cityQueries[0]).toContain("Bremen");
    expect(cityQueries[0]).toContain("Germany");

    const p1 = {
      user_id: U1,
      display_name: "Applicant A",
      passport_country_id: "PK",
    } as unknown as UserProfileRow;

    const countryOnly = buildRelocationQueries({
      countryName: "Germany",
      countryId: "DE",
      cityName: "Munich",
      scope: "country",
      profiles: [p1],
      passportCountryNames: { PK: "Pakistan" },
    });
    expect(countryOnly).toHaveLength(2);
    expect(countryOnly.every((q) => q.includes("Germany"))).toBe(true);
    expect(countryOnly.some((q) => q.includes("Munich"))).toBe(false);

    const cityOnly = buildRelocationQueries({
      countryName: "Germany",
      countryId: "DE",
      cityName: "Munich",
      scope: "city",
      profiles: [p1],
    });
    expect(cityOnly).toHaveLength(2);
    expect(cityOnly.every((q) => q.includes("Munich"))).toBe(true);

    const visaOnly = buildRelocationQueries({
      countryName: "Germany",
      countryId: "DE",
      cityName: "Munich",
      scope: "visa",
      profiles: [p1],
      passportCountryNames: { PK: "Pakistan" },
    });
    expect(visaOnly).toHaveLength(1);
    expect(visaOnly[0]).toContain("Pakistan passport");

    const allScope = buildRelocationQueries({
      countryName: "Germany",
      countryId: "DE",
      cityName: "Munich",
      scope: "all",
      profiles: [p1],
      passportCountryNames: { PK: "Pakistan" },
    });
    expect(allScope).toHaveLength(5);
  });

  it("filters nested field_provenance[*].source_urls and city-scan candidates[*].source_urls against Tavily URLs", () => {
    const retrieved = [
      "https://www.make-it-in-germany.com/en/study/prospects-after",
      "https://www.auswaertiges-amt.de/en/visa-service",
      "https://constructor.university/admission-aid",
    ];

    const relocationPayload = {
      country: {
        psw_duration_months: 18,
        field_provenance: {
          psw_duration_months: {
            basis: "official_rule",
            source_urls: [
              "https://www.make-it-in-germany.com/en/study/prospects-after",
              "https://hallucinated.example.org/fake-rule",
            ],
            source_date: "2026-01-15",
          },
        },
        source_urls: [
          "https://www.make-it-in-germany.com/en/study/prospects-after",
          "https://made-up.example.com/country",
        ],
      },
      city: {
        safety_summary: "Safe",
        field_provenance: {
          safety_summary: {
            basis: "estimate",
            source_urls: ["https://hallucinated.example.org/city"],
            source_date: null,
          },
        },
        source_urls: ["https://www.make-it-in-germany.com/en/study/prospects-after"],
      },
      visa_assessments: [
        {
          user_id: U1,
          field_provenance: {
            financial_proof_amount: {
              basis: "official_rule",
              source_urls: [
                "https://www.auswaertiges-amt.de/en/visa-service",
                "https://fake-embassy.example.com",
              ],
              source_date: "2026-01-01",
            },
          },
          source_urls: ["https://www.auswaertiges-amt.de/en/visa-service"],
        },
      ],
    };

    const filteredReloc = filterGroundedSourceUrls(relocationPayload, retrieved);
    expect(filteredReloc.country.source_urls).toEqual([
      "https://www.make-it-in-germany.com/en/study/prospects-after",
    ]);
    expect(filteredReloc.country.field_provenance.psw_duration_months.source_urls).toEqual([
      "https://www.make-it-in-germany.com/en/study/prospects-after",
    ]);
    expect(filteredReloc.city.field_provenance.safety_summary.source_urls).toEqual([]);
    expect(
      filteredReloc.visa_assessments[0].field_provenance.financial_proof_amount.source_urls
    ).toEqual(["https://www.auswaertiges-amt.de/en/visa-service"]);

    const cityScanPayload = {
      candidates: [
        {
          name: "Constructor University",
          source_urls: [
            "https://constructor.university/admission-aid",
            "https://fake-candidate-source.example.com",
          ],
        },
      ],
      source_urls: [
        "https://constructor.university/admission-aid",
        "https://hallucinated-top.example.com",
      ],
    };

    const filteredScan = filterGroundedSourceUrls(cityScanPayload, retrieved);
    expect(filteredScan.source_urls).toEqual([
      "https://constructor.university/admission-aid",
    ]);
    expect(filteredScan.candidates[0].source_urls).toEqual([
      "https://constructor.university/admission-aid",
    ]);
  });
});
