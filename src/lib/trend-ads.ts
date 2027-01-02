import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { resolveMediaPath } from "./paths";
import { MAX_SHOTS, createFilm, getFilmView, saveUpload, updateFilm, type LabLine, type LabShot } from "./shot-lab";
import { AD_FORMATS, AI_LABEL, OPENINGS, type AdBeat, type AdBrief, type AdFormat, type Opening } from "./trend-ad-formats";
import { listRecipes, planShots, readRecipe, recipeDir, type Recipe } from "./trend-lab";
import { totalScore } from "./trend-lab-score";
import { openTemplate } from "./trend-templates";
import { askWriter, words } from "./trend-lab-reader";
import { TrendRequestError, addRecipe, background, isRunning, pickEngine, STOPPED } from "./trend-lab-runner";

/** Each ad is a folder trend_lab/ad-<id>/ with ad.json. Its shots, photos and finished files live in the Shot Lab. */
export interface Ad {
  id: string;
  title: string;
  format: string;
  brief: AdBrief;
  /** Title of the studied video whose rhythm was used. */
  rhythm: string | null;
  status: "working" | "ready" | "failed";
  error: string | null;
  film: string | null;
  written: boolean;
  createdAt: string;
}

export interface AdView extends Ad {
  finished: Array<{ file: string; opening: Opening | null; shape: string | null; recipe: string | null; scoring: boolean; total: number | null }>;
}

const adFile = (projectId: string, id: string) => {
  const dir = /^ad-/.test(id) ? recipeDir(projectId, id) : null;
  return dir && path.join(dir, "ad.json");
};

function readAd(projectId: string, id: string): Ad | null {
  const file = adFile(projectId, id);
  return file && fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf-8")) as Ad) : null;
}

function writeAd(projectId: string, ad: Ad) {
  const file = adFile(projectId, ad.id);
  if (!file) throw new TrendRequestError("Ad not found");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tmp`, JSON.stringify(ad, null, 2));
  fs.renameSync(`${file}.tmp`, file);
}

export function listAds(projectId: string): AdView[] {
  const root = recipeDir(projectId, "ad-");
  if (!root) return [];
  let ids: string[] = [];
  try {
    ids = fs.readdirSync(path.dirname(root)).filter((name) => name.startsWith("ad-"));
  } catch {
    return [];
  }
  const recipes = listRecipes(projectId);
  return ids
    .flatMap((id) => readAd(projectId, id) ?? [])
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((ad) => ({
      ...ad,
      ...(ad.status === "working" && !isRunning(ad.id) ? { status: "failed" as const, error: STOPPED } : {}),
      finished: ((ad.film && getFilmView(projectId, ad.film)?.finished) || []).map((f) => {
        const study = recipes.find((r) => r.source.film === `${ad.film}/${f.file}`);
        return {
          file: f.file,
          opening: f.opening,
          shape: f.shape,
          recipe: study?.id ?? null,
          scoring: study?.status === "working" && isRunning(study.id),
          total: study?.review ? totalScore(study.review.parts) : null,
        };
      }),
    }));
}

/** Removes the ad from the list. Its film stays in the Shot Lab. */
export function deleteAd(projectId: string, id: string): void {
  const file = adFile(projectId, id);
  if (file && fs.existsSync(file)) fs.rmSync(path.dirname(file), { recursive: true, force: true });
}

// --- Writing -------------------------------------------------------------------------------------

const SHOT = { title: words(80), scene: words(1200), action: words(800), line: words(300) };
const DRAFT = z.object({
  look: words(600),
  openings: z.array(z.object({ id: z.enum(OPENINGS), ...SHOT })).length(OPENINGS.length),
  body: z.array(z.object({ n: z.coerce.number(), ...SHOT })).min(1),
});

/** The beats of the ad: the format's own, or the rhythm of a studied video. */
export function adBeats(format: AdFormat, recipe: Recipe | null): { opening: AdBeat; body: AdBeat[] } {
  if (!recipe) return format;
  const plan = planShots(recipe.shots, MAX_SHOTS - OPENINGS.length + 1);
  const beat = (p: (typeof plan)[number], job: string): AdBeat => ({ role: p.from.seen?.role?.replace(/_/g, " ") ?? "build", seconds: p.seconds, job });
  const body = plan.slice(1).map((p, i, all) => beat(p, i === all.length - 1 ? format.body[format.body.length - 1].job : "moves the ad on"));
  // A single-shot video has no body to borrow.
  if (body.length === 0) return format;
  return { opening: beat(plan[0], format.opening.job), body };
}

export function adPrompt(format: AdFormat, brief: AdBrief, beats: { opening: AdBeat; body: AdBeat[] }, vertical: boolean): string {
  const beat = (b: AdBeat) => `${b.seconds} s, ${b.role}: ${b.job}`;
  return [
    "You write the shot list for a short video ad.",
    `Format: ${format.label}.`,
    `Product: ${brief.product}`,
    brief.audience && `For: ${brief.audience}`,
    `The one claim: ${brief.claim}`,
    brief.offer && `Offer: ${brief.offer}`,
    "",
    `Write three different openings, A, B and C, for the same ad (${vertical ? "vertical" : "wide"} picture). Each opening is ${beat(beats.opening)}. Each must lead into body shot 1, and each uses a different reason to keep watching: for example a question, a surprise, or a familiar moment.`,
    "The body, shot by shot:",
    ...beats.body.map((b, i) => `${i + 1}: ${beat(b)}`),
    "",
    "Rules:",
    "- The claim above is the only fact you may state about the product. Invent no numbers, tests, awards, prices, guarantees or comparisons with other products.",
    "- Nobody in the ad is a customer, doctor or expert, and nobody gives a review or tells of their own experience with the product.",
    "- Use no real people, other brands, or characters from books, films or games.",
    "- Describe each picture completely, because every picture is made on its own. Call the product by its kind and say where it is. Its exact look comes from a photo.",
    "- Shots under 1.5 seconds show one clear thing with one simple movement.",
    "- Put no text or lettering in the pictures. Spoken lines become captions, and the offer is added to the last shot afterwards.",
    "- Speech runs at about 2 words a second, and a line must fit in its own shot. Use null for a shot without speech.",
    "",
    "Answer with one JSON object and nothing else:",
    '{"look": light, lens and colours shared by all shots,',
    ' "openings": [{"id": "A" | "B" | "C", "title": 2 to 5 words, "scene": what the still picture shows, "action": what moves, people first, then the camera, "line": spoken words or null}],',
    ' "body": [{"n": number, "title", "scene", "action", "line"}]}',
  ]
    .filter((l) => l !== "")
    .join("\n");
}

export interface NewAd {
  title: string;
  format: string;
  brief: AdBrief;
  recipe: string | null;
  vertical: boolean;
  label: boolean;
  engine: string | null;
  photos: Array<{ name: string; data: Buffer }>;
}

export async function makeAd(projectId: string, input: NewAd): Promise<string> {
  const format = AD_FORMATS.find((f) => f.id === input.format);
  const { brief } = input;
  if (!format) throw new TrendRequestError("Choose a format");
  if (!input.title) throw new TrendRequestError("Give the ad a name");
  if (!brief.product || !brief.claim) throw new TrendRequestError("Say what the product is, and the one claim the ad makes");
  if (input.recipe) openTemplate(projectId, input.recipe);
  const recipe = input.recipe ? readRecipe(projectId, input.recipe) : null;
  if (input.recipe && !recipe?.shots.length) throw new TrendRequestError("That studied video has no shots to borrow the rhythm from");
  const engine = input.engine === "none" ? null : await pickEngine(input.engine, false);
  const ad: Ad = {
    id: `ad-${Date.now().toString(36)}-${crypto.randomUUID().slice(0, 6)}`,
    title: input.title,
    format: format.id,
    brief,
    rhythm: recipe?.title ?? null,
    status: "working",
    error: null,
    film: null,
    written: Boolean(engine),
    createdAt: new Date().toISOString(),
  };
  writeAd(projectId, ad);
  const change = (patch: Partial<Ad>) => {
    const now = readAd(projectId, ad.id);
    if (now) writeAd(projectId, { ...now, ...patch });
  };
  background(
    ad.id,
    async () => {
      const beats = adBeats(format, recipe);
      const draft = engine ? await askWriter(engine, adPrompt(format, brief, beats, input.vertical), DRAFT) : null;
      const shot = (beat: AdBeat, ours: { title: string | null; scene: string | null; action: string | null } | undefined, over: Partial<LabShot>): Partial<LabShot> => ({
        seconds: Math.min(8, beat.seconds),
        title: ours?.title ?? beat.role,
        scene: ours?.scene ?? "",
        action: ours?.action ?? "",
        ...over,
      });
      const openings = OPENINGS.map((id) => draft?.openings.find((o) => o.id === id));
      const body = beats.body.map((_, i) => draft?.body.find((b) => b.n === i + 1));
      const shots = [
        ...openings.map((ours, i) => {
          const made = shot(beats.opening, ours, { opening: OPENINGS[i] });
          return { ...made, title: `Opening ${OPENINGS[i]}: ${made.title}` };
        }),
        ...body.map((ours, i) => shot(beats.body[i], ours, {})),
      ];
      const lines = [...openings, ...body].flatMap((ours, i): LabLine[] => (ours?.line ? [{ id: `l${i + 1}`, shot: i + 1, at: 0.1, speaker: "narrator", text: ours.line }] : []));
      const film = await createFilm(projectId, { title: ad.title, shots: shots.length, vertical: input.vertical, plan: { shots, lines, look: draft?.look ?? undefined } });
      const files = input.photos.map((p, i) => saveUpload(projectId, film, { slot: "sheet", name: `product-${i + 1}` }, p.name, p.data));
      updateFilm(projectId, film, (f) => {
        f.ad = { label: input.label ? AI_LABEL : "", endText: [brief.offer, brief.link].filter(Boolean).join("\n") };
        f.sheets = files.map((file, i) => ({ file, name: `product ${i + 1}`, apply: `the product (${brief.product.slice(0, 200)}): its exact shape, proportions, colours, material and markings` }));
        f.mustHave = files.length > 0 ? ["the product looks like the photo"] : [];
      });
      change({ status: "ready", film });
    },
    (error) => change({ status: "failed", error })
  );
  return ad.id;
}

/** Scores one finished version as an ad, so openings can be compared. */
export async function scoreAd(projectId: string, id: string, file: string, engine: string | null): Promise<string> {
  const ad = readAd(projectId, id);
  const made = ad?.film ? getFilmView(projectId, ad.film)?.finished.find((f) => f.file === file) : null;
  if (!ad || !made) throw new TrendRequestError("This version is no longer in the Shot Lab");
  const data = fs.readFileSync(resolveMediaPath(made.path));
  const label = [ad.title, made.opening && `opening ${made.opening}`, made.shape].filter(Boolean).join(", ");
  return addRecipe(projectId, { label, url: null, ours: true, film: `${ad.film}/${file}`, video: { ext: ".mp4", data } }, engine, "ad");
}
