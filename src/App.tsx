'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameCanvas } from './components/GameCanvas';
import { HUD } from './components/HUD';
import { ScreamerOverlay } from './components/ScreamerOverlay';
import { soundEngine } from './game/audio';
import { GameEngine } from './game/engine';
import {
  GameScreenState,
  HorrorEnemyKind,
  HudSnapshot,
  INVENTORY_SIZE,
} from './game/types';

const HORROR_SETTINGS_KEY = 'terrarialite_horror_settings_v1';

const INITIAL_HUD: HudSnapshot = {
  hp: 100,
  maxHp: 100,
  armor: { helmet: null, chestplate: null, boots: null },
  defense: 0,
  selectedSlot: 0,
  inventory: Array.from({ length: INVENTORY_SIZE }, () => ({ itemId: null, count: 0 })),
  timeOfDay: 0.38,
  dayCount: 1,
  depthLabel: 'Superficie',
  nearWorkbench: false,
  nearFurnace: false,
  inventoryOpen: false,
  activeChestKey: null,
  activeChestSlots: null,
  foodCooldown: 0,
  enemiesCount: 0,
  lastSavedAt: null,
  zoom: 1,
};

function loadReducedHorrorSetting(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(HORROR_SETTINGS_KEY) === '1';
  } catch {
    return false;
  }
}

export default function App() {
  const engineRef = useRef<GameEngine | null>(null);
  const [engineReady, setEngineReady] = useState<GameEngine | null>(null);
  const [screenState, setScreenState] = useState<GameScreenState>('TITLE_MENU');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [hasSavedWorld, setHasSavedWorld] = useState(false);
  const [killerHorror, setKillerHorror] = useState<HorrorEnemyKind | null>(null);
  const [reducedHorror, setReducedHorror] = useState<boolean>(() => loadReducedHorrorSetting());
  const reducedHorrorRef = useRef(reducedHorror);
  reducedHorrorRef.current = reducedHorror;

  const handleToggleReducedHorror = useCallback(() => {
    setReducedHorror((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(HORROR_SETTINGS_KEY, next ? '1' : '0');
        } catch {
          // Ignorar errores de almacenamiento
        }
      }
      return next;
    });
  }, []);

  useEffect(() => {
    setHasSavedWorld(GameEngine.hasSavedWorld());
    const instance = new GameEngine(
      (snapshot) => setHud(snapshot),
      (killer) => {
        if (killer) {
          setKillerHorror(killer);
          soundEngine.playScreamer(reducedHorrorRef.current);
          setScreenState('SCREAMER');
        } else {
          setKillerHorror(null);
          setScreenState('GAME_OVER');
        }
      }
    );
    engineRef.current = instance;
    setEngineReady(instance);
    instance.emitHudSnapshot();
  }, []);

  const handleScreamerComplete = useCallback(() => {
    setScreenState('GAME_OVER');
  }, []);

  const handleStartContinue = () => {
    setScreenState('PLAYING');
  };

  const handleStartNew = () => {
    if (engineRef.current) {
      engineRef.current.createNewWorld();
      setHasSavedWorld(true);
    }
    setKillerHorror(null);
    setScreenState('PLAYING');
  };

  const handleRespawn = () => {
    if (engineRef.current) {
      engineRef.current.respawnPlayer();
    }
    setKillerHorror(null);
    setScreenState('PLAYING');
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950">
      <GameCanvas engine={engineReady} screenState={screenState} />

      {screenState === 'PLAYING' && (
        <HUD
          engine={engineReady}
          hud={hud}
          reducedHorror={reducedHorror}
          onToggleReducedHorror={handleToggleReducedHorror}
        />
      )}

      {screenState === 'SCREAMER' && killerHorror && (
        <ScreamerOverlay
          killerKind={killerHorror}
          reducedIntensity={reducedHorror}
          onComplete={handleScreamerComplete}
        />
      )}

      {screenState === 'TITLE_MENU' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-6">
          <div className="w-full max-w-lg rounded-2xl bg-slate-900/95 border border-slate-700/80 p-8 shadow-2xl">
            <h1 className="font-display text-4xl font-bold tracking-tight text-slate-50">
              TerrariaLite
            </h1>
            <p className="mt-2 text-sm text-slate-300 leading-relaxed">
              Explora cavernas generadas proceduralmente, forja armaduras, construye refugios iluminados y sobrevive a los horrores nocturnos.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3 text-xs text-slate-300 bg-slate-950/60 border border-slate-800 rounded-xl p-4">
              <div>
                <span className="font-semibold text-amber-300">A / D o Joystick:</span> Moverse
              </div>
              <div>
                <span className="font-semibold text-amber-300">Espacio / W:</span> Salto variable
              </div>
              <div>
                <span className="font-semibold text-amber-300">Clic Izquierdo:</span> Minar / Atacar
              </div>
              <div>
                <span className="font-semibold text-amber-300">Clic Derecho:</span> Colocar / Equipar
              </div>
              <div>
                <span className="font-semibold text-amber-300">1 - 9 o Rueda:</span> Hotbar
              </div>
              <div>
                <span className="font-semibold text-amber-300">E o Esc:</span> Inventario y Armadura
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              {hasSavedWorld ? (
                <>
                  <button
                    type="button"
                    onClick={handleStartContinue}
                    className="flex-1 px-5 py-2.5 text-sm font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Continuar Mundo
                  </button>
                  <button
                    type="button"
                    onClick={handleStartNew}
                    className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-slate-800 text-slate-100 border border-slate-700 hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Nuevo Mundo
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleStartContinue}
                  className="w-full px-5 py-2.5 text-sm font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Jugar Ahora
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {screenState === 'GAME_OVER' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-6">
          <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-rose-900/60 p-7 text-center shadow-2xl">
            <h2 className="font-display text-3xl font-bold text-rose-400">
              Has Caído
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              {killerHorror === 'colossus_reaper'
                ? `El Segador Colosal acabó contigo en el Día ${hud.dayCount}.`
                : killerHorror === 'shadow_stalker'
                ? `El Acechador Sombrío te atrapó en el Día ${hud.dayCount}.`
                : `Sobreviviste hasta el Día ${hud.dayCount}. Tu mundo e inventario siguen intactos.`}
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleRespawn}
                className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap cursor-pointer"
              >
                Reaparecer
              </button>
              <button
                type="button"
                onClick={handleStartNew}
                className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700 transition-colors whitespace-nowrap cursor-pointer"
              >
                Nuevo Mundo
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
