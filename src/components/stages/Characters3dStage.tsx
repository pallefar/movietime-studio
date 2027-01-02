"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { Download, Loader2, Trash2 } from "lucide-react";
import { MOVE_PRICE, QUALITY, RIG_PRICE, dollars, moveName, movesFor, type Character3d, type Quality } from "@/lib/characters-3d-options";
import { mediaUrl } from "@/lib/media-url";
import { BUTTON, CARD, FIELD, LABEL, PRIMARY } from "./TrendLabParts";

const ModelStage = dynamic(() => import("./ModelStage").then((m) => m.ModelStage), { ssr: false });

interface Person {
  id: string;
  name: string;
  picture: string | null;
}
interface State {
  characters: Character3d[];
  cast: Person[];
  key: boolean;
}
type Send = (fields: Record<string, string | Blob | Blob[]>) => Promise<Record<string, string> | null>;

function NewCharacter({ cast, ready, send, onMade }: { cast: Person[]; ready: boolean; send: Send; onMade: (id: string) => void }) {
  const [from, setFrom] = useState<"picture" | "text" | "cast">("picture");
  const [name, setName] = useState("");
  const [prompt, setPrompt] = useState("");
  const [picture, setPicture] = useState<File | null>(null);
  const [castId, setCastId] = useState("");
  const [quality, setQuality] = useState<Quality>("standard");
  const [busy, setBusy] = useState(false);
  const withPicture = cast.filter((c) => c.picture);
  const person = withPicture.find((c) => c.id === castId);
  const price = QUALITY[quality][from === "text" ? "text" : "picture"];
  const complete = from === "picture" ? picture : from === "text" ? prompt.trim() : person;
  return (
    <form
      className={`${CARD} space-y-3`}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const done = await send({
          action: "add",
          name: name.trim() || person?.name || "",
          quality,
          ...(from === "picture" && picture ? { picture } : from === "text" ? { prompt } : { cast: castId }),
        });
        setBusy(false);
        if (done) {
          setName("");
          setPrompt("");
          onMade(done.character);
        }
      }}
    >
      <h2 className="font-editorial text-lg text-[#161614]">New character</h2>
      <label className={LABEL}>
        Made from
        <select value={from} onChange={(e) => setFrom(e.target.value as typeof from)} className={`${FIELD} mt-1 font-normal`}>
          <option value="picture">A picture</option>
          <option value="cast" disabled={withPicture.length === 0}>
            Someone in the cast{withPicture.length === 0 ? " (no pictures yet)" : ""}
          </option>
          <option value="text">A description</option>
        </select>
      </label>
      {from === "picture" && (
        <label className={LABEL}>
          Picture
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setPicture(e.target.files?.[0] ?? null)} className={`${FIELD} mt-1 font-normal`} />
          <span className="mt-1 block font-normal">One figure, whole body, arms away from the sides, plain background.</span>
        </label>
      )}
      {from === "cast" && (
        <label className={LABEL}>
          Cast member
          <select value={castId} onChange={(e) => setCastId(e.target.value)} className={`${FIELD} mt-1 font-normal`}>
            <option value="">Choose</option>
            {withPicture.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {person && <img src={mediaUrl(person.picture!)} alt={person.name} className="mt-2 max-h-40 rounded-md" />}
        </label>
      )}
      {from === "text" && (
        <label className={LABEL}>
          Description
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={4} maxLength={1024} className={`${FIELD} mt-1 font-normal`} />
        </label>
      )}
      <label className={LABEL}>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder={person?.name} className={`${FIELD} mt-1 font-normal`} />
      </label>
      <label className={LABEL}>
        Quality
        <select value={quality} onChange={(e) => setQuality(e.target.value as Quality)} className={`${FIELD} mt-1 font-normal`}>
          {Object.entries(QUALITY).map(([id, q]) => (
            <option key={id} value={id}>
              {q.label}, about {dollars(from === "text" ? q.text : q.picture)}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" disabled={!ready || busy || !complete || !(name.trim() || person)} className={`${PRIMARY} w-full`}>
        Make the model, about {dollars(price)}
      </button>
      <p className="text-[11px] leading-relaxed text-[#5E5C55]">
        {from === "text" ? "The description" : "The picture"} is sent to Tripo3D, and the price comes off the credit in your Tripo account. Use only people and characters you have the rights to.
      </p>
    </form>
  );
}

function CharacterCard({ c, vertical, cast, send, ready, onCastChanged }: { c: Character3d; vertical: boolean; cast: Person[]; send: Send; ready: boolean; onCastChanged: () => void }) {
  const [shown, setShown] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const act = async (fields: Record<string, string | Blob | Blob[]>) => {
    setBusy(true);
    const done = await send({ ...fields, character: c.id });
    setBusy(false);
    return Boolean(done);
  };
  const working = c.status === "working";
  const files = [
    ...(c.model ? [{ label: "Model", file: c.model }] : []),
    ...(c.rigged ? [{ label: "With skeleton", file: c.rigged }] : []),
    ...c.moves.map((m) => ({ label: moveName(m.id), file: m.file })),
  ];
  const current = files.find((f) => f.file === shown) ?? files.at(-1);
  const left = c.check ? movesFor(c.check.type).filter((id) => !c.moves.some((m) => m.id === id)) : [];
  return (
    <section className={`${CARD} space-y-4`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-editorial text-lg text-[#161614]">{c.name}</h2>
          <p className="text-xs text-[#5E5C55]">
            {QUALITY[c.quality].label} quality. Tripo has charged {dollars(c.spent)} for this character.
          </p>
        </div>
        <button
          type="button"
          disabled={busy || working}
          onBlur={() => setSure(false)}
          onClick={() => (sure ? void act({ action: "delete" }) : setSure(true))}
          className={BUTTON}
        >
          <Trash2 className="h-3 w-3" /> {sure ? "Delete for good?" : "Delete"}
        </button>
      </div>
      {working && (
        <p role="status" className="flex items-center gap-2 text-xs text-[#161614]">
          <Loader2 className="h-3 w-3 animate-spin text-[#C84B31]" /> {c.step}
        </p>
      )}
      {c.status === "failed" && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 break-words text-xs text-[#9E2A1C]">{c.error}</p>
          <button type="button" disabled={busy || !ready} onClick={() => void act({ action: "retry" })} className={BUTTON}>
            {c.job ? "Look again, free" : c.model ? "Go on" : `Try again, about ${dollars(QUALITY[c.quality][c.from])}`}
          </button>
        </div>
      )}
      {!current && c.picture && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mediaUrl(c.picture)} alt={`Picture ${c.name} is made from`} className="max-h-64 rounded-md" />
      )}
      {!current && !c.picture && <p className="text-xs text-[#161614]">{c.prompt}</p>}
      {current && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {files.map((f) => (
              <button
                key={f.file}
                type="button"
                aria-pressed={f === current}
                onClick={() => setShown(f.file)}
                className={`rounded-md border px-2.5 py-1 text-xs ${f === current ? "border-[#C84B31] text-[#C84B31]" : "border-[#E5E2DA] text-[#161614]"}`}
              >
                {f.label}
              </button>
            ))}
            <a href={mediaUrl(current.file)} download={`${c.name} ${current.label}.glb`} className={`${BUTTON} ml-auto`}>
              <Download className="h-3 w-3" /> GLB file
            </a>
          </div>
          <ModelStage
            key={current.file}
            src={current.file}
            name={c.name}
            vertical={vertical}
            castNames={cast}
            onReference={async (castId, pictures) => {
              const ok = await act({ action: "reference", cast: castId, ...pictures });
              if (ok) onCastChanged();
              return ok;
            }}
            onClip={(label, frames) => act({ action: "clip", name: `${current.label}, ${label.toLowerCase()}`, frame: frames })}
          />
        </>
      )}
      {c.model && c.check && !c.rigged && (
        <div className="flex flex-wrap items-center gap-3 border-t border-[#E5E2DA] pt-3">
          {c.check.ok ? (
            <>
              <button type="button" disabled={busy || working || !ready} onClick={() => void act({ action: "rig" })} className={PRIMARY}>
                Add a skeleton, about {dollars(RIG_PRICE)}
              </button>
              <span className="text-[11px] text-[#5E5C55]">{movesFor(c.check.type).length > 0 ? "It can then walk and do other movements." : "Tripo has no ready-made movements for this kind of body."}</span>
            </>
          ) : (
            <p className="text-xs text-[#5E5C55]">Tripo can&apos;t give this model a skeleton. A picture with the arms and legs clearly apart works better.</p>
          )}
        </div>
      )}
      {c.rigged && left.length > 0 && (
        <div className="space-y-2 border-t border-[#E5E2DA] pt-3">
          <h3 className="text-xs font-semibold text-[#161614]">Add a movement, about {dollars(MOVE_PRICE)} each</h3>
          <div className="flex flex-wrap gap-2">
            {left.map((id) => (
              <button key={id} type="button" disabled={busy || working || !ready} onClick={() => void act({ action: "move", move: id })} className={BUTTON}>
                {moveName(id)}
              </button>
            ))}
          </div>
        </div>
      )}
      {c.model && (left.length > 0 || !c.rigged) && <p className="text-[11px] text-[#5E5C55]">Tripo deletes its copy after 7 days, so add the skeleton and movements before then. The files here stay.</p>}
      {c.clips.length > 0 && (
        <div className="space-y-2 border-t border-[#E5E2DA] pt-3">
          <h3 className="text-xs font-semibold text-[#161614]">Clips</h3>
          <div className="flex flex-wrap gap-3">
            {c.clips.map((clip) => (
              <figure key={clip.file} className="w-56 space-y-1">
                <video src={mediaUrl(clip.file)} controls loop muted playsInline preload="metadata" className="w-full rounded-md" />
                <figcaption className="flex justify-between text-[11px] text-[#5E5C55]">
                  {clip.name}
                  <a href={mediaUrl(clip.file)} download={`${c.name} ${clip.name}.mp4`} className="text-[#C84B31] underline">
                    Save
                  </a>
                </figcaption>
              </figure>
            ))}
          </div>
          <p className="text-[11px] text-[#5E5C55]">A clip can be added to a shot in the Shot Lab as its layout.</p>
        </div>
      )}
    </section>
  );
}

export function Characters3dStage({ projectId, vertical, onCastChanged, settingsOpen, onOpenSettings }: { projectId: string; vertical: boolean; onCastChanged: () => void; settingsOpen: boolean; onOpenSettings: () => void }) {
  const api = `/api/projects/${projectId}/characters-3d`;
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(api, { cache: "no-store" }).catch(() => null);
    if (res?.ok) setState((await res.json()) as State);
    else setError("The 3D characters could not be loaded.");
  }, [api]);
  useEffect(() => {
    // Once more when the settings close, because the key may have been added there.
    if (!settingsOpen) void load();
  }, [load, settingsOpen]);
  const busy = Boolean(state?.characters.some((c) => c.status === "working"));
  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => document.visibilityState === "visible" && void load(), 2500);
    return () => clearInterval(timer);
  }, [busy, load]);

  const send: Send = async (fields) => {
    setError(null);
    const form = new FormData();
    for (const [key, value] of Object.entries(fields)) for (const v of Array.isArray(value) ? value : [value]) form.append(key, v);
    const res = await fetch(api, { method: "POST", body: form }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as Record<string, string> | null;
    if (!res?.ok) setError(data?.error || "That did not work. Try again.");
    await load();
    return res?.ok ? (data ?? {}) : null;
  };

  if (!state) return <p className="p-6 text-sm text-[#5E5C55]">{error ?? "Opening the 3D characters"}</p>;
  const current = state.characters.find((c) => c.id === picked) ?? state.characters[0];
  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-editorial text-2xl text-[#161614]">3D Characters</h1>
        <p className="mt-1 max-w-2xl text-sm text-[#5E5C55]">Turn a picture or a description into a 3D character, make it move, and take pictures and clips of it from any side.</p>
      </header>
      {!state.key && (
        <p role="alert" className="rounded-md border border-[#C84B31] px-3 py-2 text-xs text-[#9E2A1C]">
          This needs a Tripo API key with prepaid credit. Make one at{" "}
          <a href="https://developers.tripo3d.ai/en/keys" target="_blank" rel="noreferrer" className="underline">
            developers.tripo3d.ai
          </a>{" "}
          and{" "}
          <button type="button" onClick={onOpenSettings} className="font-semibold underline">
            add it here
          </button>
          .
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-md border border-[#C84B31] px-3 py-2 text-xs text-[#9E2A1C]">
          {error}
        </p>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <div className="space-y-4">
          <NewCharacter cast={state.cast} ready={state.key} send={send} onMade={setPicked} />
          {state.characters.length > 1 && (
            <nav aria-label="Your characters" className={`${CARD} space-y-1 p-2`}>
              {state.characters.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-current={c === current}
                  onClick={() => setPicked(c.id)}
                  className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs text-[#161614] ${c === current ? "bg-[#EFECE6] font-semibold" : "hover:bg-[#FAF9F6]"}`}
                >
                  {c.name}
                  {c.status === "working" && <Loader2 className="h-3 w-3 animate-spin text-[#C84B31]" />}
                </button>
              ))}
            </nav>
          )}
        </div>
        {current && <CharacterCard key={current.id} c={current} vertical={vertical} cast={state.cast} send={send} ready={state.key} onCastChanged={onCastChanged} />}
      </div>
    </div>
  );
}
