import type { AspectRatio, StudioStage, VisualStyleGuide } from "@/lib/types";

export interface ChannelArchetype {
  id: string;
  name: string;
  referenceChannel: string;
  category: "Music Video" | "Film & Series" | "Documentary & Lore" | "Shorts & Viral";
  aspectRatio: AspectRatio;
  recommendedStage: StudioStage;
  genre: string;
  tagline: string;
  description: string;
  cadence: string;
  monetizationProfile: string;
  modelStack: {
    image: string;
    video: string;
    music: string;
    voice: string;
  };
  visualStyleGuide: VisualStyleGuide;
  defaultRecipeId: string;
  sampleTitle: string;
  previewR2Key?: string;
  previewVideoR2Key?: string;
  motionClass?: string;
}

export interface VideoFormatSpec {
  id: string;
  name: string;
  aspectRatio: AspectRatio;
  typicalDuration: string;
  avgShotLengthSec: string;
  audioArchitecture: string;
  recommendedModels: string[];
  editingRules: string;
  defaultRecipeId: string;
}

export interface MusicVideoStylePreset {
  id: string;
  name: string;
  referenceLabel: string;
  defaultBpm: number;
  aspectRatio: AspectRatio;
  cameraBodyId: string;
  lensId: string;
  focalMm: string;
  apertureId: string;
  colorGradeId: string;
  defaultMoveId: string;
  verseMoveIds: string[];
  dropMoveIds: string[];
  visualMotifs: string[];
  sunoPrompt: string;
  lyriaPrompt: string;
  negativePrompt: string;
}

export const CHANNEL_ARCHETYPES: ChannelArchetype[] = [
  {
    id: "ravnir-dark-music",
    name: "Epic Dark Fantasy & Viking Music Videos",
    referenceChannel: "RAVNIR (@RavnirMusic) Style",
    category: "Music Video",
    aspectRatio: "16:9",
    recommendedStage: "cinema_studio",
    genre: "Viking Folk & Dark Fantasy Music Video",
    tagline: "Beat-locked Nordic warriors, winter storms, war drums & Higgsfield cuts",
    description:
      "Produces 3–4 minute official AI music videos (plus 20s Drop Shorts). Pairs Suno v5 / Google Lyria thunderous war percussion & Nordic folk choirs with beat-synced dark fantasy cinematography across verses, builds, and explosive drops.",
    cadence: "1–2 Official MVs / week + 3× 20s Drop Shorts per track",
    monetizationProfile: "High replay loop watch-time, streaming royalties (Spotify/Apple) + merch/vinyl funnels",
    modelStack: {
      image: "FLUX.1 Kontext Pro / Z-Image",
      video: "Higgsfield Cinema 4 / Kling 2.6 / LTX-2.3",
      music: "Suno v5 + Google Lyria 3.5",
      voice: "Choir / Vocal Stem (or Instrumental)",
    },
    visualStyleGuide: {
      cinematography:
        "Dark Nordic fantasy realism, blizzard embers, rune-carved stone monoliths, torchlit shield-walls, slow versal dollies shifting to rapid drop crash-zooms",
      colorPalette: "Glacial slate blue shadows (#19222B), iron ash (#3B4148), torchlight amber (#D96A2B), frosted silver (#DCE3EA)",
      lightingStyle: "Stormy low-key overcast sky punctured by roaring bonfire rim-light and falling glowing embers",
      lensAndFilm: "35mm Panavision Anamorphic paired with 85mm tight weathered warrior close-ups",
      directorNotes: "Lock warrior armor, braided hair, wolf-pelt cloak & runic weapon across every beat cut.",
    },
    defaultRecipeId: "recipe-ravnir-music-video",
    sampleTitle: "Valhalla Dark Folk & Music Channel",
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/thumbnails/viral_thumb_FeanorVsFingolfin_KUW.jpg",
    previewVideoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_03_iron_crown_silmarils.mp4",
    motionClass: "mt-anim-ember",
  },
  {
    id: "book-to-movie-saga",
    name: "Book-to-Movie Animated Saga",
    referenceChannel: "Chronicles of Arda / Narrative Cinema",
    category: "Film & Series",
    aspectRatio: "2.39:1",
    recommendedStage: "ingest",
    genre: "Dark Fantasy Epics & Serialized Literature",
    tagline: "Full chapters -> Continuity Bible -> C++ 3D camera blocking -> Episodic cinema",
    description:
      "Transforms novels and lore chapters into cohesive 15–45 minute serialized animated movies with persistent Soul Cast character sheets, C++ 3D spatial choreography, and theater-mixed voice acting.",
    cadence: "1 full chapter episode / week + character showdown teasers",
    monetizationProfile: "High session duration, Super Thanks, Patreon serialized lore memberships",
    modelStack: {
      image: "Z-Image-Turbo / Imagen 4 Ultra",
      video: "LTX-2.3 MLX + Windows RTX 3090 + Veo 3.1",
      music: "Google Lyria 3.5 Orchestral Score",
      voice: "ElevenLabs v3 + Edge-TTS Role DSP",
    },
    visualStyleGuide: {
      cinematography: "2.39:1 Peter Jackson & Alan Lee chiaroscuro epic, purposeful crane reveals and bridge duels",
      colorPalette: "Obsidian iron (#161614), burnt ember (#C84B31), ancient gold (#D4A644), smoky slate (#3B424D)",
      lightingStyle: "Chiaroscuro firelight cutting through twilight canyon fog",
      lensAndFilm: "Panavision C-Series Anamorphic 35mm / 50mm / 85mm primes",
      directorNotes: "Preserve Tolkien canon details strictly (e.g., wingless Glaurung, gilded Dragon-helm).",
    },
    defaultRecipeId: "recipe-higgsfield-cinema-4",
    sampleTitle: "Chronicles of First Age Saga",
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/motion_guides/turin-glaurung-60s/kf_04.png",
    previewVideoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_02_gates_of_angband.mp4",
    motionClass: "mt-anim-push",
  },
  {
    id: "ambient-world-loops",
    name: "Ambient Fantasy & Study World Loops",
    referenceChannel: "Nemo's Dreamscapes / Dark Fantasy Ambience",
    category: "Music Video",
    aspectRatio: "16:9",
    recommendedStage: "cinema_studio",
    genre: "Hypnotic Worldscape & Deep Focus Ambience",
    tagline: "Seamless loopable rain, tavern hearths & citadels + 3-hour sleep/study soundscapes",
    description:
      "Generates seamless loopable hero frames (via Luma Ray 3 loop=true or LTX crossfade) layered with Stable Audio 2.5 stereo rain/hearth/harp beds for ultra-long session watch times.",
    cadence: "2–3 long ambient mixes / week + 15s atmospheric Shorts",
    monetizationProfile: "Massive session duration (45–120 min avg view duration) driving steady AdSense RPM",
    modelStack: {
      image: "Recraft v3 / FLUX Kontext",
      video: "Luma Ray 3 (Loop=True) / Wan 2.6",
      music: "Stable Audio 2.5 (180s Stems) + Suno Instrumental",
      voice: "None (Pure Spatial Ambience)",
    },
    visualStyleGuide: {
      cinematography: "Locked monolithic tripod overlooking misty fjords, glowing lantern libraries, falling embers and slow snow drift",
      colorPalette: "Warm candlelight (#E69A42), deep emerald midnight (#142220), soft parchment mist (#9DA39E)",
      lightingStyle: "Soft volumetric window shafts and steady crackling hearth glow with zero harsh strobe cuts",
      lensAndFilm: "35mm Cooke S4/i Warm Spherical at f/4.0 deep atmospheric focus",
      directorNotes: "Zero sudden camera pans or jarring flash transitions so loops stay hypnotic for hours.",
    },
    defaultRecipeId: "recipe-ambient-world-loop",
    sampleTitle: "Halls of Elrond · Dark Ambience",
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/thumbnails/viral_thumb_SleepMarathon_LuJ.jpg",
    motionClass: "mt-anim-crane",
  },
  {
    id: "kinetic-lyric-channel",
    name: "Kinetic Lyric & AI Record Label",
    referenceChannel: "AI Concept Album & Lyric Cinema",
    category: "Music Video",
    aspectRatio: "16:9",
    recommendedStage: "cinema_studio",
    genre: "Original Concept Music & Synchronized Lyrics",
    tagline: "Suno v5 original albums + beat-timed heroic typography & moody visual plates",
    description:
      "Combines original Suno v5 / MiniMax Music 2.0 songs with stylized moody AI loops and rhythmic, burned-in serif/rune subtitles in the Video Editor.",
    cadence: "2–3 single releases / week + synchronized album compilations",
    monetizationProfile: "Multi-platform DSP distribution (Spotify, YouTube Content ID) + lyric Shorts",
    modelStack: {
      image: "Ideogram v3 (Typography Covers) + Seedream 4",
      video: "Seedance 2.5 Pro / Hailuo H3",
      music: "Suno v5 (Vocals + Stems)",
      voice: "Suno Native Vocalists",
    },
    visualStyleGuide: {
      cinematography: "Painterly chiaroscuro character silhouettes leaving clean negative space in lower-third for bold lyric typography",
      colorPalette: "Charcoal velvet (#121210), molten gold (#E5B85C), crimson spark (#C84B31)",
      lightingStyle: "Backlit rim silhouettes through drifting smoke for crisp text contrast",
      lensAndFilm: "50mm Zeiss Master Prime with gentle halation glow",
      directorNotes: "Keep bottom 25% of composition dark and clean so lyric subtitles read effortlessly.",
    },
    defaultRecipeId: "recipe-kinetic-lyric-anthem",
    sampleTitle: "Songs of the North · Lyric Label",
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/ringil.jpg",
    motionClass: "mt-anim-orbit",
  },
  {
    id: "lore-documentary",
    name: "Deep Lore, Myth & History Documentary",
    referenceChannel: "In Deep Geek / Kurzgesagt-Style Myth Essays",
    category: "Documentary & Lore",
    aspectRatio: "16:9",
    recommendedStage: "explainers",
    genre: "Narrated Lore & Historical Documentary",
    tagline: "12–25 min illustrated documentaries with archival voiceover & smooth Ken Burns / I2V plates",
    description:
      "Turns chapters or lore outlines into structured documentaries pairing authoritative British narration with custom dark-fantasy historical paintings brought subtly to life.",
    cadence: "1 deep-dive documentary (12–20 min) / week",
    monetizationProfile: "Top-tier long-form RPM ($8–$18) + high subscriber loyalty & sponsorships",
    modelStack: {
      image: "Imagen 4 Ultra / Recraft v3 Maps",
      video: "Veo 3.1 / Local MLX LTX-2.3 (Subtle Motion)",
      music: "Google Lyria 3.5 Ambient Underscore",
      voice: "ElevenLabs George / ThomasNeural Narrator",
    },
    visualStyleGuide: {
      cinematography: "Museum archival paintings, ancient parchment battle maps, solemn slow push-ins on atmospheric chambers",
      colorPalette: "Parchment bone (#F4EFE4), ink sepia (#2A241E), gilded leaf (#C89D46)",
      lightingStyle: "Rembrandt chiaroscuro oil painting lighting with subtle floating dust motes",
      lensAndFilm: "50mm Cooke S4/i classic documentary framing",
      directorNotes: "Pair visual beats strictly to narration paragraphs with smooth 1-second cross dissolves.",
    },
    defaultRecipeId: "recipe-rtx3090-h3-explainer",
    sampleTitle: "Archives of Middle-earth Lore",
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/thumbnails/doc1_galadriel_A.jpg",
    motionClass: "mt-anim-pan",
  },
  {
    id: "viral-micro-stories",
    name: "Viral 9:16 Myth & Dark Sci-Fi Shorts",
    referenceChannel: "High-Retention 9:16 Story Shorts",
    category: "Shorts & Viral",
    aspectRatio: "9:16",
    recommendedStage: "cinema_studio",
    genre: "Vertical 60s Micro-Fiction & Action Hooks",
    tagline: "2-second optical crash-zoom hooks, dynamic 9:16 framing & bold retention captions",
    description:
      "Built for rapid channel subscriber scaling on YouTube Shorts and Reels using punchy 1.8s average shot lengths, crash zooms, and word-highlighted yellow captions.",
    cadence: "1 Short / day",
    monetizationProfile: "Rapid top-of-funnel subscriber growth funneling viewers into long-form flagships",
    modelStack: {
      image: "Ideogram v3 / Z-Image Vertical",
      video: "Higgsfield Cinema 4 (Crash Zoom) / Kling 2.6",
      music: "ElevenLabs Cinema SFX + Tension Drone",
      voice: "OpenAI gpt-4o-mini-tts / RyanNeural",
    },
    visualStyleGuide: {
      cinematography: "Tight centered 9:16 framing, crash-zoom openings, dramatic low-angle upward hero reveals",
      colorPalette: "High-contrast teal (#1A3642), bright amber highlight (#FF8A2B), crisp white/yellow caption accents",
      lightingStyle: "High-contrast rim lighting with punchy shadow separation on mobile OLED screens",
      lensAndFilm: "24mm wide vertical cinema lens with shallow bokeh",
      directorNotes: "First 1.5 seconds must deliver immediate kinetic danger or spectacle.",
    },
    defaultRecipeId: "recipe-viral-shorts-crash-zoom",
    sampleTitle: "60s Dark Legends Shorts",
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/thumbnails/viral_thumb_Morgoth_yaS.jpg",
    previewVideoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_04_theft_of_silmaril.mp4",
    motionClass: "mt-anim-snap",
  },
  {
    id: "concept-trailers",
    name: "Hollywood Concept Trailers & Fan Films",
    referenceChannel: "AI 1980s Panavision / Theatrical Fan Trailers",
    category: "Film & Series",
    aspectRatio: "2.39:1",
    recommendedStage: "cinema_studio",
    genre: "Theatrical 2.39:1 Concept Trailer",
    tagline: "90-second trailers combining 2.39:1 anamorphic streaks, braaams & escalating montage",
    description:
      "Crafts theatrical-grade teaser trailers for book adaptations or original IP with 3-act rising tempo, whip-pan transitions, deep trailer voice acting, and brass swells.",
    cadence: "1 flagship trailer / week",
    monetizationProfile: "High shareability & press pickup; ideal launch magnet for crowdfunding or book launches",
    modelStack: {
      image: "Imagen 4 Ultra / FLUX Kontext Multi",
      video: "Runway Gen-4.5 / Veo 3.1 / Higgsfield 4",
      music: "Google Lyria 3.5 Brass Swell + ElevenLabs Braams",
      voice: "ElevenLabs Trailer Narrator + Character Bites",
    },
    visualStyleGuide: {
      cinematography: "2.39:1 letterbox theatrical cinema, speed-ramped sword strikes, whip-pan cuts synced to percussion hits",
      colorPalette: "Teal dusk (#182834), bleach-bypass steel (#6A727A), molten fire (#F06A22)",
      lightingStyle: "Anamorphic amber streak flares and smoky volumetric shafts",
      lensAndFilm: "Panavision C-Series Anamorphic + Kodak 2383 Print LUT",
      directorNotes: "Escalate shot velocity from 4s establishing openers down to 0.9s climax flashes.",
    },
    defaultRecipeId: "recipe-runway-lyria-trailer",
    sampleTitle: "First Age Theatrical Trailers",
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/angband.jpg",
    motionClass: "mt-anim-earthzoom",
  },
  {
    id: "visual-explainers",
    name: "Visual 'What If' Science & History Explainers",
    referenceChannel: "Veritasium / What-If Speculative Visuals",
    category: "Documentary & Lore",
    aspectRatio: "16:9",
    recommendedStage: "explainers",
    genre: "Visual Thought Experiment & Explainer",
    tagline: "Translate impossible physical scenarios into vivid cinematic visual metaphors",
    description:
      "Reproduces high-CTR curious hooks and visual thought experiments—pairing clean explanatory narration with hyper-clear Seedance / Veo simulations.",
    cadence: "1 flagship explainer / week + 2 Shorts cutdowns",
    monetizationProfile: "Highest ad RPM category ($12–$24) with strong evergreen search traffic",
    modelStack: {
      image: "OpenAI GPT Image 1 / Imagen 4",
      video: "Seedance 2.5 Pro / Veo 3.1",
      music: "Stable Audio 2.5 Subtle Pulse",
      voice: "ElevenLabs / ThomasNeural Clean Crisp",
    },
    visualStyleGuide: {
      cinematography: "Clean macro-to-cosmic scale transitions, crisp readable visual metaphors, stabilized orbit reveals",
      colorPalette: "Clean slate (#1E232A), electric cyan (#2B9FD9), warm copper highlight (#D4743B)",
      lightingStyle: "Clean studio rim illumination with sharp spatial depth cues",
      lensAndFilm: "35mm–50mm Zeiss Master Prime optical clarity",
      directorNotes: "Every shot must visually prove or illustrate the spoken sentence immediately.",
    },
    defaultRecipeId: "recipe-seedance-25-multishot",
    sampleTitle: "Impossible Worlds Explainers",
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/thumbnails/bridge4_gandalf_ring_A.jpg",
    motionClass: "mt-anim-crane",
  },
];

export const VIDEO_FORMATS: VideoFormatSpec[] = [
  {
    id: "music_video_ravnir",
    name: "Official Beat-Synced Music Video (RAVNIR Style)",
    aspectRatio: "16:9",
    typicalDuration: "2:30 – 4:15",
    avgShotLengthSec: "2.2s (Drops) / 4.2s (Verses)",
    audioArchitecture: "Mastered Suno v5 / Lyria track + optional SFX risers ducked cleanly on vocal phrasing",
    recommendedModels: ["Higgsfield Cinema 4", "Kling 2.6", "Suno v5", "Local LTX-2.3"],
    editingRules: "Snap hard cuts to downbeats; switch from dolly push-ins in verses to crash-zoom/bullet-time on drops.",
    defaultRecipeId: "recipe-ravnir-music-video",
  },
  {
    id: "music_short_drop",
    name: "Music Drop Vertical Teaser Short",
    aspectRatio: "9:16",
    typicalDuration: "0:15 – 0:30",
    avgShotLengthSec: "1.5s",
    audioArchitecture: "Pre-drop build -> heaviest chorus drop bar aligned to frame 48 hook reveal",
    recommendedModels: ["Higgsfield Cinema 4", "Kling 2.6", "Ideogram v3"],
    editingRules: "Open with 2s storm/eyes buildup then snap-zoom directly on the first bass drum hit.",
    defaultRecipeId: "recipe-viral-shorts-crash-zoom",
  },
  {
    id: "lyric_video",
    name: "Cinematic Kinetic Lyric Video",
    aspectRatio: "16:9",
    typicalDuration: "3:00 – 4:00",
    avgShotLengthSec: "4.5s",
    audioArchitecture: "Full Suno v5 song stem + synchronized phrase timestamps on Video Editor Subtitles track",
    recommendedModels: ["Seedance 2.5", "Hailuo H3", "Suno v5"],
    editingRules: "Frame subjects off-center leaving clean dark backdrop space for glowing lyric titles.",
    defaultRecipeId: "recipe-kinetic-lyric-anthem",
  },
  {
    id: "ambient_loop",
    name: "Seamless Ambient World Loop (1–3h)",
    aspectRatio: "16:9",
    typicalDuration: "60:00 – 180:00 (from 10s loops)",
    avgShotLengthSec: "8.0s+ (Seamless Loop)",
    audioArchitecture: "Stable Audio 2.5 stereo wind/fire/rain bed + gentle modal harp or cello motif at -18 LUFS",
    recommendedModels: ["Luma Ray 3", "Stable Audio 2.5", "Wan 2.6"],
    editingRules: "Zero hard cuts; cross-dissolve gentle ambient motion loops with continuous uninterrupted sound.",
    defaultRecipeId: "recipe-ambient-world-loop",
  },
  {
    id: "feature_scene",
    name: "Narrative Film Scene / Series Episode",
    aspectRatio: "2.39:1",
    typicalDuration: "1:00 – 15:00",
    avgShotLengthSec: "3.7s",
    audioArchitecture: "Role-distinct Neural voices + native LTX scene SFX + ambient Foley sidechained to -15 LUFS",
    recommendedModels: ["Veo 3.1", "LTX-2.3 MLX", "C++ 3D Guide", "ElevenLabs v3"],
    editingRules: "Preserve 180-degree spatial axis across cuts and match locked Character DNA portraits.",
    defaultRecipeId: "recipe-higgsfield-cinema-4",
  },
  {
    id: "lore_documentary",
    name: "Narrated Lore / History Documentary",
    aspectRatio: "16:9",
    typicalDuration: "10:00 – 25:00",
    avgShotLengthSec: "5.5s",
    audioArchitecture: "Calm broadcast narrator + subtle underscore bed (-24 dB) + chapter card dividers",
    recommendedModels: ["Imagen 4 Ultra", "Veo 3.1", "Lyria 3.5", "ElevenLabs George"],
    editingRules: "Use clean archival 1s cross-dissolves and animated topographic parchment maps between story acts.",
    defaultRecipeId: "recipe-rtx3090-h3-explainer",
  },
  {
    id: "viral_story_short",
    name: "9:16 Micro-Story / Cliffhanger Short",
    aspectRatio: "9:16",
    typicalDuration: "0:35 – 0:60",
    avgShotLengthSec: "2.1s",
    audioArchitecture: "Immediate voice hook in frame 1 + riser transitions + high-contrast yellow subtitles",
    recommendedModels: ["Higgsfield Cinema 4", "OpenAI gpt-4o-mini-tts", "Runway Gen-4.5"],
    editingRules: "Cut silence aggressively; shift camera angle every 2 seconds to sustain mobile watch retention.",
    defaultRecipeId: "recipe-viral-shorts-crash-zoom",
  },
  {
    id: "concept_trailer",
    name: "2.39:1 Theatrical Concept Trailer",
    aspectRatio: "2.39:1",
    typicalDuration: "1:15 – 2:15",
    avgShotLengthSec: "1.9s",
    audioArchitecture: "Sparse piano/horn tease -> percussion braam hits -> breathless cutoff before final title",
    recommendedModels: ["Runway Gen-4.5", "Kling Elements", "Lyria 3.5", "ElevenLabs SFX"],
    editingRules: "Alternate black-screen title cards with explosive action flashes leading into the crescendo.",
    defaultRecipeId: "recipe-runway-lyria-trailer",
  },
];

export const MUSIC_VIDEO_STYLES: MusicVideoStylePreset[] = [
  {
    id: "ravnir_viking",
    name: "RAVNIR · Viking Battle & Nordic Dark Folk",
    referenceLabel: "@RavnirMusic Signature Formula",
    defaultBpm: 92,
    aspectRatio: "16:9",
    cameraBodyId: "arri_alexa_65",
    lensId: "anamorphic",
    focalMm: "35mm",
    apertureId: "f2_0",
    colorGradeId: "chiaroscuro_amber",
    defaultMoveId: "low_tracking",
    verseMoveIds: ["dolly_push", "low_tracking", "fpv_dive", "dolly_pull"],
    dropMoveIds: ["crash_zoom_in", "bullet_time", "handheld_combat", "snorricam", "whip_pan"],
    visualMotifs: [
      "Lone scarred Norse berserker wrapped in wolf pelts standing on a wind-whipped black volcanic sea cliff under sleet",
      "Torchlit Viking shield-wall clashing iron shields through dense freezing battle fog as snow and embers swirl",
      "Weather-beaten Viking longship prow slicing through towering dark storm waves by lightning flash",
      "Tight 85mm close-up of fierce frost-rimmed eyes & war-painted warrior howling into a blizzard beneath glowing aurora",
      "Runic stone circle blazing with ritual bonfires inside an ancient mist-choked pine forest at twilight",
      "Colossal shadow wolf and storm ravens soaring above burning coastal longhalls",
    ],
    sunoPrompt:
      "Epic Viking dark Nordic folk battle anthem, thunderous war drums & taiko impacts, bowed tagelharpa & haunting deep male throat chant choir, minor Dorian scale, raw atmospheric wind, stadium film score drop at chorus, 92 BPM",
    lyriaPrompt:
      "92 BPM D minor Epic Nordic Viking battle film score with pounding tribal leather drums, deep raspy cellos, solemn male choir chants, tagelharpa folk strings, huge brass drop",
    negativePrompt:
      "modern pop, clean neon disco, smiling selfie, modern clothing, sunglasses, bright pastel cartoons, text, watermark",
  },
  {
    id: "silmarillion_mythic",
    name: "First Age Mythic Orchestral Lament",
    referenceLabel: "Silmarillion / Howard Shore Choir Aesthetic",
    defaultBpm: 84,
    aspectRatio: "2.39:1",
    cameraBodyId: "panavision_35mm",
    lensId: "anamorphic",
    focalMm: "35mm",
    apertureId: "f2_0",
    colorGradeId: "valinor_gold",
    defaultMoveId: "dolly_push",
    verseMoveIds: ["dolly_push", "dolly_pull", "jib_crane_up", "arc_reveal"],
    dropMoveIds: ["bullet_time", "macro_eye", "handheld_combat", "worm_eye"],
    visualMotifs: [
      "Shattered elven marble bridge over roaring misty canyon burning against twilight clouds",
      "Black-armored hero in gilded winged Dragon-helm holding ancient runic broadsword before crimson sky",
      "Towering bronze-gold dragon coiling atop ruined basalt archways glowing with molten firelight",
      "Silver-cloaked Elven maiden standing amidst falling ash beneath ancient starlit pillars",
    ],
    sunoPrompt:
      "First Age Tolkien orchestral lament & tragic battle choir, Solo cello opening building to massive brass horns, female ethereal Elven soprano, booming timpani drops, 84 BPM, D minor",
    lyriaPrompt:
      "84 BPM D minor grand Tolkien fantasy orchestral choir & solo cello rising to heroic French horns and bronze percussion drops",
    negativePrompt: "modern synths, sci-fi armor, dragon wings, cartoon colors, text, watermark",
  },
  {
    id: "cyberpunk_synth",
    name: "Neon Noir · Dark Synthwave Drive",
    referenceLabel: "Retrowave / Cyberpunk Music Video",
    defaultBpm: 112,
    aspectRatio: "16:9",
    cameraBodyId: "red_v_raptor",
    lensId: "anamorphic",
    focalMm: "24mm",
    apertureId: "f1_4",
    colorGradeId: "neon_noir",
    defaultMoveId: "snorricam",
    verseMoveIds: ["lateral_truck", "dolly_push", "fpv_dive"],
    dropMoveIds: ["crash_zoom_in", "whip_pan", "snorricam", "robo_arm"],
    visualMotifs: [
      "Lone cybernetic courier leaning beside chrome interceptor motorcycle on rain-slicked Tokyo viaduct at 2 AM",
      "High-speed FPV dive weaving through towering holographic crimson megastructures and steam vents",
      "Neon cyan reflections rippling across wet asphalt puddles in slow motion beneath crimson rim light",
      "Tight 85mm profile inside visor reflecting scrolling amber telemetry across shadowed skyline",
    ],
    sunoPrompt:
      "Dark moody cyberpunk synthwave, analog Juno bassline, crisp gated 80s snare hits, brooding arpeggiated leads, heavy industrial drop, 112 BPM, A minor",
    lyriaPrompt:
      "112 BPM A minor dark cyberpunk analog synthwave score, throbbing sub bass, sharp snare drops, tense sci-fi brass pads",
    negativePrompt: "daylight, sunny beach, acoustic guitar, low-res, flat lighting, text, watermark",
  },
  {
    id: "dark_folk_ritual",
    name: "Heilung-Inspired Shamanic Forest Ritual",
    referenceLabel: "Ancient Tribal & Ritual Folk MV",
    defaultBpm: 78,
    aspectRatio: "16:9",
    cameraBodyId: "bolex_16mm",
    lensId: "vintage_helios",
    focalMm: "50mm",
    apertureId: "f1_4",
    colorGradeId: "bleach_bypass",
    defaultMoveId: "static_tripod",
    verseMoveIds: ["static_tripod", "rack_focus", "dutch_tilt"],
    dropMoveIds: ["orbit_360", "handheld_combat", "dolly_zoom"],
    visualMotifs: [
      "Antler-crowned shaman beating painted hide drum around roaring peat fire inside ancient mossy birch grove",
      "Torchlight flickering across bone talismans, woven hemp cloaks, and spiral chalk symbols in mud",
      "Close-up of breath vapor condensing in freezing midnight forest air lit by ember sparks",
      "Hypnotic 360-degree ritual circle silhouette against giant blood moon rising through pine silhouettes",
    ],
    sunoPrompt:
      "Primal bronze-age shamanic ritual folk, bone clatter & deep frame drums, hypnotic whispered female runes and throat bass chant, 78 BPM, organic hall reverb",
    lyriaPrompt:
      "78 BPM E minor primal ancient forest ritual percussion, deep wooden frame drums, whisper flutes, resonant sub-bass throat drone",
    negativePrompt: "electric guitar, shiny armor, modern makeup, bright daylight, text, watermark",
  },
  {
    id: "ambient_realm",
    name: "Atmospheric Worldscape · Seamless Slow Drift",
    referenceLabel: "Meditative Landscape / Ambient Mix",
    defaultBpm: 68,
    aspectRatio: "16:9",
    cameraBodyId: "sony_venice_2",
    lensId: "cooke_s4",
    focalMm: "35mm",
    apertureId: "f4_0",
    colorGradeId: "kodak_2383",
    defaultMoveId: "hyperlapse_ash",
    verseMoveIds: ["static_tripod", "hyperlapse_ash", "dolly_pull"],
    dropMoveIds: ["dolly_push", "jib_crane_down", "hyperlapse_ash"],
    visualMotifs: [
      "Towering mist-wreathed mountain monastery with warm glowing amber windows above drifting pine clouds",
      "Ancient stone library hearth crackling beside rain-streaked leaded glass overlooking endless fjord",
      "Slow sunlit dust motes drifting across mossy sunken temple statues under gentle waterfall mist",
    ],
    sunoPrompt:
      "Meditative dark fantasy ambient soundscape, gentle solo felt piano, distant soft wind, warm analog cello harmonics, zero harsh percussion, 68 BPM",
    lyriaPrompt:
      "68 BPM peaceful dark fantasy ambient score, warm resonant strings, gentle rain atmosphere, meditative slow harmonic swells",
    negativePrompt: "harsh strobe lights, rapid combat cuts, screaming vocals, glitch effects, text",
  },
];
