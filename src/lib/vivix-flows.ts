import type { VivixConditioningMode, VivixModelId, VivixSettings } from "./types";

export interface RecommendedVivixFlow {
  id: string;
  name: string;
  badge: string;
  tagline: string;
  bestFor: string;
  estCostLabel: string;
  ledger: "W" | "A" | "W+A";
  recommended?: boolean;
  config: {
    model: VivixModelId;
    resolution: "720p" | "1080p" | "1440p";
    aspect: "16:9" | "9:16";
    mode: VivixConditioningMode;
    peMode: "standard" | "enhanced";
    audioMode: "replace" | "duck" | "keep";
    audioBlendMode: VivixSettings["audioBlendMode"];
    chainLastFrame: boolean;
    useA1ForDialogue: boolean;
    useRefAudioPacing: boolean;
    qaAutoRetry: boolean;
    allowMultiShot: boolean;
    defaultShotsSpec: string;
    maxCredits: number;
  };
}

export const RECOMMENDED_VIVIX_FLOWS: RecommendedVivixFlow[] = [
  {
    id: "silmarillion_canon_hybrid",
    name: "Canon Cinema Hybrid (1080p)",
    badge: "RECOMMENDED · $0 REF FEE",
    tagline: "Local Z-Image Keyframes -> Vivix W1.2 1080p First+Last Interpolation + Locked Canon Audio",
    bestFor: "Hero Silmarillion scenes, Parts VII–IX masters, zero morphing & 2.7× fewer cuts",
    estCostLabel: "$0.010/s (~3.3 W cr/s)",
    ledger: "W",
    recommended: true,
    config: {
      model: "vivix-w1.2",
      resolution: "1080p",
      aspect: "16:9",
      mode: "first_last_frame",
      peMode: "enhanced",
      audioMode: "replace",
      audioBlendMode: "replace_with_canon",
      chainLastFrame: true,
      useA1ForDialogue: false,
      useRefAudioPacing: false,
      qaAutoRetry: true,
      allowMultiShot: false,
      defaultShotsSpec: "1-2",
      maxCredits: 5000,
    },
  },
  {
    id: "silmarillion_budget_720p",
    name: "Full-Episode Economy Cinema (720p -> 1080p)",
    badge: "FITS 10K W BALANCE",
    tagline: "Entire 50–65 min unabridged episode via W1.2 720p First+Last KF + Lanczos 1080p24 Master",
    bestFor: "Full Part VII, VIII, or IX render inside ~$15–$20 W-credit budget",
    estCostLabel: "$0.005/s (~1.7 W cr/s)",
    ledger: "W",
    config: {
      model: "vivix-w1.2",
      resolution: "720p",
      aspect: "16:9",
      mode: "auto",
      peMode: "enhanced",
      audioMode: "replace",
      audioBlendMode: "replace_with_canon",
      chainLastFrame: true,
      useA1ForDialogue: false,
      useRefAudioPacing: false,
      qaAutoRetry: true,
      allowMultiShot: false,
      defaultShotsSpec: "1-3",
      maxCredits: 7000,
    },
  },
  {
    id: "viral_shorts_9x16_loop",
    name: "Native 9:16 Shorts & Seamless Loops",
    badge: "NATIVE VERTICAL · LOOP",
    tagline: "True 9:16 vertical framing (no crop) + seamless first===last loop + ducked native SFX",
    bestFor: "YouTube Shorts, TikTok/Reels hooks, S3_SeamlessLoop & TV Theater backdrops",
    estCostLabel: "$0.010/s (~$0.10 / 10s Short)",
    ledger: "W",
    config: {
      model: "vivix-w1.2",
      resolution: "1080p",
      aspect: "9:16",
      mode: "seamless_loop",
      peMode: "enhanced",
      audioMode: "duck",
      audioBlendMode: "duck_native_ambience",
      chainLastFrame: false,
      useA1ForDialogue: false,
      useRefAudioPacing: false,
      qaAutoRetry: true,
      allowMultiShot: false,
      defaultShotsSpec: "1-3",
      maxCredits: 2000,
    },
  },
  {
    id: "dialogue_lipsync_a1",
    name: "Multi-Speaker Lip-Sync Drama (Vivix-A1)",
    badge: "USES 9K A-CREDITS",
    tagline: "Vivix-A1 multi-segment a2v with per-speaker portrait switching & 400ms reaction pauses",
    bestFor: "Speaking character close-ups & Chronicler Explainer presenter shots ($0 W-credits)",
    estCostLabel: "~5 A cr/s (Separate A-Ledger)",
    ledger: "A",
    config: {
      model: "vivix-w1.2",
      resolution: "720p",
      aspect: "16:9",
      mode: "avatar_a1",
      peMode: "enhanced",
      audioMode: "keep",
      audioBlendMode: "keep_native",
      chainLastFrame: false,
      useA1ForDialogue: true,
      useRefAudioPacing: false,
      qaAutoRetry: true,
      allowMultiShot: false,
      defaultShotsSpec: "1-2",
      maxCredits: 3000,
    },
  },
  {
    id: "fast_storyboard_multimodal",
    name: "Direct Cast-Ref Flow (Skip Keyframes)",
    badge: "ZERO LOCAL GPU WAIT",
    tagline: "Up to 5 locked series_canon/evolution portraits -> W1.2 with numbered role bindings",
    bestFor: "Fast Explainers, new channels, or rendering Parts VIII–IX before keyframes finish",
    estCostLabel: "$0.010/s + $0.015/clip refs",
    ledger: "W",
    config: {
      model: "vivix-w1.2",
      resolution: "1080p",
      aspect: "16:9",
      mode: "multimodal_refs",
      peMode: "enhanced",
      audioMode: "replace",
      audioBlendMode: "replace_with_canon",
      chainLastFrame: false,
      useA1ForDialogue: false,
      useRefAudioPacing: false,
      qaAutoRetry: true,
      allowMultiShot: true,
      defaultShotsSpec: "1-2",
      maxCredits: 4000,
    },
  },
  {
    id: "hero_2k_showcase",
    name: "Hero 2K Cinema & Trailer Showcase (1440p)",
    badge: "NATIVE 2K · 1440P",
    tagline: "Native 1440p 2K W1.2 + enhanced planning + ducked spatial ambience for climax shots",
    bestFor: "Trailers, opening sequences, Ancalagon / Fall of Númenor / Last Alliance hero shots",
    estCostLabel: "$0.015/s (~5.0 W cr/s)",
    ledger: "W",
    config: {
      model: "vivix-w1.2",
      resolution: "1440p",
      aspect: "16:9",
      mode: "first_last_frame",
      peMode: "enhanced",
      audioMode: "duck",
      audioBlendMode: "duck_native_ambience",
      chainLastFrame: true,
      useA1ForDialogue: false,
      useRefAudioPacing: false,
      qaAutoRetry: true,
      allowMultiShot: false,
      defaultShotsSpec: "1-2",
      maxCredits: 3000,
    },
  },
];

export function getRecommendedVivixFlow(id: string): RecommendedVivixFlow | undefined {
  return RECOMMENDED_VIVIX_FLOWS.find((f) => f.id === id);
}
