"use client";

import { useCallback, useEffect, useState } from "react";
import { ExternalLink, Loader2, RefreshCw, Trash2, Upload } from "lucide-react";
import { BREAKOUT, MIN_DAYS, type RatedVideo, type Trait } from "@/lib/channel-stats";
import type { ChannelView } from "@/lib/channel-study";
import type { ReaderEngine } from "@/lib/trend-lab-reader";
import { BUTTON, CARD, EngineSelect, FIELD, LABEL, PRIMARY, firstReady } from "./TrendLabParts";

type Channel = ChannelView & { compared: number; traits: Trait[] };
interface State {
  youtube: boolean;
  channels: Channel[];
  together: { compared: number; traits: Trait[] } | null;
}

const ALL = "together";
const whole = (n: number) => Math.round(n).toLocaleString("en");
const times = (n: number) => `${n.toFixed(1)}x`;

/** What is known beyond the studied channels. Each line says where it comes from. */
const KNOWN = [
  {
    text: "Among Shorts that already did well, those of 2 to 3 minutes became a big hit more often than those of 21 to 30 seconds (+59%). Under 20 seconds did worse. It compared 916,086 English Shorts from 2026, and leaves out videos that flopped.",
    source: "1of10",
    url: "https://1of10.com/research/youtube-shorts-length",
  },
  {
    text: "YouTube counts a view as soon as a Short starts to play, so views alone don't show that people stayed.",
    source: "YouTube Help",
    url: "https://support.google.com/youtube/answer/2991785?hl=en",
  },
  {
    text: "Instagram names watch time, likes and sends as its strongest signals. Sends matter slightly more for reaching people who don't follow you.",
    source: "Social Media Today",
    url: "https://www.socialmediatoday.com/news/instagram-shares-algorithm-2025/738034/",
  },
];

function TraitBars({ traits }: { traits: Trait[] }) {
  const top = Math.max(2, ...traits.map((t) => t.times));
  if (traits.length === 0) return <p className="text-xs text-[#5E5C55]">There are too few videos of each kind to compare.</p>;
  return (
    <div className="space-y-4">
      {(["Length", "Title", "Day"] as const).map((group) => {
        const mine = traits.filter((t) => t.group === group);
        return (
          mine.length > 0 && (
            <div key={group} className="space-y-1.5">
              <h4 className="text-xs font-semibold text-[#161614]">{group === "Day" ? "Day, by UTC time" : group}</h4>
              <ul className="space-y-1.5">
                {mine.map((t) => (
                  <li key={t.label} className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_3rem] items-center gap-3 text-xs">
                    <span className="text-[#161614]">
                      {t.label} <span className="text-[#5E5C55]">({t.count})</span>
                    </span>
                    <span className="relative h-2 rounded bg-[#EFECE6]">
                      <span className="block h-full rounded bg-[#C84B31]" style={{ width: `${(Math.min(t.times, top) / top) * 100}%` }} />
                      <span className="absolute -inset-y-1 w-px bg-current text-[#161614]" style={{ left: `${(1 / top) * 100}%` }} title="Usual" />
                    </span>
                    <span className="text-right font-semibold tabular-nums text-[#161614]">{times(t.times)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )
        );
      })}
      <p className="text-[11px] leading-relaxed text-[#5E5C55]">
        The line marks the channel&apos;s usual views. Each bar is the middle video of its kind, with the number of videos in brackets. This shows what goes together with views, not what causes them.
      </p>
    </div>
  );
}

function VideoRow({ v, canWatch, busy, onStudy }: { v: RatedVideo; canWatch: boolean; busy: boolean; onStudy: () => void }) {
  const youtube = v.url?.startsWith("https://www.youtube.com/");
  return (
    <li className="flex flex-wrap items-center gap-3 py-2 text-xs">
      <span className="w-12 shrink-0 font-semibold tabular-nums text-[#161614]">{times(v.times)}</span>
      <span className="min-w-[10rem] flex-1">
        <span className="block text-[#161614]">{v.title || "No title"}</span>
        <span className="text-[#5E5C55]">
          {[`${whole(v.views)} views`, v.seconds !== null && `${Math.round(v.seconds)} s`, v.published && new Date(v.published).toLocaleDateString("en", { dateStyle: "medium" })].filter(Boolean).join(", ")}
        </span>
      </span>
      {v.url && (
        <a href={v.url} target="_blank" rel="noreferrer" className={BUTTON}>
          <ExternalLink className="h-3 w-3" /> Watch
        </a>
      )}
      {youtube && (
        <button type="button" disabled={!canWatch || busy} title={canWatch ? undefined : "Needs a Gemini key"} onClick={onStudy} className={BUTTON}>
          Take it apart
        </button>
      )}
    </li>
  );
}

export function TrendChannels({ projectId, readers, onStudied }: { projectId: string; readers: ReaderEngine[]; onStudied: (recipe: string) => void }) {
  const api = `/api/projects/${projectId}/trend-channels`;
  const [state, setState] = useState<State | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [engine, setEngine] = useState(firstReady(readers));
  const [address, setAddress] = useState("");
  const [key, setKey] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const canWatch = Boolean(readers.find((r) => r.id === "gemini")?.ready);

  const load = useCallback(async () => {
    const res = await fetch(api, { cache: "no-store" }).catch(() => null);
    if (res?.ok) setState((await res.json()) as State);
    else setError("The channels could not be loaded.");
  }, [api]);
  useEffect(() => {
    void load();
  }, [load]);
  const working = Boolean(state?.channels.some((c) => c.status === "working"));
  useEffect(() => {
    if (!working) return;
    const timer = setInterval(() => document.visibilityState === "visible" && void load(), 2000);
    return () => clearInterval(timer);
  }, [working, load]);

  const post = async (what: string, url: string, body: FormData | Record<string, unknown>) => {
    setBusy(what);
    setError(null);
    const form = body instanceof FormData;
    const res = await fetch(url, { method: "POST", ...(form ? { body } : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { error?: string; channel?: string; recipe?: string } | null;
    setBusy(null);
    if (!res?.ok) setError(data?.error || "That did not work. Try again.");
    await load();
    return res?.ok ? data : null;
  };
  const add = async () => {
    const done = await post("add", api, { action: "add", address, engine });
    if (done?.channel) {
      setOpenId(done.channel);
      setAddress("");
    }
  };
  const addFile = async () => {
    const form = new FormData();
    form.set("file", file!);
    form.set("name", name);
    form.set("engine", engine);
    const done = await post("file", api, form);
    if (done?.channel) {
      setOpenId(done.channel);
      setFile(null);
      setName("");
    }
  };
  const study = async (v: RatedVideo) => {
    const form = new FormData();
    form.set("link", v.url!);
    form.set("engine", "gemini");
    const done = await post(v.id, `/api/projects/${projectId}/trend-lab`, form);
    if (done?.recipe) onStudied(done.recipe);
  };

  if (!state) return <p className="text-sm text-[#5E5C55]">{error ?? "Opening the channels"}</p>;
  const together = openId === ALL && state.together;
  const c = together ? null : (state.channels.find((x) => x.id === openId) ?? state.channels[0]);
  const spin = (what: string) => busy === what && <Loader2 className="h-3 w-3 animate-spin" />;
  const entry = (id: string, title: string, detail: string, selected: boolean) => (
    <button
      key={id}
      type="button"
      aria-current={selected}
      onClick={() => setOpenId(id)}
      className={`block w-full rounded-md px-2 py-1.5 text-left text-xs ${selected ? "bg-[#EFECE6] text-[#161614]" : "text-[#5E5C55] hover:text-[#161614]"}`}
    >
      <span className="block truncate font-semibold">{title}</span>
      <span>{detail}</span>
    </button>
  );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <div className="space-y-4">
        <section className={`${CARD} space-y-3`}>
          <h2 className="text-sm font-semibold text-[#161614]">Add a YouTube channel</h2>
          {state.youtube ? (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void add();
              }}
            >
              <label className={LABEL}>
                Link or @handle
                <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="@handle" className={`${FIELD} mt-1 font-normal`} />
              </label>
              <button type="submit" disabled={busy !== null || !address.trim()} className={`${PRIMARY} w-full`}>
                {spin("add")} Study the channel
              </button>
            </form>
          ) : (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void post("key", api, { action: "key", key }).then((ok) => ok && setKey(""));
              }}
            >
              <p className="text-[11px] leading-relaxed text-[#5E5C55]">
                This needs a free YouTube Data API key. Turn on the{" "}
                <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noreferrer" className="font-semibold text-[#C84B31] underline">
                  YouTube Data API
                </a>
                , create a key under Credentials, and paste it here.
              </p>
              <label className={LABEL}>
                API key
                <input type="password" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" className={`${FIELD} mt-1 font-normal`} />
              </label>
              <button type="submit" disabled={busy !== null || !key.trim()} className={`${PRIMARY} w-full`}>
                {spin("key")} Save the key
              </button>
            </form>
          )}
        </section>
        <section className={`${CARD} space-y-3`}>
          <h2 className="text-sm font-semibold text-[#161614]">Add your own profile</h2>
          <p className="text-[11px] leading-relaxed text-[#5E5C55]">For Instagram, Facebook and TikTok. Export your content as CSV from Meta Business Suite or TikTok Studio, and add the file.</p>
          <label className={LABEL}>
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Our Instagram" className={`${FIELD} mt-1 font-normal`} />
          </label>
          <span className={`${BUTTON} relative w-full cursor-pointer focus-within:border-[#161614]`}>
            <Upload className="h-3 w-3 shrink-0" /> <span className="truncate">{file?.name ?? "Choose the CSV file"}</span>
            <input type="file" aria-label="CSV file" accept=".csv,.tsv,.txt" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="absolute inset-0 cursor-pointer opacity-0" />
          </span>
          <button type="button" disabled={busy !== null || !file} onClick={() => void addFile()} className={`${PRIMARY} w-full`}>
            {spin("file")} Study the profile
          </button>
        </section>
        <section className={CARD}>
          <label className={LABEL}>
            Who sorts videos into kinds
            <EngineSelect readers={readers} value={engine} onChange={setEngine} none="Nobody, only count" />
          </label>
          <p className="mt-2 text-[11px] leading-relaxed text-[#5E5C55]">The model sees only the titles. The studio does the counting.</p>
        </section>
        {state.channels.length > 0 && (
          <nav aria-label="Studied channels" className={`${CARD} space-y-1`}>
            <h2 className="mb-2 text-sm font-semibold text-[#161614]">Studied channels</h2>
            {state.together && entry(ALL, "All together", `${whole(state.together.compared)} short videos`, Boolean(together))}
            {state.channels.map((x) => entry(x.id, x.name, x.status === "working" ? "Sorting the videos" : `${whole(x.compared)} short videos`, x.id === c?.id))}
          </nav>
        )}
      </div>

      <div className="min-w-0 space-y-4">
        {error && (
          <p role="alert" className="rounded-md border border-[#C84B31] px-3 py-2 text-xs text-[#9E2A1C]">
            {error}
          </p>
        )}
        {together && (
          <section className={`${CARD} space-y-4`}>
            <div>
              <h2 className="font-editorial text-xl text-[#161614]">All channels together</h2>
              <p className="text-xs text-[#5E5C55]">{whole(together.compared)} short videos, each compared with the usual views of its own channel.</p>
            </div>
            <TraitBars traits={together.traits} />
          </section>
        )}
        {c && (
          <>
            <section className={`${CARD} space-y-3`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-editorial text-xl text-[#161614]">{c.name}</h2>
                  <p className="text-xs text-[#5E5C55]">
                    {[c.handle, c.followers !== null && `${whole(c.followers)} subscribers`, `read on ${new Date(c.fetchedAt).toLocaleDateString("en", { dateStyle: "medium" })}`].filter(Boolean).join(", ")}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busy !== null || c.status === "working"} onClick={() => void post("refresh", api, { action: "refresh", channel: c.id, engine })} className={BUTTON}>
                    {spin("refresh") || <RefreshCw className="h-3 w-3" />} {c.from === "youtube" ? "Refresh" : "Sort again"}
                  </button>
                  <button
                    type="button"
                    disabled={c.status === "working"}
                    onBlur={() => setSure(false)}
                    onClick={() => (sure ? (setSure(false), void post("delete", api, { action: "delete", channel: c.id })) : setSure(true))}
                    className={BUTTON}
                  >
                    <Trash2 className="h-3 w-3" /> {sure ? "Remove for good?" : "Remove"}
                  </button>
                </div>
              </div>
              {c.usual !== null ? (
                <p className="text-sm text-[#161614]">
                  A short video here usually gets <strong>{whole(c.usual)} views</strong>. {whole(c.compared)} of the {whole(c.total)} videos read are short and at least {MIN_DAYS} days old.
                </p>
              ) : (
                <p className="text-sm text-[#161614]">There are fewer than 10 short videos to compare, so this channel can&apos;t be studied yet.</p>
              )}
              {c.error && <p className="text-xs text-[#9E2A1C]">{c.error}</p>}
            </section>
            {c.compared > 0 && (
              <>
                <section className={CARD}>
                  <h3 className="font-editorial text-lg text-[#161614]">Best short videos</h3>
                  <p className="text-xs text-[#5E5C55]">Compared with this channel&apos;s videos from around the same date. From {BREAKOUT}x on, a video clearly broke out.</p>
                  <ul className="mt-2 divide-y divide-[#EFEDE6]">
                    {c.rated.map((v) => (
                      <VideoRow key={v.id} v={v} canWatch={canWatch} busy={busy !== null} onStudy={() => void study(v)} />
                    ))}
                  </ul>
                  {!canWatch && <p className="mt-2 text-[11px] text-[#5E5C55]">Taking a link apart needs a Gemini key. You can also add the video as a file under Videos.</p>}
                </section>
                <section className={`${CARD} space-y-3`}>
                  <h3 className="font-editorial text-lg text-[#161614]">Kinds of video</h3>
                  {c.status === "working" ? (
                    <p className="flex items-center gap-2 text-xs text-[#161614]">
                      <Loader2 className="h-3 w-3 animate-spin text-[#C84B31]" /> Sorting the titles into kinds
                    </p>
                  ) : c.formats.length > 0 ? (
                    <ul className="divide-y divide-[#EFEDE6]">
                      {c.formats.map((f) => (
                        <li key={f.name} className="flex gap-3 py-2 text-xs">
                          <span className="w-12 shrink-0 font-semibold tabular-nums text-[#161614]">{times(f.times)}</span>
                          <span className="min-w-0">
                            <span className="font-semibold text-[#161614]">{f.name}</span> <span className="text-[#5E5C55]">({f.count} videos)</span>
                            <span className="block text-[#161614]">{f.what}</span>
                            <span className="block text-[#5E5C55]">
                              Best: {f.best.title}, {times(f.best.times)}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs text-[#5E5C55]">{c.sortedBy ? "The titles don't show a kind of video that comes back." : "Nobody sorted the videos yet. Choose an AI model on the left, then refresh."}</p>
                  )}
                  {c.formats.length > 0 && <p className="text-[11px] text-[#5E5C55]">Sorted from the titles by {c.sortedBy === "gemini" ? "Gemini" : "Claude"}. Kinds with fewer than 3 videos are left out.</p>}
                </section>
                <section className={`${CARD} space-y-3`}>
                  <h3 className="font-editorial text-lg text-[#161614]">What goes together with views</h3>
                  <TraitBars traits={c.traits} />
                </section>
              </>
            )}
          </>
        )}
        {!c && !together && (
          <div className={`${CARD} py-12 text-center`}>
            <p className="text-sm font-semibold text-[#161614]">No channels studied yet</p>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-[#5E5C55]">Add a channel to see which of its Shorts did better than usual, and what they have in common.</p>
          </div>
        )}
        <section className={`${CARD} space-y-2`}>
          <h3 className="font-editorial text-lg text-[#161614]">What is known in general</h3>
          <ul className="space-y-2 text-xs leading-relaxed text-[#161614]">
            {KNOWN.map((k) => (
              <li key={k.url}>
                {k.text}{" "}
                <a href={k.url} target="_blank" rel="noreferrer" className="text-[#C84B31] underline">
                  {k.source}
                </a>
              </li>
            ))}
          </ul>
          <p className="text-[11px] text-[#5E5C55]">Checked on 2 January 2027.</p>
        </section>
      </div>
    </div>
  );
}
