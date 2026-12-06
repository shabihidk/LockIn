import { describe, expect, it, vi } from "vitest";
import {
  buildAdmissionsFallbackUrl,
  isPrivateOrReservedIp,
  validateAdmissionsUrl,
} from "../validator";

describe("URL validator security & classification", () => {
  const publicDns = async () => [{ address: "93.184.216.34", family: 4 }];

  it("rejects non-https schemes and non-allowlisted domains with zero network calls", async () => {
    const fetchSpy = vi.fn();

    const httpRes = await validateAdmissionsUrl("http://tum.de/admissions", ["tum.de"], {
      fetchFn: fetchSpy as unknown as typeof fetch,
      lookup: publicDns,
    });
    expect(httpRes.status).toBe("needs_manual_link");
    expect(httpRes.reason).toBe("invalid_scheme");
    expect(fetchSpy).not.toHaveBeenCalled();

    const offDomain = await validateAdmissionsUrl("https://evil-admissions.com", ["tum.de"], {
      fetchFn: fetchSpy as unknown as typeof fetch,
      lookup: publicDns,
    });
    expect(offDomain.status).toBe("needs_manual_link");
    expect(offDomain.reason).toBe("domain_not_allowlisted");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("blocks SSRF private/loopback/metadata IPs for IPv4 and IPv6", async () => {
    expect(isPrivateOrReservedIp("127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("169.254.169.254")).toBe(true);
    expect(isPrivateOrReservedIp("10.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("172.16.5.10")).toBe(true);
    expect(isPrivateOrReservedIp("192.168.1.1")).toBe(true);
    expect(isPrivateOrReservedIp("::1")).toBe(true);
    expect(isPrivateOrReservedIp("fc00::1")).toBe(true);
    expect(isPrivateOrReservedIp("fe80::1")).toBe(true);
    expect(isPrivateOrReservedIp("93.184.216.34")).toBe(false);

    const fetchSpy = vi.fn();
    const res = await validateAdmissionsUrl("https://admissions.tum.de", ["tum.de"], {
      lookup: async () => [{ address: "169.254.169.254", family: 4 }],
      fetchFn: fetchSpy as unknown as typeof fetch,
    });
    expect(res.status).toBe("needs_manual_link");
    expect(res.reason).toBe("ssrf_blocked_ip");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("allows centralized portals, falls back from HEAD 405 to GET 200, and caps redirects at 3", async () => {
    const fetchFallback = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 405 }))
      .mockResolvedValueOnce(new Response("ok", { status: 200 }));

    const portalOk = await validateAdmissionsUrl("https://my.uni-assist.de/login", [], {
      lookup: publicDns,
      fetchFn: fetchFallback as unknown as typeof fetch,
    });
    expect(portalOk.status).toBe("verified");
    expect(fetchFallback).toHaveBeenCalledTimes(2);

    const tooManyRedirects = vi.fn().mockImplementation(async () =>
      new Response(null, {
        status: 302,
        headers: { location: "https://tum.de/next" },
      })
    );
    const redirectFail = await validateAdmissionsUrl("https://tum.de/start", ["tum.de"], {
      lookup: publicDns,
      fetchFn: tooManyRedirects as unknown as typeof fetch,
    });
    expect(redirectFail.status).toBe("needs_manual_link");
    expect(redirectFail.reason).toBe("too_many_redirects");
  });

  it("maps 403/429 bot protection to needs_manual_link and 404/timeout to unreachable", async () => {
    const botWall = vi.fn().mockResolvedValue(new Response(null, { status: 403 }));
    const botRes = await validateAdmissionsUrl("https://www.ox.ac.uk/admissions", ["ox.ac.uk"], {
      lookup: publicDns,
      fetchFn: botWall as unknown as typeof fetch,
    });
    expect(botRes.status).toBe("needs_manual_link");
    expect(botRes.reason).toBe("bot_protection");

    const notFound = vi.fn().mockResolvedValue(new Response(null, { status: 404 }));
    const deadRes = await validateAdmissionsUrl("https://www.ox.ac.uk/missing", ["ox.ac.uk"], {
      lookup: publicDns,
      fetchFn: notFound as unknown as typeof fetch,
    });
    expect(deadRes.status).toBe("unreachable");
  });

  it("builds Google admissions search fallback URL", () => {
    expect(buildAdmissionsFallbackUrl("Technical University of Munich", "Munich")).toBe(
      "https://www.google.com/search?q=Technical%20University%20of%20Munich%20Munich%20official%20admissions%20portal"
    );
  });
});
