export async function request<T>(url: string, body?: unknown): Promise<T> {
  const response = await fetch(
    url,
    body === undefined
      ? { cache: "no-store" }
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw Error(
      data?.error || "Studio request failed (" + response.status + ").",
    );
  return data as T;
}
export function problem(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Could not complete the request.";
}
export function download(href: string, name: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
}
export function timecode(s: number) {
  const f = Math.round(s * 24);
  return [Math.floor(f / 1440), Math.floor(f / 24) % 60, f % 24]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

// A still from the local storyboard or the current take enters the same
// visible approval step as a captured viewport. No media leaves the browser here.
export function videoStill(source: HTMLVideoElement | HTMLImageElement) {
  const [width, height] =
    source instanceof HTMLVideoElement
      ? [source.videoWidth, source.videoHeight]
      : [source.naturalWidth, source.naturalHeight];
  if (!width || !height) throw Error("Wait for the frame to load.");
  const scale = Math.min(1, 1920 / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Could not capture the frame.");
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.94);
}
