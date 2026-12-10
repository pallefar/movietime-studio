export function mediaUrl(relPath?: string): string | undefined {
  if (!relPath) return undefined;
  return `/api/media/${relPath.split("/").map(encodeURIComponent).join("/")}`;
}
