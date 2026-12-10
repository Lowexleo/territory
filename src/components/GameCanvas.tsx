'use client';

import React, { useEffect, useRef } from 'react';
import { GameEngine } from '../game/engine';
import { GameScreenState } from '../game/types';

interface GameCanvasProps {
  engine: GameEngine | null;
  screenState: GameScreenState;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({ engine, screenState }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const screenRef = useRef<GameScreenState>(screenState);

  useEffect(() => {
    screenRef.current = screenState;
    if (screenState !== 'PLAYING' && engine) {
      engine.clearInputs();
    }
  }, [screenState, engine]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !engine) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const onKeyDown = (e: KeyboardEvent) => {
      if (screenRef.current !== 'PLAYING') return;
      if (e.code === 'KeyE' || e.code === 'Escape') {
        if (!e.repeat) {
          engine.toggleInventory(e.code === 'Escape' && engine.inventoryOpen ? false : undefined);
        }
        e.preventDefault();
        return;
      }
      if (e.code === 'KeyQ' && !engine.inventoryOpen) {
        if (!e.repeat) {
          engine.dropInventoryItem(undefined, e.shiftKey);
        }
        e.preventDefault();
        return;
      }
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      engine.setKey(e.code, true);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      engine.setKey(e.code, false);
    };

    const onBlur = () => {
      engine.clearInputs();
    };

    let activeTouchAimPointerId: number | null = null;

    const onPointerDown = (e: PointerEvent) => {
      if (screenRef.current !== 'PLAYING') return;
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      if (e.pointerType === 'mouse') {
        engine.setMouseScreen(sx, sy);
        if (e.button === 0) {
          engine.mouseLeftDown = true;
          engine.triggerLeftAttackOrStartMining();
        } else if (e.button === 2) {
          engine.mouseRightDown = true;
          engine.handleRightClick();
        }
      } else {
        activeTouchAimPointerId = e.pointerId;
        try {
          canvas.setPointerCapture(e.pointerId);
        } catch {
          // Ignorar si el navegador no permite captura
        }
        engine.setTouchAimScreen(sx, sy);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      if (e.pointerType === 'mouse') {
        engine.setMouseScreen(sx, sy);
      } else if (e.pointerId === activeTouchAimPointerId) {
        engine.setTouchAimScreen(sx, sy);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') {
        if (e.button === 0) engine.mouseLeftDown = false;
        if (e.button === 2) engine.mouseRightDown = false;
      } else if (e.pointerId === activeTouchAimPointerId) {
        activeTouchAimPointerId = null;
      }
    };

    const onPointerCancel = (e: PointerEvent) => {
      if (e.pointerId === activeTouchAimPointerId) {
        activeTouchAimPointerId = null;
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (screenRef.current !== 'PLAYING' || engine.inventoryOpen) return;
      engine.cycleHotbar(e.deltaY > 0 ? 1 : -1);
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('wheel', onWheel, { passive: true });
    canvas.addEventListener('contextmenu', onContextMenu);

    let animId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      if (screenRef.current === 'PLAYING') {
        engine.update(dt);
      }
      engine.render(ctx, canvas.width, canvas.height, now / 1000);
      animId = requestAnimationFrame(frame);
    };

    animId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('contextmenu', onContextMenu);
    };
  }, [engine]);

  return (
    <canvas
      ref={canvasRef}
      className="block w-full h-full cursor-crosshair pixelated touch-control"
    />
  );
};
