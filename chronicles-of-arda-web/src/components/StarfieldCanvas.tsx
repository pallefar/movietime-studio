"use client";

import { useEffect, useRef } from "react";

interface StarfieldCanvasProps {
  density?: number;
  className?: string;
}

interface Star {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  speed: number;
  tint: "gold" | "silver" | "ivory";
}

export function StarfieldCanvas({ density = 88, className = "" }: StarfieldCanvasProps) {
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

    const stars: Star[] = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(rect.width, 320);
      height = Math.max(rect.height, 260);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (stars.length === 0) {
        const tints: Array<Star["tint"]> = ["gold", "gold", "silver", "ivory"];
        for (let i = 0; i < density; i++) {
          stars.push({
            x: Math.random() * width,
            y: Math.random() * height,
            r: 0.7 + Math.random() * 1.9,
            vx: (Math.random() - 0.5) * 0.18,
            vy: -0.04 - Math.random() * 0.16,
            phase: Math.random() * Math.PI * 2,
            speed: 0.012 + Math.random() * 0.025,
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

      // Two Trees subtle ambient aura (Laurelin gold on left, Telperion silver on right)
      const g1 = ctx.createRadialGradient(width * 0.22, height * 0.35, 10, width * 0.22, height * 0.35, width * 0.45);
      g1.addColorStop(0, "rgba(232, 201, 122, 0.11)");
      g1.addColorStop(1, "rgba(11, 12, 16, 0)");
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, width, height);

      const g2 = ctx.createRadialGradient(width * 0.78, height * 0.3, 10, width * 0.78, height * 0.3, width * 0.42);
      g2.addColorStop(0, "rgba(147, 197, 253, 0.09)");
      g2.addColorStop(1, "rgba(11, 12, 16, 0)");
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, width, height);

      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        if (!reducedMotion) {
          s.phase += s.speed;
          s.x += s.vx;
          s.y += s.vy;
          if (s.y < -10) {
            s.y = height + 10;
            s.x = Math.random() * width;
          }
          if (s.x < -10) s.x = width + 10;
          if (s.x > width + 10) s.x = -10;
        }

        const alpha = 0.28 + 0.62 * (0.5 + 0.5 * Math.sin(s.phase));
        const dx = pointerX - s.x;
        const dy = pointerY - s.y;
        const dist = Math.hypot(dx, dy);

        // Subtle constellation filaments near pointer
        if (dist < 135) {
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(pointerX, pointerY);
          ctx.strokeStyle = `rgba(232, 201, 122, ${(1 - dist / 135) * 0.22})`;
          ctx.lineWidth = 0.7;
          ctx.stroke();
        }

        const fill =
          s.tint === "gold"
            ? `rgba(232, 201, 122, ${alpha})`
            : s.tint === "silver"
              ? `rgba(186, 220, 255, ${alpha})`
              : `rgba(244, 239, 230, ${alpha * 0.9})`;

        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();

        if (s.r > 1.75) {
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * 2.8, 0, Math.PI * 2);
          ctx.fillStyle =
            s.tint === "silver"
              ? `rgba(147, 197, 253, ${alpha * 0.12})`
              : `rgba(232, 201, 122, ${alpha * 0.14})`;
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
