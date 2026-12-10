"use client";

import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX, Sparkles, Flame, Music2 } from "lucide-react";

interface Ripple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
  color: string;
}

export function AinulindaleSynth() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscNodesRef = useRef<Array<{ osc: OscillatorNode; gain: GainNode }>>([]);

  const [audioOn, setAudioOn] = useState(false);
  const [theme1, setTheme1] = useState(true);
  const [theme2, setTheme2] = useState(false);
  const [theme3, setTheme3] = useState(true);
  const [discord, setDiscord] = useState(false);
  const [intensity, setIntensity] = useState(65);
  const ripplesRef = useRef<Ripple[]>([]);

  // Live refs for 60fps canvas loop
  const stateRef = useRef({ theme1, theme2, theme3, discord, intensity });
  stateRef.current = { theme1, theme2, theme3, discord, intensity };

  const stopAudio = () => {
    for (const node of oscNodesRef.current) {
      try {
        node.gain.gain.setTargetAtTime(0, audioCtxRef.current?.currentTime || 0, 0.08);
        node.osc.stop((audioCtxRef.current?.currentTime || 0) + 0.15);
      } catch {
        // ignore
      }
    }
    oscNodesRef.current = [];
  };

  const syncAudio = (active: boolean) => {
    stopAudio();
    if (!active) return;

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => null);
    }

    const masterGain = ctx.createGain();
    masterGain.gain.value = (intensity / 100) * 0.16;
    masterGain.connect(ctx.destination);

    const voices: Array<{ freq: number; type: OscillatorType; vol: number }> = [];
    if (theme1) {
      // First Theme: Warm D major fifths (D3, A3, D4)
      voices.push({ freq: 146.83, type: "sine", vol: 0.35 });
      voices.push({ freq: 220.0, type: "triangle", vol: 0.22 });
      voices.push({ freq: 293.66, type: "sine", vol: 0.18 });
    }
    if (theme2) {
      // Second Theme: Shimmering harmonic triad (F#4, A4, C#5)
      voices.push({ freq: 369.99, type: "sine", vol: 0.16 });
      voices.push({ freq: 440.0, type: "triangle", vol: 0.14 });
      voices.push({ freq: 554.37, type: "sine", vol: 0.1 });
    }
    if (theme3) {
      // Third Theme (Children of Ilúvatar): High crystalline silver-gold chime (E5, B4)
      voices.push({ freq: 493.88, type: "sine", vol: 0.12 });
      voices.push({ freq: 659.25, type: "sine", vol: 0.09 });
    }
    if (discord) {
      // Melkor's Discord: Deep rumbling tritone clash (G#2 + A2 sawtooth)
      voices.push({ freq: 103.83, type: "sawtooth", vol: 0.16 });
      voices.push({ freq: 110.0, type: "sawtooth", vol: 0.15 });
    }

    const created: Array<{ osc: OscillatorNode; gain: GainNode }> = [];
    for (const v of voices) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = v.type;
      osc.frequency.value = v.freq;
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(v.vol, ctx.currentTime + 0.35);
      osc.connect(g);
      g.connect(masterGain);
      osc.start();
      created.push({ osc, gain: g });
    }
    oscNodesRef.current = created;
  };

  useEffect(() => {
    syncAudio(audioOn);
    return () => stopAudio();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audioOn, theme1, theme2, theme3, discord, intensity]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let t = 0;
    let width = 760;
    let height = 300;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(rect.width, 300);
      height = Math.max(rect.height, 240);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const render = () => {
      t += 0.025;
      const st = stateRef.current;
      const ampScale = 0.45 + (st.intensity / 100) * 0.9;

      // Deep Void backdrop with subtle trail
      ctx.fillStyle = "rgba(8, 9, 14, 0.28)";
      ctx.fillRect(0, 0, width, height);

      // Flame Imperishable central core glow
      const coreR = 38 + Math.sin(t * 1.4) * 8 + (st.discord ? 14 : 0);
      const grad = ctx.createRadialGradient(width / 2, height / 2, 2, width / 2, height / 2, coreR * 3.1);
      grad.addColorStop(0, st.discord ? "rgba(239, 68, 68, 0.42)" : "rgba(232, 201, 122, 0.45)");
      grad.addColorStop(0.5, st.theme3 ? "rgba(147, 197, 253, 0.14)" : "rgba(200, 162, 83, 0.10)");
      grad.addColorStop(1, "rgba(8, 9, 14, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      const drawWave = (
        color: string,
        freq: number,
        amp: number,
        speed: number,
        lineWidth: number,
        jagged = false
      ) => {
        ctx.beginPath();
        for (let x = 0; x <= width; x += 4) {
          const norm = x / width;
          const env = Math.sin(norm * Math.PI);
          let yOff = Math.sin(norm * Math.PI * freq + t * speed) * amp * ampScale * env;
          if (jagged) {
            yOff += Math.sin(norm * Math.PI * 22 - t * 5.2) * (amp * 0.35 * ampScale) * env;
          }
          const y = height / 2 + yOff;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      };

      if (st.theme1) {
        drawWave("rgba(232, 201, 122, 0.85)", 3, 44, 1.4, 2.4);
        drawWave("rgba(200, 162, 83, 0.35)", 5, 24, -1.0, 1.2);
      }
      if (st.theme2) {
        drawWave("rgba(52, 211, 153, 0.72)", 6, 36, 2.1, 1.9);
      }
      if (st.theme3) {
        drawWave("rgba(147, 197, 253, 0.85)", 9, 28, -2.5, 1.7);
      }
      if (st.discord) {
        drawWave("rgba(239, 68, 68, 0.88)", 4.5, 58, 3.6, 2.6, true);
        drawWave("rgba(249, 115, 22, 0.52)", 8, 34, -4.1, 1.4, true);
      }

      // Click-spawned star-birth ripples ("Eä!")
      const nextRipples: Ripple[] = [];
      for (const rp of ripplesRef.current) {
        rp.r += 2.6;
        rp.alpha *= 0.965;
        if (rp.alpha > 0.03 && rp.r < rp.maxR) {
          ctx.beginPath();
          ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
          ctx.strokeStyle = rp.color.replace("ALPHA", rp.alpha.toFixed(2));
          ctx.lineWidth = 1.6;
          ctx.stroke();
          nextRipples.push(rp);
        }
      }
      ripplesRef.current = nextRipples;

      raf = window.requestAnimationFrame(render);
    };

    render();
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    ripplesRef.current.push({
      x,
      y,
      r: 4,
      maxR: 130,
      alpha: 0.9,
      color: discord ? "rgba(239, 68, 68, ALPHA)" : "rgba(232, 201, 122, ALPHA)",
    });

    if (audioOn && audioCtxRef.current) {
      const ctx = audioCtxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
      osc.type = "sine";
      osc.frequency.value = pentatonic[Math.floor((x / rect.width) * pentatonic.length) % pentatonic.length];
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.95);
    }
  };

  const activeNarration = discord
    ? "Melkor weaves loud, repetitive tritone discord — striving to drown the harmony until Eru raises the Third Theme."
    : theme3
      ? "The Third Theme rises soft, deep, and sorrowful — conceiving the Children of Ilúvatar (Elves & Men) whom no discord can conquer."
      : theme2
        ? "The Second Theme answers chaos with cosmic architecture, shaping sea, mountain, and starlight."
        : "The First Theme echoes through the Timeless Halls before time itself begins.";

  return (
    <div className="overflow-hidden rounded-2xl border border-[#252836] bg-[#12141B] shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252836] px-5 py-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#C8A253]">
            <Music2 className="h-3.5 w-3.5" />
            Interactive Motion Graphic · Ainulindalë
          </div>
          <h3 className="font-serif-display mt-0.5 text-xl font-bold text-[#F4EFE6]">
            The Music of the Ainur — Live Creation Synthesizer
          </h3>
        </div>

        <button
          type="button"
          onClick={() => setAudioOn((v) => !v)}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            audioOn
              ? "bg-[#C8A253] text-[#0B0C10] hover:bg-[#E8C97A]"
              : "border border-[#C8A253]/60 bg-[#1B1E2A] text-[#E8C97A] hover:bg-[#252A3C]"
          }`}
        >
          {audioOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          {audioOn ? "Sound Playing (Mute)" : "Enable Harmonic Audio"}
        </button>
      </div>

      <div className="relative h-64 w-full cursor-crosshair bg-[#08090E] md:h-72">
        <canvas ref={canvasRef} onClick={handleCanvasClick} className="h-full w-full" />
        <div className="pointer-events-none absolute bottom-3 left-4 right-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#BEB9AF]">
          <span className="rounded-lg bg-[#0B0C10]/80 px-2.5 py-1 backdrop-blur-sm">{activeNarration}</span>
          <span className="rounded-lg bg-[#0B0C10]/80 px-2.5 py-1 text-[#E8C97A] backdrop-blur-sm">
            ✦ Click anywhere in the Void to spark stars (&ldquo;Eä!&rdquo;)
          </span>
        </div>
      </div>

      <div className="grid gap-3 border-t border-[#252836] bg-[#0F1118] p-4 sm:grid-cols-2 lg:grid-cols-5">
        <button
          type="button"
          onClick={() => setTheme1((v) => !v)}
          className={`rounded-xl border px-3 py-2.5 text-left text-xs transition ${
            theme1
              ? "border-[#E8C97A] bg-[#E8C97A]/15 text-[#F4EFE6]"
              : "border-[#252836] bg-[#141720] text-[#8F8B82]"
          }`}
        >
          <div className="font-bold text-[#E8C97A]">First Theme</div>
          <div className="mt-0.5 text-[11px]">Eru&apos;s Golden Creation</div>
        </button>

        <button
          type="button"
          onClick={() => setTheme2((v) => !v)}
          className={`rounded-xl border px-3 py-2.5 text-left text-xs transition ${
            theme2
              ? "border-emerald-400 bg-emerald-400/15 text-[#F4EFE6]"
              : "border-[#252836] bg-[#141720] text-[#8F8B82]"
          }`}
        >
          <div className="font-bold text-emerald-300">Second Theme</div>
          <div className="mt-0.5 text-[11px]">Cosmic Counterpoint</div>
        </button>

        <button
          type="button"
          onClick={() => setTheme3((v) => !v)}
          className={`rounded-xl border px-3 py-2.5 text-left text-xs transition ${
            theme3
              ? "border-sky-400 bg-sky-400/15 text-[#F4EFE6]"
              : "border-[#252836] bg-[#141720] text-[#8F8B82]"
          }`}
        >
          <div className="inline-flex items-center gap-1 font-bold text-sky-300">
            <Sparkles className="h-3 w-3" /> Third Theme
          </div>
          <div className="mt-0.5 text-[11px]">Children of Ilúvatar</div>
        </button>

        <button
          type="button"
          onClick={() => setDiscord((v) => !v)}
          className={`rounded-xl border px-3 py-2.5 text-left text-xs transition ${
            discord
              ? "border-red-500 bg-red-500/20 text-red-100"
              : "border-[#252836] bg-[#141720] text-[#8F8B82]"
          }`}
        >
          <div className="inline-flex items-center gap-1 font-bold text-red-400">
            <Flame className="h-3 w-3" /> Melkor&apos;s Discord
          </div>
          <div className="mt-0.5 text-[11px]">Add Chaos &amp; Storm</div>
        </button>

        <div className="flex flex-col justify-center rounded-xl border border-[#252836] bg-[#141720] px-3 py-2">
          <div className="flex items-center justify-between text-[11px] text-[#A6A298]">
            <span>Resonance</span>
            <span className="font-bold text-[#E8C97A]">{intensity}%</span>
          </div>
          <input
            type="range"
            min={20}
            max={100}
            value={intensity}
            onChange={(e) => setIntensity(Number(e.target.value))}
            className="mt-1.5 accent-[#C8A253]"
          />
        </div>
      </div>
    </div>
  );
}
