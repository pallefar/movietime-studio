"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Box,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Loader2,
  Lock,
  MapPin,
  Maximize2,
  Mic,
  Pencil,
  RefreshCw,
  Save,
  Search,
  Unlock,
  Users,
} from "lucide-react";
import { GenieWorldModal } from "@/components/world/GenieWorldModal";
import { MediaPreviewModal } from "@/components/ui/MediaPreviewModal";
import { mediaUrl } from "@/lib/media-url";
import type {
  CharacterAsset,
  CharacterReferenceSheets,
  LocationAsset,
  ProjectBundle,
} from "@/lib/types";

interface Props {
  bundle: ProjectBundle;
  busy: string | null;
  focusedCharacterId?: string | null;
  onBundleUpdate: (b: ProjectBundle) => void;
  onPatchEntity: (
    entity: "character" | "location" | "prop",
    data: Record<string, unknown>
  ) => Promise<void>;
  onRunPipeline: (
    action:
      | "generate_continuity"
      | "generate_storyboard"
      | "regenerate_character_sheet",
    extra?: Record<string, unknown>
  ) => Promise<void>;
  onJumpToEpisode?: (episodeId: string) => void;
}

const VOICES = ["Kore", "Puck", "Charon", "Fenrir", "Aoede", "Orus"];

const ANGLES: Array<{ key: keyof CharacterReferenceSheets; label: string; short: string }> = [
  { key: "front", label: "Front Portrait", short: "Front" },
  { key: "threeQuarter", label: "3/4 Turnaround", short: "3/4" },
  { key: "profile", label: "Side Profile", short: "Profile" },
  { key: "expressions", label: "Expression Sheet", short: "Expressions" },
  { key: "fullBody", label: "Full Body Wardrobe", short: "Full Body" },
  { key: "actionPose", label: "Action / Motion Pose", short: "Action" },
];

function getCharacterParts(ch: CharacterAsset, bundle: ProjectBundle) {
  const tokens = [
    ch.name.toLowerCase(),
    ...ch.name
      .replace(/[()]/g, " ")
      .split(/\s+/)
      .map((p) => p.trim().toLowerCase())
      .filter((p) => p.length >= 4),
  ];
  return bundle.episodes.filter((ep) => {
    const hasShot = bundle.shots.some(
      (s) => s.episodeId === ep.id && s.characterIds.includes(ch.id)
    );
    if (hasShot) return true;
    const chText = bundle.chapters
      .filter((c) => ep.chapterIds.includes(c.id))
      .map((c) => `${c.title} ${c.summary} ${c.content.slice(0, 6000)}`)
      .join(" ");
    const hay = `${ep.title} ${ep.logline} ${ep.screenplay} ${chText}`.toLowerCase();
    return tokens.some((tok) => hay.includes(tok));
  });
}

export function ContinuityBibleStage({
  bundle,
  busy,
  focusedCharacterId,
  onBundleUpdate,
  onPatchEntity,
  onRunPipeline,
  onJumpToEpisode,
}: Props) {
  const [tab, setTab] = useState<"characters" | "locations" | "props">("characters");
  const [selectedCharId, setSelectedCharId] = useState<string>(
    focusedCharacterId || bundle.characters[0]?.id || ""
  );
  const [partFilter, setPartFilter] = useState<string>("all");
  const [charSearch, setCharSearch] = useState("");
  const [copiedPromptId, setCopiedPromptId] = useState<string | null>(null);
  const [mediaPreview, setMediaPreview] = useState<{ src: string; title: string } | null>(null);
  const [activeAngle, setActiveAngle] = useState<keyof CharacterReferenceSheets>("front");
  const [editMode, setEditMode] = useState(false);
  const [edits, setEdits] = useState<Record<string, CharacterAsset>>({});
  const [genieLocation, setGenieLocation] = useState<LocationAsset | null>(null);

  const firstEpisodeId = bundle.episodes[0]?.id;

  useEffect(() => {
    if (focusedCharacterId) {
      setTab("characters");
      setSelectedCharId(focusedCharacterId);
      setActiveAngle("front");
      setEditMode(false);
    }
  }, [focusedCharacterId]);

  const filteredCharacters = useMemo(() => {
    const byPart =
      partFilter === "all"
        ? bundle.characters
        : bundle.characters.filter((ch) =>
            getCharacterParts(ch, bundle).some((ep) => ep.id === partFilter)
          );
    const q = charSearch.trim().toLowerCase();
    if (!q) return byPart;
    return byPart.filter((ch) =>
      `${ch.name} ${ch.role} ${ch.bio}`.toLowerCase().includes(q)
    );
  }, [bundle, partFilter, charSearch]);

  const rawSelectedChar =
    filteredCharacters.find((c) => c.id === selectedCharId) ||
    bundle.characters.find((c) => c.id === selectedCharId) ||
    filteredCharacters[0] ||
    bundle.characters[0] ||
    null;

  const selectedChar = rawSelectedChar
    ? edits[rawSelectedChar.id] || rawSelectedChar
    : null;

  const patchLocalChar = (
    c: CharacterAsset,
    patch: Partial<CharacterAsset>
  ) => {
    setEdits({ ...edits, [c.id]: { ...(edits[c.id] || c), ...patch } });
  };

  const lockedCount = bundle.characters.filter((c) => c.locked).length;

  return (
    <div className="space-y-5">
      {/* Clean Top Bar: Tabs + Review Readiness + Next Stage */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E2DA] bg-white px-5 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 rounded-lg border border-[#E5E2DA] bg-[#EFECE6] p-0.5">
            {(
              [
                ["characters", `Cast (${bundle.characters.length})`, Users],
                ["locations", `Worlds & Locations (${bundle.locations.length})`, MapPin],
                ["props", `Hero Props (${bundle.props.length})`, Box],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  tab === id
                    ? "bg-white text-[#161614] shadow-xs"
                    : "text-[#5E5C55] hover:text-[#161614]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          <span className="hidden items-center gap-1.5 font-mono text-[11px] text-[#5E5C55] md:flex">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            {lockedCount}/{bundle.characters.length} Cast Locked
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onRunPipeline("generate_continuity")}
            disabled={Boolean(busy)}
            className="rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614] disabled:opacity-40"
          >
            Rebuild Bible
          </button>
          <button
            onClick={() =>
              firstEpisodeId &&
              onRunPipeline("generate_storyboard", { episodeId: firstEpisodeId })
            }
            disabled={!firstEpisodeId || Boolean(busy)}
            className="flex items-center gap-1.5 rounded-md bg-[#161614] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#2E2E2B] disabled:opacity-40"
          >
            {busy === "generate_storyboard"
              ? "Storyboarding..."
              : "Review Storyboard"}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* MASTER–DETAIL CASTING ROOM */}
      {tab === "characters" && (
        <>
          {bundle.characters.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DAD6CC] bg-white/50 p-12 text-center text-xs text-[#8A877E]">
              No cast yet. Click &ldquo;Rebuild Bible&rdquo; above.
            </div>
          ) : (
            <div className="grid gap-5 lg:grid-cols-12">
              {/* Left Rail: Cast Roster + Part Filter */}
              <aside className="flex flex-col space-y-3 lg:col-span-4 xl:col-span-3">
                <div className="rounded-xl border border-[#E5E2DA] bg-white p-3 space-y-2">
                  <div>
                    <label htmlFor="cast-part-filter" className="mb-1 block font-mono text-[10px] font-semibold uppercase tracking-wider text-[#8A877E]">
                      Filter Cast by Part
                    </label>
                    <select
                      id="cast-part-filter"
                      value={partFilter}
                      onChange={(e) => setPartFilter(e.target.value)}
                      className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-[#161614]"
                    >
                      <option value="all">
                        All Parts ({bundle.characters.length} cast)
                      </option>
                      {bundle.episodes.map((ep) => (
                        <option key={ep.id} value={ep.id}>
                          Part {ep.episodeNumber}: {ep.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[#8A877E]" />
                    <input
                      type="search"
                      aria-label="Search cast or location"
                      value={charSearch}
                      onChange={(e) => setCharSearch(e.target.value)}
                      placeholder="Search actor or role..."
                      className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] py-1.5 pl-7 pr-2.5 text-xs text-[#161614] placeholder:text-[#8A877E]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  {filteredCharacters.map((ch) => {
                    const isSelected = selectedChar?.id === ch.id;
                    const angleCount = ANGLES.filter(
                      (a) => Boolean(ch.referenceImages[a.key])
                    ).length;
                    return (
                      <button
                        key={ch.id}
                        onClick={() => {
                          setSelectedCharId(ch.id);
                          setActiveAngle("front");
                          setEditMode(false);
                        }}
                        className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition ${
                          isSelected
                            ? "border-[#161614] bg-white shadow-xs"
                            : "border-[#E5E2DA] bg-white/60 hover:border-[#CBC7BC] hover:bg-white"
                        }`}
                      >
                        {ch.referenceImages.front ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={mediaUrl(ch.referenceImages.front)}
                            alt={ch.name}
                            className="h-11 w-11 shrink-0 rounded-lg border border-[#E5E2DA] object-cover"
                          />
                        ) : (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#EFECE6] font-editorial text-sm text-[#161614]">
                            {ch.name.charAt(0)}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="truncate text-xs font-semibold text-[#161614]">
                              {ch.name}
                            </span>
                            {ch.locked && (
                              <Lock className="h-3 w-3 shrink-0 text-emerald-600" />
                            )}
                          </div>
                          <div className="truncate text-[11px] text-[#5E5C55]">
                            {ch.role}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] text-[#8A877E]">
                            <span>Voice: {ch.voiceProfile.voiceId}</span>
                            <span>·</span>
                            <span>{angleCount}/6 imgs</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </aside>

              {/* Right Stage: Focused Character Dossier */}
              {selectedChar && (
                <section className="overflow-hidden rounded-xl border border-[#E5E2DA] bg-white lg:col-span-8 xl:col-span-9">
                  {/* Dossier Header */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECE9E2] bg-[#FAF9F6] px-6 py-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="font-editorial text-2xl font-normal text-[#161614]">
                          {selectedChar.name}
                        </h2>
                        <span className="rounded-md border border-[#E5E2DA] bg-white px-2.5 py-0.5 text-xs font-medium text-[#5E5C55]">
                          {selectedChar.role}
                        </span>
                        <span className="flex items-center gap-1 rounded-md border border-[#E5E2DA] bg-white px-2.5 py-0.5 font-mono text-xs text-[#161614]">
                          <Mic className="h-3 w-3 text-[#C84B31]" />
                          {selectedChar.voiceProfile.voiceId}
                        </span>
                      </div>

                      {/* Clickable Appears-in-Parts links */}
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="font-mono uppercase text-[#8A877E]">
                          Appears in:
                        </span>
                        {getCharacterParts(selectedChar, bundle).map((ep) => (
                          <button
                            key={ep.id}
                            onClick={() => onJumpToEpisode?.(ep.id)}
                            className="rounded border border-[#E5E2DA] bg-white px-2 py-0.5 font-medium text-[#161614] transition hover:border-[#C84B31] hover:text-[#C84B31]"
                            title={`Jump to ${ep.title}`}
                          >
                            Part {ep.episodeNumber}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setEditMode((v) => !v)}
                        className={`flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                          editMode
                            ? "border-[#161614] bg-[#161614] text-white"
                            : "border-[#E5E2DA] bg-white text-[#161614] hover:border-[#161614]"
                        }`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        {editMode ? "Done Editing" : "Edit Profile"}
                      </button>
                      <button
                        onClick={() =>
                          onPatchEntity("character", {
                            ...selectedChar,
                            locked: !selectedChar.locked,
                          })
                        }
                        className={`flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold ${
                          selectedChar.locked
                            ? "bg-emerald-600 text-white hover:bg-emerald-700"
                            : "border border-[#E5E2DA] bg-white text-[#161614] hover:border-[#161614]"
                        }`}
                      >
                        {selectedChar.locked ? (
                          <Lock className="h-3.5 w-3.5" />
                        ) : (
                          <Unlock className="h-3.5 w-3.5" />
                        )}
                        {selectedChar.locked ? "Approved & Locked" : "Approve & Lock"}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-6 p-6">
                    {/* Hero Image Preview + 6-Angle Filmstrip */}
                    <div className="space-y-3">
                      <div className="relative aspect-[21/9] w-full overflow-hidden rounded-lg border border-[#E5E2DA] bg-[#0B0B0C]">
                        {busy === "regenerate_character_sheet" ? (
                          <div className="flex h-full flex-col items-center justify-center gap-2 bg-[#161614] text-white">
                            <Loader2 className="h-6 w-6 animate-spin text-[#C84B31]" />
                            <div className="font-mono text-xs font-semibold">
                              GENERATING {ANGLES.find((a) => a.key === activeAngle)?.label.toUpperCase()}...
                            </div>
                            <div className="h-1.5 w-48 overflow-hidden rounded-full bg-white/15">
                              <div className="h-full w-2/3 animate-pulse rounded-full bg-[#C84B31]" />
                            </div>
                          </div>
                        ) : selectedChar.referenceImages[activeAngle] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={mediaUrl(selectedChar.referenceImages[activeAngle])}
                            alt={`${selectedChar.name} ${activeAngle}`}
                            className="h-full w-full cursor-zoom-in object-contain"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-xs text-neutral-400">
                            No image generated for this angle yet
                          </div>
                        )}
                        <div className="absolute bottom-3 left-3 rounded bg-black/75 px-2.5 py-1 font-mono text-[11px] text-white">
                          {ANGLES.find((a) => a.key === activeAngle)?.label}
                        </div>
                        <button
                          onClick={() =>
                            onRunPipeline("regenerate_character_sheet", {
                              characterId: selectedChar.id,
                              angle: activeAngle,
                            })
                          }
                          disabled={Boolean(busy)}
                          className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-md bg-white/95 px-3 py-1.5 text-[11px] font-semibold text-[#161614] shadow hover:bg-white disabled:opacity-50"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Regenerate Angle
                        </button>
                      </div>

                      {/* 6-Angle Filmstrip */}
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                        {ANGLES.map((a) => {
                          const imgRel = selectedChar.referenceImages[a.key];
                          const isCurrent = activeAngle === a.key;
                          return (
                            <button
                              key={a.key}
                              onClick={() => setActiveAngle(a.key)}
                              className={`overflow-hidden rounded-md border text-left transition ${
                                isCurrent
                                  ? "border-[#C84B31] ring-2 ring-[#C84B31]/25"
                                  : "border-[#E5E2DA] opacity-80 hover:opacity-100"
                              }`}
                            >
                              <div className="relative aspect-video bg-[#161614]">
                                {isCurrent && busy === "regenerate_character_sheet" ? (
                                  <div className="flex h-full flex-col items-center justify-center gap-1 bg-[#221A18]">
                                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#C84B31]" />
                                    <span className="font-mono text-[8px] font-semibold text-white">
                                      RENDERING
                                    </span>
                                  </div>
                                ) : imgRel ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={mediaUrl(imgRel)}
                                    alt={a.label}
                                    className="h-full w-full object-cover"
                                  />
                                ) : null}
                              </div>
                              <div className="truncate bg-[#FAF9F6] px-2 py-1 text-center text-[10px] font-medium text-[#161614]">
                                {a.short}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Readable Editorial Profile OR Edit Mode */}
                    {!editMode ? (
                      <div className="space-y-4">
                        <div className="rounded-lg border border-[#ECE9E2] bg-[#FAF9F6] p-4">
                          <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#5E5C55]">
                            <BookOpen className="h-3.5 w-3.5 text-[#C84B31]" />
                            From the Book — Character Description
                          </div>
                          <p className="text-sm leading-relaxed text-[#2C2B28]">
                            {selectedChar.bio || "No book description added yet."}
                          </p>
                        </div>

                        <div className="grid gap-4 md:grid-cols-3">
                          <div className="rounded-lg border border-[#ECE9E2] bg-white p-4">
                            <div className="mb-1 flex items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8A877E]">
                                How They Look (Visual DNA)
                              </span>
                              <div className="flex items-center gap-1">
                                {selectedChar.referenceImages?.[activeAngle] && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setMediaPreview({
                                        src: mediaUrl(selectedChar.referenceImages[activeAngle]!) || "",
                                        title: `${selectedChar.name} · ${activeAngle}`,
                                      })
                                    }
                                    aria-label={`Expand ${selectedChar.name} image`}
                                    className="rounded border border-[#E5E2DA] p-1 text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
                                  >
                                    <Maximize2 className="h-3 w-3" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(selectedChar.promptDna);
                                    setCopiedPromptId(selectedChar.id);
                                    setTimeout(() => setCopiedPromptId(null), 1500);
                                  }}
                                  aria-label={`Copy Visual DNA for ${selectedChar.name}`}
                                  className="inline-flex items-center gap-1 rounded border border-[#E5E2DA] px-1.5 py-0.5 text-[10px] font-medium text-[#5E5C55] hover:border-[#161614] hover:text-[#161614]"
                                >
                                  {copiedPromptId === selectedChar.id ? (
                                    <Check className="h-2.5 w-2.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="h-2.5 w-2.5" />
                                  )}
                                  {copiedPromptId === selectedChar.id ? "Copied" : "Copy"}
                                </button>
                              </div>
                            </div>
                            <p className="text-xs leading-relaxed text-[#161614]">
                              {selectedChar.promptDna}
                            </p>
                          </div>
                          <div className="rounded-lg border border-[#ECE9E2] bg-white p-4">
                            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[#8A877E]">
                              Signature Wardrobe
                            </div>
                            <p className="text-xs leading-relaxed text-[#161614]">
                              {selectedChar.wardrobe}
                            </p>
                          </div>
                          <div className="rounded-lg border border-[#ECE9E2] bg-white p-4">
                            <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8A877E]">
                              <Mic className="h-3 w-3 text-[#C84B31]" />
                              Voice &amp; Speech ({selectedChar.voiceProfile.voiceId})
                            </div>
                            <p className="text-xs leading-relaxed text-[#161614]">
                              {selectedChar.voiceProfile.tone}
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-4 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-4">
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-[#5E5C55]">
                            Book Description
                          </label>
                          <textarea
                            rows={3}
                            value={selectedChar.bio}
                            onChange={(e) =>
                              patchLocalChar(selectedChar, { bio: e.target.value })
                            }
                            className="w-full rounded border border-[#E5E2DA] bg-white p-2.5 text-xs text-[#161614]"
                          />
                        </div>
                        <div className="grid gap-3 md:grid-cols-3">
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                              Visual Prompt DNA
                            </label>
                            <textarea
                              rows={3}
                              value={selectedChar.promptDna}
                              onChange={(e) =>
                                patchLocalChar(selectedChar, {
                                  promptDna: e.target.value,
                                })
                              }
                              className="w-full rounded border border-[#E5E2DA] bg-white p-2.5 text-xs text-[#161614]"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-[11px] font-medium text-[#5E5C55]">
                              Wardrobe
                            </label>
                            <textarea
                              rows={3}
                              value={selectedChar.wardrobe}
                              onChange={(e) =>
                                patchLocalChar(selectedChar, {
                                  wardrobe: e.target.value,
                                })
                              }
                              className="w-full rounded border border-[#E5E2DA] bg-white p-2.5 text-xs text-[#161614]"
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="block text-[11px] font-medium text-[#5E5C55]">
                              Voice Profile
                            </label>
                            <select
                              value={selectedChar.voiceProfile.voiceId}
                              onChange={(e) =>
                                patchLocalChar(selectedChar, {
                                  voiceProfile: {
                                    ...selectedChar.voiceProfile,
                                    voiceId: e.target.value,
                                  },
                                })
                              }
                              className="w-full rounded border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#161614]"
                            >
                              {VOICES.map((v) => (
                                <option key={v} value={v}>
                                  Voice: {v}
                                </option>
                              ))}
                            </select>
                            <input
                              type="text"
                              value={selectedChar.voiceProfile.tone}
                              onChange={(e) =>
                                patchLocalChar(selectedChar, {
                                  voiceProfile: {
                                    ...selectedChar.voiceProfile,
                                    tone: e.target.value,
                                  },
                                })
                              }
                              className="w-full rounded border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#161614]"
                            />
                          </div>
                        </div>
                        <div className="flex justify-end">
                          <button
                            onClick={async () => {
                              await onPatchEntity(
                                "character",
                                selectedChar as unknown as Record<string, unknown>
                              );
                              setEditMode(false);
                            }}
                            className="flex items-center gap-1.5 rounded-md bg-[#161614] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2E2E2B]"
                          >
                            <Save className="h-3.5 w-3.5" />
                            Save Changes
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              )}
            </div>
          )}
        </>
      )}

      {/* Locations Tab */}
      {tab === "locations" && (
        <div className="grid gap-4 md:grid-cols-2">
          {bundle.locations.map((loc) => (
            <div
              key={loc.id}
              className="overflow-hidden rounded-xl border border-[#E5E2DA] bg-white"
            >
              {loc.referenceImage && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={mediaUrl(loc.referenceImage)}
                  alt={loc.name}
                  className="aspect-video w-full object-cover"
                />
              )}
              <div className="space-y-2 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-editorial text-lg font-normal text-[#161614]">
                    {loc.name}
                  </h3>
                  <span className="rounded bg-[#F0EEE8] px-2 py-0.5 text-[11px] text-[#5E5C55]">
                    Locked
                  </span>
                </div>
                <p className="text-xs text-[#5E5C55]">{loc.description}</p>
                <div className="rounded border border-[#ECE9E2] bg-[#FAF9F6] p-2.5 text-[11px] text-[#2C2B28]">
                  <strong>Visual DNA:</strong> {loc.promptDna}
                </div>
                <div className="flex items-center justify-between pt-1">
                  <div className="text-[11px] text-[#8A877E]">
                    Lighting: {loc.lightingMood}
                  </div>
                  <button
                    onClick={() => setGenieLocation(loc)}
                    className="flex items-center gap-1.5 rounded-md bg-[#161614] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#2E2E2B]"
                  >
                    <Compass className="h-3.5 w-3.5 text-[#E8846B]" />
                    Launch Genie 4 World
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Props Tab */}
      {tab === "props" && (
        <div className="grid gap-4 md:grid-cols-3">
          {bundle.props.map((pr) => (
            <div
              key={pr.id}
              className="overflow-hidden rounded-xl border border-[#E5E2DA] bg-white"
            >
              {pr.referenceImage && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={mediaUrl(pr.referenceImage)}
                  alt={pr.name}
                  className="aspect-video w-full object-cover"
                />
              )}
              <div className="space-y-2 p-4">
                <h3 className="font-editorial text-lg font-normal text-[#161614]">
                  {pr.name}
                </h3>
                <p className="text-xs text-[#5E5C55]">{pr.description}</p>
                <div className="rounded border border-[#ECE9E2] bg-[#FAF9F6] p-2.5 text-[11px] text-[#2C2B28]">
                  {pr.promptDna}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <GenieWorldModal
        open={Boolean(genieLocation)}
        onClose={() => setGenieLocation(null)}
        projectId={bundle.project.id}
        location={genieLocation}
        shots={bundle.shots}
        onTakeSaved={onBundleUpdate}
      />
      <MediaPreviewModal
        open={Boolean(mediaPreview)}
        src={mediaPreview?.src}
        title={mediaPreview?.title}
        kind="image"
        onClose={() => setMediaPreview(null)}
      />
    </div>
  );
}
