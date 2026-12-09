'use client';

import React, { useEffect, useRef } from 'react';
import { getSpriteAtlas } from '../game/sprites';
import { HorrorEnemyKind } from '../game/types';

interface ScreamerOverlayProps {
  killerKind: HorrorEnemyKind;
  reducedIntensity: boolean;
  onComplete: () => void;
}

const SCREAMER_DURATION_MS = 1500;

export const ScreamerOverlay: React.FC<ScreamerOverlayProps> = ({
  killerKind,
  reducedIntensity,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    completedRef.current = false;
    const atlas = getSpriteAtlas();
    const portrait = atlas.screamerPortraits[killerKind];

    // Prepara capas cromáticas para aberración RGB rápida
    const redLayer = document.createElement('canvas');
    redLayer.width = portrait.width;
    redLayer.height = portrait.height;
    const redCtx = redLayer.getContext('2d');
    if (redCtx) {
      redCtx.drawImage(portrait, 0, 0);
      redCtx.globalCompositeOperation = 'source-atop';
      redCtx.fillStyle = 'rgba(239, 68, 68, 0.72)';
      redCtx.fillRect(0, 0, redLayer.width, redLayer.height);
    }

    const cyanLayer = document.createElement('canvas');
    cyanLayer.width = portrait.width;
    cyanLayer.height = portrait.height;
    const cyanCtx = cyanLayer.getContext('2d');
    if (cyanCtx) {
      cyanCtx.drawImage(portrait, 0, 0);
      cyanCtx.globalCompositeOperation = 'source-atop';
      cyanCtx.fillStyle = 'rgba(34, 211, 238, 0.65)';
      cyanCtx.fillRect(0, 0, cyanLayer.width, cyanLayer.height);
    }

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const startTime = performance.now();
    let rafId = 0;

    const finish = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      onCompleteRef.current();
    };

    const renderFrame = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / SCREAMER_DURATION_MS);

      const w = canvas.width;
      const h = canvas.height;
      ctx.imageSmoothingEnabled = false;

      // Fondo estroboscópico negro/carmesí (atenuado en modo Terror Suave)
      if (reducedIntensity) {
        const pulse = 0.25 + 0.2 * Math.sin(progress * Math.PI * 4);
        ctx.fillStyle = '#050205';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = `rgba(127, 29, 29, ${pulse.toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
      } else {
        const strobeTick = Math.floor(elapsed / 42);
        const flashPhase = strobeTick % 4;
        if (flashPhase === 0) {
          ctx.fillStyle = '#3f070d';
        } else if (flashPhase === 1) {
          ctx.fillStyle = '#030305';
        } else if (flashPhase === 2) {
          ctx.fillStyle = '#7f1d1d';
        } else {
          ctx.fillStyle = '#090205';
        }
        ctx.fillRect(0, 0, w, h);
      }

      // Zoom agresivo hacia la cámara + sacudida violenta
      const easedZoom = 1 - Math.pow(1 - Math.min(1, progress * 1.45), 3);
      const baseScale = Math.min(w, h) / portrait.height;
      const zoomMult = reducedIntensity
        ? 0.92 + easedZoom * 0.48
        : 0.9 + easedZoom * 1.72;
      const drawSize = baseScale * portrait.height * zoomMult;

      const shakeMag = reducedIntensity
        ? 3 * (1 - progress * 0.5)
        : (18 + Math.sin(elapsed * 0.08) * 10) * (1 - progress * 0.25);
      const shakeX = (Math.random() - 0.5) * 2 * shakeMag;
      const shakeY = (Math.random() - 0.5) * 2 * shakeMag;
      const tilt = reducedIntensity
        ? Math.sin(elapsed * 0.015) * 0.03
        : Math.sin(elapsed * 0.055) * 0.14;

      ctx.save();
      ctx.translate(w / 2 + shakeX, h / 2 + shakeY);
      ctx.rotate(tilt);

      // Aberración cromática RGB
      if (!reducedIntensity) {
        const chromaOffset = 8 + Math.random() * 14;
        ctx.globalAlpha = 0.65;
        ctx.drawImage(
          redLayer,
          -drawSize / 2 - chromaOffset,
          -drawSize / 2 + (Math.random() - 0.5) * 8,
          drawSize,
          drawSize
        );
        ctx.drawImage(
          cyanLayer,
          -drawSize / 2 + chromaOffset,
          -drawSize / 2 + (Math.random() - 0.5) * 8,
          drawSize,
          drawSize
        );
      }

      ctx.globalAlpha = 1;
      ctx.drawImage(portrait, -drawSize / 2, -drawSize / 2, drawSize, drawSize);

      // Destello extra en los ojos
      const eyeGlow = ctx.createRadialGradient(0, -drawSize * 0.06, 4, 0, -drawSize * 0.06, drawSize * 0.42);
      eyeGlow.addColorStop(0, reducedIntensity ? 'rgba(239,68,68,0.2)' : 'rgba(239,68,68,0.45)');
      eyeGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = eyeGlow;
      ctx.fillRect(-drawSize / 2, -drawSize / 2, drawSize, drawSize);
      ctx.restore();

      // Líneas de interferencia / estática rápida en modo intenso
      if (!reducedIntensity) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        for (let i = 0; i < 10; i++) {
          const sy = Math.random() * h;
          const sh = 2 + Math.random() * 6;
          ctx.fillRect(0, sy, w, sh);
        }
      }

      // Viñeta oscura en los bordes
      const vignette = ctx.createRadialGradient(
        w / 2,
        h / 2,
        Math.min(w, h) * 0.2,
        w / 2,
        h / 2,
        Math.max(w, h) * 0.72
      );
      vignette.addColorStop(0, 'rgba(0,0,0,0)');
      vignette.addColorStop(1, 'rgba(0,0,0,0.88)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, w, h);

      if (elapsed >= SCREAMER_DURATION_MS) {
        finish();
        return;
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [killerKind, reducedIntensity]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black touch-control overflow-hidden"
      role="alert"
      aria-live="assertive"
    >
      <canvas ref={canvasRef} className="block w-full h-full pixelated" />
      <div className="pointer-events-none fixed inset-x-0 bottom-8 flex justify-center">
        <span className="font-display text-lg sm:text-2xl font-bold uppercase tracking-[0.28em] text-rose-500 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
          {killerKind === 'colossus_reaper' ? 'EL SEGADOR COLOSAL' : 'ACECHADOR SOMBRÍO'}
        </span>
      </div>
    </div>
  );
};
