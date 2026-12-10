import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { DATA_ROOT } from "@/lib/paths";

export const runtime = "nodejs";

export interface ReleaseLanguageAsset {
  code: string;
  label: string;
  thumbnailPath?: string;
  audioPath?: string;
  audioSizeMb?: number;
  srtPath?: string;
  vttPath?: string;
}

export interface ReleaseVideoPackage {
  slug: string;
  title: string;
  youtubeVideoId?: string;
  youtubeUrl?: string;
  studioUrl?: string;
  mp4Path?: string;
  mp4Name?: string;
  mp4SizeMb?: number;
  thumbnailPath?: string;
  languages: ReleaseLanguageAsset[];
}

export interface ChannelPackageInfo {
  channelName?: string;
  channelHandle?: string;
  channelId?: string;
  channelUrl?: string;
  studioUrl?: string;
  bannerPath?: string;
  avatarPath?: string;
  watermarkPath?: string;
  guidePath?: string;
}

const LANG_LABELS: Record<string, string> = {
  "en-uk": "English (UK · Male Chronicler)",
  "en-ie": "English (Ethereal Female)",
  es: "Spanish (Español)",
  fr: "French (Français)",
  de: "German (Deutsch)",
  pt: "Portuguese (Português)",
  it: "Italian (Italiano)",
  ja: "Japanese (日本語)",
  zh: "Mandarin Chinese (中文)",
  hi: "Hindi (हिन्दी)",
  ko: "Korean (한국어)",
  ru: "Russian (Русский)",
  ar: "Arabic (العربية)",
  pl: "Polish (Polski)",
  nl: "Dutch (Nederlands)",
};

function mb(absPath: string): number {
  try {
    return Number((fs.statSync(absPath).size / (1024 * 1024)).toFixed(1));
  } catch {
    return 0;
  }
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const relRoot = path.join(DATA_ROOT, "projects", id, "youtube_release");
  const relPrefix = `projects/${id}/youtube_release`;

  let manifest: {
    channel?: ChannelPackageInfo;
    videos?: Record<string, { title?: string; youtubeVideoId?: string }>;
  } = {};
  const manifestPath = path.join(relRoot, "release_manifest.json");
  if (fs.existsSync(manifestPath)) {
    try {
      manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    } catch {
      manifest = {};
    }
  }

  // Channel package
  const chDir = path.join(relRoot, "channel_package");
  const channel: ChannelPackageInfo = { ...(manifest.channel || {}) };
  if (fs.existsSync(chDir)) {
    const check = (name: string) =>
      fs.existsSync(path.join(chDir, name))
        ? `${relPrefix}/channel_package/${name}`
        : undefined;
    channel.bannerPath = check("channel_banner_2560x1440.jpg");
    channel.avatarPath = check("channel_avatar_800x800.jpg");
    channel.watermarkPath = check("channel_watermark_150x150.png");
    channel.guidePath = check("CHANNEL_SETUP_AND_UPLOAD_GUIDE.md");
  }

  // Scan release video folders
  const packages: ReleaseVideoPackage[] = [];
  if (fs.existsSync(relRoot)) {
    const entries = fs
      .readdirSync(relRoot, { withFileTypes: true })
      .filter(
        (d) =>
          d.isDirectory() &&
          !d.name.startsWith("_") &&
          d.name !== "channel_package" &&
          d.name !== "translations"
      )
      .sort((a, b) => a.name.localeCompare(b.name));

    for (const ent of entries) {
      const slug = ent.name;
      const dir = path.join(relRoot, slug);
      const files = fs.readdirSync(dir);
      const mp4Name = files.find((f) => f.endsWith(".mp4") && !f.startsWith("_"));
      const thumbName = files.find((f) => f === "thumbnail_1280x720.jpg");
      const meta = manifest.videos?.[slug] || {};
      const ytId = meta.youtubeVideoId;

      const langs: ReleaseLanguageAsset[] = [];
      const langRoot = path.join(dir, "languages");
      if (fs.existsSync(langRoot)) {
        const lDirs = fs
          .readdirSync(langRoot, { withFileTypes: true })
          .filter((d) => d.isDirectory())
          .map((d) => d.name)
          .sort((a, b) => {
            const order = Object.keys(LANG_LABELS);
            const ia = order.indexOf(a);
            const ib = order.indexOf(b);
            return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
          });

        for (const code of lDirs) {
          const lDir = path.join(langRoot, code);
          const lPre = `${relPrefix}/${slug}/languages/${code}`;
          const tAbs = path.join(lDir, "thumbnail_1280x720.jpg");
          const aAbs = path.join(lDir, "audio.m4a");
          const sAbs = path.join(lDir, "subtitles.srt");
          const vAbs = path.join(lDir, "subtitles.vtt");
          langs.push({
            code,
            label: LANG_LABELS[code] || code.toUpperCase(),
            thumbnailPath: fs.existsSync(tAbs) ? `${lPre}/thumbnail_1280x720.jpg` : undefined,
            audioPath: fs.existsSync(aAbs) ? `${lPre}/audio.m4a` : undefined,
            audioSizeMb: fs.existsSync(aAbs) ? mb(aAbs) : undefined,
            srtPath: fs.existsSync(sAbs) ? `${lPre}/subtitles.srt` : undefined,
            vttPath: fs.existsSync(vAbs) ? `${lPre}/subtitles.vtt` : undefined,
          });
        }
      }

      packages.push({
        slug,
        title:
          meta.title ||
          slug
            .replace(/_/g, " ")
            .replace(/\b\w/g, (m) => m.toUpperCase()),
        youtubeVideoId: ytId,
        youtubeUrl: ytId ? `https://youtu.be/${ytId}` : undefined,
        studioUrl: ytId ? `https://studio.youtube.com/video/${ytId}/translations` : undefined,
        mp4Path: mp4Name ? `${relPrefix}/${slug}/${mp4Name}` : undefined,
        mp4Name,
        mp4SizeMb: mp4Name ? mb(path.join(dir, mp4Name)) : undefined,
        thumbnailPath: thumbName ? `${relPrefix}/${slug}/${thumbName}` : undefined,
        languages: langs,
      });
    }
  }

  return NextResponse.json({
    hasRelease: Boolean(channel.bannerPath || packages.length > 0),
    channel,
    packages,
  });
}
