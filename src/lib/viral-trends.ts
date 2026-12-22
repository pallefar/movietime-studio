export type TrendCategory =
  | "image_styles"
  | "video_vfx"
  | "social_character"
  | "mythic_cinema";

export type TrendLifecycle = "peaking" | "evergreen" | "emerging";
export type TrendModality = "image" | "video" | "combo";

export interface TrendSlotField {
  key: string;
  label: string;
  placeholder: string;
  defaultValue: string;
  options?: string[];
}

export interface ViralTrendTemplate {
  id: string;
  name: string;
  category: TrendCategory;
  modality: TrendModality;
  lifecycle: TrendLifecycle;
  badge: string;
  platforms: string[];
  defaultAspect: "9:16" | "16:9" | "1:1" | "2.39:1";
  hookRule2Sec: string;
  tagline: string;
  accentHex: string;
  recommendedImageModel: string;
  recommendedVideoModel: string;
  cameraBodyId: string;
  lensId: string;
  focalMm: string;
  colorGradeId: string;
  cameraMoveId: string;
  slots: TrendSlotField[];
  promptTemplate: string;
  motionPromptAddon: string;
  negativePrompt: string;
  hookOverlayTemplate: string;
  hashtags: string[];
  previewR2Key?: string;
  previewVideoR2Key?: string;
  motionClass?: string;
  isCustom?: boolean;
}

export interface CompiledTrendPackage {
  trendId: string;
  trendName: string;
  outputMode: "image" | "video";
  aspectRatio: string;
  positivePrompt: string;
  negativePrompt: string;
  hookOverlay: string;
  socialCaption: string;
  hashtags: string[];
  recommendedModelId: string;
  cameraBodyId: string;
  lensId: string;
  focalMm: string;
  colorGradeId: string;
  cameraMoveId: string;
}

export const TREND_CATEGORIES: Array<{ id: string; label: string; description: string }> = [
  { id: "all", label: "All Trends", description: "All 18 viral image & video style formats" },
  { id: "peaking", label: "Peaking Now", description: "Fast-rising Shorts, Reels & TikTok formats" },
  { id: "video_vfx", label: "Video VFX", description: "Higgsfield / Pika / Kling camera & liquid physics" },
  { id: "image_styles", label: "Image Styles", description: "Collectible toy box, Ghibli, Y2K flash & key art" },
  { id: "social_character", label: "Social & Character", description: "Fan-cams, talking objects, time-travel & runway" },
  { id: "mythic_cinema", label: "Mythic Hooks", description: "First-person POV & colossal scale scroll-stoppers" },
  { id: "custom", label: "My Saved Trends", description: "Custom trends cloned from any reference clip" },
];

export const VIRAL_TRENDS: ViralTrendTemplate[] = [
  // ===== 1. VIRAL IMAGE STYLES (6) =====
  {
    id: "action-figure-blister-pack",
    name: "Collectible 3D Action Figure Blister Pack",
    category: "image_styles",
    modality: "combo",
    lifecycle: "peaking",
    badge: "Nano Toy Box · #1 Trend",
    platforms: ["Instagram", "TikTok", "Shorts"],
    defaultAspect: "9:16",
    hookRule2Sec: "Open on crisp studio lighting glinting across the sealed glossy blister packaging & tiny accessories.",
    tagline: "Turn any hero, creator, or pet into a sealed 3D retail vinyl action figure with custom accessories.",
    accentHex: "#D97706",
    recommendedImageModel: "openai-gpt-image-1",
    recommendedVideoModel: "higgsfield-cinema-4",
    cameraBodyId: "arri_alexa_65",
    lensId: "cooke_s4",
    focalMm: "50mm",
    colorGradeId: "valinor_gold",
    cameraMoveId: "dolly_push",
    slots: [
      { key: "subject", label: "Hero / Character", placeholder: "Viking warrior / fantasy archer / creator", defaultValue: "Black-armored Elven warrior Túrin in winged Dragon-helm" },
      { key: "accessories", label: "3 Molded Accessories", placeholder: "sword, compass, miniature scroll", defaultValue: "black runic broadsword, leather travel cloak, tiny glowing emerald jewel" },
      { key: "box_color", label: "Cardboard Header Theme", placeholder: "obsidian & brushed gold / neon synth", defaultValue: "obsidian matte black & brushed molten gold" },
    ],
    promptTemplate:
      "Studio macro product photograph of a hyper-detailed 3D collectible vinyl action figure depicting {subject}, sealed inside a transparent molded plastic blister retail pack mounted on a {box_color} cardboard backing card with embossed emblem typography, accompanied beside the figure by three neatly compartmentalized miniature molded accessories ({accessories}), soft studio rim reflections on cellophane plastic, clean tactile studio table surface, zero glare obscuring face.",
    motionPromptAddon:
      "Slow handheld studio macro orbital push-in as soft key-light specular gleam sweeps cleanly across the transparent blister shell.",
    negativePrompt: "flat 2D drawing, melted plastic, misspelled gibberish blocks, blurry hands, watermark",
    hookOverlayTemplate: "If {subject} dropped as a limited edition collectible",
    hashtags: ["#ActionFigureTrend", "#AIArt", "#ToyBoxChallenge", "#CharacterDesign"],
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/characters/series_canon/t_rin_turambar.jpg",
    motionClass: "mt-anim-sheen",
  },
  {
    id: "ghibli-painterly-anime",
    name: "Painterly Hand-Drawn Anime World Still",
    category: "image_styles",
    modality: "combo",
    lifecycle: "evergreen",
    badge: "Warm Nostalgia · Evergreen",
    platforms: ["Instagram", "TikTok", "YouTube"],
    defaultAspect: "16:9",
    hookRule2Sec: "Lush sunlit gouache clouds, swaying meadow grass, and heartfelt hand-inked character silhouettes.",
    tagline: "Transform any dramatic scene or travel snapshot into a warm, gouache-painted classic anime film frame.",
    accentHex: "#15803D",
    recommendedImageModel: "openai-gpt-image-1",
    recommendedVideoModel: "veo-3-1",
    cameraBodyId: "panavision_35mm",
    lensId: "vintage_anamorphic",
    focalMm: "35mm",
    colorGradeId: "valinor_gold",
    cameraMoveId: "static_tripod",
    slots: [
      { key: "subject", label: "Character / Scene Subject", placeholder: "young traveler carrying satchel", defaultValue: "silver-cloaked ranger resting on a mossy stone parapet" },
      { key: "setting", label: "Scenic Backdrop", placeholder: "cliffside coastal train / mountain valley", defaultValue: "sunlit green river valley beneath towering cumulus clouds and distant marble spires" },
      { key: "weather", label: "Sky & Light Mood", placeholder: "golden late afternoon / gentle drizzle", defaultValue: "warm golden late-afternoon breeze with drifting dandelion seeds" },
    ],
    promptTemplate:
      "Hand-drawn 1990s theatrical Japanese anime film still with rich traditional watercolor & gouache background painting, featuring {subject} overlooking {setting} during {weather}, crisp gentle ink outlines, expressive eyes, warm pastel highlights, luminous puffy cumulus clouds, authentic celluloid acetate texture, deeply nostalgic cozy atmosphere.",
    motionPromptAddon:
      "Gentle storybook wind rustling wildflower grass and cloak fabric slowly while high cumulus clouds drift imperceptibly across the painted sky.",
    negativePrompt: "3D CGI plastic, harsh neon, photorealistic pores, modern smartphone UI, watermark",
    hookOverlayTemplate: "{subject} — reimagined in timeless hand-painted cinema",
    hashtags: ["#PainterlyAnime", "#AnimeAesthetic", "#ComfortVisuals", "#AIDirector"],
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/doriath.jpg",
    previewVideoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_01_doriath_starlight.mp4",
    motionClass: "mt-anim-pan",
  },
  {
    id: "y2k-disposable-flash",
    name: "Y2K Disposable Flash & 90s Camcorder Candid",
    category: "image_styles",
    modality: "combo",
    lifecycle: "peaking",
    badge: "Anti-Plastic Realism",
    platforms: ["TikTok", "Instagram"],
    defaultAspect: "9:16",
    hookRule2Sec: "Immediate direct xenomorph-bright camera flash, subtle motion blur, and nostalgic 2002 snapshot grain.",
    tagline: "Beat 'glossy AI skin' with authentic 35mm disposable-flash candid textures, red-eye shadows & warmth.",
    accentHex: "#C24127",
    recommendedImageModel: "flux-kontext-pro",
    recommendedVideoModel: "kling-2-6-master",
    cameraBodyId: "bolex_16mm",
    lensId: "vintage_anamorphic",
    focalMm: "28mm",
    colorGradeId: "kodak_2383",
    cameraMoveId: "handheld_combat",
    slots: [
      { key: "subject", label: "Subject in Snapshot", placeholder: "two medieval knights at diner / friend laughing", defaultValue: "young shieldmaiden and bard laughing beside an old oak tavern fireplace" },
      { key: "era_props", label: "Candid Era Details", placeholder: "wooden table, pewter mugs, warm lanterns", defaultValue: "wooden bench, carved tankards, cluttered cozy stone hearth" },
      { key: "film_stock", label: "Camera / Stock Feel", placeholder: "Kodak FunSaver / 2001 MiniDV", defaultValue: "Kodak Gold 400 point-and-shoot direct xenons-flash film" },
    ],
    promptTemplate:
      "Unposed behind-the-scenes candid photograph of {subject} inside {era_props}, captured on {film_stock}, direct on-camera flash casting crisp hard shadow behind subjects, natural unretouched skin texture, slight accidental motion softness at edges, subtle orange light leak along frame border, authentic 2002 photo album snapshot aesthetic.",
    motionPromptAddon:
      "Natural organic 35mm camcorder micro-handshake, quick laugh and glance back toward camera lens with subtle flash flicker.",
    negativePrompt: "CGI 3D render, overly airbrushed model skin, symmetrical studio fashion lighting, watermark",
    hookOverlayTemplate: "Found footage on a disposable camera from 2001",
    hashtags: ["#Y2KAesthetic", "#FilmCamera", "#CandidAI", "#NoPlasticAI"],
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/characters/series_canon/galadriel.jpg",
    motionClass: "mt-anim-snap",
  },
  {
    id: "gta6-keyart-loading-screen",
    name: "GTA Loading Screen Pop-Culture Key Art",
    category: "image_styles",
    modality: "image",
    lifecycle: "peaking",
    badge: "Viral Key Art · High CTR",
    platforms: ["Instagram", "TikTok", "YouTube"],
    defaultAspect: "1:1",
    hookRule2Sec: "High-contrast sunset palm/citadel silhouette, crisp cel-shaded brush ink, & unmistakable cover-art pose.",
    tagline: "Turn any character, squad, or historical saga into a bold, stylized triple-A video game loading screen.",
    accentHex: "#9333EA",
    recommendedImageModel: "ideogram-v3",
    recommendedVideoModel: "luma-ray-3",
    cameraBodyId: "red_v_raptor",
    lensId: "zeiss_master",
    focalMm: "35mm",
    colorGradeId: "cyber_teal_crimson",
    cameraMoveId: "dolly_push",
    slots: [
      { key: "subject", label: "Lead Character Pose", placeholder: "armored ranger leaning on black stallion", defaultValue: "armored ranger leaning calmly beside a saddled black warhorse adjusting leather gauntlets" },
      { key: "location", label: "Saturated Sunset Setting", placeholder: "neon harbor boardwalk / burning stone bridge", defaultValue: "palm-lined twilight coast merging with an ancient marble harbor citadel" },
      { key: "palette", label: "Key-Art Color Accent", placeholder: "magenta-orange tropical dusk / molten amber", defaultValue: "violet-magenta sunset dusk & warm electric coral rim-light" },
    ],
    promptTemplate:
      "Official stylized AAA open-world video game loading screen illustration of {subject} in foreground hero medium-wide pose overlooking {location}, bold graphic digital painterly brushwork with subtle halftone texture, crisp black ink edge highlights, {palette}, charismatic smirk, magazine cover clarity, zero illegible squiggles.",
    motionPromptAddon:
      "Parallax 2.5D Ken Burns foreground layer drift with windblown sparks rising cleanly across stylized sunset illustration.",
    negativePrompt: "muddy realism, blurry unfocused lines, messy anatomical extra fingers, watermark",
    hookOverlayTemplate: "Waiting for {location} to finish loading...",
    hashtags: ["#GTALoadingScreen", "#KeyArt", "#CharacterPoster", "#ViralArt"],
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/numenor.jpg",
    motionClass: "mt-anim-pan",
  },
  {
    id: "crimson-editorial-monochrome",
    name: "Crimson Monochrome High-Fashion Editorial",
    category: "image_styles",
    modality: "combo",
    lifecycle: "emerging",
    badge: "Red Aesthetic · Stop-Scroll",
    platforms: ["Instagram", "TikTok"],
    defaultAspect: "9:16",
    hookRule2Sec: "100% pure saturated carmine & crimson chiaroscuro backdrop engineered to pierce pastel social feeds.",
    tagline: "Ultra-high-contrast monochromatic crimson lighting with crisp 85mm shallow depth of field.",
    accentHex: "#B91C1C",
    recommendedImageModel: "imagen-4-ultra",
    recommendedVideoModel: "veo-3-1",
    cameraBodyId: "sony_venice_2",
    lensId: "cooke_s4",
    focalMm: "85mm",
    colorGradeId: "cyber_teal_crimson",
    cameraMoveId: "arc_reveal",
    slots: [
      { key: "subject", label: "Subject / Outfit", placeholder: "warrior queen in velvet crimson cloak", defaultValue: "regal Elven sorceress in structured dark scarlet silk coat with gold filigree clasps" },
      { key: "lighting", label: "Shadow Pattern", placeholder: "venetian blind slit / billowing red smoke", defaultValue: "sculpted angular spotlight cutting across swirling velvet-crimson studio haze" },
    ],
    promptTemplate:
      "Avant-garde Vogue editorial portrait of {subject} bathed entirely in deep monochrome scarlet and blood-crimson gel lighting against a pure obsidian-red cyclorama with {lighting}, shot on 85mm T/1.4 cinema prime lens, tack-sharp iris catchlight, tactile woven fabric grain, dramatic sculptural high-fashion pose.",
    motionPromptAddon:
      "Slow 85mm semicircular orbit arc as heavy silk drapes drift through glowing crimson volumetric smoke.",
    negativePrompt: "flat orange wash, washed out gray shadows, cartoon line art, watermark",
    hookOverlayTemplate: "Color-drenched monochrome intensity",
    hashtags: ["#RedAesthetic", "#EditorialPortrait", "#CinemaLook", "#DarkFashion"],
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/characters/series_canon/l_thien_tin_viel.jpg",
    motionClass: "mt-anim-orbit",
  },
  {
    id: "isometric-glass-cube-diorama",
    name: "Miniature World in a Glass Cube Diorama",
    category: "image_styles",
    modality: "combo",
    lifecycle: "peaking",
    badge: "Macro Tilt-Shift · Oddly Satisfying",
    platforms: ["Instagram", "TikTok", "Shorts"],
    defaultAspect: "1:1",
    hookRule2Sec: "Crisp cross-section cube floating on a dark table revealing tiny glowing rivers, fog & moving torches.",
    tagline: "Slice an entire city, fortress, or ecosystem into an ultra-tactile illuminated museum glass terrarium.",
    accentHex: "#0EA5E9",
    recommendedImageModel: "imagen-4-ultra",
    recommendedVideoModel: "seedance-2-5-pro",
    cameraBodyId: "arri_alexa_65",
    lensId: "macro_probe",
    focalMm: "50mm",
    colorGradeId: "chiaroscuro_amber",
    cameraMoveId: "dolly_push",
    slots: [
      { key: "world", label: "Inside the Cube", placeholder: "subterranean fortress of Nargothrond / rainy Tokyo alley", defaultValue: "subterranean carved stone fortress bridge spanning an underground bioluminescent waterfall" },
      { key: "tiny_life", label: "Tiny Living Details", placeholder: "torchbearers, glowing embers, mist", defaultValue: "microscopic torchbearers marching beneath carved dwarf arches with drifting teal mist" },
    ],
    promptTemplate:
      "Ultra-detailed tilt-shift macro photograph of a crystal-clear beveled museum glass cube resting on a dark walnut workbench, containing an entire living miniature cross-section of {world}, featuring geological soil layers at the cube base and {tiny_life}, soft overhead warm spot-lamp illuminating glass edges, tactile resin water ripples, razor-sharp 8K miniature model detail.",
    motionPromptAddon:
      "Subtle tilt-shift macro dolly approach as miniature torches flicker and tiny underground waterfalls cascade down rock striations inside the glass cube.",
    negativePrompt: "blurry low-poly geometry, messy distorted edges, flat illustration, watermark",
    hookOverlayTemplate: "An entire realm trapped inside 4 inches of museum glass",
    hashtags: ["#MiniatureWorld", "#TiltShift", "#DioramaArt", "#SatisfyingVisuals"],
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/nargothrond.jpg",
    motionClass: "mt-anim-push",
  },

  // ===== 2. VIRAL VIDEO VFX & CAMERA PHYSICS (5) =====
  {
    id: "cosmic-earth-zoom-out",
    name: "Cosmic Earth-Zoom Out (Higgsfield Signature)",
    category: "video_vfx",
    modality: "video",
    lifecycle: "peaking",
    badge: "Higgsfield VFX · Hyper-Viral",
    platforms: ["TikTok", "Reels", "Shorts"],
    defaultAspect: "9:16",
    hookRule2Sec: "Whip immediately backward from a tight eye close-up up through roof beams, clouds, and atmosphere!",
    tagline: "Continuous reverse hyper-zoom pulling from a single portrait eyeball all the way into high orbit.",
    accentHex: "#2563EB",
    recommendedImageModel: "flux-kontext-pro",
    recommendedVideoModel: "higgsfield-cinema-4",
    cameraBodyId: "arri_alexa_65",
    lensId: "anamorphic",
    focalMm: "14mm",
    colorGradeId: "chiaroscuro_amber",
    cameraMoveId: "cosmic_earth_zoom",
    slots: [
      { key: "subject", label: "Starting Ground Subject", placeholder: "lone warrior looking skyward on stone pier", defaultValue: "cloaked warrior looking upward on a misty mountain ridge" },
      { key: "landmark", label: "Mid-Altitude Landmark", placeholder: "snow-capped peaks & fjord / city skyline", defaultValue: "jagged volcanic mountain peaks, ancient fortress walls, and winding silver rivers" },
    ],
    promptTemplate:
      "Seamless hyper-speed continuous aerial pull-back beginning on a dramatic tight close-up of {subject}, rapidly accelerating upward vertically through swirling cloud banks to reveal sprawling {landmark} below, ascending seamlessly into the curving blue horizon of outer space.",
    motionPromptAddon:
      "Exponential velocity pull-back motion blur around clouds, zero cut transitions, continuous vertical zoom axis locked strictly on starting subject coordinate.",
    negativePrompt: "jump cuts, morphing terrain, jittery stop-motion, text banners, watermark",
    hookOverlayTemplate: "Zooming out from where nobody expected...",
    hashtags: ["#EarthZoom", "#VFXTrend", "#Higgsfield", "#CameraTrick"],
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/angband.jpg",
    previewVideoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_02_gates_of_angband.mp4",
    motionClass: "mt-anim-earthzoom",
  },
  {
    id: "bullet-time-360-orbit",
    name: "Frozen Bullet-Time 360° Matrix Orbit",
    category: "video_vfx",
    modality: "video",
    lifecycle: "peaking",
    badge: "360° Time-Freeze VFX",
    platforms: ["TikTok", "Reels", "Shorts"],
    defaultAspect: "9:16",
    hookRule2Sec: "Freeze shattered glass/sparks/rain in mid-air at frame 1 while the camera whips smoothly 360°.",
    tagline: "Time-slice camera rig spinning effortlessly around suspended action particles and mid-air drama.",
    accentHex: "#7C3AED",
    recommendedImageModel: "flux-kontext-pro",
    recommendedVideoModel: "kling-2-6-master",
    cameraBodyId: "red_v_raptor",
    lensId: "zeiss_master",
    focalMm: "24mm",
    colorGradeId: "bleach_bypass",
    cameraMoveId: "bullet_time",
    slots: [
      { key: "subject", label: "Frozen Action Centerpiece", placeholder: "swordsman mid-leap swinging blade", defaultValue: "leather-armored swordsman caught mid-parry deflecting glowing furnace embers" },
      { key: "particles", label: "Suspended Mid-Air Particles", placeholder: "raindrops & fiery cinders / shattered crystal", defaultValue: "hundreds of glistening raindrops and fiery molten embers hovering motionless in mid-air" },
    ],
    promptTemplate:
      "Cinema high-speed phantom camera bullet-time freeze frame centered on {subject} surrounded by {particles}, dramatic rim spotlighting, razor-sharp crisp silhouette with swirling atmospheric mist backlit behind the arc.",
    motionPromptAddon:
      "While foreground droplets and sparks remain almost frozen in time-slice suspension, the virtual Steadicam orbits swiftly 180–360 degrees around the subject with dynamic parallax depth.",
    negativePrompt: "stretching limbs, rubbery sword, static slide show, frame judder, watermark",
    hookOverlayTemplate: "1,000 FPS time-freeze in a single swipe",
    hashtags: ["#BulletTime", "#ActionVFX", "#AIStunts", "#KlingAI"],
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/ringil.jpg",
    previewVideoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_04_theft_of_silmaril.mp4",
    motionClass: "mt-anim-orbit",
  },
  {
    id: "molten-gold-liquid-morph",
    name: "Liquid Gold & Mercury Transformation Morph",
    category: "video_vfx",
    modality: "video",
    lifecycle: "peaking",
    badge: "Kling / PixVerse Morph",
    platforms: ["TikTok", "Instagram", "Shorts"],
    defaultAspect: "9:16",
    hookRule2Sec: "Shimmering liquid gold surges upward from feet to crown in the first 1.5 seconds.",
    tagline: "Seamless metallic liquid surge transforming stone, cloth, or portrait subjects into living gold or armor.",
    accentHex: "#D97706",
    recommendedImageModel: "flux-kontext-pro",
    recommendedVideoModel: "seedance-2-5-pro",
    cameraBodyId: "arri_alexa_65",
    lensId: "cooke_s4",
    focalMm: "50mm",
    colorGradeId: "valinor_gold",
    cameraMoveId: "dolly_push",
    slots: [
      { key: "subject", label: "Starting Subject", placeholder: "classic marble statue / warrior portrait", defaultValue: "chiseled grey marble statue standing inside a dark temple hall" },
      { key: "material", label: "Liquid Transformation Surface", placeholder: "molten mirror gold / liquid obsidian steel", defaultValue: "molten liquid 24k brushed gold and glowing forge embers" },
    ],
    promptTemplate:
      "Dramatic studio close-up portrait of {subject} engulfed smoothly by a cascading ripple of reflective {material} flowing upward over skin, fabric, and contours, catching specular candlelight highlights against an obsidian backdrop.",
    motionPromptAddon:
      "Seamless continuous surface tension flow wave sweeping upward as matte surface transforms organically into heavy liquid metal with subtle breathing inertia.",
    negativePrompt: "jarring dissolve cut, pixelated blocks, melted eye sockets, watermark",
    hookOverlayTemplate: "Midas touch VFX in real-time physics",
    hashtags: ["#LiquidGold", "#AIVFX", "#MorphTrend", "#3DPhysics"],
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/silmarils.jpg",
    previewVideoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_03_iron_crown_silmarils.mp4",
    motionClass: "mt-anim-sheen",
  },
  {
    id: "surreal-cake-inflate-physics",
    name: "Surreal Object Inflate / Cake-Slice VFX",
    category: "video_vfx",
    modality: "video",
    lifecycle: "peaking",
    badge: "Pikaffects Surreal Physics",
    platforms: ["TikTok", "Reels", "Shorts"],
    defaultAspect: "9:16",
    hookRule2Sec: "Break real-world material expectations immediately: metallic blade slices open to reveal sponge cake or inflates skyward.",
    tagline: "Playful hyper-real material subversion (Is It Cake / Balloon Inflate / Crumb Dissolve) built for shares.",
    accentHex: "#EC4899",
    recommendedImageModel: "openai-gpt-image-1",
    recommendedVideoModel: "runway-gen4-5",
    cameraBodyId: "sony_venice_2",
    lensId: "zeiss_master",
    focalMm: "50mm",
    colorGradeId: "kodak_2383",
    cameraMoveId: "static_tripod",
    slots: [
      { key: "object", label: "Everyday / Epic Object", placeholder: "dwarf battle helm / sneaker / obsidian crown", defaultValue: "ornate steel-and-gold Viking battle helmet resting on a banquet slab" },
      { key: "twist", label: "Surreal Physics Twist", placeholder: "cleanly sliced open as layered red velvet cake", defaultValue: "cleanly sliced in half by a shiny steel knife revealing fluffy vanilla sponge cake and raspberry jam layers inside" },
    ],
    promptTemplate:
      "Photorealistic 4K close-up tabletop studio video frame featuring a hyper-realistic {object} undergoing an unexpected surreal material reveal: {twist}, crisp shallow depth of field, natural kitchen/studio lighting catching crumbs and reflections.",
    motionPromptAddon:
      "Smooth steady knife cut followed by gentle lifting separation revealing realistic soft porous interior texture with subtle crumb physics.",
    negativePrompt: "glitch morphing soup, low quality webcam noise, blurry knife, watermark",
    hookOverlayTemplate: "Wait until the blade hits the edge...",
    hashtags: ["#IsItCake", "#Pikaffects", "#SurrealAI", "#SatisfyingLoop"],
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/iron_crown.jpg",
    motionClass: "mt-anim-snap",
  },
  {
    id: "fpv-impossible-flythrough",
    name: "Single-Take FPV Drone Impossible Gap Dive",
    category: "video_vfx",
    modality: "video",
    lifecycle: "evergreen",
    badge: "FPV One-Shot Thrill",
    platforms: ["YouTube", "Shorts", "Reels"],
    defaultAspect: "16:9",
    hookRule2Sec: "Zero slow build — immediately plunge down the cliffside crest through narrow rock/flame gaps.",
    tagline: "Adrenaline one-take cinema drone dive threading narrow arches, waterfalls, and firelight.",
    accentHex: "#EA580C",
    recommendedImageModel: "flux-kontext-pro",
    recommendedVideoModel: "veo-3-1",
    cameraBodyId: "red_v_raptor",
    lensId: "ultra_wide",
    focalMm: "14mm",
    colorGradeId: "chiaroscuro_amber",
    cameraMoveId: "fpv_dive",
    slots: [
      { key: "environment", label: "Threading Route", placeholder: "obsidian fortress spikes & roaring magma cascade", defaultValue: "crumbling granite viaduct arches suspended above a misty canyon waterfall" },
      { key: "climax_reveal", label: "Final Frame Payoff", placeholder: "slumbering golden dragon coiled on treasure horde", defaultValue: "towering bronze citadel gates glowing with roaring beacon fires" },
    ],
    promptTemplate:
      "Ultra-wide 14mm cinema FPV drone perspective diving forward at exhilarating speed through {environment}, wind-whipped mist and drifting embers streaking past frame edges before banking sharply upward toward {climax_reveal}.",
    motionPromptAddon:
      "Smooth stabilized high-velocity FPV roll-and-pitch dive banking through narrow stone gaps with authentic optical motion flow.",
    negativePrompt: "stuttering frame drops, warping buildings, slow static pan, watermark",
    hookOverlayTemplate: "Could a real cinema drone survive this gap?",
    hashtags: ["#FPVDrone", "#OneShotCinema", "#UnrealShots", "#Veo3"],
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/gondolin.jpg",
    previewVideoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_02_gates_of_angband.mp4",
    motionClass: "mt-anim-fpv",
  },

  // ===== 3. VIRAL SOCIAL & CHARACTER FORMATS (5) =====
  {
    id: "stadium-jumbotron-fancam",
    name: "Broadcast Jumbotron & Courtside Fan-Cam",
    category: "social_character",
    modality: "combo",
    lifecycle: "peaking",
    badge: "Live Broadcast Humor",
    platforms: ["TikTok", "Reels", "Shorts"],
    defaultAspect: "9:16",
    hookRule2Sec: "Authentic arena TV zoom snap with stadium floodlights, packed bleachers & instant comedic reaction.",
    tagline: "Drop any historical figure, fantasy hero, or pet straight onto a live stadium broadcast jumbotron.",
    accentHex: "#0284C7",
    recommendedImageModel: "flux-kontext-pro",
    recommendedVideoModel: "veo-3-1",
    cameraBodyId: "sony_venice_2",
    lensId: "zeiss_master",
    focalMm: "135mm",
    colorGradeId: "kodak_2383",
    cameraMoveId: "crash_zoom_in",
    slots: [
      { key: "subject", label: "Person / Hero on Jumbotron", placeholder: "armored knight eating nachos", defaultValue: "grim armored medieval king enthusiastically holding a giant cup of stadium popcorn" },
      { key: "venue", label: "Live Event Crowd", placeholder: "championship basketball arena / rock concert", defaultValue: "packed basketball arena jumbotron surrounded by cheering fans waving foam fingers" },
    ],
    promptTemplate:
      "Authentic broadcast television telephoto lens shot catching {subject} seated in the crowded lower bowl of {venue}, crisp stadium LED floodlights catching jersey and armor textures, genuine candid crowd faces laughing in soft bokeh foreground, crisp ENG broadcast camera color profile.",
    motionPromptAddon:
      "Sudden live broadcast crash-zoom snap locking onto subject who freezes mid-bite, notices themselves on the big screen, and gives a slow deadpan nod.",
    negativePrompt: "fake CGI crowd dolls, empty seats, clean fashion studio backdrop, watermark",
    hookOverlayTemplate: "POV: You check the Jumbotron in the 4th quarter",
    hashtags: ["#JumbotronTrend", "#FanCam", "#ComedyAI", "#LiveBroadcast"],
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/characters/series_canon/ar_pharaz_n_the_golden.jpg",
    motionClass: "mt-anim-snap",
  },
  {
    id: "deadpan-talking-pet-object",
    name: "Deadpan Talking Pet / Everyday Object Monologue",
    category: "social_character",
    modality: "video",
    lifecycle: "peaking",
    badge: "Monologue · High Shares",
    platforms: ["TikTok", "Reels", "Shorts"],
    defaultAspect: "9:16",
    hookRule2Sec: "Eye-level 50mm lock directly into camera lens with dry deadpan comedic delivery.",
    tagline: "Turn a stern cat, ancient sword, or morning espresso machine into a brutally honest deadpan host.",
    accentHex: "#0D9488",
    recommendedImageModel: "imagen-4-ultra",
    recommendedVideoModel: "minimax-hailuo-h3",
    cameraBodyId: "sony_venice_2",
    lensId: "cooke_s4",
    focalMm: "50mm",
    colorGradeId: "kodak_2383",
    cameraMoveId: "static_tripod",
    slots: [
      { key: "character", label: "Pet or Sentient Object", placeholder: "black Persian cat in tiny leather jacket", defaultValue: "grizzled scarred tavern hound wearing a miniature fur collar" },
      { key: "line", label: "Deadpan One-Liner Mood", placeholder: "judging your 3 AM decisions", defaultValue: "calmly judging your 2 AM productivity habits over warm candlelight" },
    ],
    promptTemplate:
      "Intimate eye-level 50mm cinematic close-up focusing squarely on {character} {line}, expressive nuanced blinking, crisp fur/surface micro-detail, warm ambient key light, uncluttered natural depth background.",
    motionPromptAddon:
      "Natural subtle lip-sync jawline articulation, skeptical eyebrow raise, slow blink and deadpan direct-to-lens gaze.",
    negativePrompt: "cartoon wide-open rubber mouth, jittering eyeballs, blurry nose, watermark",
    hookOverlayTemplate: "Listen carefully before you open another tab...",
    hashtags: ["#TalkingPet", "#DeadpanHumor", "#SyncLipsync", "#ReelsTrend"],
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/thumbnails/bridge5_bombadil_A.jpg",
    motionClass: "mt-anim-push",
  },
  {
    id: "time-travel-parallel-reunion",
    name: "Time-Travel Younger-Self Reunion Split",
    category: "social_character",
    modality: "combo",
    lifecycle: "peaking",
    badge: "Emotional Identity Lock",
    platforms: ["Instagram", "TikTok", "YouTube"],
    defaultAspect: "9:16",
    hookRule2Sec: "Shared eye-line and matching facial bone structure between younger and battle-tested older self.",
    tagline: "Pair the younger innocent era of a character/person alongside their battle-hardened older self.",
    accentHex: "#B45309",
    recommendedImageModel: "flux-kontext-multi",
    recommendedVideoModel: "kling-elements",
    cameraBodyId: "panavision_35mm",
    lensId: "cooke_s4",
    focalMm: "50mm",
    colorGradeId: "valinor_gold",
    cameraMoveId: "slow_dolly_pull",
    slots: [
      { key: "young_self", label: "Younger Era Self", placeholder: "hopeful young boy in woolen tunic", defaultValue: "hopeful eight-year-old child clutching a carved wooden practice sword under spring sunlight" },
      { key: "older_self", label: "Older Present / Battle Self", placeholder: "scarred black-armored warrior kneeling calmly", defaultValue: "weathered scarred hero in battle-worn black mail gently placing a hand on his younger self's shoulder" },
    ],
    promptTemplate:
      "Deeply emotional cinema two-shot portrait bringing together {young_self} and {older_self} standing side by side at golden hour in a quiet misty pine clearing, unmistakable shared facial likeness across ages, warm backlit amber halo, shallow cinema bokeh, heartfelt solemn expressions.",
    motionPromptAddon:
      "Older self exhales gently and offers a calm reassuring nod while younger self looks up in awe, golden dust motes drifting across lens.",
    negativePrompt: "mismatched faces, uncanny distorted hands, harsh flash lighting, watermark",
    hookOverlayTemplate: "What they would say if they met ten years apart",
    hashtags: ["#YoungerSelf", "#TimeTravelTrend", "#CharacterArc", "#EmotionalEdit"],
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/characters/series_canon/e_rendil_the_mariner.jpg",
    motionClass: "mt-anim-crane",
  },
  {
    id: "absurdist-creature-mashup",
    name: "70mm Wildlife-Doc Absurdist Creature Hybrid",
    category: "social_character",
    modality: "video",
    lifecycle: "peaking",
    badge: "Surreal Meme · Wildlife Cam",
    platforms: ["TikTok", "Shorts"],
    defaultAspect: "9:16",
    hookRule2Sec: "Treat an impossible creature mashup with solemn BBC Earth 70mm wildlife documentary gravity.",
    tagline: "The 'impossible hybrid creature' meme elevated with serious nature-documentary telephoto realism.",
    accentHex: "#4F46E5",
    recommendedImageModel: "imagen-4-ultra",
    recommendedVideoModel: "veo-3-1-fast",
    cameraBodyId: "red_v_raptor",
    lensId: "zeiss_master",
    focalMm: "135mm",
    colorGradeId: "kodak_2383",
    cameraMoveId: "low_tracking",
    slots: [
      { key: "hybrid", label: "Absurd Creature Combo", placeholder: "great white shark wearing chunky leather boots", defaultValue: "solemn owl with colossal curved bronze dragon horns sipping morning espresso" },
      { key: "habitat", label: "Natural Wildlife Setting", placeholder: "misty mossy forest log / wet rocky tidepool", defaultValue: "mist-drenched ancient mossy redwood branch at cold dawn" },
    ],
    promptTemplate:
      "Serious 70mm wildlife documentary telephoto lens footage observing {hybrid} calmly inside {habitat}, razor-sharp feather/scale detail, authentic damp forest mist, shallow background foliage compression, Attenborough-grade documentary cinematography.",
    motionPromptAddon:
      "Deadpan natural wildlife head tilt, deliberate slow blink, subtle morning mist drifting past moss and feathers.",
    negativePrompt: "plastic cartoon 3D toy, neon meme text clutter, rubbery anatomy, watermark",
    hookOverlayTemplate: "Rare footage spotted deep in the northern wilds",
    hashtags: ["#CreatureHybrid", "#WildlifeDoc", "#SurrealShorts", "#VeoFast"],
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/helcaraxe.jpg",
    motionClass: "mt-anim-pan",
  },
  {
    id: "luxury-runway-turnaround",
    name: "9:16 Armor & Fashion Slow-Motion Runway Walk",
    category: "social_character",
    modality: "video",
    lifecycle: "evergreen",
    badge: "Lookbook · Merch & Cosplay",
    platforms: ["Instagram", "TikTok", "Shorts"],
    defaultAspect: "9:16",
    hookRule2Sec: "Immediate rhythmic stride directly toward a low 50mm lens with crisp cape/fabric physics.",
    tagline: "Showcase merch, armor sets, robes, or outfits in dramatic 120fps luxury fashion runway motion.",
    accentHex: "#BE185D",
    recommendedImageModel: "flux-kontext-pro",
    recommendedVideoModel: "higgsfield-cinema-4",
    cameraBodyId: "sony_venice_2",
    lensId: "anamorphic",
    focalMm: "50mm",
    colorGradeId: "bleach_bypass",
    cameraMoveId: "dolly_pull",
    slots: [
      { key: "model", label: "Walker & Silhouette", placeholder: "tall warrior in matte black engraved cuirass", defaultValue: "commanding fantasy heroine striding in tailored obsidian leather & woven gold-thread mantle" },
      { key: "catwalk", label: "Runway Environment", placeholder: "mirror-black water aisle / candlelit marble hall", defaultValue: "wet obsidian stone catwalk reflecting towering torchlight columns and drifting cold floor fog" },
    ],
    promptTemplate:
      "Full-body luxury cinema runway photograph capturing {model} advancing confidently down {catwalk}, dramatic dual silver rim spotlights sculpting leather grain, gold thread embroidery, and flowing cloth drapes, razor-sharp fashion show framing.",
    motionPromptAddon:
      "Smooth 120fps slow-motion weighted runway stride straight toward camera as heavy cloak billows dramatically behind and water reflections shimmer underfoot.",
    negativePrompt: "moonwalking feet, rubbery bent knees, washed out lighting, watermark",
    hookOverlayTemplate: "Walk-out check before the siege",
    hashtags: ["#OutfitCheck", "#RunwayAI", "#CostumeDesign", "#DarkLuxury"],
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/characters/series_canon/fingolfin.jpg",
    motionClass: "mt-anim-crane",
  },

  // ===== 4. MYTHIC, BOOK & LORE HOOKS (2) =====
  {
    id: "dark-mythic-first-person-pov",
    name: "First-Person POV ('You Woke Up In...')",
    category: "mythic_cinema",
    modality: "video",
    lifecycle: "peaking",
    badge: "Story Hook · High Retention",
    platforms: ["TikTok", "Shorts", "Reels"],
    defaultAspect: "9:16",
    hookRule2Sec: "First-person hands/lantern view opening into rain-lashed medieval architecture for instant immersion.",
    tagline: "Classic 'POV: You woke up as a guard / ranger in...' format tailor-made for book lore channels.",
    accentHex: "#8A5E10",
    recommendedImageModel: "flux-kontext-pro",
    recommendedVideoModel: "local-mlx-ltx23",
    cameraBodyId: "arri_alexa_65",
    lensId: "ultra_wide",
    focalMm: "24mm",
    colorGradeId: "chiaroscuro_amber",
    cameraMoveId: "pov_handheld",
    slots: [
      { key: "realm", label: "Realm & Arrival Moment", placeholder: "rain-soaked battlements of Nargothrond", defaultValue: "torchlit granite bridge gates of Nargothrond while cold mist rises from the gorge below" },
      { key: "item_in_hand", label: "Held Item / Forearm Cue", placeholder: "iron lantern & rain-slick sword hilt", defaultValue: "gloved hand gripping a flickering wrought-iron lantern and cold steel hilt" },
    ],
    promptTemplate:
      "Immersive first-person POV 24mm wide-angle cinema shot looking past your own {item_in_hand} out across {realm}, rain droplets glistening on wet stone, ominous volcanic orange glow trembling on the distant horizon, chiaroscuro volumetric atmosphere.",
    motionPromptAddon:
      "Gentle natural first-person walking step forward with subtle handheld breathing sway, lantern flame casting shifting shadows over wet cobblestones.",
    negativePrompt: "floating detached hands, third-person back view, modern concrete, watermark",
    hookOverlayTemplate: "POV: You just took the night watch in {realm}",
    hashtags: ["#MythicPOV", "#FantasyLore", "#TolkienAesthetic", "#YouWokeUpIn"],
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/motion_guides/turin-glaurung-60s/kf_01.png",
    previewVideoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_02_gates_of_angband.mp4",
    motionClass: "mt-anim-pan",
  },
  {
    id: "colossal-scale-shock-hook",
    name: "2-Second Colossal Scale Shock Reveal",
    category: "mythic_cinema",
    modality: "combo",
    lifecycle: "evergreen",
    badge: "Megalophobia · Book Lore",
    platforms: ["YouTube", "Shorts", "Reels"],
    defaultAspect: "9:16",
    hookRule2Sec: "Tiny foreground figure silhouette dwarfed against a continent-sized shadow emerging from mist.",
    tagline: "Build awe in a single glance: pair extreme tiny human scale against mythic monsters or titans.",
    accentHex: "#DC2626",
    recommendedImageModel: "imagen-4-ultra",
    recommendedVideoModel: "local-rtx3090-ltx",
    cameraBodyId: "arri_alexa_65",
    lensId: "anamorphic",
    focalMm: "24mm",
    colorGradeId: "chiaroscuro_amber",
    cameraMoveId: "jib_crane_up",
    slots: [
      { key: "tiny_hero", label: "Tiny Foreground Hero", placeholder: "lone black-cloaked rider on narrow stone ridge", defaultValue: "tiny silhouette of a lone torch-bearing rider standing at the tip of a shattered basalt precipice" },
      { key: "leviathan", label: "Colossal Entity / Titan", placeholder: "wingless golden dragon Glaurung / iron colossus", defaultValue: "colossal wingless armored golden dragon head looming ten stories high out of subterranean ash and ember mist" },
    ],
    promptTemplate:
      "Monumental megalophobia fantasy cinema wide frame placing {tiny_hero} in crisp foreground rule-of-thirds, utterly dwarfed by {leviathan} rising silently out of deep chiaroscuro storm mist, glowing molten amber eyes piercing darkness, epic theatrical anamorphic scale.",
    motionPromptAddon:
      "Slow awe-inspiring crane rise upward revealing even greater colossal scale as deep chest-rumble ash and embers drift across the cavernous chasm.",
    negativePrompt: "same-size figures, cartoon proportions, flat bright fogless sky, watermark",
    hookOverlayTemplate: "When human scale disappears completely",
    hashtags: ["#Megalophobia", "#FantasyScale", "#ChroniclesOfArda", "#EpicCinema"],
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/characters/series_canon/glaurung.jpg",
    previewVideoR2Key: "showdowns/rtx3090_flux_3model_1797072806293/ltx_distilled_04_theft_of_silmaril.mp4",
    motionClass: "mt-anim-crane",
  },
];

function fillTemplate(tpl: string, values: Record<string, string>): string {
  return tpl.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, k) => values[k] ?? "");
}

export function compileViralTrend(params: {
  trend: ViralTrendTemplate;
  slotValues?: Record<string, string>;
  outputMode?: "image" | "video";
  aspectRatio?: string;
  characterName?: string;
  characterCue?: string;
  activeLoraTriggers?: string[];
}): CompiledTrendPackage {
  const { trend } = params;
  const outputMode: "image" | "video" =
    params.outputMode || (trend.modality === "image" ? "image" : "video");
  const aspectRatio = params.aspectRatio || trend.defaultAspect;

  const slotMap: Record<string, string> = {};
  for (const s of trend.slots) {
    const raw = (params.slotValues?.[s.key] || "").trim();
    slotMap[s.key] = raw || s.defaultValue;
  }

  let basePrompt = fillTemplate(trend.promptTemplate, slotMap);
  if (params.characterName?.trim()) {
    const cue = params.characterCue?.trim()
      ? `${params.characterName.trim()} (${params.characterCue.trim()})`
      : params.characterName.trim();
    basePrompt = `Featuring recurring character likeness: ${cue}. ${basePrompt}`;
  }
  if (params.activeLoraTriggers && params.activeLoraTriggers.length > 0) {
    basePrompt = `${params.activeLoraTriggers.join(", ")}, ${basePrompt}`;
  }
  if (outputMode === "video" && trend.motionPromptAddon.trim()) {
    basePrompt = `${basePrompt} Camera & Motion: ${trend.motionPromptAddon.trim()}`;
  }

  const hookOverlay = fillTemplate(trend.hookOverlayTemplate, slotMap).trim();
  const hashtags = trend.hashtags || ["#MovieTimeStudio", "#AIVideo"];
  const socialCaption = `${hookOverlay}\n\nCreated with ${trend.name} style (${aspectRatio}).\n${hashtags.join(" ")}`;

  return {
    trendId: trend.id,
    trendName: trend.name,
    outputMode,
    aspectRatio,
    positivePrompt: basePrompt.trim(),
    negativePrompt: trend.negativePrompt,
    hookOverlay,
    socialCaption,
    hashtags,
    recommendedModelId:
      outputMode === "image" ? trend.recommendedImageModel : trend.recommendedVideoModel,
    cameraBodyId: trend.cameraBodyId,
    lensId: trend.lensId,
    focalMm: trend.focalMm,
    colorGradeId: trend.colorGradeId,
    cameraMoveId: trend.cameraMoveId,
  };
}

export function cloneTrendFromDescription(input: {
  title?: string;
  referenceUrl?: string;
  description: string;
  modality?: TrendModality;
  defaultAspect?: "9:16" | "16:9" | "1:1" | "2.39:1";
}): ViralTrendTemplate {
  const cleanDesc = input.description.trim();
  const title = (input.title || "Custom Cloned Viral Trend").trim();
  const slug =
    "custom-" +
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 32) +
    "-" +
    Date.now().toString(36).slice(-4);
  const modality: TrendModality = input.modality || "combo";
  const defaultAspect = input.defaultAspect || "9:16";

  return {
    id: slug,
    name: title,
    category: "video_vfx",
    modality,
    lifecycle: "peaking",
    badge: "Cloned Custom Trend",
    platforms: ["TikTok", "Reels", "Shorts"],
    defaultAspect,
    hookRule2Sec: `Cloned hook formula${input.referenceUrl ? ` from ${input.referenceUrl}` : ""}: immediate subject reveal in first 2 seconds.`,
    tagline: cleanDesc.slice(0, 140),
    accentHex: "#C24127",
    recommendedImageModel: "flux-kontext-pro",
    recommendedVideoModel: "higgsfield-cinema-4",
    cameraBodyId: "arri_alexa_65",
    lensId: "anamorphic",
    focalMm: "35mm",
    colorGradeId: "chiaroscuro_amber",
    cameraMoveId: "dolly_push",
    slots: [
      { key: "subject", label: "Main Subject / Character", placeholder: "Your hero, product, or character", defaultValue: "heroic dark fantasy traveler" },
      { key: "setting_twist", label: "Environment / Visual Twist", placeholder: "Key visual setting or transformation", defaultValue: cleanDesc.slice(0, 110) },
      { key: "mood_lighting", label: "Lighting & Texture", placeholder: "Cinematic flash, golden hour, volumetric", defaultValue: "dramatic volumetric rim lighting, tactile film detail" },
    ],
    promptTemplate: `Trend style recreation (${title}): {subject} placed inside {setting_twist}, rendered with {mood_lighting}, sharp high-retention composition tailored for ${defaultAspect}. Original visual notes: ${cleanDesc}.`,
    motionPromptAddon: `Smooth cinematic camera motion matching cloned reference pacing (${cleanDesc.slice(0, 80)}).`,
    negativePrompt: "blurry, deformed anatomy, static boring framing, watermark",
    hookOverlayTemplate: `Trying the {subject} ${title} trend`,
    hashtags: ["#CustomTrend", "#AIVideo", "#Shorts"],
    previewR2Key: "projects/5c5af5a5-878c-466f-b648-4421502771f7/plates/nargothrond.jpg",
    motionClass: "mt-anim-push",
    isCustom: true,
  };
}
