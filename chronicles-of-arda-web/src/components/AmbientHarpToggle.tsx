"use client";

import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

/**
 * Optional atmospheric Valinor harp/cello soundscape synthesized purely via Web Audio API.
 * Starts muted by default; one click immerses the visitor in warm D-Dorian starlight harmonics.
 */
export function AmbientHarpToggle() {
  const [playing, setPlaying] = useState(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);
  const droneRef = useRef<Array<{ osc: OscillatorNode; gain: GainNode }>>([]);

  const stop = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const ctx = ctxRef.current;
    for (const d of droneRef.current) {
      try {
        if (ctx) {
          d.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2);
          d.osc.stop(ctx.currentTime + 0.35);
        } else {
          d.osc.stop();
        }
      } catch {
        // ignore
      }
    }
    droneRef.current = [];
  };

  const start = () => {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!ctxRef.current) ctxRef.current = new AudioCtx();
    const ctx = ctxRef.current;
    if (ctx.state === "suspended") ctx.resume().catch(() => null);

    // Warm low Valinor cello fifths (D2 + A2)
    const master = ctx.createGain();
    master.gain.value = 0.08;
    master.connect(ctx.destination);

    const droneFreqs = [73.42, 110.0, 146.83];
    const nodes: Array<{ osc: OscillatorNode; gain: GainNode }> = [];
    for (const f of droneFreqs) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(f < 100 ? 0.35 : 0.14, ctx.currentTime + 1.2);
      osc.connect(g);
      g.connect(master);
      osc.start();
      nodes.push({ osc, gain: g });
    }
    droneRef.current = nodes;

    // Occasional soft Elven harp arpeggio notes in D Dorian
    const harpScale = [293.66, 329.63, 349.23, 440.0, 523.25, 587.33, 659.25];
    const pluck = () => {
      if (!ctxRef.current) return;
      const c = ctxRef.current;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = "triangle";
      osc.frequency.value = harpScale[Math.floor(Math.random() * harpScale.length)];
      g.gain.setValueAtTime(0.0001, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.045, c.currentTime + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 2.8);
      osc.connect(g);
      g.connect(c.destination);
      osc.start();
      osc.stop(c.currentTime + 2.9);
    };
    pluck();
    timerRef.current = window.setInterval(pluck, 2600);
  };

  useEffect(() => {
    if (playing) start();
    else stop();
    return () => stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);

  return (
    <button
      type="button"
      onClick={() => setPlaying((v) => !v)}
      title={playing ? "Mute Valinor ambient harp" : "Play ambient Music of Arda"}
      aria-label={playing ? "Mute ambient music" : "Play ambient music"}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-medium transition ${
        playing
          ? "border-[#C8A15A] bg-[#C8A15A]/15 text-[#E7CA88]"
          : "border-[#2C261D] bg-[#110F0C] text-[#9A9080] hover:border-[#C8A15A]/60 hover:text-[#E7CA88]"
      }`}
    >
      {playing ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
      <span className="hidden 2xl:inline">{playing ? "Music On" : "Ambience"}</span>
    </button>
  );
}
