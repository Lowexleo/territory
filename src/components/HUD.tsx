'use client';

import React, { useMemo, useState } from 'react';
import {
  Archive,
  Backpack,
  Flame,
  Hammer,
  Heart,
  Moon,
  RotateCcw,
  Save,
  Sun,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { soundEngine } from '../game/audio';
import { GameEngine } from '../game/engine';
import { getSpriteAtlas } from '../game/sprites';
import {
  CRAFTING_RECIPES,
  HOTBAR_SIZE,
  HudSnapshot,
  ITEM_DEFS,
  ItemId,
} from '../game/types';

interface HUDProps {
  engine: GameEngine | null;
  hud: HudSnapshot;
}

interface SlotSelection {
  source: 'inv' | 'chest';
  index: number;
}

function formatClock(timeOfDay: number): string {
  const totalMinutes = Math.floor(timeOfDay * 24 * 60);
  const hours = Math.floor(totalMinutes / 60) % 24;
  const mins = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export const HUD: React.FC<HUDProps> = ({ engine, hud }) => {
  const [selectedSlotRef, setSelectedSlotRef] = useState<SlotSelection | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState(false);
  const [muted, setMuted] = useState(soundEngine.muted);

  const atlas = useMemo(() => {
    if (typeof document === 'undefined') return null;
    return getSpriteAtlas();
  }, []);

  const itemCounts = useMemo(() => {
    const counts: Partial<Record<ItemId, number>> = {};
    for (const slot of hud.inventory) {
      if (slot.itemId) {
        counts[slot.itemId] = (counts[slot.itemId] ?? 0) + slot.count;
      }
    }
    return counts;
  }, [hud.inventory]);

  const isDay = hud.timeOfDay >= 0.25 && hud.timeOfDay < 0.75;
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const activeSlot = hud.inventory[hud.selectedSlot];
  const activeItemDef = activeSlot?.itemId ? ITEM_DEFS[activeSlot.itemId] : null;
  const chestOpen = hud.activeChestSlots !== null;

  const handleSave = () => {
    if (!engine) return;
    if (engine.saveToStorage()) {
      setSaveFeedback(true);
      setTimeout(() => setSaveFeedback(false), 1800);
    }
  };

  const handleReset = () => {
    if (!engine) return;
    if (!confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 3200);
      return;
    }
    engine.createNewWorld();
    setConfirmReset(false);
    setSelectedSlotRef(null);
  };

  const handleToggleMute = () => {
    soundEngine.muted = !soundEngine.muted;
    setMuted(soundEngine.muted);
  };

  const handleInventorySlotClick = (idx: number, e: React.MouseEvent) => {
    if (!engine) return;
    if (!hud.inventoryOpen && idx < HOTBAR_SIZE) {
      engine.selectHotbarSlot(idx);
      return;
    }

    if (chestOpen && e.shiftKey) {
      engine.quickTransferToChest(idx);
      setSelectedSlotRef(null);
      return;
    }

    if (selectedSlotRef === null) {
      setSelectedSlotRef({ source: 'inv', index: idx });
    } else if (selectedSlotRef.source === 'inv') {
      engine.swapInventorySlots(selectedSlotRef.index, idx);
      setSelectedSlotRef(null);
    } else {
      engine.swapInventoryAndChestSlot(idx, selectedSlotRef.index, true);
      setSelectedSlotRef(null);
    }
  };

  const handleChestSlotClick = (chestIdx: number, e: React.MouseEvent) => {
    if (!engine || !chestOpen) return;

    if (e.shiftKey) {
      engine.quickTransferToInventory(chestIdx);
      setSelectedSlotRef(null);
      return;
    }

    if (selectedSlotRef === null) {
      setSelectedSlotRef({ source: 'chest', index: chestIdx });
    } else if (selectedSlotRef.source === 'chest') {
      engine.swapChestSlots(selectedSlotRef.index, chestIdx);
      setSelectedSlotRef(null);
    } else {
      engine.swapInventoryAndChestSlot(selectedSlotRef.index, chestIdx, false);
      setSelectedSlotRef(null);
    }
  };

  const handleSlotContextAction = (source: 'inv' | 'chest', idx: number, e: React.MouseEvent) => {
    e.preventDefault();
    if (!engine) return;
    if (chestOpen) {
      if (source === 'inv') {
        engine.quickTransferToChest(idx);
      } else {
        engine.quickTransferToInventory(idx);
      }
      setSelectedSlotRef(null);
      return;
    }
    if (source === 'inv') {
      engine.consumeFoodItem(idx);
    }
  };

  const inspectedSlot = useMemo(() => {
    if (selectedSlotRef?.source === 'chest' && hud.activeChestSlots) {
      return {
        slot: hud.activeChestSlots[selectedSlotRef.index],
        invIndex: null as number | null,
      };
    }
    const invIdx =
      selectedSlotRef?.source === 'inv' ? selectedSlotRef.index : hud.selectedSlot;
    return {
      slot: hud.inventory[invIdx],
      invIndex: invIdx,
    };
  }, [selectedSlotRef, hud.activeChestSlots, hud.inventory, hud.selectedSlot]);

  const inspectedDef = inspectedSlot.slot?.itemId
    ? ITEM_DEFS[inspectedSlot.slot.itemId]
    : null;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
      {/* Barra superior: Vida/Reloj a la izquierda y Acciones a la derecha */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        {/* Panel de estado del jugador */}
        <div className="pointer-events-auto bg-slate-900/90 border border-slate-700/80 rounded-lg px-4 py-2.5 shadow-lg backdrop-blur-sm min-w-[270px]">
          <div className="flex items-center justify-between gap-4 mb-1.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Heart className="w-4 h-4 text-rose-500 fill-rose-500 shrink-0" />
              <span className="font-mono-tabular">
                HP: {hud.hp}/{hud.maxHp}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-300 font-mono-tabular">
              {isDay ? (
                <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              )}
              <span>Día {hud.dayCount}</span>
              <span aria-hidden="true">·</span>
              <span>{formatClock(hud.timeOfDay)}</span>
            </div>
          </div>

          <div className="w-full h-2.5 bg-slate-800 rounded overflow-hidden border border-slate-700">
            <div
              className={`h-full transition-all duration-150 ${
                hpPct > 35 ? 'bg-rose-500' : 'bg-amber-500'
              }`}
              style={{ width: `${hpPct}%` }}
            />
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>{hud.depthLabel}</span>
            {hud.nearWorkbench && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-300">Mesa cerca</span>
              </>
            )}
            {hud.nearFurnace && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-orange-300">Horno cerca</span>
              </>
            )}
          </div>
        </div>

        {/* Botones de utilidad */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedSlotRef(null);
              engine?.toggleInventory();
            }}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              hud.inventoryOpen
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-slate-900/90 text-slate-100 border-slate-700/80 hover:bg-slate-800'
            }`}
          >
            <Backpack className="w-4 h-4 shrink-0" />
            <span>Inventario (E)</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-slate-900/90 text-slate-100 border border-slate-700/80 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Save className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{saveFeedback ? 'Guardado' : 'Guardar'}</span>
          </button>

          <button
            type="button"
            onClick={handleReset}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              confirmReset
                ? 'bg-rose-600 text-white border-rose-500 hover:bg-rose-500'
                : 'bg-slate-900/90 text-slate-200 border-slate-700/80 hover:bg-slate-800'
            }`}
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>{confirmReset ? 'Confirmar reinicio' : 'Nuevo Mundo'}</span>
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
            className="p-2 rounded-lg bg-slate-900/90 text-slate-200 border border-slate-700/80 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Modal de Inventario, Cofre y Crafteo (E / Esc) */}
      {hud.inventoryOpen && (
        <div className="pointer-events-auto self-center w-full max-w-4xl bg-slate-900/95 border border-slate-700 rounded-xl p-5 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-800">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-100">
                {chestOpen ? 'Cofre de Almacenamiento y Mochila' : 'Mochila y Mesa de Crafteo'}
              </h2>
              <p className="text-xs text-slate-400">
                {chestOpen
                  ? 'Clic para mover entre mochila y cofre · Shift+Clic o clic derecho para transferencia rápida'
                  : 'Clic en dos casillas para mover · Clic derecho sobre alimentos para consumir al instante'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedSlotRef(null);
                if (chestOpen) {
                  engine?.closeChest();
                } else {
                  engine?.toggleInventory(false);
                }
              }}
              aria-label="Cerrar inventario"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {/* Mochila completa (27 slots) */}
            <div className="md:col-span-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-300">
                  Inventario (Hotbar + Mochila)
                </span>
                {selectedSlotRef !== null && (
                  <span className="text-xs text-amber-300">
                    Elige destino para mover
                  </span>
                )}
              </div>

              <div className="grid grid-cols-9 gap-1.5">
                {hud.inventory.map((slot, idx) => {
                  const def = slot.itemId ? ITEM_DEFS[slot.itemId] : null;
                  const isSwapSelected =
                    selectedSlotRef?.source === 'inv' && selectedSlotRef.index === idx;
                  const isHotbar = idx < HOTBAR_SIZE;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={(e) => handleInventorySlotClick(idx, e)}
                      onContextMenu={(e) => handleSlotContextAction('inv', idx, e)}
                      title={def ? `${def.name}: ${def.description}` : 'Vacío'}
                      className={`relative aspect-square rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
                        isSwapSelected
                          ? 'border-amber-400 bg-amber-500/20'
                          : isHotbar
                          ? 'border-slate-600 bg-slate-800/90 hover:border-slate-400'
                          : 'border-slate-700/80 bg-slate-800/55 hover:border-slate-500'
                      }`}
                    >
                      {isHotbar && (
                        <span className="absolute top-0.5 left-1 text-[9px] text-slate-400 font-mono-tabular">
                          {idx + 1}
                        </span>
                      )}
                      {slot.itemId && atlas && (
                        <img
                          src={atlas.itemDataUrls[slot.itemId]}
                          alt={def?.name ?? slot.itemId}
                          className="w-6 h-6 pixelated pointer-events-none"
                        />
                      )}
                      {slot.count > 1 && (
                        <span className="absolute bottom-0.5 right-1 text-[10px] font-bold text-slate-100 font-mono-tabular drop-shadow">
                          {slot.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Detalle del slot seleccionado o activo + acción rápida de comida */}
              <div className="mt-3 p-3 rounded-lg bg-slate-950/70 border border-slate-800 min-h-[60px] flex items-center justify-between gap-3">
                {!inspectedDef ? (
                  <p className="text-xs text-slate-500">
                    Selecciona un objeto para ver sus propiedades.
                  </p>
                ) : (
                  <>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-100 truncate">
                        {inspectedDef.name}
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {inspectedDef.description}
                      </p>
                    </div>
                    {inspectedDef.category === 'consumable' &&
                      inspectedDef.healAmount &&
                      inspectedSlot.invIndex !== null && (
                        <button
                          type="button"
                          disabled={hud.foodCooldown > 0 || hud.hp >= hud.maxHp}
                          onClick={() => {
                            if (inspectedSlot.invIndex !== null) {
                              engine?.consumeFoodItem(inspectedSlot.invIndex);
                            }
                          }}
                          className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                            hud.foodCooldown <= 0 && hud.hp < hud.maxHp
                              ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 cursor-pointer'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          <Utensils className="w-3.5 h-3.5 shrink-0" />
                          <span>Consumir (+{inspectedDef.healAmount} HP)</span>
                        </button>
                      )}
                  </>
                )}
              </div>
            </div>

            {/* Panel derecho: Cofre (18 slots) o Crafteo */}
            {chestOpen && hud.activeChestSlots ? (
              <div className="md:col-span-6 flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                    <Archive className="w-3.5 h-3.5" />
                    <span>Contenido del Cofre (18 ranuras)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSlotRef(null);
                      engine?.closeChest();
                    }}
                    className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    Cerrar cofre
                  </button>
                </div>

                <div className="grid grid-cols-6 gap-2 p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                  {hud.activeChestSlots.map((slot, cIdx) => {
                    const def = slot.itemId ? ITEM_DEFS[slot.itemId] : null;
                    const isSwapSelected =
                      selectedSlotRef?.source === 'chest' && selectedSlotRef.index === cIdx;
                    return (
                      <button
                        key={cIdx}
                        type="button"
                        onClick={(e) => handleChestSlotClick(cIdx, e)}
                        onContextMenu={(e) => handleSlotContextAction('chest', cIdx, e)}
                        title={def ? `${def.name}: ${def.description}` : 'Ranura vacía'}
                        className={`relative aspect-square rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
                          isSwapSelected
                            ? 'border-amber-400 bg-amber-500/20'
                            : 'border-slate-700 bg-slate-800/80 hover:border-slate-400'
                        }`}
                      >
                        {slot.itemId && atlas && (
                          <img
                            src={atlas.itemDataUrls[slot.itemId]}
                            alt={def?.name ?? slot.itemId}
                            className="w-7 h-7 pixelated pointer-events-none"
                          />
                        )}
                        {slot.count > 1 && (
                          <span className="absolute bottom-0.5 right-1 text-[10px] font-bold text-slate-100 font-mono-tabular drop-shadow">
                            {slot.count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <p className="mt-3 text-xs text-slate-400 leading-relaxed">
                  Los objetos guardados en este cofre permanecen en el mundo y se conservan al guardar la partida.
                </p>
              </div>
            ) : (
              <div className="md:col-span-6 flex flex-col">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                    <Hammer className="w-3.5 h-3.5 text-amber-400" />
                    <span>Recetas de Crafteo</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    {hud.nearWorkbench && (
                      <span className="text-emerald-400">Mesa activa</span>
                    )}
                    {hud.nearFurnace && (
                      <span className="flex items-center gap-1 text-orange-300">
                        <Flame className="w-3 h-3" />
                        Horno activo
                      </span>
                    )}
                    {!hud.nearWorkbench && !hud.nearFurnace && (
                      <span className="text-slate-400">
                        Acércate a Mesa o Horno para más recetas
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex-1 max-h-[270px] overflow-y-auto pr-1 space-y-1.5">
                  {CRAFTING_RECIPES.map((recipe) => {
                    const resultDef = ITEM_DEFS[recipe.result];
                    const hasWorkbench = !recipe.requiresWorkbench || hud.nearWorkbench;
                    const hasFurnace = !recipe.requiresFurnace || hud.nearFurnace;
                    const hasIngredients = recipe.ingredients.every(
                      (ing) => (itemCounts[ing.itemId] ?? 0) >= ing.count
                    );
                    const craftable = hasWorkbench && hasFurnace && hasIngredients;

                    return (
                      <div
                        key={recipe.id}
                        className={`flex items-center justify-between gap-3 px-3 py-2 rounded-lg border transition-colors ${
                          craftable
                            ? 'bg-slate-800/80 border-slate-600'
                            : 'bg-slate-900/50 border-slate-800/80 opacity-65'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {atlas && (
                            <img
                              src={atlas.itemDataUrls[recipe.result]}
                              alt={resultDef.name}
                              className="w-7 h-7 pixelated shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-100 truncate">
                              {resultDef.name}
                              {recipe.resultCount > 1 ? ` ×${recipe.resultCount}` : ''}
                            </div>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400 font-mono-tabular">
                              {recipe.ingredients.map((ing) => {
                                const have = itemCounts[ing.itemId] ?? 0;
                                const ok = have >= ing.count;
                                return (
                                  <span
                                    key={ing.itemId}
                                    className={ok ? 'text-emerald-400' : 'text-rose-400'}
                                  >
                                    {ITEM_DEFS[ing.itemId].name}: {have}/{ing.count}
                                  </span>
                                );
                              })}
                              {recipe.requiresWorkbench && (
                                <span
                                  className={
                                    hud.nearWorkbench ? 'text-amber-300' : 'text-amber-500'
                                  }
                                >
                                  · Mesa
                                </span>
                              )}
                              {recipe.requiresFurnace && (
                                <span
                                  className={
                                    hud.nearFurnace ? 'text-orange-300' : 'text-orange-500'
                                  }
                                >
                                  · Horno
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!craftable}
                          onClick={() => engine?.craftRecipe(recipe.id)}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                            craftable
                              ? 'bg-amber-500 text-slate-950 hover:bg-amber-400 cursor-pointer'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          Craftear
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Hotbar inferior de 9 casillas */}
      <div className="flex flex-col items-center gap-1.5">
        <div className="text-xs font-semibold text-slate-100 bg-slate-900/80 border border-slate-700/70 px-3 py-1 rounded-md shadow">
          {activeItemDef ? activeItemDef.name : 'Mano vacía'}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 p-1.5 rounded-xl bg-slate-900/90 border border-slate-700/80 shadow-xl backdrop-blur-sm">
          {hud.inventory.slice(0, HOTBAR_SIZE).map((slot, idx) => {
            const isSelected = hud.selectedSlot === idx;
            const def = slot.itemId ? ITEM_DEFS[slot.itemId] : null;
            return (
              <button
                key={idx}
                type="button"
                onClick={(e) => handleInventorySlotClick(idx, e)}
                title={def ? def.name : `Casilla ${idx + 1}`}
                className={`relative w-12 h-12 rounded-lg border-2 flex items-center justify-center transition-transform cursor-pointer ${
                  isSelected
                    ? 'border-amber-400 bg-slate-800 -translate-y-0.5 shadow-md'
                    : 'border-slate-700 bg-slate-900/80 hover:border-slate-500'
                }`}
              >
                <span className="absolute top-0.5 left-1.5 text-[10px] text-slate-400 font-mono-tabular">
                  {idx + 1}
                </span>
                {slot.itemId && atlas && (
                  <img
                    src={atlas.itemDataUrls[slot.itemId]}
                    alt={def?.name ?? slot.itemId}
                    className="w-7 h-7 pixelated pointer-events-none"
                  />
                )}
                {slot.count > 1 && (
                  <span className="absolute bottom-0.5 right-1 text-[11px] font-bold text-white font-mono-tabular drop-shadow">
                    {slot.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
