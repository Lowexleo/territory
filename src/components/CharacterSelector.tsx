'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { Check, Heart, Pickaxe, Ruler, Sparkles, Swords, Wind, Zap } from 'lucide-react';
import { getSpriteAtlas } from '../game/sprites';
import {
  CHARACTER_DEFS,
  MAX_REACH_TILES,
  PLAYABLE_CHARACTERS,
  PlayableCharacterDef,
  PlayableCharacterId,
} from '../game/types';

interface CharacterPreviewCanvasProps {
  characterId: PlayableCharacterId;
  size?: number;
  animateWalk?: boolean;
}

export const CharacterPreviewCanvas: React.FC<CharacterPreviewCanvasProps> = ({
  characterId,
  size = 64,
  animateWalk = true,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const atlas = useMemo(() => {
    if (typeof document === 'undefined') return null;
    return getSpriteAtlas();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !atlas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const sprites = atlas.players[characterId] ?? atlas.players.explorer;

    const renderFrame = (nowMs: number) => {
      const t = nowMs / 1000;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;

      let sprite = sprites.idle;
      let bobY = Math.sin(t * 3.5) * 1.2;

      if (animateWalk) {
        const phase = Math.floor(t * 5.2) % 4;
        if (phase === 0) {
          sprite = sprites.walkA;
          bobY = -1.2;
        } else if (phase === 1) {
          sprite = sprites.idle;
          bobY = 0;
        } else if (phase === 2) {
          sprite = sprites.walkB;
          bobY = -1.0;
        } else {
          sprite = sprites.idle;
          bobY = 0.4;
        }
      }

      // Sombra sutil bajo los pies
      ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
      ctx.beginPath();
      ctx.ellipse(canvas.width / 2, canvas.height - 6, canvas.width * 0.24, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      const scale = Math.max(1.5, Math.floor((canvas.height - 10) / 36));
      const drawW = 20 * scale;
      const drawH = 36 * scale;
      const dx = Math.round((canvas.width - drawW) / 2);
      const dy = Math.round(canvas.height - 7 - drawH + bobY);

      ctx.drawImage(sprite, dx, dy, drawW, drawH);
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [atlas, characterId, animateWalk]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      className="block shrink-0"
      style={{ width: size, height: size, imageRendering: 'pixelated' }}
    />
  );
};

interface CharacterSelectorProps {
  selectedId: PlayableCharacterId;
  onSelect: (id: PlayableCharacterId) => void;
  compact?: boolean;
}

function formatMultiplier(mult: number): string {
  const pct = Math.round((mult - 1) * 100);
  if (pct === 0) return 'Base';
  return pct > 0 ? `+${pct}%` : `${pct}%`;
}

function getStatTone(mult: number): string {
  if (mult > 1.01) return 'text-emerald-300';
  if (mult < 0.99) return 'text-rose-300';
  return 'text-slate-300';
}

export const CharacterSelector: React.FC<CharacterSelectorProps> = ({
  selectedId,
  onSelect,
  compact = false,
}) => {
  const selectedDef: PlayableCharacterDef = CHARACTER_DEFS[selectedId] ?? CHARACTER_DEFS.explorer;
  const reachTotal = (MAX_REACH_TILES + selectedDef.reachBonusTiles).toFixed(1);

  return (
    <div className="flex flex-col gap-3">
      {/* Tarjeta destacada con vista previa animada en Canvas y atributos */}
      <div
        className={`flex flex-col sm:flex-row items-center gap-3.5 rounded-xl bg-slate-950/75 border border-slate-800 ${
          compact ? 'p-3' : 'p-4'
        }`}
      >
        <div
          className="relative flex items-center justify-center rounded-xl bg-slate-900/90 border border-slate-700/80 p-2 shrink-0 shadow-inner"
          style={{
            boxShadow: `inset 0 0 18px ${selectedDef.accentColor}26`,
          }}
        >
          <CharacterPreviewCanvas
            characterId={selectedDef.id}
            size={compact ? 64 : 80}
            animateWalk={true}
          />
        </div>

        <div className="flex-1 min-w-0 text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <h3 className="font-display text-base sm:text-lg font-bold text-slate-50">
              {selectedDef.name}
            </h3>
            <span
              className="text-[11px] font-semibold px-2 py-0.5 rounded-md border"
              style={{
                color: selectedDef.accentColor,
                borderColor: `${selectedDef.accentColor}55`,
                backgroundColor: `${selectedDef.accentColor}1a`,
              }}
            >
              {selectedDef.role}
            </span>
          </div>

          <p className="mt-1 text-xs text-slate-300 leading-snug">{selectedDef.summary}</p>

          <div className="mt-2.5 grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-[11px] font-mono-tabular">
            <div className="rounded-md bg-slate-900/85 border border-slate-800 px-2 py-1 flex flex-col items-center sm:items-start">
              <span className="flex items-center gap-1 text-slate-400 text-[10px]">
                <Heart className="w-3 h-3 text-rose-400" />
                Vida
              </span>
              <span className="font-semibold text-slate-100">{selectedDef.maxHp}</span>
            </div>

            <div className="rounded-md bg-slate-900/85 border border-slate-800 px-2 py-1 flex flex-col items-center sm:items-start">
              <span className="flex items-center gap-1 text-slate-400 text-[10px]">
                <Wind className="w-3 h-3 text-sky-400" />
                Veloc.
              </span>
              <span className={`font-semibold ${getStatTone(selectedDef.moveSpeedMult)}`}>
                {formatMultiplier(selectedDef.moveSpeedMult)}
              </span>
            </div>

            <div className="rounded-md bg-slate-900/85 border border-slate-800 px-2 py-1 flex flex-col items-center sm:items-start">
              <span className="flex items-center gap-1 text-slate-400 text-[10px]">
                <Zap className="w-3 h-3 text-emerald-400" />
                Salto
              </span>
              <span className={`font-semibold ${getStatTone(selectedDef.jumpMult)}`}>
                {formatMultiplier(selectedDef.jumpMult)}
              </span>
            </div>

            <div className="rounded-md bg-slate-900/85 border border-slate-800 px-2 py-1 flex flex-col items-center sm:items-start">
              <span className="flex items-center gap-1 text-slate-400 text-[10px]">
                <Pickaxe className="w-3 h-3 text-amber-400" />
                Minado
              </span>
              <span className={`font-semibold ${getStatTone(selectedDef.miningSpeedMult)}`}>
                {formatMultiplier(selectedDef.miningSpeedMult)}
              </span>
            </div>

            <div className="rounded-md bg-slate-900/85 border border-slate-800 px-2 py-1 flex flex-col items-center sm:items-start">
              <span className="flex items-center gap-1 text-slate-400 text-[10px]">
                <Swords className="w-3 h-3 text-rose-300" />
                Daño
              </span>
              <span className={`font-semibold ${getStatTone(selectedDef.meleeDamageMult)}`}>
                {formatMultiplier(selectedDef.meleeDamageMult)}
              </span>
            </div>

            <div className="rounded-md bg-slate-900/85 border border-slate-800 px-2 py-1 flex flex-col items-center sm:items-start">
              <span className="flex items-center gap-1 text-slate-400 text-[10px]">
                <Ruler className="w-3 h-3 text-purple-400" />
                Alcance
              </span>
              <span
                className={`font-semibold ${
                  selectedDef.reachBonusTiles > 0 ? 'text-purple-300' : 'text-slate-300'
                }`}
              >
                {reachTotal}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Selector de los 5 personajes */}
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
        {PLAYABLE_CHARACTERS.map((char) => {
          const isSelected = char.id === selectedDef.id;
          return (
            <button
              key={char.id}
              type="button"
              onClick={() => onSelect(char.id)}
              className={`group relative flex flex-col items-center rounded-xl border p-2 transition-all cursor-pointer ${
                isSelected
                  ? 'bg-slate-800/95 border-amber-400 shadow-lg ring-1 ring-amber-400/50'
                  : 'bg-slate-900/80 border-slate-800 hover:border-slate-600 hover:bg-slate-800/70'
              }`}
            >
              {isSelected && (
                <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center">
                  <Check className="w-2.5 h-2.5 stroke-[3]" />
                </span>
              )}
              <CharacterPreviewCanvas
                characterId={char.id}
                size={compact ? 42 : 48}
                animateWalk={isSelected}
              />
              <span
                className={`mt-1 text-[11px] font-semibold truncate max-w-full ${
                  isSelected ? 'text-amber-200' : 'text-slate-200'
                }`}
              >
                {char.name}
              </span>
              <span className="hidden sm:flex items-center gap-0.5 text-[9px] text-slate-400 truncate max-w-full">
                {char.id === 'arcane' && <Sparkles className="w-2.5 h-2.5 text-purple-400 shrink-0" />}
                {char.maxHp} HP
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
