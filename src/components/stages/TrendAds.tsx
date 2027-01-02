"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Loader2, Trash2, Upload } from "lucide-react";
import { AD_FORMATS, AI_LABEL } from "@/lib/trend-ad-formats";
import type { AdView } from "@/lib/trend-ads";
import type { Recipe } from "@/lib/trend-lab";
import type { ReaderEngine } from "@/lib/trend-lab-reader";
import { BUTTON, CARD, EngineSelect, FIELD, LABEL, PRIMARY, firstReady } from "./TrendLabParts";

interface Props {
  projectId: string;
  readers: ReaderEngine[];
  recipes: Recipe[];
  templates: Recipe[];
  onOpenFilm: (film: string) => void;
  onOpenRecipe: (recipe: string) => void;
}

const formatOf = (id: string) => AD_FORMATS.find((f) => f.id === id);

function Brief({ api, readers, recipes, templates, onMade }: { api: string; readers: ReaderEngine[]; recipes: Recipe[]; templates: Recipe[]; onMade: () => void }) {
  const [engine, setEngine] = useState(firstReady(readers));
  const [format, setFormat] = useState(AD_FORMATS[0].id);
  const [photos, setPhotos] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const studied = recipes.filter((r) => r.status === "ready" && r.shots.length > 1);
  const field = (name: string, label: string, max: number, hint?: string, required = false) => (
    <label className={LABEL}>
      {label}
      <input name={name} maxLength={max} required={required} placeholder={hint} className={`${FIELD} mt-1 font-normal`} />
    </label>
  );
  return (
    <form
      className={`${CARD} space-y-3`}
      onSubmit={async (e) => {
        e.preventDefault();
        const target = e.currentTarget;
        const form = new FormData(target);
        form.set("engine", engine);
        form.set("format", format);
        form.set("label", form.get("label") ? "yes" : "no");
        form.delete("photo");
        for (const p of photos) form.append("photo", p);
        setBusy(true);
        setError(null);
        const res = await fetch(api, { method: "POST", body: form }).catch(() => null);
        const data = (await res?.json().catch(() => null)) as { error?: string } | null;
        setBusy(false);
        if (!res?.ok) return setError(data?.error || "The ad could not be made. Try again.");
        target.reset();
        setPhotos([]);
        onMade();
      }}
    >
      <h2 className="text-sm font-semibold text-[#161614]">New ad</h2>
      {field("title", "Name", 120, undefined, true)}
      <label className={LABEL}>
        What is the product?
        <textarea name="product" required rows={2} maxLength={600} placeholder="A hand-printed wool blanket with a mountain map" className={`${FIELD} mt-1 font-normal leading-relaxed`} />
      </label>
      <label className={LABEL}>
        Product photos, up to 3
        <span className={`${BUTTON} mt-1 w-full cursor-pointer focus-within:border-[#161614]`}>
          <Upload className="h-3 w-3 shrink-0" /> <span className="truncate">{photos.length > 0 ? photos.map((p) => p.name).join(", ") : "Choose photos"}</span>
          <input type="file" name="photo" multiple accept="image/png,image/jpeg,image/webp" onChange={(e) => setPhotos([...(e.target.files ?? [])].slice(0, 3))} className="sr-only" />
        </span>
      </label>
      {field("audience", "Who is it for?", 300, "People who camp in winter")}
      {field("claim", "One true claim", 300, "Woven from Polish wool", true)}
      <p className="text-[11px] leading-relaxed text-[#5E5C55]">Only say what you can prove. The writer is told to add no other facts, reviews or customers.</p>
      {field("offer", "Offer, shown at the end", 80, "Free shipping this week")}
      {field("link", "Link, shown at the end", 80, "yourshop.com")}
      <label className={LABEL}>
        Format
        <select value={format} onChange={(e) => setFormat(e.target.value)} className={`${FIELD} mt-1 font-normal`}>
          {AD_FORMATS.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </label>
      <p className="text-[11px] leading-relaxed text-[#5E5C55]">{formatOf(format)?.route}</p>
      <label className={LABEL}>
        Rhythm
        <select name="recipe" className={`${FIELD} mt-1 font-normal`}>
          <option value="">The format&apos;s own</option>
          {studied.map((r) => (
            <option key={r.id} value={r.id}>
              From: {r.title}
            </option>
          ))}
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              Template: {t.title}
            </option>
          ))}
        </select>
      </label>
      <label className={LABEL}>
        Filmed as
        <select name="shape" className={`${FIELD} mt-1 font-normal`}>
          <option value="vertical">Vertical</option>
          <option value="wide">Wide</option>
        </select>
      </label>
      <label className={LABEL}>
        Who writes the shots
        <EngineSelect readers={readers} value={engine} onChange={setEngine} none="Nobody, only lay out the shots" />
      </label>
      <label className="flex items-start gap-2 text-xs text-[#161614]">
        <input type="checkbox" name="label" defaultChecked className="mt-0.5 accent-[#C84B31]" />
        <span>Show “{AI_LABEL}” in the video. EU rules can require a label on realistic AI ads.</span>
      </label>
      {error && <p className="text-xs text-[#9E2A1C]">{error}</p>}
      <button type="submit" disabled={busy} className={`${PRIMARY} w-full`}>
        {busy && <Loader2 className="h-3 w-3 animate-spin" />} Write the ad
      </button>
    </form>
  );
}

export function TrendAds({ projectId, readers, recipes, templates, onOpenFilm, onOpenRecipe }: Props) {
  const api = `/api/projects/${projectId}/trend-ads`;
  const [ads, setAds] = useState<AdView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sure, setSure] = useState<string | null>(null);
  const load = useCallback(async () => {
    const res = await fetch(api, { cache: "no-store" }).catch(() => null);
    if (res?.ok) setAds(((await res.json()) as { ads: AdView[] }).ads);
    else setError("The ads could not be loaded.");
  }, [api]);
  useEffect(() => {
    void load();
  }, [load]);
  const working = Boolean(ads?.some((a) => a.status === "working" || a.finished.some((f) => f.scoring)));
  useEffect(() => {
    if (!working) return;
    const timer = setInterval(() => document.visibilityState === "visible" && void load(), 2000);
    return () => clearInterval(timer);
  }, [working, load]);
  const send = async (body: Record<string, unknown>) => {
    setError(null);
    const res = await fetch(api, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { error?: string } | null;
    if (!res?.ok) setError(data?.error || "That did not work. Try again.");
    await load();
  };

  const card = (ad: AdView) => (
    <li key={ad.id} className={`${CARD} space-y-3`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-editorial text-lg text-[#161614]">{ad.title}</h3>
          <p className="text-xs text-[#5E5C55]">{[formatOf(ad.format)?.label, ad.rhythm && `rhythm from “${ad.rhythm}”`].filter(Boolean).join(", ")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={ad.status === "working"} onBlur={() => setSure(null)} onClick={() => (sure === ad.id ? void send({ action: "delete", ad: ad.id }) : setSure(ad.id))} className={BUTTON}>
            <Trash2 className="h-3 w-3" /> {sure === ad.id ? "Remove from this list?" : "Remove"}
          </button>
          {ad.film && (
            <button type="button" onClick={() => onOpenFilm(ad.film!)} className={PRIMARY}>
              Open in Shot Lab <ArrowRight className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>
      {ad.status === "working" && (
        <p className="flex items-center gap-2 text-xs text-[#161614]">
          <Loader2 className="h-3 w-3 animate-spin text-[#C84B31]" /> Writing three openings and the body
        </p>
      )}
      {ad.error && <p className="text-xs text-[#9E2A1C]">{ad.error}</p>}
      <p className="text-xs text-[#161614]">
        <span className="font-semibold">Claim:</span> {ad.brief.claim}
      </p>
      {ad.status === "ready" && !ad.written && <p className="text-xs text-[#5E5C55]">The shots are laid out but not written. Describe each one in the Shot Lab.</p>}
      {ad.status === "ready" && ad.finished.length === 0 && (
        <p className="text-xs leading-relaxed text-[#5E5C55]">Shots 1 to 3 are the three openings, and the other shots are shared. Make the clips, then finish the ad once per opening. The finished versions show up here to compare.</p>
      )}
      {ad.finished.length > 0 && (
        <ul className="divide-y divide-[#EFEDE6] border-t border-[#EFEDE6]">
          {ad.finished.map((f) => (
            <li key={f.file} className="flex flex-wrap items-center gap-3 py-2 text-xs text-[#161614]">
              <span className="min-w-0 flex-1">
                <span className="font-semibold">{f.opening ? `Opening ${f.opening}` : "Film"}</span>
                <span className="text-[#5E5C55]">
                  {f.shape && `, ${f.shape}`}, {f.file.replace(/^film_v(\d+).*$/i, "version $1")}
                </span>
              </span>
              {f.scoring ? (
                <Loader2 className="h-3 w-3 animate-spin text-[#C84B31]" />
              ) : f.recipe ? (
                <button type="button" onClick={() => onOpenRecipe(f.recipe!)} className={BUTTON}>
                  {f.total === null ? "No score, see why" : `Score ${f.total}, see why`}
                </button>
              ) : (
                <button type="button" onClick={() => void send({ action: "score", ad: ad.id, file: f.file })} className={BUTTON}>
                  Score it
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </li>
  );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <Brief key={firstReady(readers)} api={api} readers={readers} recipes={recipes} templates={templates} onMade={() => void load()} />
      <div className="min-w-0 space-y-4">
        {error && (
          <p role="alert" className="rounded-md border border-[#C84B31] px-3 py-2 text-xs text-[#9E2A1C]">
            {error}
          </p>
        )}
        {ads?.length === 0 ? (
          <div className={`${CARD} py-16 text-center`}>
            <p className="text-sm font-semibold text-[#161614]">No ads yet</p>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-[#5E5C55]">Fill in the brief. You get one ad with three openings, ready to film in the Shot Lab, so you can test which opening works.</p>
          </div>
        ) : (
          <ul className="space-y-4">{ads?.map(card)}</ul>
        )}
      </div>
    </div>
  );
}
