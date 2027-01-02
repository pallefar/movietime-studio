/** What the page and the server both need to know about ads. */
export interface AdBeat {
  role: string;
  seconds: number;
  /** What the shot is for. */
  job: string;
}

export interface AdFormat {
  id: string;
  label: string;
  /** How the shots are made in the Shot Lab. */
  route: string;
  opening: AdBeat;
  body: AdBeat[];
}

export const AD_FORMATS: AdFormat[] = [
  {
    id: "transformation",
    label: "Product transformation",
    route: "Use your product photo as the picture the change ends on, and let the clip do the change.",
    opening: { role: "hook", seconds: 2.5, job: "something surprising starts to change, the product not yet visible" },
    body: [
      { role: "build", seconds: 3, job: "the change goes on, with one clear movement" },
      { role: "reveal", seconds: 3, job: "the change ends in the product, complete and sharp" },
      { role: "proof", seconds: 3, job: "the product in use, showing the claim" },
      { role: "call to action", seconds: 3, job: "the product alone with calm space in the middle of the picture" },
    ],
  },
  {
    id: "epic_world",
    label: "Product in an epic world",
    route: "Lay out the set in 3D, paint the frame, then match your product photo.",
    opening: { role: "hook", seconds: 3, job: "a vast, striking place with one thing that does not belong there" },
    body: [
      { role: "build", seconds: 3, job: "someone or something moves toward the product" },
      { role: "reveal", seconds: 3, job: "the product, heroic and close, at home in this world" },
      { role: "proof", seconds: 3, job: "the product does what the claim says, in this world" },
      { role: "call to action", seconds: 3, job: "the product alone with calm space in the middle of the picture" },
    ],
  },
  {
    id: "presenter",
    label: "Presenter talks to camera",
    route: "The Shot Lab voice does not move the presenter's lips. The Vivix engine in the episode pipeline does, and you can add its clips to the Shot Lab.",
    opening: { role: "hook", seconds: 3, job: "the presenter looks into the camera and says something that makes you stay" },
    body: [
      { role: "setup", seconds: 4, job: "the presenter names the everyday problem" },
      { role: "proof", seconds: 4, job: "close on the product in the presenter's hands, showing the claim" },
      { role: "call to action", seconds: 3.5, job: "the presenter with the product and calm space in the middle of the picture" },
    ],
  },
  {
    id: "problem_solution",
    label: "Problem, then solution",
    route: "Paint each frame, match your product photo, then make short clips.",
    opening: { role: "hook", seconds: 2, job: "the problem at its worst moment, understood without words" },
    body: [
      { role: "setup", seconds: 2, job: "the problem gets one step worse" },
      { role: "turn", seconds: 2.5, job: "the product arrives" },
      { role: "proof", seconds: 3, job: "the same place with the problem gone, the product in view" },
      { role: "call to action", seconds: 2.5, job: "the product alone with calm space in the middle of the picture" },
    ],
  },
];

export interface AdBrief {
  product: string;
  audience: string;
  /** The one thing the ad says, which the person can back up. */
  claim: string;
  offer: string;
  link: string;
}

export const AI_LABEL = "Made with AI";
export const OPENINGS = ["A", "B", "C"] as const;
export type Opening = (typeof OPENINGS)[number];
export const SHAPES = { vertical: [1080, 1920], square: [1080, 1080], wide: [1920, 1080] } as const;
export type Shape = keyof typeof SHAPES;
