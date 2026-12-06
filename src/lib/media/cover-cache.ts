export const COVER_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function isCoverCacheFresh(
  imageUrl: string | null | undefined,
  imageFetchedAt: string | null | undefined,
  nowMs = Date.now()
): boolean {
  if (imageUrl && imageUrl.trim()) {
    return true;
  }
  if (!imageFetchedAt) {
    return false;
  }
  const parsedMs = Date.parse(imageFetchedAt);
  if (Number.isNaN(parsedMs)) {
    return false;
  }
  return nowMs - parsedMs < COVER_TTL_MS;
}
