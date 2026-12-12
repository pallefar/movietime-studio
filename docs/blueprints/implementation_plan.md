# MovieTime Studio — Implementation Plan

A local web-based **Book-to-Movie-Series Studio** powered by a pluggable **MCP Client + Gemini/Veo Provider**, a **Full Continuity Bible** for visual & voice consistency, a **stage-gated production pipeline**, a **multi-track NLE timeline editor**, and **FFmpeg rendering**.

---

## System Architecture

```mermaid
flowchart LR
    Book["Book Input\n(EPUB / PDF / DOCX / TXT / MD)"] --> Ingest["1. Book Ingest\n& Chapter Mapper"]
    Ingest --> Bible["2. Series Bible\n& Scripts"]
    Bible --> Continuity["3. Continuity Bible\n(Characters, Locations, Props, Voices)"]
    Continuity --> Storyboard["4. Scene & Shot\nStoryboard"]
    Storyboard --> Prod["5. Production Queue\n(Video, TTS, SRT, Proxies)"]
    Prod --> NLE["6. Multi-Track NLE\nTimeline Studio"]
    NLE --> Export["FFmpeg Render\n(MP4 + SRT/VTT)"]

    subgraph Providers["Pluggable AI & MCP Layer"]
        MCP["MCP Client Manager\n(stdio / HTTP-SSE Servers)"]
        Gemini["Built-in Gemini / Veo\nAdapter (@google/genai)"]
        Mock["Local Studio Mock\n(FFmpeg Test Media)"]
    end

    Bible -.-> Providers
    Continuity -.-> Providers
    Storyboard -.-> Providers
    Prod -.-> Providers

    subgraph Storage["Local Storage"]
        DB["SQLite (node:sqlite)\ndata/movietime.db"]
        Disk["Media Assets & Proxies\ndata/projects/<id>/"]
    end
```

---

## Tech Stack

- **Frontend**: Next.js (App Router), React 19, TypeScript, Tailwind CSS, Lucide Icons — styled as a dark pro-grade NLE studio.
- **Backend**: Next.js Route Handlers + modular Node/TypeScript services (`src/lib/`).
- **Database & Assets**:
  - Built-in Node 24 `node:sqlite` (`DatabaseSync`) — zero native C++ build friction, stored at `data/movietime.db`.
  - Project media (uploaded books, character turnaround sheets, storyboard plates, generated video clips, 720p proxy clips, TTS audio, exports) stored cleanly under `data/projects/<projectId>/`.
- **Book Parsers**:
  - `pdf-parse` (PDF), `jszip` + XML parser (EPUB & DOCX), native UTF-8 parser (TXT & Markdown) + chapter auto-detection heuristic/AI fallback for unformatted text.
- **AI & MCP Integration**:
  - `@modelcontextprotocol/sdk` for connecting to external MCP servers (stdio or Streamable HTTP / SSE), discovering tools, and invoking mapped generation tools.
  - `@google/genai` for direct Gemini (text/script/vision/TTS), Imagen (reference sheets & storyboards), and Veo (video generation), with configurable model IDs in Settings (so you can target `gemini-4-neon`, `veo-3`, or any custom model ID).
  - **Built-in Studio Mock Mode** (default when no API key/MCP is configured) that generates real playable MP4 clips & WAV audio via FFmpeg so every stage and the NLE timeline can be tested immediately.
- **Video Processing & Export**:
  - `ffmpeg-static` + `ffprobe-static` (with automatic system `ffmpeg` detection if installed) for proxy transcoding, audio mixing, subtitle burn-in, and final H.264/AAC MP4 export.

---

## Core Modules & File Layout

```text
/Users/te451223/Downloads/movie time/
├── package.json
├── next.config.ts
├── data/                         # Runtime SQLite DB & project media (gitignored)
└── src/
    ├── app/
    │   ├── layout.tsx            # Studio shell, dark theme, fonts
    │   ├── page.tsx              # Project Dashboard (create/open/import book)
    │   ├── projects/[id]/page.tsx# Main 6-Stage Studio Workspace
    │   └── api/
    │       ├── projects/         # CRUD, book upload & chapter parsing
    │       ├── pipeline/         # Series Bible, Continuity, Storyboard, Production jobs
    │       ├── timeline/         # Timeline state, auto-assemble, clip ops
    │       ├── export/           # FFmpeg render jobs & download stream
    │       ├── media/            # Local media & proxy range-streaming endpoint
    │       └── providers/        # Gemini settings & MCP server connect/discover/test
    ├── lib/
    │   ├── db.ts                 # SQLite schema & typed repositories
    │   ├── book-parser.ts        # EPUB, PDF, DOCX, TXT, MD + chapter detection
    │   ├── providers/
    │   │   ├── types.ts          # Capability interfaces (text, image, video, tts)
    │   │   ├── mcp-client.ts     # MCP server connection manager & tool caller
    │   │   ├── gemini-provider.ts# Direct Gemini / Imagen / Veo adapter
    │   │   ├── mock-provider.ts  # Deterministic FFmpeg-backed local studio simulator
    │   │   └── router.ts         # Routes each capability to MCP, Gemini, or Mock
    │   ├── continuity.ts         # Prompt DNA compiler (injects Character + Location + Prop + Style)
    │   ├── ffmpeg.ts             # Proxy generator, clip concat, multi-track audio mix, SRT/burn-in
    │   └── timeline-utils.ts     # Trim, split/razor, ripple delete, snap, SRT/VTT generator
    └── components/
        ├── StudioShell.tsx       # Top stage bar, project header, Provider/MCP Settings modal
        ├── stages/
        │   ├── BookIngestStage.tsx
        │   ├── SeriesBibleStage.tsx
        │   ├── ContinuityBibleStage.tsx
        │   ├── StoryboardStage.tsx
        │   ├── ProductionQueueStage.tsx
        │   └── TimelineEditorStage.tsx
        ├── timeline/
        │   ├── PreviewMonitor.tsx# Synced video + multi-track audio + live subtitle overlay
        │   ├── TimelineCanvas.tsx# Multi-track NLE (V1, V2, A1 Dialogue, A2 SFX, A3 Music, T1 Subs)
        │   ├── ClipInspector.tsx # Clip trim, volume, opacity, speed, fade, shot link
        │   └── ExportModal.tsx   # Resolution, bitrate, subtitle mode, live render progress
        └── settings/
            └── ProviderSettingsModal.tsx # Gemini API/Model config + MCP server registry & tool mapping
```

---

## Stage-by-Stage Feature Breakdown

1. **Book Ingest & Chapter Mapper**
   - Upload EPUB, PDF, DOCX, TXT, MD or paste raw text.
   - Extracts chapters automatically (TOC/headings or smart chapter-boundary detection for unformatted books), shows word counts, and generates rolling chapter summaries for long novels.
2. **Series Bible & Episode Planner**
   - Breaks the book into Episodes → Scenes with target duration, visual style guide, aspect ratio (`16:9`, `2.39:1`, `9:16`), and full editable screenplays (action, dialogue, SFX, music cues).
3. **Full Continuity Bible**
   - **Characters**: Name, role, locked **Prompt DNA**, **Voice Profile** (voice ID, tone, speed), and **Multi-Angle Reference Sheet** (Front, 3/4, Profile, Expressions) with lock/regenerate controls.
   - **Locations & Props**: Visual reference plates + lighting/color DNA.
   - **Global Style Guide**: Cinematography, lens, palette, and lighting rules automatically compiled into every shot prompt.
4. **Scene Storyboard & Shot Breakdown**
   - Breaks each scene into numbered Shots (shot size, camera move, duration, tagged Characters/Location/Props, dialogue lines).
   - Generates **Storyboard Keyframe Plates** using the Continuity Bible before video rendering.
5. **Production Queue (Video, Voice & Subtitles)**
   - Runs shot-by-shot or batch generation for **Video Clips**, **Per-Character TTS Dialogue**, and **Auto-Timed SRT/VTT Subtitles**.
   - Automatically builds lightweight **720p Proxy Clips** via FFmpeg for smooth timeline scrubbing.
6. **Multi-Track NLE Timeline & Export**
   - Dedicated tracks: `V1 Main Video`, `V2 Overlay/B-Roll`, `A1 Dialogue`, `A2 SFX`, `A3 Music`, `T1 Subtitles`.
   - Core NLE tools: **Select (`V`)**, **Razor/Split (`C`)**, **Edge Trim**, **Ripple Delete**, **Magnetic Snap (`S`)**, **Zoom**, **Track Mute/Solo/Lock**, **Spacebar / J-K-L playback**, and **One-Click Auto-Assemble** from approved episode assets.
   - **FFmpeg Export**: Renders final stitched H.264 MP4 (720p / 1080p / 4K) with mixed audio tracks, optional burned-in subtitles, and downloadable `.srt` / `.vtt` files.

---

## Verification Plan

1. **Build & Type Verification**: Run `npm run typecheck` and `npm run build` with zero errors.
2. **Backend & FFmpeg Integration Test**:
   - Upload a sample multi-chapter book (`.txt` and `.md`), run the full 6-stage pipeline in Mock mode, verify SQLite persistence, FFmpeg proxy generation, timeline auto-assembly, razor/trim/ripple edits, and real MP4 + SRT export verified with `ffprobe`.
3. **Browser UI Verification**:
   - Start the local dev server, open in the browser, walk through all 6 stages (Ingest → Series Bible → Continuity Bible → Storyboard → Production Queue → Multi-Track NLE Timeline), test playback/scrubbing, split/trim/snap tools, and open the MCP & Gemini Provider Settings modal.
