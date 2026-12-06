export function buildAdmissionsFallbackUrl(
  universityName: string,
  cityName?: string | null
): string {
  const parts = [universityName.trim(), cityName?.trim(), "official admissions portal"].filter(
    Boolean
  );
  return `https://www.google.com/search?q=${encodeURIComponent(parts.join(" "))}`;
}
