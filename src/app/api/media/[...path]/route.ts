import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { DATA_ROOT, resolveMediaPath } from "@/lib/paths";

export const runtime = "nodejs";

const MAX_OPEN_RANGE_CHUNK = 4 * 1024 * 1024; // 4 MB cap for open-ended Range requests

const MIME_MAP: Record<string, string> = {
  ".mp4": "video/mp4",
  ".glb": "model/gltf-binary",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".srt": "text/plain; charset=utf-8",
  ".vtt": "text/vtt; charset=utf-8",
};

function readCloudCreds(): { url: string; token: string } | null {
  try {
    const secPath = path.resolve(process.cwd(), "companion-gpu-worker", "companion_secrets.json");
    if (!fs.existsSync(secPath)) return null;
    const raw = JSON.parse(fs.readFileSync(secPath, "utf-8")) as {
      worker_token?: string;
      cloud_url?: string;
    };
    if (!raw.worker_token) return null;
    return {
      url: (raw.cloud_url || "https://studio.chroniclesofarda.com").replace(/\/+$/, ""),
      token: raw.worker_token,
    };
  } catch {
    return null;
  }
}

async function resolveWithFallback(relPath: string): Promise<string | null> {
  const candidates = [relPath];
  const proxyMatch = relPath.match(/^projects\/([^/]+)\/proxies\/proxy_([^/]+)$/);
  if (proxyMatch) {
    candidates.push(`projects/${proxyMatch[1]}/videos/video_${proxyMatch[2]}`);
  }

  for (const cand of candidates) {
    try {
      const abs = resolveMediaPath(cand);
      if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
        return abs;
      }
    } catch {
      // ignore invalid candidate
    }
  }

  // Round 3: Transparent read-through cache from Cloud Studio R2 when a file exists remotely
  const creds = readCloudCreds();
  if (creds) {
    for (const cand of candidates) {
      try {
        const destAbs = resolveMediaPath(cand);
        const enc = cand.split("/").map(encodeURIComponent).join("/");
        const r2Res = await fetch(`${creds.url}/api/r2/object/${enc}`, {
          headers: {
            Authorization: `Bearer ${creds.token}`,
            "User-Agent": "MovieTime-Studio-MediaFallback/1.0",
          },
          signal: AbortSignal.timeout(6000),
        });
        if (r2Res.ok && r2Res.body) {
          const buf = Buffer.from(await r2Res.arrayBuffer());
          if (buf.length > 0 && destAbs.startsWith(DATA_ROOT)) {
            fs.mkdirSync(path.dirname(destAbs), { recursive: true });
            fs.writeFileSync(destAbs, buf);
            return destAbs;
          }
        }
      } catch {
        // timeout or unreachable -> fall through cleanly to 404
      }
    }
  }

  return null;
}

function nodeStreamToWeb(stream: fs.ReadStream): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      stream.on("data", (chunk: Buffer | string) => {
        if (closed) return;
        const u8 = typeof chunk === "string" ? Buffer.from(chunk) : new Uint8Array(chunk);
        try {
          controller.enqueue(u8);
        } catch {
          closed = true;
          stream.destroy();
        }
      });
      stream.on("end", () => {
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {}
        }
      });
      stream.on("error", (err) => {
        if (!closed) {
          closed = true;
          try {
            controller.error(err);
          } catch {}
        }
      });
    },
    cancel() {
      stream.destroy();
    },
  });
}

function buildEtag(stat: fs.Stats): string {
  return `"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
}

export async function HEAD(
  req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path: segments } = await context.params;
    const relPath = segments.map(decodeURIComponent).join("/");
    const absPath = await resolveWithFallback(relPath);
    if (!absPath) {
      return new NextResponse(null, { status: 404 });
    }
    const stat = fs.statSync(absPath);
    const ext = path.extname(absPath).toLowerCase();
    const contentType = MIME_MAP[ext] || "application/octet-stream";
    const etag = buildEtag(stat);
    if (req.headers.get("if-none-match") === etag) {
      return new NextResponse(null, { status: 304, headers: { ETag: etag } });
    }
    return new NextResponse(null, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(stat.size),
        "X-File-Size": String(stat.size),
        "Accept-Ranges": "bytes",
        ETag: etag,
        "Last-Modified": stat.mtime.toUTCString(),
        "Cache-Control": "public, max-age=60, must-revalidate",
      },
    });
  } catch {
    return new NextResponse(null, { status: 500 });
  }
}

export async function GET(
  req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path: segments } = await context.params;
    const relPath = segments.map(decodeURIComponent).join("/");
    const absPath = await resolveWithFallback(relPath);

    if (!absPath) {
      return NextResponse.json({ error: "Media file not found" }, { status: 404 });
    }

    const stat = fs.statSync(absPath);
    const ext = path.extname(absPath).toLowerCase();
    const contentType = MIME_MAP[ext] || "application/octet-stream";
    const etag = buildEtag(stat);

    if (req.headers.get("if-none-match") === etag && !req.headers.get("range")) {
      return new NextResponse(null, { status: 304, headers: { ETag: etag } });
    }

    const range = req.headers.get("range");
    if (range) {
      const match = range.match(/bytes=(\d+)-(\d*)/);
      if (match) {
        const start = Math.min(Number(match[1]), Math.max(0, stat.size - 1));
        const requestedEnd = match[2]
          ? Math.min(Number(match[2]), stat.size - 1)
          : Math.min(stat.size - 1, start + MAX_OPEN_RANGE_CHUNK - 1);
        const end = Math.max(start, requestedEnd);
        const chunkSize = end - start + 1;
        const stream = fs.createReadStream(absPath, { start, end });

        return new NextResponse(nodeStreamToWeb(stream), {
          status: 206,
          headers: {
            "Content-Range": `bytes ${start}-${end}/${stat.size}`,
            "Accept-Ranges": "bytes",
            "Content-Length": String(chunkSize),
            "Content-Type": contentType,
            ETag: etag,
            "Cache-Control": "public, max-age=60, must-revalidate",
          },
        });
      }
    }

    const fullStream = fs.createReadStream(absPath);
    return new NextResponse(nodeStreamToWeb(fullStream), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(stat.size),
        "Accept-Ranges": "bytes",
        ETag: etag,
        "Last-Modified": stat.mtime.toUTCString(),
        "Cache-Control": "public, max-age=60, must-revalidate",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to stream media" },
      { status: 500 }
    );
  }
}
