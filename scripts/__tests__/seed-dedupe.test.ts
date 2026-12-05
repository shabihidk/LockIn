import { describe, expect, it } from "vitest";
import { dedupeRorAndHipo, normalizeDomain, normalizeText } from "../seed-lib";

describe("seed-lib normalization", () => {
  it("normalizes accents, punctuation, and whitespace identically to SQL normalize_text", () => {
    expect(normalizeText("Universität München (LMU)")).toBe("universitat munchen lmu");
    expect(normalizeText("  ---  ")).toBeNull();
  });

  it("normalizes domains by stripping protocol, www, port, and path", () => {
    expect(normalizeDomain("https://WWW.TUM.DE/en/studies")).toBe("tum.de");
    expect(normalizeDomain("www.ox.ac.uk:443")).toBe("ox.ac.uk");
    expect(normalizeDomain("invalid")).toBeNull();
  });
});

describe("dedupeRorAndHipo", () => {
  const sampleRor = [
    {
      id: "https://ror.org/02kkvpp62",
      status: "active",
      types: ["Education"],
      names: [
        { value: "Technical University of Munich", types: ["ror_display"] },
        { value: "TUM", types: ["acronym"] },
      ],
      links: [{ type: "website", value: "https://www.tum.de" }],
      domains: ["tum.de"],
      locations: [
        {
          geonames_id: 2867714,
          geonames_details: {
            continent_code: "EU",
            country_code: "DE",
            country_name: "Germany",
            country_subdivision_code: "BY",
            country_subdivision_name: "Bavaria",
            name: "Munich",
            lat: 48.13743,
            lng: 11.57549,
          },
        },
      ],
    },
    {
      id: "https://ror.org/041kmwe10",
      status: "active",
      types: ["Company"], // filtered out (non-education)
      names: [{ value: "Acme GmbH", types: ["ror_display"] }],
      locations: [{ geonames_details: { country_code: "DE", name: "Munich" } }],
    },
    {
      id: "https://ror.org/013cjyk83",
      status: "active",
      types: ["education"],
      names: [{ value: "University of Testing", types: ["ror_display"] }],
      links: [{ type: "website", value: "https://wordpress.com/uni-testing" }],
      domains: ["wordpress.com"],
      locations: [
        {
          geonames_id: 123456,
          geonames_details: {
            country_code: "GB",
            country_name: "United Kingdom",
            name: "London",
          },
        },
      ],
    },
  ];

  const sampleHipo = [
    // Matches TUM by domain despite different name
    {
      name: "Technische Universität München",
      alpha_two_code: "DE",
      country: "Germany",
      domains: ["tum.de", "portal.tum.de"],
      web_pages: ["https://www.tum.de/"],
    },
    // Generic host wordpress.com is excluded from domain match; matches by exact normalized name in GB
    {
      name: "University of Testing",
      alpha_two_code: "GB",
      country: "United Kingdom",
      domains: ["wordpress.com"],
      web_pages: ["https://wordpress.com/other"],
    },
    // Unmatched Hipo row -> inserted cityless with source seed_hipo
    {
      name: "Obscure Tech College",
      alpha_two_code: "GB",
      country: "United Kingdom",
      domains: ["obscuretech.ac.uk"],
      web_pages: ["http://www.obscuretech.ac.uk"],
    },
  ];

  it("filters to active education ROR rows, merges Hipo by domain then name, and inserts cityless Hipo rows", () => {
    const res = dedupeRorAndHipo(sampleRor, sampleHipo, { DE: "EUR", GB: "GBP" });
    expect(res.stats.rorEducationCount).toBe(2);
    expect(res.stats.hipoMergedByDomain).toBe(1);
    expect(res.stats.hipoMergedByName).toBe(1);
    expect(res.stats.hipoInsertedCityless).toBe(1);
    expect(res.universities).toHaveLength(3);

    const tum = res.universities.find((u) => u.ror_id === "02kkvpp62");
    expect(tum?.source).toBe("seed_ror_hipo");
    expect(tum?.domains).toContain("portal.tum.de");
    expect(tum?.aliases).toContain("Technische Universität München");

    const obscure = res.universities.find((u) => u.source === "seed_hipo");
    expect(obscure?.cityKey).toBeNull();
    expect(obscure?.country_id).toBe("GB");
  });

  it("is deterministic across repeated runs", () => {
    const a = dedupeRorAndHipo(sampleRor, sampleHipo);
    const b = dedupeRorAndHipo(sampleRor, sampleHipo);
    expect(a).toEqual(b);
  });
});
