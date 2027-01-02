import { TrendRequestError } from "./trend-lab-runner";
import { listRecipes, readRecipe, writeRecipe, type Recipe, type RecipeShot, type Role } from "./trend-lab";

/**
 * A template is a recipe without a video: shot lengths, roles, framing and camera moves, ready for "Make ours".
 * Starters are written here. Others are saved from a studied video.
 */
type Beat = [seconds: number, role: Role, framing: string | null, camera: string | null, job: string];

interface Starter {
  id: string;
  title: string;
  about: string;
  beats: Beat[];
}

const cut = (n: number, seconds: number, role: Role, job: string): Beat[] => Array.from({ length: n }, () => [seconds, role, null, null, job]);

/** The first five use the real cuts of our own test Shorts (scripts/shorts/styles.py). */
const STARTERS: Starter[] = [
  {
    id: "tpl-beat-drop",
    title: "Quiet line, then cuts on the beat",
    about: "One quiet spoken line, a pause, then a new picture on every beat. Ends on the frame it started with, so it loops.",
    beats: [
      [2.5, "hook", "close-up", "slow push in", "one short spoken line over a still, tense picture"],
      [2.96, "setup", "close-up", "still", "the answer or reaction, in near silence"],
      ...cut(7, 0.46, "build", "a new picture on the beat, each a different size or angle"),
      ...cut(6, 0.46, "turn", "the same world from the other side, one picture per beat"),
      [0.46, "reveal", "wide shot", "still", "the whole scene at once"],
      [0.42, "ending", "close-up", "slow push in", "the first picture again, so it loops"],
    ],
  },
  {
    id: "tpl-pov-story",
    title: "Second-person story",
    about: "A whispered voice tells the viewer what to do. They are in the story from the first word.",
    beats: [
      [2.67, "hook", "over the shoulder", "walking forward", "an order spoken straight to the viewer"],
      [2.33, "setup", "point of view", "walking forward", "something already knows the viewer is there"],
      [1.79, "build", "close-up on hands", "handheld", "the viewer gets ready"],
      [2.29, "turn", "point of view", "fast move forward", "the viewer has to act now"],
      [5.38, "build", "close-up", "very slow push in", "the one thing they were told not to do, held too long"],
      [2.58, "ending", "extreme close-up", "still", "they did it"],
    ],
  },
  {
    id: "tpl-shocking-first-line",
    title: "Shocking first line, looping story",
    about: "Opens on the strangest fact, explains it in short lines, and the last line runs into the first.",
    beats: [
      [1.04, "hook", "close-up", "push in", "the strangest fact of the story"],
      [1.17, "hook", "medium shot", "push in", "who it happened to"],
      [1.71, "setup", "medium shot", "tracking", "what they were before"],
      [1.67, "setup", "wide shot", "pan", "the choice they made"],
      [1.17, "build", "wide shot", "push in", "what it led to"],
      [1.25, "build", "medium shot", "tracking", "it gets worse"],
      [0.96, "build", "close-up", "still", "one telling detail"],
      [1.5, "turn", "medium shot", "tracking", "they come back"],
      [0.88, "turn", "close-up", "push in", "face to face"],
      [1.75, "build", "wide shot", "still", "what everybody expects does not happen"],
      [1.92, "reveal", "extreme close-up", "slow push in", "what happens instead"],
      [1.62, "reveal", "close-up", "still", "the effect on them"],
      [1.83, "ending", "wide shot", "pull out", "what it cost"],
      [0.96, "ending", "close-up", "push in", "half a sentence that the first line completes"],
    ],
  },
  {
    id: "tpl-top-three",
    title: "Top three, worst last",
    about: "Counts down from three to one. The list on screen fills in, and the last shot asks which one was worst.",
    beats: [
      [1.62, "hook", "close-up", "push in", "says there are three and what they cost"],
      [2.08, "hook", "medium shot", "push in", "the one they happened to"],
      [2.92, "build", "wide shot", "pan", "number three"],
      [1.5, "build", "medium shot", "tracking", "number two"],
      [1.42, "build", "close-up", "still", "why number two was worse"],
      [0.75, "turn", "close-up", "push in", "a beat of silence before number one"],
      [1.71, "reveal", "extreme close-up", "push in", "number one"],
      [1.71, "reveal", "medium shot", "still", "what number one caused"],
      [2.54, "ending", "wide shot", "slow push in", "asks the viewer which was worst"],
    ],
  },
  {
    id: "tpl-before-after",
    title: "How it was made, before and after",
    about: "Shows the finished picture, then the plain version behind it, and wipes from one to the other.",
    beats: [
      [1.75, "hook", "wide shot", "push in", "the finished picture, with a claim that it is not what it seems"],
      [2.92, "setup", "wide shot", "push in", "the plain version of the same shot, same camera"],
      [1.92, "build", "medium shot", "tracking", "plain version turning into the finished one"],
      [2.33, "build", "medium shot", "tracking", "the next step of the work"],
      [1.29, "proof", "close-up", "still", "before and after of a second shot"],
      [1.33, "proof", "close-up", "still", "before and after of a third shot"],
      [1.88, "reveal", "wide shot", "fast move", "the hardest shot, before and after"],
      [1.21, "ending", "close-up", "still", "asks the viewer which shot fooled them"],
    ],
  },
  {
    id: "tpl-question-answer",
    title: "One question, one answer",
    about: "Asks something people really wonder about, holds back the answer, and gives it in one picture.",
    beats: [
      [2, "hook", "close-up", "push in", "the question, with the strangest picture that belongs to it"],
      [3, "setup", "wide shot", "slow pan", "what most people would answer"],
      [3, "build", "medium shot", "tracking", "the first clue that this is wrong"],
      [3, "build", "close-up", "still", "the second clue, closer"],
      [1.5, "turn", "close-up", "push in", "a pause just before the answer"],
      [3.5, "reveal", "wide shot", "pull out", "the answer in one picture"],
      [2.5, "ending", "medium shot", "still", "what it means, leading back to the question"],
    ],
  },
  {
    id: "tpl-one-take-loop",
    title: "One strange thing, endless loop",
    about: "One impossible thing in an ordinary place. The last frame matches the first, so people watch it again.",
    beats: [
      [2, "hook", "medium shot", "still", "an ordinary place with one impossible thing in it"],
      [4, "build", "medium shot", "slow push in", "the impossible thing does something"],
      [3, "reveal", "close-up", "still", "how big or odd it really is"],
      [2, "ending", "medium shot", "still", "the place as it was in the first picture"],
    ],
  },
  {
    id: "tpl-two-minute-story",
    title: "Two-minute story",
    about: "A full story with a small turn about every 20 seconds, so there is always a reason to stay.",
    beats: [
      [3, "hook", "close-up", "push in", "the most dangerous moment of the story, cut off"],
      [5, "setup", "wide shot", "slow pan", "where we are and who this is about"],
      [6, "setup", "medium shot", "tracking", "what they want"],
      [6, "turn", "close-up", "push in", "first turn: why they can't have it"],
      ...[2, 3, 4, 5].flatMap((n): Beat[] => [
        [7, "build", "wide shot", "tracking", `part ${n}: they try something new`],
        [7, "build", "medium shot", "handheld", `part ${n}: it seems to work`],
        [5, "turn", "close-up", "push in", `part ${n}: a turn that makes it worse`],
      ]),
      [6, "build", "medium shot", "slow push in", "back to the moment from the opening"],
      [7, "reveal", "wide shot", "pull out", "how it ends"],
      [6, "ending", "close-up", "still", "what it cost, and a question for the viewer"],
    ],
  },
];

export interface TemplateView extends Recipe {
  about: string;
  starter: boolean;
}

function fromStarter(s: Starter): Recipe {
  let at = 0;
  const shots = s.beats.map(([seconds, role, framing, camera, job], i): RecipeShot => {
    const start = at;
    at = Number((at + seconds).toFixed(2));
    return { n: i + 1, start, end: at, strip: null, job, seen: { role, framing, camera, subject: null, action: null, onScreenText: null, speech: null, technique: null } };
  });
  return {
    id: s.id,
    title: s.title,
    source: { kind: "template", label: s.title, url: null, file: null },
    status: "ready",
    step: "",
    error: null,
    measured: null,
    shape: "vertical",
    shots,
    reading: null,
    missing: [],
    ours: [],
    createdAt: "",
  };
}

export function listTemplates(projectId: string): TemplateView[] {
  const saved = listRecipes(projectId, "template");
  const starters = STARTERS.map((s) => ({ ...fromStarter(s), ours: saved.find((t) => t.id === s.id)?.ours ?? [], about: s.about, starter: true }));
  const own = saved
    .filter((t) => !STARTERS.some((s) => s.id === t.id))
    .map((t) => ({ ...t, about: t.source.label, starter: false }));
  return [...own, ...starters];
}

/** A starter gets its file the first time it is used, because its films are kept there. */
export function openTemplate(projectId: string, id: string): void {
  const starter = STARTERS.find((s) => s.id === id);
  if (starter && !readRecipe(projectId, id)) writeRecipe(projectId, { ...fromStarter(starter), createdAt: new Date().toISOString() });
}

/** Keeps the build of a studied video: lengths, roles, framing and camera. Its subjects and words stay out. */
export function saveTemplate(projectId: string, recipeId: string, title: string): string {
  const recipe = readRecipe(projectId, recipeId);
  if (!recipe || recipe.status === "working" || recipe.shots.length === 0) throw new TrendRequestError("Take the video apart first");
  if (!title) throw new TrendRequestError("Give the template a name");
  const id = `tpl-${Date.now().toString(36)}`;
  const result = recipe.source.result;
  writeRecipe(projectId, {
    ...recipe,
    id,
    title,
    source: { kind: "template", label: `From “${recipe.title}”`, url: recipe.source.url, file: null, result },
    step: "",
    error: null,
    measured: null,
    shots: recipe.shots.map((s) => ({
      ...s,
      strip: null,
      seen: s.seen && { ...s.seen, subject: null, action: null, onScreenText: s.seen.onScreenText ? "yes" : null, speech: s.seen.speech ? "yes" : null },
    })),
    reading: null,
    review: null,
    missing: [],
    ours: [],
    createdAt: new Date().toISOString(),
  });
  return id;
}
