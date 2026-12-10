"use client";

import { useEffect, useRef } from "react";

interface StarfieldCanvasProps {
  density?: number;
  className?: string;
}

interface Mote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  speed: number;
  tint: "laurelin" | "telperion" | "ember";
}

export function StarfieldCanvas({ density = 76, className = "" }: StarfieldCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;
    let width = 0;
    let height = 0;
    let pointerX = -999;
    let pointerY = -999;

    const motes: Mote[] = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(rect.width, 320);
      height = Math.max(rect.height, 260);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (motes.length === 0) {
        const tints: Array<Mote["tint"]> = ["laurelin", "laurelin", "telperion", "ember"];
        for (let i = 0; i < density; i++) {
          motes.push({
            x: Math.random() * width,
            y: Math.random() * height,
            r: 0.6 + Math.random() * 1.7,
            vx: (Math.random() - 0.5) * 0.14,
            vy: -0.05 - Math.random() * 0.15,
            phase: Math.random() * Math.PI * 2,
            speed: 0.01 + Math.random() * 0.02,
            tint: tints[i % tints.length],
          });
        }
      }
    };

    resize();
    window.addEventListener("resize", resize);

    const onMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointerX = e.clientX - rect.left;
      pointerY = e.clientY - rect.top;
    };
    const onLeave = () => {
      pointerX = -999;
      pointerY = -999;
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    canvas.addEventListener("mouseleave", onLeave);

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      // Warm candlelit Laurelin glow left + pale silver Telperion veil right
      const g1 = ctx.createRadialGradient(width * 0.25, height * 0.35, 10, width * 0.25, height * 0.35, width * 0.48);
      g1.addColorStop(0, "rgba(218, 175, 92, 0.13)");
      g1.addColorStop(1, "rgba(8, 7, 6, 0)");
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, width, height);

      const g2 = ctx.createRadialGradient(width * 0.78, height * 0.28, 10, width * 0.78, height * 0.28, width * 0.42);
      g2.addColorStop(0, "rgba(225, 224, 215, 0.07)");
      g2.addColorStop(1, "rgba(8, 7, 6, 0)");
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, width, height);

      for (const m of motes) {
        if (!reducedMotion) {
          m.phase += m.speed;
          m.x += m.vx + Math.sin(m.phase * 0.5) * 0.06;
          m.y += m.vy;
          if (m.y < -10) {
            m.y = height + 10;
            m.x = Math.random() * width;
          }
          if (m.x < -10) m.x = width + 10;
          if (m.x > width + 10) m.x = -10;
        }

        const alpha = 0.22 + 0.65 * (0.5 + 0.5 * Math.sin(m.phase));
        const dist = Math.hypot(pointerX - m.x, pointerY - m.y);

        if (dist < 130) {
          ctx.beginPath();
          ctx.moveTo(m.x, m.y);
          ctx.lineTo(pointerX, pointerY);
          ctx.strokeStyle = `rgba(231, 202, 136, ${(1 - dist / 130) * 0.2})`;
          ctx.lineWidth = 0.65;
          ctx.stroke();
        }

        const fill =
          m.tint === "laurelin"
            ? `rgba(231, 202, 136, ${alpha})`
            : m.tint === "telperion"
              ? `rgba(236, 232, 222, ${alpha * 0.85})`
              : `rgba(217, 134, 67, ${alpha * 0.75})`;

        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();

        if (m.r > 1.55) {
          ctx.beginPath();
          ctx.arc(m.x, m.y, m.r * 3.1, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(231, 202, 136, ${alpha * 0.11})`;
          ctx.fill();
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMove);
      canvas.removeEventListener("mouseleave", onLeave);
    };
  }, [density]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    />
  );
}
