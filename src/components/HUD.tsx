'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Backpack,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Flame,
  Gamepad2,
  Hammer,
  Hand,
  Heart,
  Moon,
  Pickaxe,
  RotateCcw,
  Save,
  Shield,
  Sun,
  Swords,
  Trash2,
  Users,
  Utensils,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
} from 'lucide-react';
import { soundEngine } from '../game/audio';
import { GameEngine } from '../game/engine';
import { getSpriteAtlas } from '../game/sprites';
import {
  ArmorSlotType,
  CHARACTER_DEFS,
  CRAFTING_RECIPES,
  HOTBAR_SIZE,
  HudSnapshot,
  ITEM_DEFS,
  InventorySlot,
  ItemId,
  MATERIAL_BASE_VALUES,
  getSlotAxePower,
  getSlotMeleeDamage,
  isValuableItem,
} from '../game/types';
import { CharacterSelector } from './CharacterSelector';

interface HUDProps {
  engine: GameEngine | null;
  hud: HudSnapshot;
  reducedHorror: boolean;
  onToggleReducedHorror: () => void;
}

interface SlotSelection {
  source: 'inv' | 'chest';
  index: number;
}

const ARMOR_SLOT_META: Array<{ key: ArmorSlotType; label: string }> = [
  { key: 'helmet', label: 'Casco' },
  { key: 'chestplate', label: 'Pechera' },
  { key: 'boots', label: 'Botas' },
];

const JOYSTICK_MAX_RADIUS = 38;

function formatClock(timeOfDay: number): string {
  const totalMinutes = Math.floor(timeOfDay * 24 * 60);
  const hours = Math.floor(totalMinutes / 60) % 24;
  const mins = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia('(pointer: coarse)').matches ||
    window.innerWidth < 768
  );
}

function formatSlotTooltip(slot: InventorySlot, fallback: string): string {
  if (!slot.itemId) return fallback;
  const def = ITEM_DEFS[slot.itemId];
  if (def.category === 'sword') {
    return `${def.name} · ATK ${getSlotMeleeDamage(slot)} — ${def.description}`;
  }
  if (def.category === 'axe') {
    return `${def.name} · ATK ${getSlotMeleeDamage(slot)} · Tala ${getSlotAxePower(slot)} — ${def.description}`;
  }
  if (def.category === 'pickaxe') {
    return `${def.name} · Nivel ${def.tier ?? 1} · ATK ${getSlotMeleeDamage(slot)} — ${def.description}`;
  }
  if (def.materialValue !== undefined) {
    return `${def.name} · Base ${def.materialValue} — ${def.description}`;
  }
  return `${def.name}: ${def.description}`;
}

export const HUD: React.FC<HUDProps> = ({
  engine,
  hud,
  reducedHorror,
  onToggleReducedHorror,
}) => {
  const [selectedSlotRef, setSelectedSlotRef] = useState<SlotSelection | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmTrash, setConfirmTrash] = useState(false);
  const [trashDragOver, setTrashDragOver] = useState(false);
  const [draggedSlot, setDraggedSlot] = useState<SlotSelection | null>(null);
  const [saveFeedback, setSaveFeedback] = useState(false);
  const [characterModalOpen, setCharacterModalOpen] = useState(false);
  const [muted, setMuted] = useState(soundEngine.muted);
  const [touchEnabled, setTouchEnabled] = useState<boolean>(() => detectTouchDevice());

  // Estado visual de joystick circular y botones táctiles multi-touch
  const [joystickKnob, setJoystickKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joystickDir, setJoystickDir] = useState<-1 | 0 | 1>(0);
  const [jumpPressed, setJumpPressed] = useState(false);
  const [primaryPressed, setPrimaryPressed] = useState(false);
  const [secondaryPressed, setSecondaryPressed] = useState(false);

  const joystickRef = useRef<HTMLDivElement | null>(null);
  const movePointerIdRef = useRef<number | null>(null);
  const jumpPointerIdRef = useRef<number | null>(null);
  const primaryPointerIdRef = useRef<number | null>(null);
  const secondaryPointerIdRef = useRef<number | null>(null);

  useEffect(() => {
    engine?.setTouchControlsActive(touchEnabled);
  }, [engine, touchEnabled]);

  useEffect(() => {
    if (hud.inventoryOpen) {
      setCharacterModalOpen(false);
      movePointerIdRef.current = null;
      jumpPointerIdRef.current = null;
      primaryPointerIdRef.current = null;
      secondaryPointerIdRef.current = null;
      setJoystickKnob({ x: 0, y: 0 });
      setJoystickDir(0);
      engine?.setTouchMoveAxis(0);
      setJumpPressed(false);
      setPrimaryPressed(false);
      setSecondaryPressed(false);
    } else {
      setConfirmTrash(false);
      setTrashDragOver(false);
      setDraggedSlot(null);
    }
  }, [hud.inventoryOpen, engine]);

  const activeTargetKey = selectedSlotRef
    ? `${selectedSlotRef.source}:${selectedSlotRef.index}`
    : `inv:${hud.selectedSlot}`;

  useEffect(() => {
    setConfirmTrash(false);
  }, [activeTargetKey]);

  useEffect(() => {
    if (!confirmTrash) return;
    const t = setTimeout(() => setConfirmTrash(false), 3000);
    return () => clearTimeout(t);
  }, [confirmTrash]);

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
      const slot = hud.inventory[idx];
      const def = slot?.itemId ? ITEM_DEFS[slot.itemId] : null;
      if (def?.category === 'armor') {
        engine.equipArmorFromInventory(idx);
        setSelectedSlotRef(null);
      } else {
        engine.consumeFoodItem(idx);
      }
    }
  };

  const getSlotBySelection = (sel: SlotSelection): InventorySlot | null => {
    if (sel.source === 'chest') {
      return hud.activeChestSlots?.[sel.index] ?? null;
    }
    return hud.inventory[sel.index] ?? null;
  };

  const handleDropAction = (dropAll: boolean, explicitTarget?: SlotSelection) => {
    if (!engine) return;
    const target: SlotSelection = explicitTarget ??
      selectedSlotRef ?? { source: 'inv', index: hud.selectedSlot };
    const slot = getSlotBySelection(target);
    if (!slot?.itemId || slot.count <= 0) return;

    const willEmpty = dropAll || slot.count <= 1 || !ITEM_DEFS[slot.itemId].stackable;
    if (target.source === 'chest') {
      engine.dropChestItem(target.index, dropAll);
    } else {
      engine.dropInventoryItem(target.index, dropAll);
    }
    setConfirmTrash(false);
    if (willEmpty && selectedSlotRef?.source === target.source && selectedSlotRef.index === target.index) {
      setSelectedSlotRef(null);
    }
  };

  const handleTrashAction = (explicitTarget?: SlotSelection) => {
    if (!engine) return;
    const target: SlotSelection = explicitTarget ??
      selectedSlotRef ?? { source: 'inv', index: hud.selectedSlot };
    const slot = getSlotBySelection(target);
    if (!slot?.itemId || slot.count <= 0) return;

    const needsConfirm = isValuableItem(slot.itemId);
    if (needsConfirm && !confirmTrash) {
      setSelectedSlotRef(target);
      setConfirmTrash(true);
      return;
    }

    if (target.source === 'chest') {
      engine.trashChestItem(target.index);
    } else {
      engine.trashInventoryItem(target.index);
    }
    setConfirmTrash(false);
    if (selectedSlotRef?.source === target.source && selectedSlotRef.index === target.index) {
      setSelectedSlotRef(null);
    }
  };

  const handleDragDropBetween = (dest: SlotSelection) => {
    if (!engine || !draggedSlot) return;
    if (draggedSlot.source === dest.source && draggedSlot.index === dest.index) {
      setDraggedSlot(null);
      return;
    }
    if (draggedSlot.source === 'inv' && dest.source === 'inv') {
      engine.swapInventorySlots(draggedSlot.index, dest.index);
    } else if (draggedSlot.source === 'chest' && dest.source === 'chest') {
      engine.swapChestSlots(draggedSlot.index, dest.index);
    } else if (draggedSlot.source === 'inv' && dest.source === 'chest') {
      engine.swapInventoryAndChestSlot(draggedSlot.index, dest.index, false);
    } else if (draggedSlot.source === 'chest' && dest.source === 'inv') {
      engine.swapInventoryAndChestSlot(dest.index, draggedSlot.index, true);
    }
    setDraggedSlot(null);
    setSelectedSlotRef(null);
  };

  // Joystick circular táctil con zona muerta horizontal del 15%
  const updateJoystickFromPointer = (clientX: number, clientY: number) => {
    const pad = joystickRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    let clampedX = dx;
    let clampedY = dy;
    if (dist > JOYSTICK_MAX_RADIUS) {
      const scale = JOYSTICK_MAX_RADIUS / dist;
      clampedX = dx * scale;
      clampedY = dy * scale;
    }

    const axisX = clampedX / JOYSTICK_MAX_RADIUS;
    setJoystickKnob({ x: clampedX, y: clampedY });
    setJoystickDir(Math.abs(axisX) < 0.15 ? 0 : axisX > 0 ? 1 : -1);
    engine?.setTouchMoveAxis(axisX);
  };

  const handleJoystickPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    movePointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignorar si no soporta captura
    }
    updateJoystickFromPointer(e.clientX, e.clientY);
  };

  const handleJoystickPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    updateJoystickFromPointer(e.clientX, e.clientY);
  };

  const handleJoystickPointerRelease = (e: React.PointerEvent<HTMLDivElement>) => {
    if (movePointerIdRef.current !== e.pointerId) return;
    movePointerIdRef.current = null;
    setJoystickKnob({ x: 0, y: 0 });
    setJoystickDir(0);
    engine?.setTouchMoveAxis(0);
  };

  // Botón táctil Saltar
  const handleJumpDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    jumpPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignorar
    }
    setJumpPressed(true);
    engine?.setTouchJump(true);
  };

  const handleJumpUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (jumpPointerIdRef.current !== e.pointerId) return;
    jumpPointerIdRef.current = null;
    setJumpPressed(false);
    engine?.setTouchJump(false);
  };

  // Botón táctil Atacar / Minar (mantener presionado = auto-swing / minería continua)
  const handlePrimaryDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    primaryPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignorar
    }
    setPrimaryPressed(true);
    engine?.setTouchPrimaryAction(true);
  };

  const handlePrimaryUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (primaryPointerIdRef.current !== e.pointerId) return;
    primaryPointerIdRef.current = null;
    setPrimaryPressed(false);
    engine?.setTouchPrimaryAction(false);
  };

  // Botón táctil Usar / Colocar
  const handleSecondaryDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    secondaryPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignorar
    }
    setSecondaryPressed(true);
    engine?.triggerTouchSecondaryAction();
  };

  const handleSecondaryUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (secondaryPointerIdRef.current !== e.pointerId) return;
    secondaryPointerIdRef.current = null;
    setSecondaryPressed(false);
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

  const isSwordEquipped = activeItemDef?.category === 'sword';
  const primaryLabel = isSwordEquipped ? 'Atacar' : 'Minar';
  const secondaryLabel =
    activeItemDef?.category === 'consumable'
      ? 'Comer'
      : activeItemDef?.placesTile !== undefined
      ? 'Poner'
      : 'Usar';

  const renderHotbar = (compact: boolean) => (
    <div className="flex flex-col items-center gap-1 max-w-full">
      <div className="flex items-center gap-1.5 max-w-[calc(100vw-1.5rem)]">
        <div className="text-[11px] sm:text-xs font-semibold text-slate-100 bg-slate-900/85 border border-slate-700/70 px-2.5 py-0.5 rounded-md shadow truncate max-w-[240px] sm:max-w-[300px] font-mono-tabular">
          {activeItemDef ? (
            <>
              <span>{activeItemDef.name}</span>
              {(activeItemDef.category === 'sword' || activeItemDef.category === 'axe') && (
                <span className="text-amber-300"> · ATK {getSlotMeleeDamage(activeSlot)}</span>
              )}
              {activeItemDef.category === 'axe' && (
                <span className="text-emerald-300"> · Tala {getSlotAxePower(activeSlot)}</span>
              )}
            </>
          ) : (
            'Mano vacía'
          )}
        </div>

        {activeItemDef && !hud.inventoryOpen && (
          <div className="pointer-events-auto flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => engine?.dropInventoryItem(hud.selectedSlot, false)}
              title="Soltar 1 al mundo (Tecla Q)"
              className="touch-manipulation flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md bg-slate-900/90 text-amber-300 border border-slate-700/80 hover:bg-slate-800 hover:border-amber-400/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowDown className="w-3 h-3 shrink-0" />
              <span>Soltar</span>
            </button>
            {activeSlot && activeSlot.count > 1 && (
              <button
                type="button"
                onClick={() => engine?.dropInventoryItem(hud.selectedSlot, true)}
                title="Soltar todo el stack al mundo (Shift+Q)"
                className="touch-manipulation px-1.5 py-0.5 text-[10px] font-semibold rounded-md bg-slate-900/90 text-slate-200 border border-slate-700/80 hover:bg-slate-800 hover:border-amber-400/60 transition-colors cursor-pointer whitespace-nowrap shrink-0 font-mono-tabular"
              >
                ×{activeSlot.count}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="pointer-events-auto touch-control flex items-center gap-1 sm:gap-1.5 p-1 sm:p-1.5 rounded-xl bg-slate-900/90 border border-slate-700/80 shadow-xl backdrop-blur-sm max-w-[calc(100vw-1.5rem)] overflow-x-auto">
        {hud.inventory.slice(0, HOTBAR_SIZE).map((slot, idx) => {
          const isSelected = hud.selectedSlot === idx;
          const def = slot.itemId ? ITEM_DEFS[slot.itemId] : null;
          return (
            <button
              key={idx}
              type="button"
              onClick={(e) => handleInventorySlotClick(idx, e)}
              title={formatSlotTooltip(slot, `Casilla ${idx + 1}`)}
              className={`relative shrink-0 rounded-lg border-2 flex items-center justify-center transition-transform cursor-pointer ${
                compact ? 'w-10 h-10' : 'w-12 h-12'
              } ${
                isSelected
                  ? 'border-amber-400 bg-slate-800 -translate-y-0.5 shadow-md'
                  : 'border-slate-700 bg-slate-900/80 hover:border-slate-500'
              }`}
            >
              <span className="absolute top-0.5 left-1 text-[9px] sm:text-[10px] text-slate-400 font-mono-tabular">
                {idx + 1}
              </span>
              {slot.itemId && atlas && (
                <img
                  src={atlas.itemDataUrls[slot.itemId]}
                  alt={def?.name ?? slot.itemId}
                  className={`${compact ? 'w-6 h-6' : 'w-7 h-7'} pixelated pointer-events-none`}
                />
              )}
              {slot.count > 1 && (
                <span className="absolute bottom-0.5 right-1 text-[10px] sm:text-[11px] font-bold text-white font-mono-tabular drop-shadow">
                  {slot.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4 select-none">
      {/* Zona superior: Vida/Reloj + Botones de utilidad + Hotbar móvil compacta */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-4">
          {/* Panel de estado del jugador */}
          <div className="pointer-events-auto bg-slate-900/90 border border-slate-700/80 rounded-lg px-3 py-2 sm:px-4 sm:py-2.5 shadow-lg backdrop-blur-sm min-w-[205px] sm:min-w-[270px]">
            <div className="flex items-center justify-between gap-3 mb-1">
              <div className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-100">
                <Heart className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-500 fill-rose-500 shrink-0" />
                <span className="font-mono-tabular">
                  HP: {hud.hp}/{hud.maxHp}
                </span>
              </div>
              <div className="flex items-center gap-1 text-[11px] sm:text-xs text-slate-300 font-mono-tabular">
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

            <div className="w-full h-2 sm:h-2.5 bg-slate-800 rounded overflow-hidden border border-slate-700">
              <div
                className={`h-full transition-all duration-150 ${
                  hpPct > 35 ? 'bg-rose-500' : 'bg-amber-500'
                }`}
                style={{ width: `${hpPct}%` }}
              />
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] sm:text-xs text-slate-400">
              <span
                className="font-semibold"
                style={{ color: CHARACTER_DEFS[hud.characterId]?.accentColor ?? '#3b82f6' }}
              >
                {CHARACTER_DEFS[hud.characterId]?.name ?? 'Explorador'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{hud.depthLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-sky-300 font-mono-tabular">
                <Shield className="w-3 h-3 shrink-0" />
                Def: {hud.defense}
              </span>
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

          {/* Botones de utilidad + Toggle táctil y Zoom */}
          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedSlotRef(null);
                setCharacterModalOpen(false);
                engine?.toggleInventory();
              }}
              className={`flex items-center gap-1.5 px-2.5 py-2 sm:px-3 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                hud.inventoryOpen
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-slate-900/90 text-slate-100 border-slate-700/80 hover:bg-slate-800'
              }`}
            >
              <Backpack className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Inventario (E)</span>
              <span className="sm:hidden">Mochila</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (hud.inventoryOpen) {
                  engine?.toggleInventory(false);
                }
                setCharacterModalOpen((prev) => !prev);
              }}
              title="Cambiar personaje sin perder el mundo ni el inventario"
              className={`flex items-center gap-1.5 px-2.5 py-2 sm:px-3 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                characterModalOpen
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-slate-900/90 text-slate-100 border-slate-700/80 hover:bg-slate-800'
              }`}
            >
              <Users className="w-4 h-4 shrink-0 text-amber-300" />
              <span className="hidden sm:inline">Personaje</span>
            </button>

            <button
              type="button"
              onClick={() => engine?.cycleZoom()}
              title="Cambiar nivel de zoom"
              className="flex items-center gap-1 px-2.5 py-2 text-xs font-semibold rounded-lg bg-slate-900/90 text-slate-100 border border-slate-700/80 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer font-mono-tabular"
            >
              <ZoomIn className="w-4 h-4 shrink-0 text-sky-400" />
              <span>{hud.zoom}x</span>
            </button>

            <button
              type="button"
              onClick={handleSave}
              title="Guardar partida"
              className="flex items-center gap-1.5 px-2.5 py-2 sm:px-3 text-xs font-semibold rounded-lg bg-slate-900/90 text-slate-100 border border-slate-700/80 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="w-4 h-4 shrink-0 text-emerald-400" />
              <span className="hidden sm:inline">{saveFeedback ? 'Guardado' : 'Guardar'}</span>
            </button>

            <button
              type="button"
              onClick={() => setTouchEnabled((prev) => !prev)}
              title={touchEnabled ? 'Ocultar controles táctiles' : 'Mostrar controles táctiles'}
              className={`flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                touchEnabled
                  ? 'bg-sky-500/20 text-sky-300 border-sky-400/60'
                  : 'bg-slate-900/90 text-slate-300 border-slate-700/80 hover:bg-slate-800'
              }`}
            >
              <Gamepad2 className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">Táctil</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              title="Crear nuevo mundo"
              className={`flex items-center gap-1.5 px-2.5 py-2 sm:px-3 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                confirmReset
                  ? 'bg-rose-600 text-white border-rose-500 hover:bg-rose-500'
                  : 'bg-slate-900/90 text-slate-200 border-slate-700/80 hover:bg-slate-800'
              }`}
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">
                {confirmReset ? 'Confirmar reinicio' : 'Nuevo Mundo'}
              </span>
            </button>

            <button
              type="button"
              onClick={onToggleReducedHorror}
              title={
                reducedHorror
                  ? 'Modo Terror Suave activado (clic para intensidad normal)'
                  : 'Screamer intenso activado (clic para modo Terror Suave)'
              }
              className={`flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                reducedHorror
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60'
                  : 'bg-slate-900/90 text-rose-300 border-slate-700/80 hover:bg-slate-800'
              }`}
            >
              {reducedHorror ? (
                <EyeOff className="w-4 h-4 shrink-0" />
              ) : (
                <Eye className="w-4 h-4 shrink-0" />
              )}
              <span className="hidden lg:inline">
                {reducedHorror ? 'Terror: Suave' : 'Terror: Normal'}
              </span>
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

        {/* En modo táctil, ubicar la hotbar compacta arriba al centro para evitar solaparse con los pads inferiores */}
        {touchEnabled && !hud.inventoryOpen && !characterModalOpen && (
          <div className="flex justify-center pt-0.5">{renderHotbar(true)}</div>
        )}
      </div>

      {/* Modal de Cambio de Personaje en Partida */}
      {characterModalOpen && !hud.inventoryOpen && (
        <div className="pointer-events-auto self-center w-full max-w-2xl max-h-[82vh] overflow-y-auto bg-slate-900/95 border border-slate-700 rounded-xl p-4 sm:p-5 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-800">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-100">
                Cambiar de Personaje
              </h2>
              <p className="text-xs text-slate-400">
                Conserva tu mundo, cofres, armadura equipada e inventario sin duplicar objetos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCharacterModalOpen(false)}
              aria-label="Cerrar selector de personaje"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <CharacterSelector
            selectedId={hud.characterId}
            onSelect={(id) => engine?.setCharacter(id, true)}
          />
        </div>
      )}

      {/* Modal de Inventario, Cofre y Crafteo (E / Esc) */}
      {hud.inventoryOpen && (
        <div className="pointer-events-auto self-center w-full max-w-4xl max-h-[82vh] overflow-y-auto bg-slate-900/95 border border-slate-700 rounded-xl p-4 sm:p-5 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-800">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-100">
                {chestOpen ? 'Cofre de Almacenamiento y Mochila' : 'Mochila y Mesa de Crafteo'}
              </h2>
              <p className="text-xs text-slate-400">
                {chestOpen
                  ? 'Toca dos casillas para mover · Shift+Clic o clic derecho para transferencia rápida'
                  : 'Toca dos casillas para mover · Toca Consumir para restaurar HP'}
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
                      draggable={!!slot.itemId}
                      onDragStart={(e) => {
                        if (!slot.itemId) return;
                        setDraggedSlot({ source: 'inv', index: idx });
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', `inv:${idx}`);
                      }}
                      onDragEnd={() => {
                        setDraggedSlot(null);
                        setTrashDragOver(false);
                      }}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleDragDropBetween({ source: 'inv', index: idx });
                      }}
                      onClick={(e) => handleInventorySlotClick(idx, e)}
                      onContextMenu={(e) => handleSlotContextAction('inv', idx, e)}
                      title={formatSlotTooltip(slot, 'Vacío')}
                      className={`touch-manipulation relative aspect-square rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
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

              {/* Ranuras de Armadura Equipable + Ranura de Papelera */}
              <div className="mt-2.5 mb-3 p-2.5 rounded-lg bg-slate-950/65 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {ARMOR_SLOT_META.map(({ key, label }) => {
                    const equippedId = hud.armor[key];
                    const equippedDef = equippedId ? ITEM_DEFS[equippedId] : null;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          const invIdx =
                            selectedSlotRef?.source === 'inv' ? selectedSlotRef.index : null;
                          engine?.handleArmorSlotClick(key, invIdx);
                          setSelectedSlotRef(null);
                        }}
                        title={
                          equippedDef
                            ? `${equippedDef.name} (+${equippedDef.defense ?? 0} Def) · Clic para quitar`
                            : `Ranura de ${label} vacía`
                        }
                        className={`touch-manipulation relative w-12 h-12 rounded-lg border flex flex-col items-center justify-center transition-colors cursor-pointer ${
                          equippedId
                            ? 'border-sky-500/70 bg-slate-800/90 hover:border-sky-400'
                            : 'border-slate-700/80 bg-slate-900/70 hover:border-slate-500'
                        }`}
                      >
                        {equippedId && atlas ? (
                          <img
                            src={atlas.itemDataUrls[equippedId]}
                            alt={equippedDef?.name ?? label}
                            className="w-6 h-6 pixelated pointer-events-none"
                          />
                        ) : (
                          <Shield className="w-4 h-4 text-slate-600 pointer-events-none" />
                        )}
                        <span className="text-[9px] text-slate-400 leading-none mt-0.5">
                          {label}
                        </span>
                      </button>
                    );
                  })}

                  {/* Ranura de Papelera (Clic / Toque o Arrastrar) */}
                  <button
                    type="button"
                    disabled={!inspectedDef && !draggedSlot}
                    onClick={() => handleTrashAction()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setTrashDragOver(true);
                    }}
                    onDragLeave={() => setTrashDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setTrashDragOver(false);
                      if (draggedSlot) {
                        handleTrashAction(draggedSlot);
                        setDraggedSlot(null);
                      }
                    }}
                    title={
                      confirmTrash
                        ? 'Toca de nuevo para confirmar el descarte definitivo'
                        : 'Papelera: toca o arrastra aquí un objeto para descartarlo'
                    }
                    className={`touch-manipulation relative w-12 h-12 rounded-lg border border-dashed flex flex-col items-center justify-center transition-colors ${
                      trashDragOver || confirmTrash
                        ? 'border-rose-400 bg-rose-500/25 text-rose-200 cursor-pointer'
                        : inspectedDef
                        ? 'border-rose-500/60 bg-slate-900/80 text-rose-300 hover:border-rose-400 hover:bg-rose-500/15 cursor-pointer'
                        : 'border-slate-700/70 bg-slate-900/50 text-slate-600 cursor-not-allowed'
                    }`}
                  >
                    <Trash2 className="w-4 h-4 pointer-events-none" />
                    <span className="text-[9px] leading-none mt-0.5 font-semibold">
                      {confirmTrash ? '¿Seguro?' : 'Papelera'}
                    </span>
                  </button>
                </div>

                <div className="text-right">
                  <div className="inline-flex items-center gap-1 text-xs font-semibold text-sky-300 font-mono-tabular">
                    <Shield className="w-3.5 h-3.5 shrink-0" />
                    <span>Defensa: {hud.defense}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 font-mono-tabular">
                    Mitigación: -{Math.round(hud.defense * 0.6)} daño
                  </p>
                </div>
              </div>

              {/* Detalle del slot seleccionado o activo + acciones rápidas (Consumir / Equipar / Soltar / Descartar) */}
              <div className="mt-3 p-3 rounded-lg bg-slate-950/70 border border-slate-800 min-h-[68px] flex flex-col gap-2.5">
                {!inspectedDef || !inspectedSlot.slot?.itemId ? (
                  <p className="text-xs text-slate-500">
                    Selecciona un objeto para ver sus propiedades, soltarlo o descartarlo.
                  </p>
                ) : (
                  <>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="text-sm font-semibold text-slate-100 truncate">
                          {inspectedDef.name}
                        </p>
                        {(inspectedDef.category === 'sword' || inspectedDef.category === 'axe') && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono-tabular">
                            ATK {getSlotMeleeDamage(inspectedSlot.slot)}
                          </span>
                        )}
                        {inspectedDef.category === 'axe' && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-mono-tabular">
                            Tala {getSlotAxePower(inspectedSlot.slot)}
                          </span>
                        )}
                        {inspectedDef.category === 'pickaxe' && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-sky-500/20 text-sky-300 border border-sky-500/40 font-mono-tabular">
                            Nivel {inspectedDef.tier ?? 1} · ATK {getSlotMeleeDamage(inspectedSlot.slot)}
                          </span>
                        )}
                        {inspectedDef.toolMaterial && (
                          <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-slate-800 text-slate-300 border border-slate-700 font-mono-tabular">
                            Base {MATERIAL_BASE_VALUES[inspectedDef.toolMaterial].base}
                          </span>
                        )}
                        {inspectedDef.materialValue !== undefined && !inspectedDef.toolMaterial && (
                          <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-violet-500/20 text-violet-300 border border-violet-500/40 font-mono-tabular">
                            Tier Base {inspectedDef.materialValue}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {inspectedDef.description}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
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
                            className={`touch-manipulation flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors ${
                              hud.foodCooldown <= 0 && hud.hp < hud.maxHp
                                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 cursor-pointer'
                                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                            }`}
                          >
                            <Utensils className="w-3.5 h-3.5 shrink-0" />
                            <span>Consumir (+{inspectedDef.healAmount} HP)</span>
                          </button>
                        )}
                      {inspectedDef.category === 'armor' &&
                        inspectedSlot.invIndex !== null && (
                          <button
                            type="button"
                            onClick={() => {
                              if (inspectedSlot.invIndex !== null) {
                                engine?.equipArmorFromInventory(inspectedSlot.invIndex);
                                setSelectedSlotRef(null);
                              }
                            }}
                            className="touch-manipulation flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 bg-sky-500 text-slate-950 hover:bg-sky-400 transition-colors cursor-pointer"
                          >
                            <Shield className="w-3.5 h-3.5 shrink-0" />
                            <span>Equipar (+{inspectedDef.defense ?? 0} Def)</span>
                          </button>
                        )}

                      <button
                        type="button"
                        onClick={() => handleDropAction(false)}
                        title="Soltar 1 unidad al suelo"
                        className="touch-manipulation flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 bg-slate-800 text-amber-300 border border-slate-700 hover:border-amber-400/70 hover:bg-slate-700/80 transition-colors cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5 shrink-0" />
                        <span>{inspectedSlot.slot.count > 1 ? 'Soltar 1' : 'Soltar'}</span>
                      </button>

                      {inspectedSlot.slot.count > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDropAction(true)}
                          title="Soltar todo el stack al suelo"
                          className="touch-manipulation flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 bg-slate-800 text-slate-200 border border-slate-700 hover:border-amber-400/70 hover:bg-slate-700/80 transition-colors cursor-pointer font-mono-tabular"
                        >
                          <ArrowDown className="w-3.5 h-3.5 shrink-0" />
                          <span>Soltar Todo ({inspectedSlot.slot.count})</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleTrashAction()}
                        title={
                          isValuableItem(inspectedSlot.slot.itemId)
                            ? 'Descartar definitivamente (requiere confirmación)'
                            : 'Descartar definitivamente sin soltar al mundo'
                        }
                        className={`touch-manipulation ml-auto flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                          confirmTrash
                            ? 'bg-rose-600 text-white border-rose-400 hover:bg-rose-500'
                            : 'bg-slate-900 text-rose-300 border-rose-500/40 hover:bg-rose-500/15 hover:border-rose-400'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{confirmTrash ? '¿Confirmar?' : 'Descartar'}</span>
                      </button>
                    </div>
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
                        draggable={!!slot.itemId}
                        onDragStart={(e) => {
                          if (!slot.itemId) return;
                          setDraggedSlot({ source: 'chest', index: cIdx });
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', `chest:${cIdx}`);
                        }}
                        onDragEnd={() => {
                          setDraggedSlot(null);
                          setTrashDragOver(false);
                        }}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleDragDropBetween({ source: 'chest', index: cIdx });
                        }}
                        onClick={(e) => handleChestSlotClick(cIdx, e)}
                        onContextMenu={(e) => handleSlotContextAction('chest', cIdx, e)}
                        title={formatSlotTooltip(slot, 'Ranura vacía')}
                        className={`touch-manipulation relative aspect-square rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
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
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100 truncate">
                              <span className="truncate">
                                {resultDef.name}
                                {recipe.resultCount > 1 ? ` ×${recipe.resultCount}` : ''}
                              </span>
                              {(resultDef.category === 'sword' || resultDef.category === 'axe') &&
                                resultDef.meleeDamage && (
                                  <span className="px-1.5 py-0.2 text-[10px] font-bold rounded bg-amber-500/20 text-amber-300 border border-amber-500/35 font-mono-tabular shrink-0">
                                    ATK {resultDef.meleeDamage}+
                                  </span>
                                )}
                              {resultDef.category === 'pickaxe' && resultDef.tier && (
                                <span className="px-1.5 py-0.2 text-[10px] font-semibold rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 font-mono-tabular shrink-0">
                                  Nv.{resultDef.tier}
                                </span>
                              )}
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

      {/* Zona inferior: Joystick Circular Multi-Touch (móvil) o Hotbar estándar (escritorio) */}
      {touchEnabled && !hud.inventoryOpen && !characterModalOpen ? (
        <div className="flex items-end justify-between gap-2 pb-1">
          {/* Joystick Circular Virtual (esquina inferior izquierda) */}
          <div
            ref={joystickRef}
            onPointerDown={handleJoystickPointerDown}
            onPointerMove={handleJoystickPointerMove}
            onPointerUp={handleJoystickPointerRelease}
            onPointerCancel={handleJoystickPointerRelease}
            onLostPointerCapture={handleJoystickPointerRelease}
            onContextMenu={(e) => e.preventDefault()}
            role="slider"
            aria-label="Joystick de movimiento"
            aria-valuemin={-100}
            aria-valuemax={100}
            aria-valuenow={Math.round((joystickKnob.x / JOYSTICK_MAX_RADIUS) * 100)}
            className="pointer-events-auto touch-control relative w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-slate-950/50 border-2 border-slate-600/75 backdrop-blur-sm flex items-center justify-center shadow-xl"
          >
            {/* Guía de zona muerta (15%) */}
            <div className="w-5 h-5 rounded-full border border-slate-500/35 pointer-events-none" />

            <ChevronLeft
              className={`absolute left-2 w-4 h-4 pointer-events-none transition-colors ${
                joystickDir === -1 ? 'text-amber-300' : 'text-slate-500/80'
              }`}
            />
            <ChevronRight
              className={`absolute right-2 w-4 h-4 pointer-events-none transition-colors ${
                joystickDir === 1 ? 'text-amber-300' : 'text-slate-500/80'
              }`}
            />

            {/* Perilla interior móvil */}
            <div
              style={{
                transform: `translate3d(${joystickKnob.x}px, ${joystickKnob.y}px, 0)`,
              }}
              className={`w-12 h-12 rounded-full border-2 pointer-events-none shadow-lg transition-colors ${
                joystickDir !== 0
                  ? 'bg-amber-400/90 border-amber-200'
                  : 'bg-slate-800/90 border-slate-400/80'
              }`}
            />
          </div>

          {/* Botones de Acción Derecha: Usar/Colocar, Atacar/Minar y Saltar */}
          <div className="pointer-events-auto touch-control flex items-end gap-2">
            <div className="flex flex-col items-end gap-2">
              {/* Usar / Colocar */}
              <button
                type="button"
                onPointerDown={handleSecondaryDown}
                onPointerUp={handleSecondaryUp}
                onPointerCancel={handleSecondaryUp}
                onLostPointerCapture={handleSecondaryUp}
                onContextMenu={(e) => e.preventDefault()}
                aria-label={secondaryLabel}
                className={`touch-control w-16 h-14 sm:w-[70px] sm:h-16 rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 backdrop-blur-sm transition-transform ${
                  secondaryPressed
                    ? 'bg-emerald-500/85 border-emerald-300 text-slate-950 scale-95'
                    : 'bg-slate-900/80 border-emerald-500/60 text-emerald-300'
                }`}
              >
                <Hand className="w-5 h-5 pointer-events-none" />
                <span className="text-[10px] font-bold uppercase tracking-wide pointer-events-none">
                  {secondaryLabel}
                </span>
              </button>

              {/* Atacar / Minar (mantener para auto-swing o minería continua) */}
              <button
                type="button"
                onPointerDown={handlePrimaryDown}
                onPointerUp={handlePrimaryUp}
                onPointerCancel={handlePrimaryUp}
                onLostPointerCapture={handlePrimaryUp}
                onContextMenu={(e) => e.preventDefault()}
                aria-label={primaryLabel}
                className={`touch-control w-20 h-[72px] sm:w-[88px] sm:h-20 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 backdrop-blur-sm transition-transform shadow-lg ${
                  primaryPressed
                    ? isSwordEquipped
                      ? 'bg-rose-500/90 border-rose-300 text-white scale-95'
                      : 'bg-amber-500/90 border-amber-300 text-slate-950 scale-95'
                    : isSwordEquipped
                    ? 'bg-slate-900/85 border-rose-500/75 text-rose-300'
                    : 'bg-slate-900/85 border-amber-500/75 text-amber-300'
                }`}
              >
                {isSwordEquipped ? (
                  <Swords className="w-6 h-6 pointer-events-none" />
                ) : (
                  <Pickaxe className="w-6 h-6 pointer-events-none" />
                )}
                <span className="text-[11px] font-bold uppercase tracking-wide pointer-events-none">
                  {primaryLabel}
                </span>
              </button>
            </div>

            {/* Saltar (respuesta inmediata + salto variable al soltar) */}
            <button
              type="button"
              onPointerDown={handleJumpDown}
              onPointerUp={handleJumpUp}
              onPointerCancel={handleJumpUp}
              onLostPointerCapture={handleJumpUp}
              onContextMenu={(e) => e.preventDefault()}
              aria-label="Saltar"
              className={`touch-control w-16 h-24 sm:w-[74px] sm:h-28 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 backdrop-blur-sm transition-transform shadow-lg ${
                jumpPressed
                  ? 'bg-sky-500/90 border-sky-200 text-slate-950 scale-95'
                  : 'bg-slate-900/85 border-sky-500/70 text-sky-300'
              }`}
            >
              <ArrowUp className="w-7 h-7 pointer-events-none" />
              <span className="text-[11px] font-bold uppercase tracking-wide pointer-events-none">
                Saltar
              </span>
            </button>
          </div>
        </div>
      ) : (
        !hud.inventoryOpen && !characterModalOpen && renderHotbar(false)
      )}
    </div>
  );
};
