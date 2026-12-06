export const CENTRALIZED_PORTAL_ALLOWLIST = [
  "ucas.com",
  "uni-assist.de",
  "hochschulstart.de",
  "studielink.nl",
  "commonapp.org",
  "ouac.on.ca",
  "applyalberta.ca",
  "educationplannerbc.ca",
  "universityadmissions.se",
  "antagning.se",
  "studyinfo.fi",
  "opintopolku.fi",
  "campusfrance.org",
  "parcoursup.fr",
  "universitaly.it",
  "cao.ie",
  "vtac.edu.au",
  "uac.edu.au",
  "qtac.edu.au",
  "tisc.edu.au",
  "satac.edu.au",
  "samordnaopptak.no",
  "optagelse.dk",
  "dges.gov.pt",
  "applytexas.org",
  "calstate.edu",
  "universityofcalifornia.edu",
] as const;

export function normalizeHostname(host: string): string {
  return host.trim().toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
}

export function matchesDomainOrSubdomain(hostname: string, candidateDomain: string): boolean {
  const host = normalizeHostname(hostname);
  const dom = normalizeHostname(candidateDomain);
  if (!host || !dom) return false;
  return host === dom || host.endsWith(`.${dom}`);
}

export function isHostAllowlisted(hostname: string, universityDomains: string[]): boolean {
  const host = normalizeHostname(hostname);
  if (!host) return false;

  for (const d of universityDomains) {
    if (matchesDomainOrSubdomain(host, d)) return true;
  }

  for (const portal of CENTRALIZED_PORTAL_ALLOWLIST) {
    if (matchesDomainOrSubdomain(host, portal)) return true;
  }

  return false;
}
