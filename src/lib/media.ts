/** Public URL for a stored product image. Keys are random and not guessable. */
export function mediaUrl(storageKey: string): string {
  return `/api/media/${storageKey
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/")}`;
}
