"use client";

import { useState } from "react";
import { ArrowRight, BookOpen, FileText, Search, Upload } from "lucide-react";
import type { ProjectBundle, StudioStage } from "@/lib/types";

interface Props {
  bundle: ProjectBundle;
  busy: string | null;
  onBundleUpdate: (b: ProjectBundle) => void;
  onRunPipeline: (action: "generate_bible") => Promise<void>;
  onNavigateStage?: (stage: StudioStage) => void;
}

export function BookIngestStage({
  bundle,
  busy,
  onBundleUpdate,
  onRunPipeline,
  onNavigateStage,
}: Props) {
  const [pastedText, setPastedText] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chapterQuery, setChapterQuery] = useState("");
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(
    bundle.chapters[0]?.id || null
  );

  const selectedChapter =
    bundle.chapters.find((c) => c.id === selectedChapterId) ||
    bundle.chapters[0] ||
    null;

  const handleFileUpload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`/api/projects/${bundle.project.id}/ingest`, {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      onBundleUpdate(data);
      setSelectedChapterId(data.chapters?.[0]?.id || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handlePasteIngest = async () => {
    if (!pastedText.trim()) return;
    setUploading(true);
    setError(null);
    try {
      const res = await fetch(`/api/projects/${bundle.project.id}/ingest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: pastedText }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ingest failed");
      onBundleUpdate(data);
      setPastedText("");
      setSelectedChapterId(data.chapters?.[0]?.id || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ingest failed");
    } finally {
      setUploading(false);
    }
  };

  const totalWords = bundle.chapters.reduce((sum, c) => sum + c.wordCount, 0);
  const estRuntimeMin = Math.round(totalWords / 142);
  const filteredChapters = chapterQuery.trim()
    ? bundle.chapters.filter((ch) =>
        `${ch.title} ${ch.summary} ch ${ch.chapterIndex}`
          .toLowerCase()
          .includes(chapterQuery.trim().toLowerCase())
      )
    : bundle.chapters;

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Upload / Paste */}
      <div className="space-y-5 lg:col-span-5">
        <div className="rounded-xl border border-[#E5E2DA] bg-white p-5">
          <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold text-[#161614]">
            <Upload className="h-4 w-4 text-[#C84B31]" />
            Replace or Import Manuscript
          </h2>
          <p className="mb-4 text-xs text-[#5E5C55]">
            EPUB, PDF, DOCX, TXT, and Markdown are parsed into chapters automatically.
          </p>

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[#D3CFC4] bg-[#FAF9F6] px-4 py-7 text-center transition hover:border-[#161614]">
            <BookOpen className="mb-2 h-6 w-6 text-[#5E5C55]" />
            <span className="text-xs font-medium text-[#161614]">
              {uploading ? "Parsing manuscript..." : "Choose book file"}
            </span>
            <span className="mt-1 text-[11px] text-[#8A877E]">
              EPUB, PDF, DOCX, TXT, MD
            </span>
            <input
              type="file"
              accept=".epub,.pdf,.docx,.txt,.md,.markdown"
              className="hidden"
              disabled={uploading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileUpload(file);
              }}
            />
          </label>

          {error && (
            <div className="mt-3 rounded-lg border border-[#E7B7AE] bg-[#FDF2F0] p-3 text-xs text-[#9E2A1C]">
              {error}
            </div>
          )}

          <div className="mt-5 space-y-2">
            <label className="text-xs font-medium text-[#5E5C55]">
              Or paste text directly
            </label>
            <textarea
              rows={5}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="# Chapter 1: Opening&#10;Paste manuscript chapters here..."
              className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] p-3 text-xs text-[#161614] placeholder:text-[#A39F95] focus:border-[#161614] focus:bg-white focus:outline-none"
            />
            <button
              onClick={handlePasteIngest}
              disabled={uploading || !pastedText.trim()}
              className="w-full rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-4 py-2 text-xs font-medium text-[#161614] hover:border-[#161614] disabled:opacity-40"
            >
              Parse Pasted Text
            </button>
          </div>
        </div>

        {/* Next Gate Action */}
        <div className="rounded-xl border border-[#E5E2DA] bg-white p-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5E5C55]">
              Next Stage
            </span>
            <span className="font-mono text-[11px] text-[#8A877E]">
              {bundle.chapters.length} ch · {totalWords.toLocaleString()}w · ~{estRuntimeMin}m unabridged
            </span>
          </div>
          <p className="mb-4 text-xs text-[#5E5C55]">
            Convert these chapters into a multi-episode Series Bible with editable screenplays.
          </p>
          <div className="space-y-2">
            <button
              onClick={() => onRunPipeline("generate_bible")}
              disabled={bundle.chapters.length === 0 || Boolean(busy)}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-[#161614] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#2E2E2B] disabled:opacity-40"
            >
              {busy === "generate_bible"
                ? "Drafting Series Bible..."
                : "Generate Series Bible & Scripts"}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            {onNavigateStage && bundle.episodes.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigateStage("bible")}
                className="flex w-full items-center justify-center gap-2 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] px-4 py-2 text-xs font-semibold text-[#161614] hover:border-[#161614]"
              >
                Open Series Bible ({bundle.episodes.length} Parts)
                <ArrowRight className="h-3.5 w-3.5 text-[#C84B31]" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Right: Extracted Chapters */}
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-5 lg:col-span-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[#161614]">
            <FileText className="h-4 w-4 text-[#5E5C55]" />
            Manuscript Chapters ({filteredChapters.length}/{bundle.chapters.length})
          </h2>
          {bundle.chapters.length > 0 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[#8A877E]" />
              <input
                type="search"
                aria-label="Search manuscript chapters"
                value={chapterQuery}
                onChange={(e) => setChapterQuery(e.target.value)}
                placeholder="Filter chapters..."
                className="w-44 rounded-md border border-[#E5E2DA] bg-[#FAF9F6] py-1 pl-7 pr-2.5 text-xs text-[#161614] placeholder:text-[#8A877E]"
              />
            </div>
          )}
        </div>

        {bundle.chapters.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#DAD6CC] p-12 text-center text-xs text-[#8A877E]">
            No chapters yet. Upload a book file or paste text on the left.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-12">
            <div className="max-h-[520px] space-y-1.5 overflow-y-auto pr-1 md:col-span-5">
              {filteredChapters.map((ch) => (
                <button
                  key={ch.id}
                  onClick={() => setSelectedChapterId(ch.id)}
                  className={`w-full rounded-lg border p-3 text-left transition ${
                    selectedChapter?.id === ch.id
                      ? "border-[#161614] bg-[#FAF9F6]"
                      : "border-[#ECE9E2] bg-white hover:border-[#CBC7BC]"
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[11px] text-[#8A877E]">
                    <span>CH {ch.chapterIndex}</span>
                    <span>{ch.wordCount.toLocaleString()}w</span>
                  </div>
                  <div className="mt-0.5 truncate text-xs font-medium text-[#161614]">
                    {ch.title}
                  </div>
                </button>
              ))}
            </div>

            {selectedChapter && (
              <div className="flex flex-col space-y-3 rounded-lg border border-[#ECE9E2] bg-[#FAF9F6] p-4 md:col-span-7">
                <div>
                  <h3 className="font-editorial text-lg font-normal text-[#161614]">
                    {selectedChapter.title}
                  </h3>
                  <p className="mt-1 text-xs text-[#5E5C55]">
                    {selectedChapter.summary}
                  </p>
                </div>
                {selectedChapter.keyEntities.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedChapter.keyEntities.map((ent) => (
                      <span
                        key={ent}
                        className="rounded border border-[#E5E2DA] bg-white px-2 py-0.5 text-[11px] text-[#161614]"
                      >
                        {ent}
                      </span>
                    ))}
                  </div>
                )}
                <div className="font-editorial max-h-[360px] flex-1 overflow-y-auto whitespace-pre-wrap rounded-md border border-[#E5E2DA] bg-white p-4 text-sm leading-relaxed text-[#2C2B28]">
                  {selectedChapter.content}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
