"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Check, Film, Palette, Save, Users } from "lucide-react";
import { mediaUrl } from "@/lib/media-url";
import type {
  CharacterAsset,
  DivisionMode,
  Episode,
  ProjectBundle,
  StudioStage,
} from "@/lib/types";

const STYLE_PRESETS: Array<{
  label: string;
  cinematography: string;
  colorPalette: string;
  lightingStyle: string;
  lensAndFilm: string;
}> = [
  {
    label: "Alan Lee · Tolkien Chiaroscuro",
    cinematography: "Sweeping anamorphic 2.39:1 camera blocking, classical tripod & slow push-ins",
    colorPalette: "Ash slate, molten amber firelight, tarnished bronze, forest silver",
    lightingStyle: "Chiaroscuro painterly key light, misty shafts, deep silhouette contrast",
    lensAndFilm: "35mm anamorphic prime, warm organic grain, shallow focus falloff",
  },
  {
    label: "Villeneuve Brutalist Scale",
    cinematography: "Architectural wide monolith framing, measured tracking glides",
    colorPalette: "Ochre dust, obsidian rock, cold mist grey, muted copper",
    lightingStyle: "Overcast diffused sky, monumental atmospheric haze, stark backlight",
    lensAndFilm: "ARRI 65mm large format, clean geometric distortion, subtle halation",
  },
  {
    label: "35mm Prestige Drama",
    cinematography: "Intimate over-the-shoulder & Steadicam dialogue choreography",
    colorPalette: "Warm Kodak skin tones, muted olive, candlelight amber, walnut",
    lightingStyle: "Natural window & practical firelight, soft eye-light reflections",
    lensAndFilm: "Kodak Vision3 500T 35mm, 50mm & 85mm spherical primes",
  },
];

interface Props {
  bundle: ProjectBundle;
  busy: string | null;
  initialEpisodeId?: string;
  onSelectEpisode?: (epId: string) => void;
  onPatchEntity: (
    entity: "project" | "episode",
    data: Record<string, unknown>
  ) => Promise<void>;
  onRunPipeline: (action: "generate_bible" | "generate_continuity") => Promise<void>;
  onSelectCharacter?: (characterId: string) => void;
  onNavigateStage?: (stage: StudioStage) => void;
}

function getCharacterSearchTokens(ch: CharacterAsset): string[] {
  const cleaned = ch.name.replace(/[()]/g, " ");
  const parts = cleaned
    .split(/\s+/)
    .map((p) => p.trim().toLowerCase())
    .filter((p) => p.length >= 4);
  return [...new Set([ch.name.toLowerCase(), ...parts])];
}

function getEpisodeCast(ep: Episode, bundle: ProjectBundle): CharacterAsset[] {
  const epShots = bundle.shots.filter((s) => s.episodeId === ep.id);
  const shotCharIds = new Set(epShots.flatMap((s) => s.characterIds));
  const epChaptersText = bundle.chapters
    .filter((c) => ep.chapterIds.includes(c.id))
    .map((c) => `${c.title} ${c.summary} ${c.content.slice(0, 6000)}`)
    .join(" ");
  const haystack = `${ep.title} ${ep.logline} ${ep.screenplay} ${epChaptersText}`.toLowerCase();

  return bundle.characters.filter((ch) => {
    if (shotCharIds.has(ch.id)) return true;
    const tokens = getCharacterSearchTokens(ch);
    return tokens.some((tok) => haystack.includes(tok));
  });
}

export function SeriesBibleStage({
  bundle,
  busy,
  initialEpisodeId,
  onSelectEpisode,
  onPatchEntity,
  onRunPipeline,
  onSelectCharacter,
  onNavigateStage,
}: Props) {
  const [selectedEpId, setSelectedEpId] = useState<string>(
    initialEpisodeId || bundle.episodes[0]?.id || ""
  );
  useEffect(() => {
    if (initialEpisodeId) setSelectedEpId(initialEpisodeId);
  }, [initialEpisodeId]);
  const handleSelectEp = (epId: string) => {
    setSelectedEpId(epId);
    onSelectEpisode?.(epId);
  };
  const selectedEp: Episode | undefined =
    bundle.episodes.find((e) => e.id === selectedEpId) || bundle.episodes[0];

  const [draftScript, setDraftScript] = useState<Record<string, string>>({});
  const [styleGuide, setStyleGuide] = useState(bundle.project.visualStyleGuide);
  const [packaging, setPackaging] = useState(bundle.project.seriesPackaging);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const currentScript = selectedEp
    ? draftScript[selectedEp.id] ?? selectedEp.screenplay
    : "";

  const saveStyleGuide = async () => {
    await onPatchEntity("project", {
      visualStyleGuide: styleGuide,
      seriesPackaging: packaging,
    });
    setSavedToast("Visual Style Guide & packaging saved!");
    setTimeout(() => setSavedToast(null), 2200);
  };

  const saveEpisode = async (ep: Episode, status?: "draft" | "approved") => {
    await onPatchEntity("episode", {
      ...ep,
      screenplay: draftScript[ep.id] ?? ep.screenplay,
      status: status ?? ep.status,
    });
    setSavedToast(`Saved Part ${ep.episodeNumber}${status === "approved" ? " (Approved)" : ""}!`);
    setTimeout(() => setSavedToast(null), 2200);
  };

  return (
    <div className="space-y-6">
      {/* Global Visual Style Guide */}
      <section className="rounded-xl border border-[#E5E2DA] bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#161614]">
            <Palette className="h-4 w-4 text-[#C84B31]" />
            Visual Style Guide
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            {savedToast && (
              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                {savedToast}
              </span>
            )}
            <button
              onClick={saveStyleGuide}
              className="flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
            >
              <Save className="h-3.5 w-3.5" />
              Save Style Guide
            </button>
            <button
              onClick={() => onRunPipeline("generate_bible")}
              disabled={Boolean(busy)}
              className="rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-medium text-[#5E5C55] hover:border-[#161614] hover:text-[#161614] disabled:opacity-40"
            >
              Regenerate Bible
            </button>
            {onNavigateStage && (
              <>
                <button
                  type="button"
                  onClick={() => onNavigateStage("continuity")}
                  className="inline-flex items-center gap-1 rounded-md bg-[#161614] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#C84B31]"
                >
                  Cast &amp; Continuity <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateStage("storyboard")}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
                >
                  Storyboard
                </button>
              </>
            )}
          </div>
        </div>

        {/* One-Click Style Presets */}
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-[#8A877E]">Style Presets:</span>
          {STYLE_PRESETS.map((sp) => (
            <button
              key={sp.label}
              type="button"
              onClick={() =>
                setStyleGuide({
                  ...styleGuide,
                  cinematography: sp.cinematography,
                  colorPalette: sp.colorPalette,
                  lightingStyle: sp.lightingStyle,
                  lensAndFilm: sp.lensAndFilm,
                })
              }
              className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-[11px] font-medium text-[#161614] hover:border-[#C84B31]"
            >
              {sp.label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ["cinematography", "Cinematography"],
              ["colorPalette", "Color Palette"],
              ["lightingStyle", "Lighting Style"],
              ["lensAndFilm", "Lens & Film Stock"],
            ] as const
          ).map(([key, label]) => (
            <div key={key}>
              <label className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                {label}
              </label>
              <input
                type="text"
                value={styleGuide[key]}
                onChange={(e) =>
                  setStyleGuide({ ...styleGuide, [key]: e.target.value })
                }
                className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs text-[#161614] focus:border-[#161614] focus:bg-white focus:outline-none"
              />
            </div>
          ))}
        </div>

        {/* Chapter Division + Theme Intro / Cut-Overs / Theme Outro */}
        <div className="mt-5 border-t border-[#ECE9E2] pt-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
              Chapter Division, Theme Intro, Cut-Overs &amp; Outro (Full Fit Runtime)
            </div>
            <select
              value={packaging.divisionMode}
              onChange={(e) =>
                setPackaging({
                  ...packaging,
                  divisionMode: e.target.value as DivisionMode,
                })
              }
              className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#161614]"
            >
              <option value="one_per_chapter">
                Divide by Chapters (1 Film per Chapter)
              </option>
              <option value="story_arcs">
                Multi-Chapter Feature Arcs (with Cut-Overs)
              </option>
              <option value="single_feature">
                Full Unabridged Feature Film (with Cut-Overs)
              </option>
            </select>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {/* Theme Intro */}
            <div className="space-y-2 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-[#161614]">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={packaging.enableThemeIntro}
                    onChange={(e) =>
                      setPackaging({
                        ...packaging,
                        enableThemeIntro: e.target.checked,
                      })
                    }
                    className="accent-[#161614]"
                  />
                  Theme Intro
                </label>
                <span className="font-mono text-[11px] text-[#8A877E]">
                  {packaging.introDurationSec}s
                </span>
              </div>
              <input
                type="text"
                value={packaging.introVisualPrompt}
                onChange={(e) =>
                  setPackaging({ ...packaging, introVisualPrompt: e.target.value })
                }
                placeholder="Intro visual motif..."
                className="w-full rounded border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-[11px] text-[#161614]"
              />
              <input
                type="text"
                value={packaging.introMusicCue}
                onChange={(e) =>
                  setPackaging({ ...packaging, introMusicCue: e.target.value })
                }
                placeholder="Intro music theme..."
                className="w-full rounded border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-[11px] text-[#5E5C55]"
              />
            </div>

            {/* Chapter Cut-Overs */}
            <div className="space-y-2 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-[#161614]">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={packaging.enableChapterCutOvers}
                    onChange={(e) =>
                      setPackaging({
                        ...packaging,
                        enableChapterCutOvers: e.target.checked,
                      })
                    }
                    className="accent-[#161614]"
                  />
                  Chapter Cut-Overs
                </label>
                <span className="font-mono text-[11px] text-[#8A877E]">
                  {packaging.cutOverDurationSec}s
                </span>
              </div>
              <input
                type="text"
                value={packaging.cutOverStyle}
                onChange={(e) =>
                  setPackaging({ ...packaging, cutOverStyle: e.target.value })
                }
                placeholder="Cut-over transition style..."
                className="w-full rounded border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-[11px] text-[#161614]"
              />
            </div>

            {/* Theme Outro */}
            <div className="space-y-2 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-[#161614]">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={packaging.enableThemeOutro}
                    onChange={(e) =>
                      setPackaging({
                        ...packaging,
                        enableThemeOutro: e.target.checked,
                      })
                    }
                    className="accent-[#161614]"
                  />
                  Theme Outro &amp; Credits
                </label>
                <span className="font-mono text-[11px] text-[#8A877E]">
                  {packaging.outroDurationSec}s
                </span>
              </div>
              <input
                type="text"
                value={packaging.outroVisualPrompt}
                onChange={(e) =>
                  setPackaging({ ...packaging, outroVisualPrompt: e.target.value })
                }
                placeholder="Outro visual motif..."
                className="w-full rounded border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-[11px] text-[#161614]"
              />
              <input
                type="text"
                value={packaging.outroMusicCue}
                onChange={(e) =>
                  setPackaging({ ...packaging, outroMusicCue: e.target.value })
                }
                placeholder="Outro music theme..."
                className="w-full rounded border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-[11px] text-[#5E5C55]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Episodes & Screenplay Editor */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-4">
          <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
            <Film className="h-3.5 w-3.5" />
            Episodes ({bundle.episodes.length})
          </h3>
          {bundle.episodes.map((ep) => {
            const epCast = getEpisodeCast(ep, bundle);
            return (
              <div
                key={ep.id}
                onClick={() => handleSelectEp(ep.id)}
                className={`w-full cursor-pointer rounded-xl border p-4 text-left transition ${
                  selectedEp?.id === ep.id
                    ? "border-[#161614] bg-white"
                    : "border-[#E5E2DA] bg-white/70 hover:border-[#CBC7BC]"
                }`}
              >
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="font-semibold text-[#C84B31]">
                    PART {ep.episodeNumber} · ~{Math.max(1, Math.round(ep.targetDurationSec / 60))} MIN
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-[10px] font-medium uppercase ${
                      ep.status === "approved"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-[#F0EEE8] text-[#5E5C55]"
                    }`}
                  >
                    {ep.status}
                  </span>
                </div>
                <div className="mt-1 text-sm font-semibold text-[#161614]">
                  {ep.title}
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-[#5E5C55]">
                  {ep.logline}
                </p>
                {epCast.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[#F0EEE8] pt-2.5">
                    {epCast.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectCharacter?.(ch.id);
                        }}
                        className="flex items-center gap-1.5 rounded-full border border-[#E5E2DA] bg-[#FAF9F6] py-0.5 pl-1 pr-2 text-[11px] font-medium text-[#161614] transition hover:border-[#161614] hover:bg-white"
                        title={`View ${ch.name} (${ch.role} · Voice: ${ch.voiceProfile.voiceId})`}
                      >
                        {ch.referenceImages.front ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={mediaUrl(ch.referenceImages.front)}
                            alt={ch.name}
                            className="h-4 w-4 rounded-full object-cover"
                          />
                        ) : (
                          <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#161614] text-[9px] text-white">
                            {ch.name.charAt(0)}
                          </span>
                        )}
                        <span>{ch.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          <div className="rounded-xl border border-[#E5E2DA] bg-white p-4">
            <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
              Next Stage
            </div>
            <p className="mb-3 text-xs text-[#5E5C55]">
              Build locked Characters (4-angle turnarounds + Voices), Locations, and Props.
            </p>
            <button
              onClick={() => onRunPipeline("generate_continuity")}
              disabled={bundle.episodes.length === 0 || Boolean(busy)}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-[#161614] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#2E2E2B] disabled:opacity-40"
            >
              {busy === "generate_continuity"
                ? "Building Continuity Bible..."
                : "Build Continuity Bible"}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Screenplay Editor */}
        <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 lg:col-span-8">
          {selectedEp ? (
            <div className="flex h-full flex-col space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0EEE8] pb-3">
                <div>
                  <h3 className="font-editorial text-lg font-normal text-[#161614]">
                    {selectedEp.title}
                  </h3>
                  <p className="text-xs text-[#5E5C55]">{selectedEp.logline}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => saveEpisode(selectedEp)}
                    className="flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614]"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save
                  </button>
                  <button
                    onClick={() =>
                      saveEpisode(
                        selectedEp,
                        selectedEp.status === "approved" ? "draft" : "approved"
                      )
                    }
                    className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                      selectedEp.status === "approved"
                        ? "bg-emerald-600 text-white"
                        : "bg-[#161614] text-white hover:bg-[#2E2E2B]"
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    {selectedEp.status === "approved" ? "Approved" : "Approve"}
                  </button>
                </div>
              </div>
              {/* Clickable Cast Bar for Selected Episode */}
              {(() => {
                const activeCast = getEpisodeCast(selectedEp, bundle);
                if (activeCast.length === 0) return null;
                return (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#ECE9E2] bg-[#FAF9F6] px-3 py-2">
                    <span className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#8A877E]">
                      <Users className="h-3 w-3" />
                      Cast in Part {selectedEp.episodeNumber}:
                    </span>
                    {activeCast.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => onSelectCharacter?.(ch.id)}
                        className="flex items-center gap-1.5 rounded-full border border-[#E5E2DA] bg-white py-0.5 pl-1 pr-2.5 text-xs font-medium text-[#161614] transition hover:border-[#C84B31] hover:text-[#C84B31]"
                      >
                        {ch.referenceImages.front ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={mediaUrl(ch.referenceImages.front)}
                            alt={ch.name}
                            className="h-5 w-5 rounded-full object-cover"
                          />
                        ) : (
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#161614] text-[10px] text-white">
                            {ch.name.charAt(0)}
                          </span>
                        )}
                        <span>{ch.name}</span>
                        <span className="font-mono text-[10px] text-[#8A877E]">
                          · {ch.voiceProfile.voiceId}
                        </span>
                      </button>
                    ))}
                  </div>
                );
              })()}

              <textarea
                rows={20}
                value={currentScript}
                onChange={(e) =>
                  setDraftScript({
                    ...draftScript,
                    [selectedEp.id]: e.target.value,
                  })
                }
                className="w-full flex-1 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] p-4 font-mono text-xs leading-relaxed text-[#161614] focus:border-[#161614] focus:bg-white focus:outline-none"
              />
            </div>
          ) : (
            <div className="py-16 text-center text-xs text-[#8A877E]">
              Generate the Series Bible to inspect and edit episode screenplays.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
