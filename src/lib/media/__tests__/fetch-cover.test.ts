import { describe, expect, it, vi } from "vitest";
import { validateSafeHttpsUrl } from "@/lib/url/validator";
import {
  COVER_TTL_MS,
  fetchCoverImage,
  isCoverCacheFresh,
  pickSafeImageCandidate,
} from "../fetch-cover";

const PUBLIC_DNS = async () => [{ address: "93.184.216.34", family: 4 }];

describe("validateSafeHttpsUrl", () => {
  it("accepts public HTTPS URLs and blocks HTTP, credentials, non-443 ports, and private IPs", async () => {
    await expect(
      validateSafeHttpsUrl("https://upload.wikimedia.org/wikipedia/commons/campus.jpg", {
        lookup: PUBLIC_DNS,
      })
    ).resolves.toEqual({
      ok: true,
      url: "https://upload.wikimedia.org/wikipedia/commons/campus.jpg",
    });

    await expect(
      validateSafeHttpsUrl("http://upload.wikimedia.org/campus.jpg", {
        lookup: PUBLIC_DNS,
      })
    ).resolves.toMatchObject({ ok: false, reason: "invalid_scheme" });

    await expect(
      validateSafeHttpsUrl("https://user:pass@upload.wikimedia.org/campus.jpg", {
        lookup: PUBLIC_DNS,
      })
    ).resolves.toMatchObject({ ok: false, reason: "credentials_in_url" });

    await expect(
      validateSafeHttpsUrl("https://upload.wikimedia.org:8443/campus.jpg", {
        lookup: PUBLIC_DNS,
      })
    ).resolves.toMatchObject({ ok: false, reason: "non_standard_port" });

    for (const privateHost of [
      "https://127.0.0.1/campus.jpg",
      "https://169.254.169.254/latest/meta-data/",
      "https://10.0.0.1/campus.jpg",
      "https://[::1]/campus.jpg",
      "https://localhost/campus.jpg",
    ]) {
      await expect(
        validateSafeHttpsUrl(privateHost, { lookup: PUBLIC_DNS })
      ).resolves.toMatchObject({ ok: false });
    }

    await expect(
      validateSafeHttpsUrl("https://rebind.example.com/campus.jpg", {
        lookup: async () => [{ address: "10.0.0.5", family: 4 }],
      })
    ).resolves.toMatchObject({ ok: false, reason: "ssrf_blocked_ip" });
  });
});

describe("pickSafeImageCandidate & fetchCoverImage", () => {
  it("skips .svg, flag/map junk, and unsafe hosts while picking a real Wikimedia raster photo", async () => {
    const picked = await pickSafeImageCandidate(
      [
        "https://upload.wikimedia.org/wikipedia/commons/Flag_of_Germany.svg",
        "https://upload.wikimedia.org/wikipedia/commons/Seal_of_TUM.png",
        "https://127.0.0.1/campus.jpg",
        "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/TUM_Campus.jpg/800px-TUM_Campus.jpg",
      ],
      "university",
      { lookup: PUBLIC_DNS }
    );

    expect(picked).toBe(
      "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/TUM_Campus.jpg/800px-TUM_Campus.jpg"
    );
  });

  it("queries Wikipedia pageimages with User-Agent, skips SVG pages, and returns null cleanly on failure", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          query: {
            pages: {
              "1": {
                index: 1,
                title: "Logo page",
                thumbnail: {
                  source: "https://upload.wikimedia.org/wikipedia/commons/TUM_Logo.svg",
                },
              },
              "2": {
                index: 2,
                title: "Technical University of Munich",
                thumbnail: {
                  source:
                    "https://upload.wikimedia.org/wikipedia/commons/thumb/0/00/TUM_Main_Building.jpg/800px-TUM_Main_Building.jpg",
                },
              },
            },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const res = await fetchCoverImage("Technical University of Munich", "university", {
      fetchFn: fetchMock as unknown as typeof fetch,
      lookup: PUBLIC_DNS,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toContain("en.wikipedia.org/w/api.php");
    expect(calledUrl).toContain("pithumbsize=800");
    expect((init.headers as Record<string, string>)["User-Agent"]).toContain("LockInApp");
    expect(res).toEqual({
      imageUrl:
        "https://upload.wikimedia.org/wikipedia/commons/thumb/0/00/TUM_Main_Building.jpg/800px-TUM_Main_Building.jpg",
      source: "wikipedia",
    });

    const failingFetch = vi.fn().mockRejectedValue(new Error("timeout"));
    await expect(
      fetchCoverImage("Munich", "city", {
        fetchFn: failingFetch as unknown as typeof fetch,
        lookup: PUBLIC_DNS,
      })
    ).resolves.toEqual({ imageUrl: null, source: null });
  });
});

describe("isCoverCacheFresh", () => {
  it("treats populated URLs and misses within 30-day TTL as fresh, and expired misses as stale", () => {
    const now = Date.parse("2026-12-06T00:00:00.000Z");
    expect(isCoverCacheFresh("https://upload.wikimedia.org/a.jpg", null, now)).toBe(true);
    expect(isCoverCacheFresh(null, null, now)).toBe(false);

    const fiveDaysAgo = new Date(now - 5 * 24 * 60 * 60 * 1000).toISOString();
    expect(isCoverCacheFresh(null, fiveDaysAgo, now)).toBe(true);

    const thirtyOneDaysAgo = new Date(now - COVER_TTL_MS - 1000).toISOString();
    expect(isCoverCacheFresh(null, thirtyOneDaysAgo, now)).toBe(false);
  });
});
