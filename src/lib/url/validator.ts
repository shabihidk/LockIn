import dns from "node:dns/promises";
import net from "node:net";
import type { LinkStatus } from "@/lib/db/types";
import { isHostAllowlisted } from "./portal-allowlist";

export interface UrlValidationResult {
  status: LinkStatus;
  finalUrl: string | null;
  reason?: string;
}

export interface UrlValidatorDeps {
  lookup?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

const MAX_REDIRECTS = 3;
const DEFAULT_TIMEOUT_MS = 5000;

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map((n) => Number.parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // RFC1918
  if (a === 192 && b === 168) return true; // RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a >= 224) return true; // multicast + reserved
  return false;
}

export function isPrivateOrReservedIp(rawAddress: string): boolean {
  const addr = rawAddress.trim().toLowerCase().split("%")[0];
  if (!addr) return true;

  if (net.isIPv4(addr)) {
    return isPrivateIpv4(addr);
  }

  if (net.isIPv6(addr)) {
    if (addr === "::" || addr === "::1") return true;
    if (addr.startsWith("::ffff:")) {
      const mapped = addr.slice("::ffff:".length);
      if (net.isIPv4(mapped)) return isPrivateIpv4(mapped);
    }
    // fc00::/7 (ULA) and fe80::/10 (link-local) and ff00::/8 (multicast)
    if (addr.startsWith("fc") || addr.startsWith("fd")) return true;
    if (/^fe[89ab][0-9a-f]/i.test(addr)) return true;
    if (addr.startsWith("ff")) return true;
    return false;
  }

  return true;
}

function checkSyntacticAndAllowlist(
  rawUrl: string,
  universityDomains: string[]
): { ok: true; url: URL } | { ok: false; result: UrlValidationResult } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return {
      ok: false,
      result: { status: "needs_manual_link", finalUrl: null, reason: "invalid_url" },
    };
  }

  if (parsed.protocol !== "https:") {
    return {
      ok: false,
      result: { status: "needs_manual_link", finalUrl: null, reason: "invalid_scheme" },
    };
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      result: { status: "needs_manual_link", finalUrl: null, reason: "credentials_in_url" },
    };
  }

  if (parsed.port !== "" && parsed.port !== "443") {
    return {
      ok: false,
      result: { status: "needs_manual_link", finalUrl: null, reason: "non_standard_port" },
    };
  }

  if (!isHostAllowlisted(parsed.hostname, universityDomains)) {
    return {
      ok: false,
      result: { status: "needs_manual_link", finalUrl: null, reason: "domain_not_allowlisted" },
    };
  }

  return { ok: true, url: parsed };
}

async function assertSafeDns(
  hostname: string,
  lookup: (hostname: string) => Promise<Array<{ address: string; family: number }>>
): Promise<boolean> {
  const bare =
    hostname.startsWith("[") && hostname.endsWith("]")
      ? hostname.slice(1, -1)
      : hostname;
  if (net.isIP(bare)) {
    return !isPrivateOrReservedIp(bare);
  }
  const records = await lookup(bare);
  if (!records || records.length === 0) return false;
  return records.every((rec) => !isPrivateOrReservedIp(rec.address));
}

export async function validateAdmissionsUrl(
  rawUrl: string | null | undefined,
  universityDomains: string[],
  deps: UrlValidatorDeps = {}
): Promise<UrlValidationResult> {
  if (!rawUrl || !rawUrl.trim()) {
    return { status: "needs_manual_link", finalUrl: null, reason: "empty_url" };
  }

  const lookup =
    deps.lookup ?? ((host: string) => dns.lookup(host, { all: true }));
  const fetchFn = deps.fetchFn ?? fetch;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const signal = AbortSignal.timeout(timeoutMs);

  let currentUrl = rawUrl.trim();
  let hops = 0;

  while (true) {
    const gate = checkSyntacticAndAllowlist(currentUrl, universityDomains);
    if (!gate.ok) return gate.result;

    try {
      const safeDns = await assertSafeDns(gate.url.hostname, lookup);
      if (!safeDns) {
        return { status: "needs_manual_link", finalUrl: null, reason: "ssrf_blocked_ip" };
      }
    } catch {
      return { status: "unreachable", finalUrl: null, reason: "dns_lookup_failed" };
    }

    try {
      let res = await fetchFn(gate.url.href, {
        method: "HEAD",
        redirect: "manual",
        signal,
        headers: { "User-Agent": "LockInLinkChecker/1.0" },
      });

      if (res.status === 405 || res.status === 501 || res.status === 400 || res.status === 403) {
        await res.body?.cancel().catch(() => undefined);
        res = await fetchFn(gate.url.href, {
          method: "GET",
          redirect: "manual",
          signal,
          headers: {
            Range: "bytes=0-2047",
            "User-Agent": "LockInLinkChecker/1.0",
          },
        });
      }

      await res.body?.cancel().catch(() => undefined);

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        if (!location) {
          return { status: "unreachable", finalUrl: null, reason: "redirect_missing_location" };
        }
        if (hops >= MAX_REDIRECTS) {
          return { status: "needs_manual_link", finalUrl: null, reason: "too_many_redirects" };
        }
        hops += 1;
        currentUrl = new URL(location, gate.url.href).href;
        continue;
      }

      if (res.status >= 200 && res.status < 300) {
        return { status: "verified", finalUrl: gate.url.href };
      }

      if (res.status === 403 || res.status === 429) {
        return {
          status: "needs_manual_link",
          finalUrl: gate.url.href,
          reason: "bot_protection",
        };
      }

      return {
        status: "unreachable",
        finalUrl: gate.url.href,
        reason: `http_${res.status}`,
      };
    } catch {
      return { status: "unreachable", finalUrl: null, reason: "network_or_timeout" };
    }
  }
}

export { buildAdmissionsFallbackUrl } from "./fallback";

const RESERVED_HOST_SUFFIXES = [".local", ".internal", ".localhost"];

export async function validateSafeHttpsUrl(
  rawUrl: string | null | undefined,
  deps: Pick<UrlValidatorDeps, "lookup"> = {}
): Promise<{ ok: true; url: string } | { ok: false; reason: string }> {
  if (!rawUrl || !rawUrl.trim()) {
    return { ok: false, reason: "empty_url" };
  }
  const trimmed = rawUrl.trim();
  if (trimmed.length > 1024) {
    return { ok: false, reason: "url_too_long" };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: "invalid_url" };
  }

  if (parsed.protocol !== "https:") {
    return { ok: false, reason: "invalid_scheme" };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, reason: "credentials_in_url" };
  }

  if (parsed.port !== "" && parsed.port !== "443") {
    return { ok: false, reason: "non_standard_port" };
  }

  const rawHost = parsed.hostname.toLowerCase();
  const host =
    rawHost.startsWith("[") && rawHost.endsWith("]")
      ? rawHost.slice(1, -1)
      : rawHost;
  if (
    !host ||
    host === "localhost" ||
    RESERVED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))
  ) {
    return { ok: false, reason: "reserved_host" };
  }

  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    return { ok: false, reason: "ssrf_blocked_ip" };
  }

  const lookup =
    deps.lookup ?? ((hostname: string) => dns.lookup(hostname, { all: true }));

  try {
    const safeDns = await assertSafeDns(host, lookup);
    if (!safeDns) {
      return { ok: false, reason: "ssrf_blocked_ip" };
    }
  } catch {
    return { ok: false, reason: "dns_lookup_failed" };
  }

  return { ok: true, url: parsed.href };
}
