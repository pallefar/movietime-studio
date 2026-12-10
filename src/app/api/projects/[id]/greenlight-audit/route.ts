import { NextResponse } from "next/server";
import { getProjectBundle } from "@/lib/db";

export interface GreenlightCheckItem {
  id: string;
  category: "story" | "cast" | "voices" | "visuals" | "production";
  severity: "pass" | "warning" | "action";
  title: string;
  detail: string;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const bundle = await getProjectBundle(id);
  if (!bundle) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const checks: GreenlightCheckItem[] = [];
  const chMap = new Map(bundle.chapters.map((c) => [c.id, c]));

  // 1. Story & Runtime Balance Audit
  const epRuntimes = bundle.episodes.map((ep) => {
    const words = ep.chapterIds.reduce(
      (sum, cid) => sum + (chMap.get(cid)?.wordCount || 0),
      0
    );
    return {
      ep,
      words,
      estMin: Math.round(words / 142),
    };
  });

  const genericChapterTitles = bundle.chapters.filter(
    (c) =>
      bundle.episodes.some((e) => e.chapterIds.includes(c.id)) &&
      /^chapter\s+\d+$/i.test(c.title.trim())
  );

  if (genericChapterTitles.length === 0) {
    checks.push({
      id: "chapter-titles",
      category: "story",
      severity: "pass",
      title: "Authentic Book Chapter Titles Verified",
      detail: `All assigned chapters carry real manuscript titles for clean Chapter Cut-Over slates.`,
    });
  } else {
    checks.push({
      id: "chapter-titles",
      category: "story",
      severity: "action",
      title: `${genericChapterTitles.length} Generic Chapter Titles Found`,
      detail: `Chapters like "${genericChapterTitles[0].title}" should be renamed to real book chapter headings before rendering title slates.`,
    });
  }

  const unbalanced = epRuntimes.filter((r) => r.estMin < 55 || r.estMin > 155);
  if (unbalanced.length === 0 && epRuntimes.length > 0) {
    checks.push({
      id: "runtime-balance",
      category: "story",
      severity: "pass",
      title: `Balanced ${epRuntimes.length}-Part Feature Structure`,
      detail: `Every Part sits in the theatrical sweet spot (${Math.min(
        ...epRuntimes.map((r) => r.estMin)
      )}–${Math.max(...epRuntimes.map((r) => r.estMin))} min unabridged).`,
    });
  } else if (unbalanced.length > 0) {
    checks.push({
      id: "runtime-balance",
      category: "story",
      severity: "warning",
      title: `${unbalanced.length} Part(s) Outside Feature Runtime Range`,
      detail: unbalanced
        .map((u) => `Part ${u.ep.episodeNumber} (~${u.estMin}m)`)
        .join(", "),
    });
  }

  // 2. Cast & Visual Continuity Readiness
  const isRaster = (p?: string) =>
    Boolean(p && /\.(jpe?g|png|webp)$/i.test(p));

  const rasterChars = bundle.characters.filter((c) =>
    Object.values(c.referenceImages || {}).some((p) => isRaster(p))
  );
  const missingCharArt = bundle.characters.length - rasterChars.length;

  checks.push({
    id: "cast-art",
    category: "visuals",
    severity: missingCharArt === 0 ? "pass" : "warning",
    title: `Actor 65mm Reference Portraits (${rasterChars.length}/${bundle.characters.length})`,
    detail:
      missingCharArt === 0
        ? "Every locked cast member has photorealistic reference imagery ready for video generation."
        : `${missingCharArt} actor(s) still need photorealistic portraits before locking paid video generation.`,
  });

  const rasterLocs = bundle.locations.filter((l) =>
    isRaster(l.referenceImage)
  );
  checks.push({
    id: "loc-art",
    category: "visuals",
    severity:
      rasterLocs.length === bundle.locations.length ? "pass" : "warning",
    title: `Location Concept Plates (${rasterLocs.length}/${bundle.locations.length})`,
    detail: `${rasterLocs.length} of ${bundle.locations.length} locations have photorealistic concept art locked.`,
  });

  const rasterProps = bundle.props.filter((p) => isRaster(p.referenceImage));
  checks.push({
    id: "prop-art",
    category: "visuals",
    severity:
      rasterProps.length === bundle.props.length ? "pass" : "warning",
    title: `Hero Prop Studies (${rasterProps.length}/${bundle.props.length})`,
    detail: `${rasterProps.length} of ${bundle.props.length} key props have photorealistic reference studies.`,
  });

  // 3. Voice Diversity Audit
  const voiceBuckets = new Map<string, string[]>();
  for (const ch of bundle.characters) {
    const vid = ch.voiceProfile?.voiceId || "Unassigned";
    const list = voiceBuckets.get(vid) || [];
    list.push(ch.name);
    voiceBuckets.set(vid, list);
  }
  const distinctVoices = voiceBuckets.size;
  checks.push({
    id: "voice-diversity",
    category: "voices",
    severity: distinctVoices >= 8 ? "pass" : "warning",
    title: `${distinctVoices} Distinct Voice Presets Across ${bundle.characters.length} Actors`,
    detail: `Characters are distributed across ${distinctVoices} distinct vocal profiles for clear dialogue separation.`,
  });

  // 4. Hero Motion & Production Readiness
  const totalShots = bundle.shots.length;
  const readyShots = bundle.shots.filter((s) => s.status === "ready").length;
  const heroShots = bundle.shots.filter((s) =>
    s.actionPrompt.includes("[HERO MOTION]")
  ).length;

  checks.push({
    id: "hero-motion",
    category: "production",
    severity: heroShots > 0 ? "pass" : "warning",
    title: `Hero Motion Video Priority Shots (${heroShots}/${totalShots})`,
    detail:
      heroShots > 0
        ? `${heroShots} high-drama shots are tagged [HERO MOTION] so you can prioritize them when connecting a Video Generation API.`
        : "Expand Parts with the latest expander to automatically tag Hero Motion priority shots.",
  });

  const passCount = checks.filter((c) => c.severity === "pass").length;
  const scorePct = Math.round((passCount / Math.max(1, checks.length)) * 100);

  return NextResponse.json({
    ok: true,
    scorePct,
    summary: {
      parts: bundle.episodes.length,
      actors: bundle.characters.length,
      locations: bundle.locations.length,
      props: bundle.props.length,
      totalShots,
      readyShots,
      heroShots,
    },
    episodeRuntimes: epRuntimes.map((r) => ({
      id: r.ep.id,
      episodeNumber: r.ep.episodeNumber,
      title: r.ep.title,
      words: r.words,
      estMin: r.estMin,
    })),
    checks,
  });
}
