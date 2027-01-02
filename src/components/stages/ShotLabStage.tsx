"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Clapperboard, Loader2, Play, Plus, Trash2, Upload, X } from "lucide-react";
import { MediaPreviewModal } from "@/components/ui/MediaPreviewModal";
import { mediaUrl } from "@/lib/media-url";
import { SHAPES, type Opening, type Shape } from "@/lib/trend-ad-formats";
import { CompareFrames, LAYOUT_CHECKS, LayoutOverlay, ReferenceMaker, StillStrip } from "./ShotLabPanels";
import type { FilmSummary, LabFilmView, LabLine, LabShotView, LabTake, SpeakerId } from "@/lib/shot-lab";
import type { LabEngines, LabJob, LabJobRequest } from "@/lib/shot-lab-runner";
import type { ProjectBundle } from "@/lib/types";

interface Props {
  bundle: ProjectBundle;
  selectedEpisodeId: string;
}

interface FilmState {
  film: LabFilmView;
  jobs: LabJob[];
  jobsAhead: number;
  speakers: Array<{ id: SpeakerId; label: string }>;
}

type Preview = { src: string; title: string };
type Send = (body: Record<string, unknown>) => Promise<boolean>;
type UploadFile = (slot: string, file: File, shot?: number) => Promise<void>;

const FIELD =
  "w-full rounded-md border border-[#E5E2DA] bg-white px-2 py-1.5 text-xs text-[#161614] focus:border-[#161614] focus:outline-none";
const BUTTON =
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#161614] hover:border-[#161614] disabled:opacity-40 disabled:hover:border-[#E5E2DA]";
const PRIMARY =
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-[#C84B31] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#AE3D26] disabled:opacity-40";

const isActive = (job: LabJob) => ["queued", "waiting", "running"].includes(job.status);
const srcOf = (path: string, stamp = 0) => `${mediaUrl(path)}?v=${Math.round(stamp)}`;

/** A text box that saves when you leave it, and doesn't lose your typing when the page refreshes itself. */
function SavedText({
  label,
  value,
  onSave,
  rows = 3,
  placeholder,
}: {
  label: string;
  value: string;
  onSave: (value: string) => void;
  rows?: number;
  placeholder?: string;
}) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(value);
  }, [value]);
  return (
    <label className="block text-[11px] font-semibold text-[#5E5C55]">
      {label}
      <textarea
        value={draft}
        rows={rows}
        placeholder={placeholder}
        onFocus={() => (focused.current = true)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          focused.current = false;
          if (draft !== value) onSave(draft);
        }}
        className={`${FIELD} mt-1 font-normal leading-relaxed`}
      />
    </label>
  );
}

function FileButton({
  label,
  accept,
  onFile,
}: {
  label: string;
  accept: string;
  onFile: (file: File) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <label className={`${BUTTON} cursor-pointer focus-within:border-[#161614]`}>
      {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />} {label}
      <input
        type="file"
        accept={accept}
        className="sr-only"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setBusy(true);
          await onFile(file);
          setBusy(false);
        }}
      />
    </label>
  );
}

const KIND_LABEL = { paint: "painted", sheet: "matched to a sheet", retouch: "touched up", photo: "photo pass", clip: "clip" } as const;

function takeCaption(take: LabTake, sheets: LabFilmView["sheets"]): string {
  const r = take.record;
  if (!r) return take.kind === "clip" ? "clip" : "frame";
  if (r.kind === "sheet") return `matched to ${sheets.find((s) => s.file === r.sheet)?.name ?? "a sheet"}`;
  if (r.kind === "clip") return r.depth ? "clip, follows layout" : "clip";
  return KIND_LABEL[r.kind];
}

function TakeTile({
  take,
  aspect,
  caption,
  selected,
  picked,
  onSelect,
  onOpen,
}: {
  take: LabTake;
  aspect: string;
  caption: string;
  selected: boolean;
  picked: boolean;
  onSelect: () => void;
  onOpen: (p: Preview) => void;
}) {
  const src = srcOf(take.path, take.updatedAt);
  const chosen = selected || picked;
  const how = take.record ? `${take.record.prompt}\n\nSeed ${take.record.seed}, ${take.record.renderSec}s to make` : take.file;
  return (
    <li className="w-32 shrink-0">
      <div
        className={`relative overflow-hidden rounded-md border-2 bg-[#0B0C0E] ${
          picked ? "border-emerald-600" : selected ? "border-[#C84B31]" : "border-transparent"
        }`}
        style={{ aspectRatio: aspect }}
      >
        {take.kind === "clip" ? (
          <video src={src} muted loop playsInline preload="metadata" className="h-full w-full object-cover" data-lab-clip />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
        )}
        <button
          type="button"
          onClick={() => onOpen({ src, title: `${take.version}, ${caption}` })}
          aria-label={`Open ${take.version}, ${caption}`}
          className="absolute inset-0"
        />
      </div>
      <div className="mt-1 truncate text-[11px] font-semibold text-[#161614]" title={how}>
        {take.version}
      </div>
      <div className="truncate text-[11px] text-[#5E5C55]" title={how}>
        {caption}
      </div>
      {take.record?.warning && (
        <div className="text-[11px] font-medium text-[#C84B31]" title="Try again with &quot;The scene stays evenly lit from beginning to end&quot; in the movement text.">
          {take.record.warning}
        </div>
      )}
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={chosen}
        className={`mt-1 inline-flex w-full items-center justify-center gap-1 rounded border px-1.5 py-1 text-[11px] font-medium ${
          picked
            ? "border-emerald-600 bg-emerald-600 text-white"
            : selected
              ? "border-[#C84B31] bg-[#C84B31] text-white"
              : "border-[#E5E2DA] bg-white text-[#161614] hover:border-[#161614]"
        }`}
      >
        {chosen && <Check className="h-3 w-3" />}
        {take.kind === "clip" ? (picked ? "In the film" : "Use in film") : selected ? "Working frame" : "Work on this"}
      </button>
    </li>
  );
}

function ShotRow({
  api,
  film,
  shot,
  jobs,
  engines,
  send,
  render,
  upload,
  onOpen,
}: {
  api: string;
  film: LabFilmView;
  shot: LabShotView;
  jobs: LabJob[];
  engines: LabEngines | null;
  send: Send;
  render: (request: LabJobRequest, tries?: number) => Promise<boolean>;
  upload: UploadFile;
  onOpen: (p: Preview) => void;
}) {
  const strip = useRef<HTMLUListElement>(null);
  const [frame, setFrame] = useState<string | null>(null);
  const [sheet, setSheet] = useState("");
  const [instruction, setInstruction] = useState("");
  const [tries, setTries] = useState(3);
  const [panel, setPanel] = useState<"compare" | "overlay" | "reference" | null>(null);
  const [stillsOf, setStillsOf] = useState<string | null>(null);
  const frames = shot.takes.filter((t) => t.kind === "frame");
  const newest = [...frames].sort((a, b) => b.updatedAt - a.updatedAt)[0]?.file ?? null;
  const working = frames.some((t) => t.file === frame) ? frame : newest;
  const clips = shot.takes.filter((t) => t.kind === "clip");
  const workingTake = frames.find((t) => t.file === working);
  const checked =
    clips.find((t) => t.file === stillsOf) ?? clips.find((t) => t.file === shot.pick) ?? [...clips].sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const layoutWaits = Boolean(shot.layout && !shot.layoutOk);
  const stills = (query: string, stamp: number) =>
    `${api}/stills?film=${encodeURIComponent(film.slug)}&shot=${shot.n}${query}&v=${Math.round(stamp)}`;
  const save = (patch: Partial<LabShotView>) => void send({ action: "shot", shot: shot.n, patch });
  const aspect = `${film.width} / ${film.height}`;
  const canPaint = Boolean(engines?.painter.ready);
  const canAnimate = Boolean(engines?.animator.ready);
  const follows = Boolean(shot.depth && engines?.guide.ready);
  const usableSheets = film.sheets.filter((s) => s.apply.trim());
  const running = jobs.filter((j) => isActive(j) && j.request.kind !== "finish" && j.request.shot === shot.n);

  const playTogether = () => {
    const videos = strip.current?.querySelectorAll<HTMLVideoElement>("video[data-lab-clip]") ?? [];
    const pausing = [...videos].some((v) => !v.paused);
    videos.forEach((v) => {
      v.currentTime = 0;
      if (pausing) v.pause();
      else void v.play().catch(() => {});
    });
  };

  return (
    <section className="border-t border-[#E5E2DA] pt-5" aria-label={`Shot ${shot.n}`}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold text-[#161614]">Shot {shot.n}</h3>
        <input
          key={`${shot.n}-${shot.title}`}
          defaultValue={shot.title}
          aria-label={`Title of shot ${shot.n}`}
          placeholder="Title"
          onBlur={(e) => e.target.value !== shot.title && save({ title: e.target.value })}
          className="min-w-0 flex-1 border-b border-transparent bg-transparent py-0.5 text-sm text-[#161614] hover:border-[#CBC7BC] focus:border-[#161614] focus:outline-none sm:max-w-sm"
        />
        <label className="flex items-center gap-1 text-xs text-[#5E5C55]">
          <input
            key={`${shot.n}-${shot.seconds}`}
            type="number"
            min={0.25}
            max={8}
            step="any"
            defaultValue={shot.seconds}
            aria-label={`Length of shot ${shot.n} in seconds`}
            onBlur={(e) => Number(e.target.value) !== shot.seconds && save({ seconds: Number(e.target.value) })}
            className="w-14 rounded border border-[#E5E2DA] bg-white px-1.5 py-1 text-xs text-[#161614]"
          />
          seconds
        </label>
        {clips.length > 1 && (
          <button type="button" onClick={playTogether} className={`${BUTTON} ml-auto`}>
            <Play className="h-3 w-3" /> Play clips together
          </button>
        )}
      </div>

      <div className="mt-3 grid gap-5 xl:grid-cols-[320px_minmax(0,1fr)]">
        <div className="space-y-2.5">
          <SavedText
            label="What the picture shows"
            value={shot.scene}
            onSave={(scene) => save({ scene })}
            placeholder="A dark-haired warrior in black armour, seen from behind, on a wet stone bridge."
          />
          <SavedText
            label="What moves (people first, then the camera)"
            value={shot.action}
            onSave={(action) => save({ action })}
            placeholder="The warrior strides forward and draws his sword. The camera follows low behind him."
          />
          <SavedText
            label="What still looks fake"
            value={shot.note}
            rows={2}
            onSave={(note) => save({ note })}
            placeholder="Notes for the next round"
          />
        </div>

        <div className="min-w-0 space-y-3">
          <ul ref={strip} className="flex gap-3 overflow-x-auto pb-2">
            <li className="w-32 shrink-0">
              <div className="overflow-hidden rounded-md border-2 border-transparent bg-[#EFEDE6]" style={{ aspectRatio: aspect }}>
                {shot.layout ? (
                  <button
                    type="button"
                    aria-label="Open the 3D layout"
                    onClick={() => onOpen({ src: mediaUrl(shot.layout!)!, title: `Shot ${shot.n}, 3D layout` })}
                    className="block h-full w-full"
                  >
                    {/\.mp4$/i.test(shot.layout) ? (
                      <video src={mediaUrl(shot.layout)} muted loop playsInline preload="metadata" className="h-full w-full object-cover" data-lab-clip />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={mediaUrl(shot.layout)} alt="" className="h-full w-full object-cover" />
                    )}
                  </button>
                ) : (
                  <div className="flex h-full items-center justify-center px-2 text-center text-[11px] text-[#5E5C55]">
                    No 3D layout yet
                  </div>
                )}
              </div>
              <div className="mt-1 text-[11px] font-semibold text-[#161614]">3D layout</div>
              <div className="text-[11px] text-[#5E5C55]">{shot.depth ? "with depth guide" : "no depth guide"}</div>
              <div className="mt-1 grid gap-1">
                <FileButton label="Layout" accept=".mp4,.png,.jpg,.jpeg,.webp" onFile={(f) => upload("layout", f, shot.n)} />
                <FileButton label="Depth" accept=".mp4" onFile={(f) => upload("depth", f, shot.n)} />
              </div>
            </li>
            {shot.takes.map((take) => (
              <TakeTile
                key={take.file}
                take={take}
                aspect={aspect}
                caption={takeCaption(take, film.sheets)}
                selected={take.kind === "frame" && take.file === working}
                picked={take.file === shot.pick}
                onSelect={() =>
                  take.kind === "clip" ? save({ pick: take.file === shot.pick ? null : take.file }) : setFrame(take.file)
                }
                onOpen={onOpen}
              />
            ))}
          </ul>

          {layoutWaits && (
            <div className="space-y-2 rounded-lg border border-[#E5E2DA] bg-white p-3">
              <p className="text-xs text-[#5E5C55]">
                <span className="font-semibold text-[#161614]">Check the 3D layout before painting.</span> Its mistakes end up in the painted frame and
                the clip.
              </p>
              <ul className="list-disc space-y-0.5 pl-4 text-xs text-[#5E5C55]">
                {LAYOUT_CHECKS.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              {/\.mp4$/i.test(shot.layout!) && (
                <StillStrip
                  key={shot.layoutStamp}
                  src={stills("", shot.layoutStamp)}
                  alt={`First, middle and last picture of the 3D layout of shot ${shot.n}`}
                  onOpen={() => onOpen({ src: stills("", shot.layoutStamp), title: `Shot ${shot.n}, 3D layout: first, middle, last` })}
                />
              )}
              <button type="button" onClick={() => save({ layoutOk: true })} className={BUTTON}>
                <Check className="h-3 w-3" /> The layout is right
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 rounded-lg bg-[#FAF9F5] p-2.5">
            <label className="flex items-center gap-1 text-[11px] text-[#5E5C55]" title="How many versions to make when you paint or match a sheet">
              Tries
              <select value={tries} onChange={(e) => setTries(Number(e.target.value))} className="rounded-md border border-[#E5E2DA] bg-white px-1 py-1.5 text-xs text-[#161614]">
                {[1, 2, 3, 4].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={!canPaint || layoutWaits}
              title={layoutWaits ? "Check the 3D layout first" : undefined}
              onClick={async () => {
                if (await render({ kind: "paint", shot: shot.n }, tries)) setPanel("compare");
              }}
              className={BUTTON}
            >
              {shot.layout ? "Paint from layout" : "Paint from words"}
            </button>
            <span className="flex items-center gap-1">
              <select aria-label="Reference sheet" value={sheet} onChange={(e) => setSheet(e.target.value)} className={`${FIELD} w-32`}>
                <option value="">{usableSheets.length > 0 ? "Pick a sheet" : "No sheets ready"}</option>
                {usableSheets.map((s) => (
                  <option key={s.file} value={s.file}>
                    {s.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!canPaint || !working || !sheet}
                onClick={async () => {
                  if (await render({ kind: "sheet", shot: shot.n, source: working!, sheet }, tries)) setPanel("compare");
                }}
                className={BUTTON}
              >
                Match sheet
              </button>
            </span>
            <span className="flex min-w-[220px] flex-1 items-center gap-1">
              <input
                aria-label="Change to make to the working frame"
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder="Change one thing in the frame"
                className={FIELD}
              />
              <button
                type="button"
                disabled={!canPaint || !working || !instruction.trim()}
                onClick={async () => {
                  if (await render({ kind: "retouch", shot: shot.n, source: working!, instruction })) setInstruction("");
                }}
                className={BUTTON}
              >
                Touch up
              </button>
            </span>
            <button
              type="button"
              disabled={!engines?.photo.ready || !working}
              title="Makes surfaces look filmed. Do this last, before the clip."
              onClick={() => render({ kind: "photo", shot: shot.n, source: working! })}
              className={BUTTON}
            >
              Light photo pass
            </button>
            <button
              type="button"
              disabled={!engines?.photo.ready || !working}
              title="Changes more. Best for close-ups: in wide shots it can add things, so check the result."
              onClick={() => render({ kind: "photo", shot: shot.n, source: working!, strong: true })}
              className={BUTTON}
            >
              Strong
            </button>
            <button
              type="button"
              disabled={!canAnimate || !working}
              onClick={() => render({ kind: "clip", shot: shot.n, source: working! })}
              className={PRIMARY}
            >
              Make a clip
            </button>
            <FileButton
              label="Add a take"
              accept=".mp4,.png,.jpg,.jpeg,.webp"
              onFile={(f) => upload(/\.mp4$/i.test(f.name) ? "clip" : "frame", f, shot.n)}
            />
            {follows && (
              <label className="flex w-full items-center gap-2 text-[11px] text-[#5E5C55]">
                Follow the layout
                <input
                  key={`${shot.n}-${shot.control}`}
                  type="range"
                  min={0.3}
                  max={1}
                  step={0.05}
                  defaultValue={shot.control}
                  onPointerUp={(e) => save({ control: Number(e.currentTarget.value) })}
                  onKeyUp={(e) => save({ control: Number(e.currentTarget.value) })}
                  className="w-40 accent-[#C84B31]"
                />
                <span className="font-mono">{shot.control.toFixed(2)}</span>
                Try 0.75 or 0.80 for thin props, big limbs and fast moves.
              </label>
            )}
          </div>
          {frames.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-expanded={panel === "compare"} onClick={() => setPanel(panel === "compare" ? null : "compare")} className={BUTTON}>
                Compare frames
              </button>
              {shot.layout && (
                <button type="button" aria-expanded={panel === "overlay"} onClick={() => setPanel(panel === "overlay" ? null : "overlay")} className={BUTTON}>
                  Compare with the layout
                </button>
              )}
              <button type="button" aria-expanded={panel === "reference"} onClick={() => setPanel(panel === "reference" ? null : "reference")} className={BUTTON}>
                Make a reference from the working frame
              </button>
            </div>
          )}
          {panel === "compare" && frames.length > 0 && <CompareFrames film={film} shot={shot} working={working} onChoose={setFrame} />}
          {panel === "overlay" && workingTake && shot.layout && (
            <LayoutOverlay
              film={film}
              shot={shot}
              take={workingTake}
              layout={/\.mp4$/i.test(shot.layout) ? stills("&first", shot.layoutStamp) : `${mediaUrl(shot.layout)}?v=${Math.round(shot.layoutStamp)}`}
            />
          )}
          {panel === "reference" && workingTake && (
            <ReferenceMaker
              key={workingTake.file}
              film={film}
              take={workingTake}
              onSave={async (reference) => {
                const ok = await send({ action: "reference", file: workingTake.file, ...reference });
                if (ok) setPanel(null);
                return ok;
              }}
            />
          )}
          {checked && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#5E5C55]">
                Ten stills, start to end. Look for people who vanish, extra limbs and lost props.
                {clips.length > 1 && (
                  <select aria-label="Clip to check" value={checked.file} onChange={(e) => setStillsOf(e.target.value)} className="rounded-md border border-[#E5E2DA] bg-white px-2 py-1.5 text-xs text-[#161614]">
                    {clips.map((t) => (
                      <option key={t.file} value={t.file}>
                        {t.file}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <StillStrip
                key={`${checked.file}-${checked.updatedAt}`}
                src={stills(`&file=${encodeURIComponent(checked.file)}`, checked.updatedAt)}
                alt={`Ten stills from ${checked.file}`}
                onOpen={() => onOpen({ src: stills(`&file=${encodeURIComponent(checked.file)}`, checked.updatedAt), title: `${checked.file}, ten stills` })}
              />
            </div>
          )}
          {shot.pick && film.mustHave.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`Checklist for shot ${shot.n}`}>
              <span className="text-[11px] text-[#5E5C55]">Is it right in the chosen clip?</span>
              {film.mustHave.map((m) => {
                const mark = shot.checks?.[m];
                const next = mark === undefined ? "ok" : mark === "ok" ? "wrong" : undefined;
                return (
                  <button
                    key={m}
                    type="button"
                    aria-label={`${m}: ${mark === "ok" ? "right" : mark === "wrong" ? "wrong" : "not checked"}`}
                    onClick={() => {
                      const { [m]: _old, ...rest } = shot.checks ?? {};
                      save({ checks: next ? { ...rest, [m]: next } : rest });
                    }}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                      mark === "ok"
                        ? "border-emerald-600 text-emerald-700"
                        : mark === "wrong"
                          ? "border-[#C84B31] text-[#C84B31]"
                          : "border-[#CBC7BC] text-[#5E5C55]"
                    }`}
                  >
                    {mark === "ok" ? <Check className="h-3 w-3" /> : mark === "wrong" ? <X className="h-3 w-3" /> : null}
                    {m}
                  </button>
                );
              })}
            </div>
          )}
          {running.map((j) => (
            <p key={j.id} className="flex items-center gap-1.5 text-xs text-[#5E5C55]">
              <Loader2 className="h-3 w-3 animate-spin text-[#C84B31]" /> {j.label}: {jobText(j)}
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}

function jobText(j: LabJob): string {
  if (j.status === "queued") return "in the queue";
  if (j.status === "waiting") return j.detail;
  if (j.status === "running") return [j.progress > 0 ? `${j.detail}, ${j.progress}%.` : j.detail && `${j.detail}.`, j.note].filter(Boolean).join(" ");
  if (j.status === "done") return "done";
  if (j.status === "cancelled") return "cancelled";
  return j.detail;
}

function LinesEditor({ state, send }: { state: FilmState; send: Send }) {
  const { film, speakers } = state;
  const [lines, setLines] = useState<LabLine[]>(film.lines);
  const saved = JSON.stringify(film.lines);
  useEffect(() => setLines(JSON.parse(saved) as LabLine[]), [saved]);
  const commit = (next: LabLine[]) => {
    setLines(next);
    if (JSON.stringify(next) !== saved) void send({ action: "lines", lines: next });
  };
  const change = (id: string, patch: Partial<LabLine>) => lines.map((l) => (l.id === id ? { ...l, ...patch } : l));

  return (
    <div>
      <h4 className="text-xs font-semibold text-[#161614]">Spoken lines and captions</h4>
      <ul className="mt-2 space-y-2">
        {lines.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Shot"
              value={l.shot}
              onChange={(e) => commit(change(l.id, { shot: Number(e.target.value) }))}
              className="rounded-md border border-[#E5E2DA] bg-white px-1.5 py-1.5 text-xs"
            >
              {film.shots.map((s) => (
                <option key={s.n} value={s.n}>
                  Shot {s.n}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={0}
              max={8}
              step={0.1}
              aria-label="Seconds into the shot"
              title="Seconds into the shot"
              value={l.at}
              onChange={(e) => setLines(change(l.id, { at: Number(e.target.value) }))}
              onBlur={() => commit(lines)}
              className="w-16 rounded-md border border-[#E5E2DA] bg-white px-1.5 py-1.5 text-xs"
            />
            <select
              aria-label="Voice"
              value={l.speaker}
              onChange={(e) => commit(change(l.id, { speaker: e.target.value as SpeakerId }))}
              className="rounded-md border border-[#E5E2DA] bg-white px-1.5 py-1.5 text-xs"
            >
              {speakers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
            <input
              aria-label="Words"
              value={l.text}
              placeholder="Words to say"
              onChange={(e) => setLines(change(l.id, { text: e.target.value }))}
              onBlur={() => commit(lines)}
              className={`${FIELD} min-w-[180px] flex-1`}
            />
            <button type="button" aria-label="Remove line" onClick={() => commit(lines.filter((x) => x.id !== l.id))} className="p-1 text-[#5E5C55] hover:text-[#C84B31]">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() =>
          commit([...lines, { id: `l${Date.now().toString(36)}`, shot: film.shots[0].n, at: 0.3, speaker: "narrator", text: "" }])
        }
        className={`${BUTTON} mt-2`}
      >
        <Plus className="h-3 w-3" /> Add a line
      </button>
    </div>
  );
}

function NewFilm({ bundle, episodeId, send }: { bundle: ProjectBundle; episodeId: string; send: (body: Record<string, unknown>) => Promise<void> }) {
  const [title, setTitle] = useState("");
  const [sceneId, setSceneId] = useState("");
  const [shots, setShots] = useState(6);
  const [vertical, setVertical] = useState(bundle.project.aspectRatio === "9:16");
  const [busy, setBusy] = useState(false);
  const scenes = bundle.scenes.filter((s) => s.episodeId === episodeId);
  return (
    <form
      className="grid gap-3 rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] p-4 sm:grid-cols-2 lg:grid-cols-[1.4fr_1.4fr_auto_auto_auto] lg:items-end"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await send({ action: "create", title, sceneId: sceneId || undefined, shots, vertical });
        setBusy(false);
      }}
    >
      <label className="text-[11px] font-semibold text-[#5E5C55]">
        Name
        <input required value={title} onChange={(e) => setTitle(e.target.value)} className={`${FIELD} mt-1 font-normal`} />
      </label>
      <label className="text-[11px] font-semibold text-[#5E5C55]">
        Start from
        <select
          value={sceneId}
          onChange={(e) => {
            setSceneId(e.target.value);
            const scene = scenes.find((s) => s.id === e.target.value);
            if (scene && !title.trim()) setTitle(scene.heading);
          }}
          className={`${FIELD} mt-1 font-normal`}
        >
          <option value="">Empty shots</option>
          {scenes.map((s) => (
            <option key={s.id} value={s.id}>
              Scene {s.sceneNumber}: {s.heading}
            </option>
          ))}
        </select>
      </label>
      <label className="text-[11px] font-semibold text-[#5E5C55]">
        Shots
        <input
          type="number"
          min={1}
          max={40}
          disabled={Boolean(sceneId)}
          value={shots}
          onChange={(e) => setShots(Number(e.target.value))}
          className={`${FIELD} mt-1 font-normal disabled:opacity-50 lg:w-16`}
        />
      </label>
      <label className="text-[11px] font-semibold text-[#5E5C55]">
        Shape
        <select value={vertical ? "9:16" : "16:9"} onChange={(e) => setVertical(e.target.value === "9:16")} className={`${FIELD} mt-1 font-normal`}>
          <option value="9:16">Vertical 9:16</option>
          <option value="16:9">Wide 16:9</option>
        </select>
      </label>
      <button type="submit" disabled={busy} className={PRIMARY}>
        {busy && <Loader2 className="h-3 w-3 animate-spin" />} Create
      </button>
    </form>
  );
}

/** What an ad shows on top of the picture. */
function AdFinish({ ad, onSave }: { ad: { label: string; endText: string }; onSave: (ad: { label?: string; endText?: string }) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <SavedText label="Label in the corner, all the way through" value={ad.label} rows={2} placeholder="Made with AI" onSave={(label) => onSave({ label })} />
      <SavedText label="Text over the last shot" value={ad.endText} rows={2} onSave={(endText) => onSave({ endText })} />
    </div>
  );
}

export function ShotLabStage({ bundle, selectedEpisodeId }: Props) {
  const projectId = bundle.project.id;
  const api = `/api/projects/${projectId}/shot-lab`;
  const memory = `movietime_shot_lab_${projectId}`;
  const [films, setFilms] = useState<FilmSummary[] | null>(null);
  const [engines, setEngines] = useState<LabEngines | null>(null);
  const [slug, setSlug] = useState<string | null>(null);
  const [state, setState] = useState<FilmState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [opening, setOpening] = useState<Opening | null>(null);
  const [shape, setShape] = useState<Shape | null>(null);

  const loadFilms = useCallback(
    async (open?: string) => {
      const res = await fetch(api, { cache: "no-store" }).catch(() => null);
      if (!res?.ok) return setError("The Shot Lab could not be loaded.");
      const data = (await res.json()) as { films: FilmSummary[]; engines: LabEngines };
      setFilms(data.films);
      setEngines(data.engines);
      const last = open ?? localStorage.getItem(memory);
      setSlug(data.films.find((f) => f.slug === last)?.slug ?? data.films[0]?.slug ?? null);
      setCreating(data.films.length === 0);
    },
    [api, memory]
  );

  const loadFilm = useCallback(
    async (signal?: AbortSignal) => {
      if (!slug) return;
      try {
        const res = await fetch(`${api}?film=${encodeURIComponent(slug)}`, { cache: "no-store", signal });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setState(data as FilmState);
      } catch (err) {
        if (!signal?.aborted) setError((err instanceof Error && err.message) || "The film could not be loaded.");
      }
    },
    [api, slug]
  );

  useEffect(() => {
    void loadFilms();
  }, [loadFilms]);

  useEffect(() => {
    if (slug) localStorage.setItem(memory, slug);
    const ctrl = new AbortController();
    void loadFilm(ctrl.signal);
    return () => ctrl.abort();
  }, [slug, memory, loadFilm]);

  const working = Boolean(state?.jobs.some(isActive));
  useEffect(() => {
    // Files made by a script appear too, so keep looking even when nothing is queued here.
    const timer = setInterval(() => document.visibilityState === "visible" && void loadFilm(), working ? 3000 : 30_000);
    return () => clearInterval(timer);
  }, [working, loadFilm]);

  const post = async (url: string, init: RequestInit) => {
    setError(null);
    const res = await fetch(url, { method: "POST", ...init }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { error?: string; slug?: string } | null;
    if (!res?.ok) setError(data?.error || "That could not be saved. Try again.");
    return res?.ok ? data : null;
  };
  const send: Send = async (body) => {
    const ok = await post(api, {
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ film: slug, ...body }),
    });
    await loadFilm();
    return Boolean(ok);
  };
  const render = (request: LabJobRequest, tries = 1) => send({ action: "render", request, tries });
  const upload: UploadFile = async (slot, file, shot) => {
    const form = new FormData();
    form.set("film", slug!);
    form.set("slot", slot);
    if (shot) form.set("shot", String(shot));
    form.set("file", file);
    await post(`${api}/upload`, { body: form });
    await loadFilm();
  };

  const film = state && state.film.slug === slug ? state.film : null;
  const missing = engines ? [engines.painter, engines.animator].filter((e) => !e.ready) : [];
  const openings = film?.shots.flatMap((s) => s.opening ?? []) ?? [];
  const chosen = openings.find((o) => o === opening) ?? openings[0] ?? null;
  const used = film?.shots.filter((s) => !s.opening || s.opening === chosen) ?? [];
  const open = used.filter((s) => !s.pick).map((s) => s.n);
  const [outW, outH] = SHAPES[shape ?? (film && film.height > film.width ? "vertical" : "wide")];
  const finishing = state?.jobs.find((j) => j.request.kind === "finish" && isActive(j));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-editorial text-2xl text-[#161614]">Shot Lab</h2>
          <p className="mt-1 max-w-2xl text-sm text-[#5E5C55]">
            Take each shot from 3D layout to painted frame to moving clip, compare the versions side by side, and finish the film with voices, captions and sound.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {films && films.length > 0 && (
            <select
              aria-label="Film"
              value={slug ?? ""}
              onChange={(e) => setSlug(e.target.value)}
              className="max-w-[260px] truncate rounded-md border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#161614]"
            >
              {films.map((f) => (
                <option key={f.slug} value={f.slug}>
                  {f.title} ({f.shots} shots)
                </option>
              ))}
            </select>
          )}
          <button type="button" onClick={() => setCreating((v) => !v)} className={BUTTON}>
            {creating ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />} {creating ? "Close" : "New film"}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-[#E7B7AE] bg-[#FDF2F0] px-4 py-3 text-xs text-[#9E2A1C]">
          {error}
        </div>
      )}
      {missing.length > 0 && (
        <div className="rounded-lg border border-[#E5E2DA] bg-[#FAF9F5] px-4 py-3 text-xs text-[#5E5C55]">
          Some renders are off on this computer. {missing.map((m) => `${m.detail}.`).join(" ")} You can still add frames and clips made elsewhere.
        </div>
      )}
      {creating && (
        <NewFilm
          bundle={bundle}
          episodeId={selectedEpisodeId}
          send={async (body) => {
            const made = await post(api, { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
            if (made?.slug) await loadFilms(made.slug);
          }}
        />
      )}

      {!films || (slug && !film) ? (
        !error && (
          <div className="flex items-center gap-2 py-12 text-xs text-[#5E5C55]">
            <Loader2 className="h-4 w-4 animate-spin text-[#C84B31]" /> Opening the lab
          </div>
        )
      ) : !film || !state ? null : (
        <>
          {state.jobs.length > 0 && (
            <div className="rounded-lg border border-[#E5E2DA] bg-white p-3" aria-live="polite">
              <h3 className="text-xs font-semibold text-[#161614]">Renders</h3>
              <ul className="mt-1.5 space-y-1">
                {state.jobs.slice(0, 12).map((j) => (
                  <li key={j.id} className="flex items-center gap-2 text-xs">
                    {isActive(j) && <Loader2 className={`h-3 w-3 text-[#C84B31] ${j.status === "running" ? "animate-spin" : "opacity-40"}`} />}
                    <span className="shrink-0 font-medium text-[#161614]">{j.label}</span>
                    <span
                      className={`min-w-0 ${j.waitsForMemory || (j.note && isActive(j)) ? "" : "truncate"} ${j.status === "failed" ? "text-[#9E2A1C]" : "text-[#5E5C55]"}`}
                      title={jobText(j)}
                    >
                      {jobText(j)}
                    </span>
                    {j.waitsForMemory && (
                      <button
                        type="button"
                        onClick={() => send({ action: "start", jobId: j.id })}
                        className="ml-auto shrink-0 text-[11px] font-semibold text-[#161614] hover:underline"
                      >
                        Start anyway
                      </button>
                    )}
                    {isActive(j) && (
                      <button
                        type="button"
                        onClick={() => send({ action: "cancel", jobId: j.id })}
                        className={`${j.waitsForMemory ? "" : "ml-auto"} shrink-0 text-[11px] font-semibold text-[#C84B31] hover:underline`}
                      >
                        Cancel
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {state.jobsAhead > 0 && (
                <p className="mt-1.5 text-[11px] text-[#5E5C55]">Renders for other films share this queue: {state.jobsAhead}.</p>
              )}
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="space-y-2.5">
              <SavedText
                label="Look, added to every shot"
                value={film.look}
                onSave={(look) => send({ action: "film", patch: { look } })}
              />
              <SavedText
                label="Checklist for every shot, one per line"
                value={film.mustHave.join("\n")}
                placeholder={"The dragon has no wings\nHorns match the sheet\nWinged helm and black armour"}
                onSave={(list) => send({ action: "film", patch: { mustHave: list.split("\n") } })}
              />
            </div>
            <div>
              <h3 className="text-[11px] font-semibold text-[#5E5C55]">Reference sheets</h3>
              <ul className="mt-1 space-y-2">
                {film.sheets.map((s) => (
                  <li key={s.file} className="flex items-start gap-2">
                    <button type="button" aria-label={`Open the ${s.name} sheet`} onClick={() => setPreview({ src: mediaUrl(s.path)!, title: s.name })}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={mediaUrl(s.path)} alt="" className="h-14 w-14 rounded border border-[#E5E2DA] object-cover object-top" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <SavedText
                        label={`${s.name}: what to match`}
                        value={s.apply}
                        rows={1}
                        placeholder="the man's helm, black armour and cloak"
                        onSave={(apply) => send({ action: "sheet", file: s.file, patch: { apply } })}
                      />
                    </div>
                  </li>
                ))}
              </ul>
              <div className="mt-2">
                <FileButton label="Add a sheet" accept=".png,.jpg,.jpeg,.webp" onFile={(f) => upload("sheet", f)} />
              </div>
            </div>
          </div>

          {film.shots.map((shot) => (
            <ShotRow
              key={`${film.slug}-${shot.n}`}
              api={api}
              film={film}
              shot={shot}
              jobs={state.jobs}
              engines={engines}
              send={send}
              render={render}
              upload={upload}
              onOpen={setPreview}
            />
          ))}
          <div className="flex gap-2">
            <button type="button" disabled={film.shots.length >= 40} onClick={() => send({ action: "shots", shots: film.shots.length + 1 })} className={BUTTON}>
              <Plus className="h-3 w-3" /> Add a shot
            </button>
            {film.shots.length > 1 && (
              <button type="button" onClick={() => send({ action: "shots", shots: film.shots.length - 1 })} className={BUTTON}>
                Remove the last shot
              </button>
            )}
          </div>

          <section className="border-t border-[#E5E2DA] pt-5" aria-label="Finish the film">
            <h3 className="font-editorial text-xl text-[#161614]">Finish the film</h3>
            <div className="mt-3 grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
              <div className="space-y-4">
                <LinesEditor state={state} send={send} />
                {engines && <p className="text-[11px] text-[#5E5C55]">{engines.voices.detail}</p>}
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#161614]">
                  <label className="flex items-center gap-1.5">
                    Music
                    <select
                      value={film.music ?? ""}
                      onChange={(e) => send({ action: "film", patch: { music: e.target.value || null } })}
                      className="max-w-[180px] rounded-md border border-[#E5E2DA] bg-white px-1.5 py-1.5 text-xs"
                    >
                      <option value="">None</option>
                      {film.musicFiles.map((m) => (
                        <option key={m} value={m}>
                          {m.replace(/^music_/i, "").replace(/\.\w+$/, "")}
                        </option>
                      ))}
                    </select>
                  </label>
                  <FileButton label="Add music" accept=".mp3,.wav,.m4a,.aac,.flac" onFile={(f) => upload("music", f)} />
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={film.clipSound}
                      onChange={(e) => send({ action: "film", patch: { clipSound: e.target.checked } })}
                      className="accent-[#C84B31]"
                    />
                    Keep the clips&apos; own sound
                  </label>
                </div>
                {film.ad && <AdFinish key={film.slug} ad={film.ad} onSave={(ad) => send({ action: "film", patch: { ad } })} />}
                <div className="flex flex-wrap items-center gap-3">
                  {openings.length > 0 && (
                    <label className="flex items-center gap-1.5 text-xs text-[#161614]">
                      Opening
                      <select value={chosen ?? ""} onChange={(e) => setOpening(e.target.value as Opening)} className="rounded-md border border-[#E5E2DA] bg-white px-1.5 py-1.5 text-xs">
                        {openings.map((o) => (
                          <option key={o}>{o}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label className="flex items-center gap-1.5 text-xs text-[#161614]">
                    Shape
                    <select value={shape ?? ""} onChange={(e) => setShape((e.target.value || null) as Shape | null)} className="rounded-md border border-[#E5E2DA] bg-white px-1.5 py-1.5 text-xs">
                      <option value="">As filmed</option>
                      <option value="vertical">Vertical</option>
                      <option value="square">Square</option>
                      <option value="wide">Wide</option>
                    </select>
                  </label>
                  <button type="button" disabled={open.length > 0 || Boolean(finishing)} onClick={() => render({ kind: "finish", opening: chosen, shape })} className={PRIMARY}>
                    <Clapperboard className="h-3.5 w-3.5" /> Finish the film
                  </button>
                  <span className="text-xs text-[#5E5C55]">
                    {finishing
                      ? jobText(finishing)
                      : open.length > 0
                        ? `Choose a clip for shot ${open.join(", ")} first.`
                        : `${Number(used.reduce((n, s) => n + s.seconds, 0).toFixed(1))} seconds, ${outW} x ${outH}`}
                  </span>
                </div>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-[#161614]">Finished versions</h4>
                {film.finished.length === 0 ? (
                  <p className="mt-2 text-xs text-[#5E5C55]">Nothing finished yet.</p>
                ) : (
                  <ul className="mt-2 flex gap-3 overflow-x-auto pb-2">
                    {film.finished.map((f) => (
                      <li key={f.file} className={film.height > film.width ? "w-40 shrink-0" : "w-64 shrink-0"}>
                        <video controls preload="metadata" src={srcOf(f.path, f.updatedAt)} className="w-full rounded-md bg-[#0B0C0E]" style={{ aspectRatio: f.shape ? SHAPES[f.shape].join(" / ") : `${film.width} / ${film.height}` }} />
                        <div className="mt-1 text-[11px] text-[#5E5C55]">
                          {f.file.replace(/^Film_v(\d+).*$/i, "Version $1")}
                          {f.opening && `, opening ${f.opening}`}
                          {f.shape && `, ${f.shape}`},{" "}
                          {new Date(f.updatedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        </>
      )}
      <MediaPreviewModal open={Boolean(preview)} src={preview?.src} title={preview?.title} onClose={() => setPreview(null)} />
    </div>
  );
}
