import { soundEngine } from './audio';
import { SpriteAtlas, getSpriteAtlas } from './sprites';
import {
  AnimalEntity,
  AnimalKind,
  ArmorSlotType,
  CHARACTER_DEFS,
  CHEST_SIZE,
  CRAFTING_RECIPES,
  CraftingRecipe,
  DAY_DURATION_SEC,
  DroppedItem,
  EnemyEntity,
  EnemyKind,
  EquippedArmor,
  FloatingText,
  HOTBAR_SIZE,
  HORROR_ENEMY_CONFIG,
  HorrorEnemyKind,
  HudSnapshot,
  INVENTORY_SIZE,
  ITEM_DEFS,
  ImpactRing,
  InventorySlot,
  ItemId,
  MAX_REACH_TILES,
  MAX_STACK,
  Particle,
  PlayableCharacterDef,
  PlayableCharacterId,
  PlayerState,
  SELECTED_CHARACTER_STORAGE_KEY,
  SerializedWorld,
  SlimeVariant,
  TILE_DEFS,
  TILE_SIZE,
  TileId,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  WallId,
  getForgedWeaponDamage,
  getSlotAxePower,
  getSlotMeleeDamage,
} from './types';
import { generateWorld } from './worldGen';

const SAVE_STORAGE_KEY = 'terrarialite_world_save_v1';

function encodeRle(arr: Uint8Array): number[] {
  const out: number[] = [];
  if (arr.length === 0) return out;
  let current = arr[0];
  let count = 1;
  for (let i = 1; i < arr.length; i++) {
    if (arr[i] === current) {
      count++;
    } else {
      out.push(current, count);
      current = arr[i];
      count = 1;
    }
  }
  out.push(current, count);
  return out;
}

function decodeRle(rle: number[], expectedLength: number): Uint8Array | null {
  const out = new Uint8Array(expectedLength);
  let offset = 0;
  for (let i = 0; i < rle.length; i += 2) {
    const val = rle[i];
    const count = rle[i + 1];
    if (offset + count > expectedLength) return null;
    out.fill(val, offset, offset + count);
    offset += count;
  }
  return offset === expectedLength ? out : null;
}

function createInitialInventory(): InventorySlot[] {
  const slots: InventorySlot[] = Array.from({ length: INVENTORY_SIZE }, () => ({
    itemId: null,
    count: 0,
  }));
  slots[0] = { itemId: 'wood_pickaxe', count: 1 };
  slots[1] = { itemId: 'wood_axe', count: 1 };
  slots[2] = { itemId: 'wood_sword', count: 1 };
  slots[3] = { itemId: 'torch', count: 8 };
  return slots;
}

export class GameEngine {
  private atlas: SpriteAtlas;
  private seed = 0;
  private tiles: Uint8Array;
  private walls: Uint8Array;
  private lightGrid: Uint8Array;
  private lightQueue: Int32Array;
  private lightDirty = true;
  private lastAmbientLight = -1;

  public player: PlayerState;
  public characterId: PlayableCharacterId = 'explorer';
  public inventory: InventorySlot[];
  public selectedSlot = 0;
  public inventoryOpen = false;
  public chests: Record<string, InventorySlot[]> = {};
  public activeChestKey: string | null = null;

  public enemies: EnemyEntity[] = [];
  public animals: AnimalEntity[] = [];
  public droppedItems: DroppedItem[] = [];
  public particles: Particle[] = [];
  public impactRings: ImpactRing[] = [];
  public floatingTexts: FloatingText[] = [];

  private nextEntityId = 1;
  public timeOfDay = 0.38; // Empieza por la mañana (~09:00)
  public dayCount = 1;
  public lastSavedAt: number | null = null;

  // Cámara y zoom
  public camX = 0;
  public camY = 0;
  public viewW = 1280;
  public viewH = 720;
  public zoom = 1;

  // Inputs (teclado/ratón + táctil multi-touch)
  private keys = new Set<string>();
  public mouseScreenX = 0;
  public mouseScreenY = 0;
  public mouseLeftDown = false;
  public mouseRightDown = false;
  private jumpHeld = false;
  public touchControlsActive = false;
  private touchMoveDir: -1 | 0 | 1 = 0;
  private touchJumpHeld = false;
  private touchPrimaryDown = false;
  private touchMoveAxis = 0;
  public touchAimActive = false;
  private hasCustomTouchAim = false;

  public armor: EquippedArmor = {
    helmet: null,
    chestplate: null,
    boots: null,
  };

  // Animación y física de movimiento del jugador
  private playerSquashX = 1;
  private playerSquashY = 1;
  private playerLeanAngle = 0;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private stepDustTimer = 0;
  private hitStopTimer = 0;
  private ambientParticleTimer = 0;

  // Minería actual y feel
  private miningTileX = -1;
  private miningTileY = -1;
  private miningProgress = 0;
  private miningMax = 1;
  private miningSwingCooldown = 0;
  private miningBufferTimer = 0;
  private digSoundCooldown = 0;
  private attackCooldown = 0;
  private attackBufferTimer = 0;
  private currentSwingId = 0;
  private activeSwingDamage = 0;
  private activeSwingKnockback = 0;
  private activeSwingIsMelee = false;
  private swingTrailColor = '#fef08a';
  private swingTrailGlow = 'rgba(254, 240, 138, 0.32)';
  private cameraShakeTimer = 0;
  private cameraShakeIntensity = 0;
  private blockPulses: { tx: number; ty: number; timer: number; maxTimer: number }[] = [];
  private collapseQueue: { tx: number; ty: number; delay: number }[] = [];
  private plantedSaplings: { tx: number; ty: number; timer: number }[] = [];
  private spawnTimer = 2.0;
  private animalSpawnTimer = 1.2;
  private foodCooldown = 0;
  private fuseSoundCooldown = 0;
  private autoSaveTimer = 0;
  private regenTimer = 0;
  private hintCooldown = 0;
  private playerBurnTimer = 0;
  private playerLavaCooldown = 0;

  // Callbacks
  private onHudUpdate: (snapshot: HudSnapshot) => void;
  private onGameOver: (killerHorror?: HorrorEnemyKind) => void;
  private hudSyncTimer = 0;

  constructor(
    onHudUpdate: (snapshot: HudSnapshot) => void,
    onGameOver: (killerHorror?: HorrorEnemyKind) => void
  ) {
    this.atlas = getSpriteAtlas();
    this.onHudUpdate = onHudUpdate;
    this.onGameOver = onGameOver;

    this.tiles = new Uint8Array(WORLD_WIDTH * WORLD_HEIGHT);
    this.walls = new Uint8Array(WORLD_WIDTH * WORLD_HEIGHT);
    this.lightGrid = new Uint8Array(WORLD_WIDTH * WORLD_HEIGHT);
    this.lightQueue = new Int32Array(WORLD_WIDTH * WORLD_HEIGHT * 2);

    this.characterId = this.loadSelectedCharacterFromStorage();
    this.inventory = createInitialInventory();
    this.player = this.createDefaultPlayer(WORLD_WIDTH / 2, 34);

    if (!this.loadFromStorage()) {
      this.createNewWorld();
    }
  }

  private isValidCharacterId(id: unknown): id is PlayableCharacterId {
    return typeof id === 'string' && Object.prototype.hasOwnProperty.call(CHARACTER_DEFS, id);
  }

  private loadSelectedCharacterFromStorage(): PlayableCharacterId {
    if (typeof window === 'undefined') return 'explorer';
    try {
      const saved = window.localStorage.getItem(SELECTED_CHARACTER_STORAGE_KEY);
      if (this.isValidCharacterId(saved)) {
        return saved;
      }
    } catch {
      // Ignorar errores de lectura en almacenamiento local
    }
    return 'explorer';
  }

  private saveSelectedCharacterToStorage(id: PlayableCharacterId) {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(SELECTED_CHARACTER_STORAGE_KEY, id);
    } catch {
      // Ignorar errores de escritura en almacenamiento local
    }
  }

  public getCharacterDef(): PlayableCharacterDef {
    return CHARACTER_DEFS[this.characterId] ?? CHARACTER_DEFS.explorer;
  }

  public setCharacter(id: PlayableCharacterId, fromGameplay = true) {
    if (!this.isValidCharacterId(id)) return;
    const prevMaxHp = Math.max(1, this.player.maxHp);
    const prevRatio = Math.max(0, Math.min(1, this.player.hp / prevMaxHp));

    this.characterId = id;
    this.saveSelectedCharacterToStorage(id);

    const nextDef = this.getCharacterDef();
    this.player.maxHp = nextDef.maxHp;
    this.player.hp = Math.max(1, Math.min(nextDef.maxHp, Math.round(prevRatio * nextDef.maxHp)));

    if (fromGameplay) {
      const pcx = this.player.x + this.player.width / 2;
      const pcy = this.player.y + this.player.height / 2;
      this.spawnBurstParticles(pcx, pcy, nextDef.accentColor, 14);
      this.spawnImpactRing(pcx, pcy, 28, nextDef.accentColor, 2.5);
      this.addFloatingText(pcx, this.player.y - 12, nextDef.name, nextDef.accentColor);
      soundEngine.playPlace();
      this.saveToStorage();
    } else {
      if (typeof window !== 'undefined' && window.localStorage.getItem(SAVE_STORAGE_KEY)) {
        this.saveToStorage();
      } else {
        this.emitHudSnapshot();
      }
    }
  }

  private createDefaultPlayer(tileX: number, tileY: number): PlayerState {
    const px = tileX * TILE_SIZE + 2;
    const py = tileY * TILE_SIZE - 12;
    const charDef = this.getCharacterDef();
    return {
      x: px,
      y: py,
      vx: 0,
      vy: 0,
      width: 18,
      height: 34,
      hp: charDef.maxHp,
      maxHp: charDef.maxHp,
      facing: 1,
      onGround: false,
      walkCycle: 0,
      swingTimer: 0,
      swingDuration: 0.22,
      aimAngle: 0,
      swingAimAngle: 0,
      swingRangePx: 68,
      swingArcRad: (165 * Math.PI) / 180,
      invulnTimer: 0,
      spawnX: px,
      spawnY: py,
    };
  }

  public createNewWorld() {
    const world = generateWorld();
    this.seed = world.seed;
    this.tiles = world.tiles;
    this.walls = world.walls;
    this.chests = world.chests;
    this.activeChestKey = null;
    this.inventory = createInitialInventory();
    this.armor = { helmet: null, chestplate: null, boots: null };
    this.selectedSlot = 0;
    this.player = this.createDefaultPlayer(world.spawnTileX, world.spawnTileY);
    this.enemies = [];
    this.animals = [];
    this.droppedItems = [];
    this.particles = [];
    this.impactRings = [];
    this.floatingTexts = [];
    this.blockPulses = [];
    this.collapseQueue = [];
    this.plantedSaplings = [];
    this.foodCooldown = 0;
    this.playerBurnTimer = 0;
    this.playerLavaCooldown = 0;
    this.playerSquashX = 1;
    this.playerSquashY = 1;
    this.playerLeanAngle = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.hitStopTimer = 0;
    this.timeOfDay = 0.38;
    this.dayCount = 1;
    this.lightDirty = true;
    this.lastAmbientLight = -1;
    this.camX = this.player.x - this.viewW / 2;
    this.camY = this.player.y - this.viewH / 2;
    this.saveToStorage();
    this.emitHudSnapshot();
  }

  public respawnPlayer() {
    this.player.x = this.player.spawnX;
    this.player.y = this.player.spawnY;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.hp = this.player.maxHp;
    this.player.invulnTimer = 1.5;
    this.playerBurnTimer = 0;
    this.playerLavaCooldown = 0;
    this.playerSquashX = 1;
    this.playerSquashY = 1;
    this.playerLeanAngle = 0;
    this.hitStopTimer = 0;
    this.enemies = this.enemies.filter((e) => {
      const dx = e.x - this.player.x;
      const dy = e.y - this.player.y;
      return Math.hypot(dx, dy) > 220;
    });
    this.emitHudSnapshot();
  }

  public saveToStorage(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const now = Date.now();
      const payload: SerializedWorld = {
        version: 1,
        seed: this.seed,
        width: WORLD_WIDTH,
        height: WORLD_HEIGHT,
        tilesRle: encodeRle(this.tiles),
        wallsRle: encodeRle(this.walls),
        chests: this.chests,
        armor: this.armor,
        characterId: this.characterId,
        player: {
          x: this.player.x,
          y: this.player.y,
          hp: this.player.hp,
          spawnX: this.player.spawnX,
          spawnY: this.player.spawnY,
        },
        inventory: this.inventory,
        selectedSlot: this.selectedSlot,
        droppedItems: this.droppedItems.slice(-120).map((d) => ({
          itemId: d.itemId,
          count: d.count,
          atk: d.atk,
          x: d.x,
          y: d.y,
          vx: d.vx,
          vy: d.vy,
          age: d.age,
          pickupDelay: d.pickupDelay,
        })),
        timeOfDay: this.timeOfDay,
        dayCount: this.dayCount,
        savedAt: now,
      };
      window.localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
      this.lastSavedAt = now;
      this.emitHudSnapshot();
      return true;
    } catch {
      return false;
    }
  }

  public loadFromStorage(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const raw = window.localStorage.getItem(SAVE_STORAGE_KEY);
      if (!raw) return false;
      const data = JSON.parse(raw) as SerializedWorld;
      if (
        data.version !== 1 ||
        data.width !== WORLD_WIDTH ||
        data.height !== WORLD_HEIGHT
      ) {
        return false;
      }
      const decodedTiles = decodeRle(data.tilesRle, WORLD_WIDTH * WORLD_HEIGHT);
      const decodedWalls = decodeRle(data.wallsRle, WORLD_WIDTH * WORLD_HEIGHT);
      if (!decodedTiles || !decodedWalls) return false;

      this.seed = data.seed;
      this.tiles = decodedTiles;
      this.walls = decodedWalls;
      this.chests = {};
      if (data.chests && typeof data.chests === 'object') {
        for (const [k, slots] of Object.entries(data.chests)) {
          if (Array.isArray(slots)) {
            const normalized: InventorySlot[] = slots
              .slice(0, CHEST_SIZE)
              .map((s) => ({
                itemId: s?.itemId ?? null,
                count: s?.count ?? 0,
                ...(s?.atk !== undefined ? { atk: s.atk } : {}),
              }));
            while (normalized.length < CHEST_SIZE) {
              normalized.push({ itemId: null, count: 0 });
            }
            this.chests[k] = normalized;
          }
        }
      }
      this.activeChestKey = null;
      this.enemies = [];
      this.animals = [];
      this.droppedItems = Array.isArray(data.droppedItems)
        ? data.droppedItems
            .filter((d) => d && d.itemId && ITEM_DEFS[d.itemId] && d.count > 0)
            .slice(-120)
            .map((d) => ({
              id: this.nextEntityId++,
              itemId: d.itemId,
              count: d.count,
              atk: d.atk,
              x: d.x,
              y: d.y,
              vx: d.vx ?? 0,
              vy: d.vy ?? 0,
              age: d.age ?? 0,
              pickupDelay: d.pickupDelay ?? 0.18,
            }))
        : [];
      this.foodCooldown = 0;
      this.armor = {
        helmet: data.armor?.helmet && ITEM_DEFS[data.armor.helmet] ? data.armor.helmet : null,
        chestplate: data.armor?.chestplate && ITEM_DEFS[data.armor.chestplate] ? data.armor.chestplate : null,
        boots: data.armor?.boots && ITEM_DEFS[data.armor.boots] ? data.armor.boots : null,
      };

      const storedCharacter = this.loadSelectedCharacterFromStorage();
      const hasExplicitStoredChar =
        typeof window !== 'undefined' &&
        this.isValidCharacterId(window.localStorage.getItem(SELECTED_CHARACTER_STORAGE_KEY));
      if (hasExplicitStoredChar) {
        this.characterId = storedCharacter;
      } else if (this.isValidCharacterId(data.characterId)) {
        this.characterId = data.characterId;
        this.saveSelectedCharacterToStorage(data.characterId);
      } else {
        this.characterId = 'explorer';
      }
      const charDef = this.getCharacterDef();

      this.inventory = data.inventory.slice(0, INVENTORY_SIZE);
      while (this.inventory.length < INVENTORY_SIZE) {
        this.inventory.push({ itemId: null, count: 0 });
      }
      this.selectedSlot = Math.max(0, Math.min(HOTBAR_SIZE - 1, data.selectedSlot ?? 0));
      this.player = {
        ...this.createDefaultPlayer(WORLD_WIDTH / 2, 34),
        x: data.player.x,
        y: data.player.y,
        hp: Math.max(1, Math.min(charDef.maxHp, data.player.hp || charDef.maxHp)),
        maxHp: charDef.maxHp,
        spawnX: data.player.spawnX,
        spawnY: data.player.spawnY,
      };
      this.timeOfDay = data.timeOfDay ?? 0.38;
      this.dayCount = data.dayCount ?? 1;
      this.lastSavedAt = data.savedAt ?? Date.now();
      this.lightDirty = true;
      this.lastAmbientLight = -1;
      this.camX = this.player.x - this.viewW / 2;
      this.camY = this.player.y - this.viewH / 2;
      this.emitHudSnapshot();
      return true;
    } catch {
      return false;
    }
  }

  public static hasSavedWorld(): boolean {
    if (typeof window === 'undefined') return false;
    return Boolean(window.localStorage.getItem(SAVE_STORAGE_KEY));
  }

  private getTile(tx: number, ty: number): TileId {
    if (tx < 0 || tx >= WORLD_WIDTH || ty < 0 || ty >= WORLD_HEIGHT) {
      return TileId.BEDROCK;
    }
    return this.tiles[ty * WORLD_WIDTH + tx] as TileId;
  }

  private setTile(tx: number, ty: number, tile: TileId) {
    if (tx < 0 || tx >= WORLD_WIDTH || ty < 0 || ty >= WORLD_HEIGHT) return;
    this.tiles[ty * WORLD_WIDTH + tx] = tile;
    this.lightDirty = true;
  }

  private getWall(tx: number, ty: number): WallId {
    if (tx < 0 || tx >= WORLD_WIDTH || ty < 0 || ty >= WORLD_HEIGHT) {
      return WallId.NONE;
    }
    return this.walls[ty * WORLD_WIDTH + tx] as WallId;
  }

  private isSolidAt(tx: number, ty: number): boolean {
    const id = this.getTile(tx, ty);
    return TILE_DEFS[id].solid;
  }

  // Nivel de luz ambiental solar (3 de noche cerrada, 15 de día pleno)
  private getAmbientSkyLight(): number {
    // timeOfDay: 0 = medianoche, 0.25 = amanecer, 0.5 = mediodía, 0.75 = atardecer
    const sunWave = Math.sin((this.timeOfDay - 0.25) * Math.PI * 2);
    const normalized = Math.max(0, Math.min(1, (sunWave + 0.35) / 1.1));
    return Math.round(3 + normalized * 12);
  }

  private recomputeLighting() {
    const ambient = this.getAmbientSkyLight();
    this.lightGrid.fill(0);

    let qHead = 0;
    let qTail = 0;
    const queue = this.lightQueue;
    const maxLen = queue.length;

    const pushLight = (tx: number, ty: number, level: number) => {
      const idx = ty * WORLD_WIDTH + tx;
      if (level > this.lightGrid[idx]) {
        this.lightGrid[idx] = level;
        queue[qTail] = idx;
        qTail = (qTail + 1) % maxLen;
      }
    };

    // 1. Luz solar desde el cielo hacia abajo + antorchas
    for (let x = 0; x < WORLD_WIDTH; x++) {
      let sun = ambient;
      for (let y = 0; y < WORLD_HEIGHT; y++) {
        const idx = y * WORLD_WIDTH + x;
        const tile = this.tiles[idx] as TileId;
        const wall = this.walls[idx] as WallId;

        if (tile === TileId.TORCH) {
          pushLight(x, y, 14);
        } else if (tile === TileId.LAVA) {
          pushLight(x, y, 13);
        } else if (tile === TileId.FURNACE) {
          pushLight(x, y, 11);
        }

        if (sun > 0) {
          if (
            tile === TileId.AIR ||
            tile === TileId.TORCH ||
            tile === TileId.LAVA ||
            tile === TileId.WORKBENCH ||
            tile === TileId.CHEST ||
            tile === TileId.BED ||
            tile === TileId.FURNACE ||
            tile === TileId.SAPLING ||
            tile === TileId.WOOD_LOG
          ) {
            if (wall !== WallId.NONE) {
              sun = Math.max(0, sun - 2);
            }
            if (sun > 0) pushLight(x, y, sun);
          } else if (tile === TileId.LEAVES) {
            sun = Math.max(0, sun - 1);
            if (sun > 0) pushLight(x, y, sun);
          } else {
            // Bloque sólido detiene la columna directa de sol
            pushLight(x, y, Math.max(0, sun - 2));
            sun = 0;
          }
        }
      }
    }

    // 2. Propagación BFS de luz por vecindario
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    while (qHead !== qTail) {
      const idx = queue[qHead];
      qHead = (qHead + 1) % maxLen;
      const currentLight = this.lightGrid[idx];
      if (currentLight <= 1) continue;

      const cx = idx % WORLD_WIDTH;
      const cy = Math.floor(idx / WORLD_WIDTH);

      for (let d = 0; d < 4; d++) {
        const nx = cx + dirs[d][0];
        const ny = cy + dirs[d][1];
        if (nx < 0 || nx >= WORLD_WIDTH || ny < 0 || ny >= WORLD_HEIGHT) continue;
        const nIdx = ny * WORLD_WIDTH + nx;
        const nTile = this.tiles[nIdx] as TileId;
        const decay = TILE_DEFS[nTile].solid ? 3 : 1;
        const nextLevel = currentLight - decay;
        if (nextLevel > this.lightGrid[nIdx]) {
          this.lightGrid[nIdx] = nextLevel;
          queue[qTail] = nIdx;
          qTail = (qTail + 1) % maxLen;
        }
      }
    }

    this.lightDirty = false;
    this.lastAmbientLight = ambient;
  }

  // Gestión de teclado e inputs
  public setKey(code: string, down: boolean) {
    if (down) {
      this.keys.add(code);
      if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
        if (!this.jumpHeld && !this.inventoryOpen) {
          this.jumpBufferTimer = 0.12;
        }
        this.jumpHeld = true;
      }
      if (code.startsWith('Digit')) {
        const num = parseInt(code.replace('Digit', ''), 10);
        if (num >= 1 && num <= HOTBAR_SIZE) {
          this.selectHotbarSlot(num - 1);
        }
      }
    } else {
      this.keys.delete(code);
      if (code === 'Space' || code === 'KeyW' || code === 'ArrowUp') {
        this.jumpHeld = false;
        if (this.player.vy < -170) {
          this.player.vy *= 0.55; // Salto variable
        }
      }
    }
  }

  public clearInputs() {
    this.keys.clear();
    this.mouseLeftDown = false;
    this.mouseRightDown = false;
    this.jumpHeld = false;
    this.touchMoveDir = 0;
    this.touchMoveAxis = 0;
    this.touchJumpHeld = false;
    this.touchPrimaryDown = false;
  }

  public setTouchControlsActive(active: boolean) {
    this.touchControlsActive = active;
    if (!active) {
      this.touchMoveDir = 0;
      this.touchMoveAxis = 0;
      this.touchJumpHeld = false;
      this.touchPrimaryDown = false;
      this.touchAimActive = false;
    }
  }

  public setTouchMove(dir: -1 | 0 | 1) {
    this.touchMoveDir = dir;
    this.touchMoveAxis = dir;
  }

  public setTouchMoveAxis(axis: number) {
    const clamped = Math.max(-1, Math.min(1, axis));
    this.touchMoveAxis = Math.abs(clamped) < 0.15 ? 0 : clamped;
    this.touchMoveDir = this.touchMoveAxis > 0 ? 1 : this.touchMoveAxis < 0 ? -1 : 0;
  }

  public setTouchJump(down: boolean) {
    if (down) {
      if (!this.touchJumpHeld && !this.inventoryOpen) {
        this.jumpBufferTimer = 0.12;
      }
      this.touchJumpHeld = true;
    } else {
      this.touchJumpHeld = false;
      if (this.player.vy < -170) {
        this.player.vy *= 0.55;
      }
    }
  }

  public setTouchPrimaryAction(down: boolean) {
    this.touchPrimaryDown = down;
    if (down) {
      this.triggerLeftAttackOrStartMining();
    }
  }

  public triggerTouchSecondaryAction() {
    this.handleRightClick();
  }

  public setTouchAimScreen(screenX: number, screenY: number) {
    this.mouseScreenX = screenX;
    this.mouseScreenY = Math.max(0, screenY - 22);
    this.touchAimActive = true;
    this.hasCustomTouchAim = true;
    this.updateAimAngle();
  }

  public setMouseScreen(screenX: number, screenY: number) {
    this.mouseScreenX = screenX;
    this.mouseScreenY = screenY;
    this.touchAimActive = false;
    this.hasCustomTouchAim = true;
  }

  public cycleZoom() {
    const levels = [1, 1.25, 1.5];
    const idx = levels.indexOf(this.zoom);
    this.zoom = levels[(idx + 1) % levels.length];
    this.recenterCamera();
    this.emitHudSnapshot();
  }

  public recenterCamera() {
    const targetCamX = this.player.x + this.player.width / 2 - this.viewW / 2;
    const targetCamY = this.player.y + this.player.height / 2 - this.viewH / 2;
    const maxCamX = Math.max(0, WORLD_WIDTH * TILE_SIZE - this.viewW);
    const maxCamY = Math.max(0, WORLD_HEIGHT * TILE_SIZE - this.viewH);
    this.camX = Math.max(0, Math.min(maxCamX, targetCamX));
    this.camY = Math.max(0, Math.min(maxCamY, targetCamY));
  }

  public selectHotbarSlot(index: number) {
    if (index < 0 || index >= HOTBAR_SIZE) return;
    this.selectedSlot = index;
    this.miningProgress = 0;
    this.emitHudSnapshot();
  }

  public cycleHotbar(delta: number) {
    const next = (this.selectedSlot + delta + HOTBAR_SIZE) % HOTBAR_SIZE;
    this.selectHotbarSlot(next);
  }

  public toggleInventory(force?: boolean) {
    this.inventoryOpen = force !== undefined ? force : !this.inventoryOpen;
    if (this.inventoryOpen) {
      this.mouseLeftDown = false;
      this.mouseRightDown = false;
      this.touchPrimaryDown = false;
      this.touchMoveDir = 0;
      this.touchJumpHeld = false;
    } else {
      this.activeChestKey = null;
    }
    this.emitHudSnapshot();
  }

  public swapInventorySlots(a: number, b: number) {
    if (a < 0 || b < 0 || a >= INVENTORY_SIZE || b >= INVENTORY_SIZE || a === b) return;
    const slotA = this.inventory[a];
    const slotB = this.inventory[b];

    if (
      slotA.itemId &&
      slotA.itemId === slotB.itemId &&
      ITEM_DEFS[slotA.itemId].stackable &&
      slotB.count < MAX_STACK
    ) {
      const space = MAX_STACK - slotB.count;
      const move = Math.min(space, slotA.count);
      slotB.count += move;
      slotA.count -= move;
      if (slotA.count <= 0) slotA.itemId = null;
    } else {
      const temp = { ...slotA };
      this.inventory[a] = { ...slotB };
      this.inventory[b] = temp;
    }
    this.emitHudSnapshot();
  }

  public countItem(itemId: ItemId): number {
    let total = 0;
    for (const slot of this.inventory) {
      if (slot.itemId === itemId) total += slot.count;
    }
    return total;
  }

  public addItem(itemId: ItemId, count: number, atk?: number): number {
    let remaining = count;
    const def = ITEM_DEFS[itemId];

    if (def.stackable) {
      for (const slot of this.inventory) {
        if (slot.itemId === itemId && slot.count < MAX_STACK) {
          const add = Math.min(remaining, MAX_STACK - slot.count);
          slot.count += add;
          remaining -= add;
          if (remaining <= 0) break;
        }
      }
    }

    while (remaining > 0) {
      const empty = this.inventory.find((s) => s.itemId === null);
      if (!empty) break;
      const add = def.stackable ? Math.min(remaining, MAX_STACK) : 1;
      empty.itemId = itemId;
      empty.count = add;
      if (!def.stackable && atk !== undefined) {
        empty.atk = atk;
      } else {
        delete empty.atk;
      }
      remaining -= add;
    }

    this.emitHudSnapshot();
    return count - remaining;
  }

  private consumeItem(itemId: ItemId, count: number): boolean {
    if (this.countItem(itemId) < count) return false;
    let remaining = count;
    for (let i = this.inventory.length - 1; i >= 0; i--) {
      const slot = this.inventory[i];
      if (slot.itemId === itemId) {
        const take = Math.min(remaining, slot.count);
        slot.count -= take;
        remaining -= take;
        if (slot.count <= 0) {
          slot.itemId = null;
          slot.count = 0;
        }
        if (remaining <= 0) break;
      }
    }
    return true;
  }

  public isNearWorkbench(): boolean {
    const ptx = Math.floor((this.player.x + this.player.width / 2) / TILE_SIZE);
    const pty = Math.floor((this.player.y + this.player.height / 2) / TILE_SIZE);
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        if (this.getTile(ptx + dx, pty + dy) === TileId.WORKBENCH) {
          return true;
        }
      }
    }
    return false;
  }

  public isNearFurnace(): boolean {
    const ptx = Math.floor((this.player.x + this.player.width / 2) / TILE_SIZE);
    const pty = Math.floor((this.player.y + this.player.height / 2) / TILE_SIZE);
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        if (this.getTile(ptx + dx, pty + dy) === TileId.FURNACE) {
          return true;
        }
      }
    }
    return false;
  }

  public canCraft(recipe: CraftingRecipe): boolean {
    if (recipe.requiresWorkbench && !this.isNearWorkbench()) return false;
    if (recipe.requiresFurnace && !this.isNearFurnace()) return false;
    for (const ing of recipe.ingredients) {
      if (this.countItem(ing.itemId) < ing.count) return false;
    }
    return true;
  }

  public craftRecipe(recipeId: string): boolean {
    const recipe = CRAFTING_RECIPES.find((r) => r.id === recipeId);
    if (!recipe || !this.canCraft(recipe)) return false;

    for (const ing of recipe.ingredients) {
      this.consumeItem(ing.itemId, ing.count);
    }

    const resultDef = ITEM_DEFS[recipe.result];
    const forgedAtk =
      resultDef.category === 'sword' || resultDef.category === 'axe'
        ? getForgedWeaponDamage(resultDef)
        : undefined;

    const added = this.addItem(recipe.result, recipe.resultCount, forgedAtk);
    if (added < recipe.resultCount) {
      this.spawnDroppedItem(
        recipe.result,
        recipe.resultCount - added,
        this.player.x + this.player.width / 2,
        this.player.y,
        forgedAtk
      );
    }
    if (forgedAtk !== undefined) {
      this.addFloatingText(
        this.player.x + this.player.width / 2,
        this.player.y - 14,
        `Forjado: ${forgedAtk} ATK`,
        '#38bdf8'
      );
    }
    soundEngine.playCraft();
    this.emitHudSnapshot();
    return true;
  }

  private getChestKey(tx: number, ty: number): string {
    return `${tx},${ty}`;
  }

  private getOrCreateChestSlots(key: string): InventorySlot[] {
    if (!this.chests[key]) {
      this.chests[key] = Array.from({ length: CHEST_SIZE }, () => ({
        itemId: null,
        count: 0,
      }));
    }
    return this.chests[key];
  }

  public openChest(tx: number, ty: number) {
    const key = this.getChestKey(tx, ty);
    this.getOrCreateChestSlots(key);
    this.activeChestKey = key;
    this.inventoryOpen = true;
    this.mouseLeftDown = false;
    this.mouseRightDown = false;
    soundEngine.playChest();
    this.emitHudSnapshot();
  }

  public closeChest() {
    this.activeChestKey = null;
    this.inventoryOpen = false;
    soundEngine.playChest();
    this.emitHudSnapshot();
  }

  private swapSlotsBetween(
    listA: InventorySlot[],
    idxA: number,
    listB: InventorySlot[],
    idxB: number
  ) {
    const slotA = listA[idxA];
    const slotB = listB[idxB];
    if (!slotA || !slotB) return;

    if (
      slotA.itemId &&
      slotA.itemId === slotB.itemId &&
      ITEM_DEFS[slotA.itemId].stackable &&
      slotB.count < MAX_STACK
    ) {
      const space = MAX_STACK - slotB.count;
      const move = Math.min(space, slotA.count);
      slotB.count += move;
      slotA.count -= move;
      if (slotA.count <= 0) {
        slotA.itemId = null;
        slotA.count = 0;
        slotA.atk = undefined;
      }
    } else {
      const temp = { ...slotA };
      listA[idxA] = { ...slotB };
      listB[idxB] = temp;
    }
  }

  public swapChestSlots(a: number, b: number) {
    if (!this.activeChestKey || a < 0 || b < 0 || a >= CHEST_SIZE || b >= CHEST_SIZE || a === b) {
      return;
    }
    const chest = this.getOrCreateChestSlots(this.activeChestKey);
    this.swapSlotsBetween(chest, a, chest, b);
    this.saveToStorage();
    this.emitHudSnapshot();
  }

  public swapInventoryAndChestSlot(invIdx: number, chestIdx: number, fromChest = false) {
    if (
      !this.activeChestKey ||
      invIdx < 0 ||
      invIdx >= INVENTORY_SIZE ||
      chestIdx < 0 ||
      chestIdx >= CHEST_SIZE
    ) {
      return;
    }
    const chest = this.getOrCreateChestSlots(this.activeChestKey);
    if (fromChest) {
      this.swapSlotsBetween(chest, chestIdx, this.inventory, invIdx);
    } else {
      this.swapSlotsBetween(this.inventory, invIdx, chest, chestIdx);
    }
    this.saveToStorage();
    this.emitHudSnapshot();
  }

  public quickTransferToChest(invIdx: number) {
    if (!this.activeChestKey || invIdx < 0 || invIdx >= INVENTORY_SIZE) return;
    const src = this.inventory[invIdx];
    if (!src.itemId || src.count <= 0) return;

    const chest = this.getOrCreateChestSlots(this.activeChestKey);
    const def = ITEM_DEFS[src.itemId];
    let remaining = src.count;

    if (def.stackable) {
      for (const dst of chest) {
        if (dst.itemId === src.itemId && dst.count < MAX_STACK) {
          const add = Math.min(remaining, MAX_STACK - dst.count);
          dst.count += add;
          remaining -= add;
          if (remaining <= 0) break;
        }
      }
    }
    for (const dst of chest) {
      if (remaining <= 0) break;
      if (dst.itemId === null) {
        const add = def.stackable ? Math.min(remaining, MAX_STACK) : 1;
        dst.itemId = src.itemId;
        dst.count = add;
        dst.atk = !def.stackable ? src.atk : undefined;
        remaining -= add;
      }
    }

    if (remaining !== src.count) {
      src.count = remaining;
      if (src.count <= 0) {
        src.itemId = null;
        src.count = 0;
        src.atk = undefined;
      }
      soundEngine.playChest();
      this.saveToStorage();
      this.emitHudSnapshot();
    }
  }

  public quickTransferToInventory(chestIdx: number) {
    if (!this.activeChestKey || chestIdx < 0 || chestIdx >= CHEST_SIZE) return;
    const chest = this.getOrCreateChestSlots(this.activeChestKey);
    const src = chest[chestIdx];
    if (!src.itemId || src.count <= 0) return;

    const moved = this.addItem(src.itemId, src.count, src.atk);
    if (moved > 0) {
      src.count -= moved;
      if (src.count <= 0) {
        src.itemId = null;
        src.count = 0;
        src.atk = undefined;
      }
      soundEngine.playChest();
      this.saveToStorage();
      this.emitHudSnapshot();
    }
  }

  public dropInventoryItem(slotIndex = this.selectedSlot, dropAll = false): boolean {
    if (slotIndex < 0 || slotIndex >= INVENTORY_SIZE) return false;
    const slot = this.inventory[slotIndex];
    if (!slot.itemId || slot.count <= 0) return false;

    const def = ITEM_DEFS[slot.itemId];
    const qty = dropAll || !def.stackable ? slot.count : 1;
    const pcx = this.player.x + this.player.width / 2;
    const pcy = this.player.y + this.player.height / 2;
    const throwDir: 1 | -1 = !this.inventoryOpen
      ? Math.cos(this.player.aimAngle) >= 0
        ? 1
        : -1
      : this.player.facing;
    this.player.facing = throwDir;

    this.spawnDroppedItem(slot.itemId, qty, pcx + throwDir * 10, pcy - 4, slot.atk, {
      vx: throwDir * (165 + Math.random() * 35),
      vy: -165 - Math.random() * 30,
      pickupDelay: 0.9,
    });

    slot.count -= qty;
    if (slot.count <= 0) {
      slot.itemId = null;
      slot.count = 0;
      slot.atk = undefined;
    }

    soundEngine.playDrop();
    this.saveToStorage();
    this.emitHudSnapshot();
    return true;
  }

  public dropChestItem(chestIdx: number, dropAll = false): boolean {
    if (!this.activeChestKey || chestIdx < 0 || chestIdx >= CHEST_SIZE) return false;
    const chest = this.getOrCreateChestSlots(this.activeChestKey);
    const slot = chest[chestIdx];
    if (!slot.itemId || slot.count <= 0) return false;

    const def = ITEM_DEFS[slot.itemId];
    const qty = dropAll || !def.stackable ? slot.count : 1;
    const pcx = this.player.x + this.player.width / 2;
    const pcy = this.player.y + this.player.height / 2;
    const throwDir = this.player.facing;

    this.spawnDroppedItem(slot.itemId, qty, pcx + throwDir * 10, pcy - 4, slot.atk, {
      vx: throwDir * (165 + Math.random() * 35),
      vy: -165 - Math.random() * 30,
      pickupDelay: 0.9,
    });

    slot.count -= qty;
    if (slot.count <= 0) {
      slot.itemId = null;
      slot.count = 0;
      slot.atk = undefined;
    }

    soundEngine.playDrop();
    this.saveToStorage();
    this.emitHudSnapshot();
    return true;
  }

  public trashInventoryItem(slotIndex: number): boolean {
    if (slotIndex < 0 || slotIndex >= INVENTORY_SIZE) return false;
    const slot = this.inventory[slotIndex];
    if (!slot.itemId || slot.count <= 0) return false;

    slot.itemId = null;
    slot.count = 0;
    slot.atk = undefined;

    soundEngine.playTrash();
    this.addFloatingText(
      this.player.x + this.player.width / 2,
      this.player.y - 10,
      'Descartado',
      '#94a3b8'
    );
    this.saveToStorage();
    this.emitHudSnapshot();
    return true;
  }

  public trashChestItem(chestIdx: number): boolean {
    if (!this.activeChestKey || chestIdx < 0 || chestIdx >= CHEST_SIZE) return false;
    const chest = this.getOrCreateChestSlots(this.activeChestKey);
    const slot = chest[chestIdx];
    if (!slot.itemId || slot.count <= 0) return false;

    slot.itemId = null;
    slot.count = 0;
    slot.atk = undefined;

    soundEngine.playTrash();
    this.addFloatingText(
      this.player.x + this.player.width / 2,
      this.player.y - 10,
      'Descartado',
      '#94a3b8'
    );
    this.saveToStorage();
    this.emitHudSnapshot();
    return true;
  }

  public consumeFoodItem(slotIndex = this.selectedSlot): boolean {
    if (slotIndex < 0 || slotIndex >= INVENTORY_SIZE) return false;
    const slot = this.inventory[slotIndex];
    if (!slot.itemId || slot.count <= 0) return false;
    const itemDef = ITEM_DEFS[slot.itemId];
    if (itemDef.category !== 'consumable' || !itemDef.healAmount) return false;

    const pcx = this.player.x + this.player.width / 2;
    const pcy = this.player.y + this.player.height / 2;

    if (this.foodCooldown > 0) {
      this.addFloatingText(pcx, this.player.y - 10, 'Espera un momento', '#fbbf24');
      return false;
    }

    if (this.player.hp >= this.player.maxHp) {
      this.addFloatingText(pcx, this.player.y - 10, 'Vida al máximo', '#94a3b8');
      return false;
    }

    const beforeHp = this.player.hp;
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + itemDef.healAmount);
    const healed = Math.max(1, Math.round(this.player.hp - beforeHp));
    slot.count -= 1;
    if (slot.count <= 0) {
      slot.itemId = null;
      slot.count = 0;
    }
    this.foodCooldown = 0.85;

    soundEngine.playHeal();
    this.spawnBurstParticles(pcx, pcy - 4, '#4ade80', 10);
    this.spawnBurstParticles(pcx, pcy - 6, '#fda4af', 5);
    this.addFloatingText(pcx, this.player.y - 10, `+${healed} HP`, '#4ade80');
    this.emitHudSnapshot();
    return true;
  }

  private interactWithBed(tx: number, ty: number) {
    this.player.spawnX = tx * TILE_SIZE + 3;
    this.player.spawnY = ty * TILE_SIZE - 14;
    const pcx = this.player.x + this.player.width / 2;
    const pcy = this.player.y + this.player.height / 2;

    const isNightOrDusk = this.timeOfDay < 0.24 || this.timeOfDay >= 0.72;
    if (isNightOrDusk) {
      if (this.timeOfDay >= 0.72) {
        this.dayCount += 1;
      }
      this.timeOfDay = 0.27; // Amanecer fresco
      this.lightDirty = true;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 30);

      // Despejar monstruos nocturnos de superficie cercanos al despertar
      this.enemies = this.enemies.filter((e) => {
        const etx = Math.floor((e.x + e.width / 2) / TILE_SIZE);
        const ety = Math.floor((e.y + e.height / 2) / TILE_SIZE);
        const isSurface = this.getWall(etx, ety) === WallId.NONE;
        const dist = Math.hypot(e.x - pcx, e.y - pcy);
        return !(isSurface && dist < 720);
      });

      soundEngine.playHeal();
      this.spawnBurstParticles(pcx, pcy, '#fde047', 12);
      this.addFloatingText(
        tx * TILE_SIZE + 12,
        ty * TILE_SIZE - 10,
        'Amaneció · Spawn guardado',
        '#fde047'
      );
    } else {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 10);
      soundEngine.playPlace();
      this.addFloatingText(
        tx * TILE_SIZE + 12,
        ty * TILE_SIZE - 10,
        'Punto de reaparición guardado',
        '#7dd3fc'
      );
    }

    this.saveToStorage();
    this.emitHudSnapshot();
  }

  public handleRightClick() {
    if (this.inventoryOpen) return;
    const { tx, ty, inReach } = this.getTargetTile();

    // 1. Interacción con bloques funcionales cercanos
    if (inReach) {
      const targetTile = this.getTile(tx, ty);
      if (targetTile === TileId.WORKBENCH || targetTile === TileId.FURNACE) {
        this.activeChestKey = null;
        this.toggleInventory(true);
        return;
      }
      if (targetTile === TileId.CHEST) {
        this.openChest(tx, ty);
        return;
      }
      if (targetTile === TileId.BED) {
        this.interactWithBed(tx, ty);
        return;
      }
    }

    const activeSlot = this.inventory[this.selectedSlot];
    if (!activeSlot.itemId || activeSlot.count <= 0) return;
    const itemDef = ITEM_DEFS[activeSlot.itemId];

    // 2. Si es un consumible curativo o alimento
    if (itemDef.category === 'consumable' && itemDef.healAmount) {
      this.consumeFoodItem(this.selectedSlot);
      return;
    }

    // 2b. Si es armadura equipable
    if (itemDef.category === 'armor' && itemDef.armorSlot) {
      this.equipArmorFromInventory(this.selectedSlot);
      return;
    }

    // 3. Si es un bloque colocable
    if (!inReach || itemDef.placesTile === undefined) return;
    if (this.getTile(tx, ty) !== TileId.AIR) return;

    const tileToPlace = itemDef.placesTile;
    const tileDef = TILE_DEFS[tileToPlace];

    // Evitar encerrarse dentro de un bloque sólido
    if (tileDef.solid && this.aabbOverlapsTile(this.player, tx, ty)) {
      return;
    }

    // Verificar soporte si lo requiere (ej. Mesa de trabajo, Cofre, Cama, Horno, Retoño)
    if (tileDef.requiresSupportBelow) {
      const below = this.getTile(tx, ty + 1);
      if (!this.isSolidAt(tx, ty + 1)) {
        this.addFloatingText(tx * TILE_SIZE + 12, ty * TILE_SIZE, 'Requiere suelo sólido', '#fbbf24');
        return;
      }
      if (tileToPlace === TileId.SAPLING && below !== TileId.GRASS && below !== TileId.DIRT) {
        this.addFloatingText(tx * TILE_SIZE + 12, ty * TILE_SIZE, 'Solo sobre césped o tierra', '#fbbf24');
        return;
      }
    }

    // Verificar que esté adyacente a otro tile o pared de fondo
    const hasNeighbor =
      this.getTile(tx + 1, ty) !== TileId.AIR ||
      this.getTile(tx - 1, ty) !== TileId.AIR ||
      this.getTile(tx, ty + 1) !== TileId.AIR ||
      this.getTile(tx, ty - 1) !== TileId.AIR ||
      this.getWall(tx, ty) !== WallId.NONE;

    if (!hasNeighbor) return;

    this.setTile(tx, ty, tileToPlace);
    if (tileToPlace === TileId.SAPLING) {
      this.plantedSaplings.push({ tx, ty, timer: 9 + Math.random() * 4 });
    } else if (tileToPlace === TileId.CHEST) {
      this.getOrCreateChestSlots(this.getChestKey(tx, ty));
    }
    activeSlot.count -= 1;
    if (activeSlot.count <= 0) {
      activeSlot.itemId = null;
      activeSlot.count = 0;
    }
    soundEngine.playPlace();
    this.emitHudSnapshot();
  }

  public triggerLeftAttackOrStartMining() {
    if (this.inventoryOpen) return;
    this.updateAimAngle();

    const activeSlot = this.inventory[this.selectedSlot];
    const itemDef = activeSlot.itemId ? ITEM_DEFS[activeSlot.itemId] : null;

    if (itemDef && this.shouldPrioritizeCombat(itemDef)) {
      if (this.attackCooldown > 0) {
        // Ventana de input buffering de 120ms para combate
        this.attackBufferTimer = 0.12;
      } else {
        this.startMeleeSwing(itemDef);
      }
      return;
    }

    // Buffer de 100ms para minería/tala continua
    if (this.miningSwingCooldown > 0) {
      this.miningBufferTimer = 0.1;
    }
  }

  private getWorldPointer(): { wx: number; wy: number } {
    if (this.touchControlsActive && !this.hasCustomTouchAim) {
      return {
        wx: this.player.x + this.player.width / 2 + this.player.facing * 44,
        wy: this.player.y + this.player.height / 2 + 4,
      };
    }
    return {
      wx: this.camX + this.mouseScreenX / this.zoom,
      wy: this.camY + this.mouseScreenY / this.zoom,
    };
  }

  private updateAimAngle() {
    const { wx: worldMouseX, wy: worldMouseY } = this.getWorldPointer();
    const pcx = this.player.x + this.player.width / 2;
    const pcy = this.player.y + this.player.height / 2;
    this.player.aimAngle = Math.atan2(worldMouseY - pcy, worldMouseX - pcx);
  }

  private normalizeAngle(rad: number): number {
    let a = rad;
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  private boxIntersectsSweepArc(
    box: { x: number; y: number; width: number; height: number },
    originX: number,
    originY: number,
    aimAngle: number,
    rangePx: number,
    arcRad: number
  ): boolean {
    const closestX = Math.max(box.x, Math.min(originX, box.x + box.width));
    const closestY = Math.max(box.y, Math.min(originY, box.y + box.height));
    const closestDist = Math.hypot(closestX - originX, closestY - originY);

    if (closestDist > rangePx) return false;
    if (closestDist <= 18) return true; // Contacto directo siempre conecta

    const halfArc = arcRad / 2;
    const samplePoints: [number, number][] = [
      [closestX, closestY],
      [box.x + box.width / 2, box.y + box.height / 2],
      [box.x, box.y],
      [box.x + box.width, box.y],
      [box.x, box.y + box.height],
      [box.x + box.width, box.y + box.height],
    ];

    for (const [px, py] of samplePoints) {
      const dist = Math.hypot(px - originX, py - originY);
      if (dist > rangePx) continue;
      const ang = Math.atan2(py - originY, px - originX);
      if (Math.abs(this.normalizeAngle(ang - aimAngle)) <= halfArc) {
        return true;
      }
    }
    return false;
  }

  private shouldPrioritizeCombat(itemDef: (typeof ITEM_DEFS)[ItemId] | null): boolean {
    if (!itemDef) return false;
    if (itemDef.category === 'sword') return true;
    if (itemDef.category !== 'pickaxe' && itemDef.category !== 'axe') return false;

    // Si es herramienta, priorizar combate si hay un enemigo o animal en rango cerca del cursor o dentro del arco
    const pcx = this.player.x + this.player.width / 2;
    const pcy = this.player.y + this.player.height / 2;
    const { wx: worldMouseX, wy: worldMouseY } = this.getWorldPointer();
    const rangePx = itemDef.attackRange ?? 62;
    const arcRad = (165 * Math.PI) / 180;

    for (const enemy of this.enemies) {
      const ecx = enemy.x + enemy.width / 2;
      const ecy = enemy.y + enemy.height / 2;
      const distToCursor = Math.hypot(ecx - worldMouseX, ecy - worldMouseY);
      if (
        this.boxIntersectsSweepArc(enemy, pcx, pcy, this.player.aimAngle, rangePx, arcRad) &&
        distToCursor <= TILE_SIZE * 2.5
      ) {
        return true;
      }
    }

    for (const animal of this.animals) {
      const acx = animal.x + animal.width / 2;
      const acy = animal.y + animal.height / 2;
      const distToCursor = Math.hypot(acx - worldMouseX, acy - worldMouseY);
      if (
        this.boxIntersectsSweepArc(animal, pcx, pcy, this.player.aimAngle, rangePx, arcRad) &&
        distToCursor <= TILE_SIZE * 2.2
      ) {
        return true;
      }
    }

    return false;
  }

  private getWeaponVfxPalette(itemDef: (typeof ITEM_DEFS)[ItemId]): {
    edge: string;
    glow: string;
    spark: string;
  } {
    switch (itemDef.toolMaterial) {
      case 'obsidian':
        return { edge: '#e9d5ff', glow: 'rgba(168, 85, 247, 0.36)', spark: '#c084fc' };
      case 'diamond':
        return { edge: '#cffafe', glow: 'rgba(34, 211, 238, 0.36)', spark: '#22d3ee' };
      case 'iron':
        return { edge: '#f8fafc', glow: 'rgba(203, 213, 225, 0.34)', spark: '#e2e8f0' };
      case 'gold':
        return { edge: '#fef08a', glow: 'rgba(250, 204, 21, 0.36)', spark: '#facc15' };
      case 'copper':
        return { edge: '#fed7aa', glow: 'rgba(249, 115, 22, 0.35)', spark: '#fb923c' };
      default:
        if (itemDef.id.startsWith('stone_')) {
          return { edge: '#e2e8f0', glow: 'rgba(148, 163, 184, 0.30)', spark: '#cbd5e1' };
        }
        return { edge: '#fef9c3', glow: 'rgba(253, 224, 71, 0.30)', spark: '#fde68a' };
    }
  }

  private startMeleeSwing(itemDef: (typeof ITEM_DEFS)[ItemId]) {
    this.updateAimAngle();
    const cooldown = itemDef.attackCooldown ?? 0.28;
    const swingDuration = Math.min(0.22, cooldown * 0.85);

    this.attackCooldown = cooldown;
    this.attackBufferTimer = 0;
    this.miningProgress = 0;
    this.miningTileX = -1;
    this.miningTileY = -1;

    const activeSlot = this.inventory[this.selectedSlot];
    const palette = this.getWeaponVfxPalette(itemDef);
    const charDef = this.getCharacterDef();
    const rawDamage =
      getSlotMeleeDamage(activeSlot) || itemDef.meleeDamage || itemDef.power || 12;
    this.currentSwingId += 1;
    this.activeSwingIsMelee = true;
    this.swingTrailColor = palette.edge;
    this.swingTrailGlow = palette.glow;
    this.activeSwingDamage = Math.max(1, Math.round(rawDamage * charDef.meleeDamageMult));
    this.activeSwingKnockback = itemDef.knockback ?? 230;

    this.player.swingAimAngle = this.player.aimAngle;
    this.player.swingRangePx = itemDef.attackRange ?? 68;
    this.player.swingArcRad = (165 * Math.PI) / 180;
    this.player.swingDuration = swingDuration;
    this.player.swingTimer = swingDuration;
    this.player.facing = Math.cos(this.player.swingAimAngle) >= 0 ? 1 : -1;

    // Micro impulso visual de ataque (squash/stretch al lanzar el tajo)
    this.playerSquashX = 1.1;
    this.playerSquashY = 0.92;

    // Chispas ligeras siguiendo el arco del filo
    const pcx = this.player.x + this.player.width / 2;
    const pcy = this.player.y + this.player.height / 2;
    const arcRadius = this.player.swingRangePx * 0.72;
    for (let i = 0; i < 4; i++) {
      const a = this.player.swingAimAngle + (Math.random() - 0.5) * this.player.swingArcRad * 0.8;
      const spd = 75 + Math.random() * 65;
      this.particles.push({
        x: pcx + Math.cos(a) * arcRadius,
        y: pcy + Math.sin(a) * arcRadius,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.14 + Math.random() * 0.08,
        maxLife: 0.22,
        color: palette.spark,
        size: 3,
        gravity: 90,
        drag: 0.88,
        glow: true,
        shape: 'spark',
      });
    }

    soundEngine.playSwing();
    this.evaluateActiveMeleeHits();
  }

  private evaluateActiveMeleeHits() {
    if (!this.activeSwingIsMelee || this.player.swingTimer <= 0) return;

    const pcx = this.player.x + this.player.width / 2;
    const pcy = this.player.y + this.player.height / 2;
    let landedHit = false;
    let killedTarget = false;

    for (const enemy of this.enemies) {
      if (enemy.lastHitSwingId === this.currentSwingId || enemy.hitCooldown > 0) {
        continue;
      }

      if (
        this.boxIntersectsSweepArc(
          enemy,
          pcx,
          pcy,
          this.player.swingAimAngle,
          this.player.swingRangePx,
          this.player.swingArcRad
        )
      ) {
        const ecx = enemy.x + enemy.width / 2;
        const ecy = enemy.y + enemy.height / 2;
        const knockDir =
          Math.abs(ecx - pcx) > 4
            ? Math.sign(ecx - pcx)
            : Math.cos(this.player.swingAimAngle) >= 0
            ? 1
            : -1;

        enemy.hp -= this.activeSwingDamage;
        enemy.hitFlash = 0.095;
        enemy.stunTimer = 0.28;
        enemy.hitCooldown = this.player.swingDuration;
        enemy.lastHitSwingId = this.currentSwingId;
        enemy.vx = knockDir * this.activeSwingKnockback;
        enemy.vy = Math.min(enemy.vy, -195);
        enemy.onGround = false;

        if (enemy.hp <= 0) {
          killedTarget = true;
        }

        if (
          enemy.kind === 'explosive_zombie' &&
          enemy.hp > 0 &&
          !enemy.fuseActive &&
          (enemy.hp <= enemy.maxHp * 0.5 || Math.hypot(ecx - pcx, ecy - pcy) <= 95)
        ) {
          enemy.fuseActive = true;
          enemy.fuseTimer = enemy.fuseDuration;
        }

        landedHit = true;
        const hitColor =
          enemy.kind === 'shadow_stalker' || enemy.kind === 'colossus_reaper'
            ? '#ef4444'
            : enemy.kind === 'explosive_zombie'
            ? '#facc15'
            : enemy.kind === 'zombie'
            ? '#84cc16'
            : enemy.variant === 'cave'
            ? '#d8b4fe'
            : '#86efac';

        this.spawnBurstParticles(ecx, ecy, hitColor, 7);
        this.spawnDirectionalSparks(ecx, ecy, knockDir, this.swingTrailColor, 7);
        this.spawnImpactRing(ecx, ecy, enemy.hp <= 0 ? 30 : 22, this.swingTrailColor, 2.5);
        this.addFloatingText(
          ecx + (Math.random() - 0.5) * 14,
          enemy.y - 8,
          `-${this.activeSwingDamage}`,
          '#fef08a',
          knockDir * 24
        );
      }
    }

    for (const animal of this.animals) {
      if (animal.lastHitSwingId === this.currentSwingId || animal.hitCooldown > 0) {
        continue;
      }

      if (
        this.boxIntersectsSweepArc(
          animal,
          pcx,
          pcy,
          this.player.swingAimAngle,
          this.player.swingRangePx,
          this.player.swingArcRad
        )
      ) {
        const acx = animal.x + animal.width / 2;
        const acy = animal.y + animal.height / 2;
        const knockDir: 1 | -1 =
          Math.abs(acx - pcx) > 4
            ? acx >= pcx
              ? 1
              : -1
            : Math.cos(this.player.swingAimAngle) >= 0
            ? 1
            : -1;

        animal.hp -= this.activeSwingDamage;
        animal.hitFlash = 0.095;
        animal.stunTimer = 0.22;
        animal.hitCooldown = this.player.swingDuration;
        animal.lastHitSwingId = this.currentSwingId;
        animal.vx = knockDir * (this.activeSwingKnockback * 0.85);
        animal.vy = Math.min(animal.vy, -175);
        animal.onGround = false;
        animal.aiState = 'flee';
        animal.fleeTimer = 2.8;
        animal.walkDir = knockDir;
        animal.facing = knockDir;
        if (animal.hp <= 0) killedTarget = true;

        landedHit = true;
        this.spawnBurstParticles(acx, acy, '#fda4af', 6);
        this.spawnDirectionalSparks(acx, acy, knockDir, this.swingTrailColor, 5);
        this.spawnImpactRing(acx, acy, 20, '#fda4af', 2);
        this.addFloatingText(
          acx + (Math.random() - 0.5) * 12,
          animal.y - 8,
          `-${this.activeSwingDamage}`,
          '#fef08a',
          knockDir * 22
        );
      }
    }

    if (landedHit) {
      soundEngine.playHit();
      this.cameraShakeIntensity = killedTarget ? 3.8 : 2.6;
      this.cameraShakeTimer = killedTarget ? 0.13 : 0.095;
      this.hitStopTimer = Math.max(this.hitStopTimer, killedTarget ? 0.042 : 0.025);
      this.cleanupDeadEnemies();
      this.cleanupDeadAnimals();
    }
  }

  private cleanupDeadEnemies() {
    const alive: EnemyEntity[] = [];
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) {
        const cx = enemy.x + enemy.width / 2;
        const cy = enemy.y + enemy.height / 2;
        if (enemy.kind === 'slime') {
          this.spawnBurstParticles(cx, cy, enemy.variant === 'cave' ? '#c084fc' : '#4ade80', 14);
          this.spawnDroppedItem('gel', 1 + Math.floor(Math.random() * 2), cx, cy);
          if (enemy.variant === 'cave' && Math.random() < 0.45) {
            this.spawnDroppedItem('iron_ore', 1, cx, cy);
          } else if (Math.random() < 0.2) {
            this.spawnDroppedItem('apple', 1, cx, cy);
          }
        } else if (enemy.kind === 'zombie') {
          this.spawnBurstParticles(cx, cy, '#65a30d', 15);
          this.spawnDroppedItem('fiber', 1 + Math.floor(Math.random() * 2), cx, cy);
          if (Math.random() < 0.4) {
            this.spawnDroppedItem('iron_ore', 1, cx, cy);
          } else if (Math.random() < 0.35) {
            this.spawnDroppedItem('bread', 1, cx, cy);
          }
        } else if (enemy.kind === 'shadow_stalker' || enemy.kind === 'colossus_reaper') {
          this.spawnBurstParticles(cx, cy, '#dc2626', 20);
          this.spawnBurstParticles(cx, cy, '#09090b', 18);
          this.spawnDroppedItem('gold_ore', 2 + Math.floor(Math.random() * 2), cx, cy);
          this.spawnDroppedItem('iron_ore', 2 + Math.floor(Math.random() * 2), cx, cy);
          this.spawnDroppedItem('coal', 3, cx, cy);
          if (Math.random() < 0.55) {
            this.spawnDroppedItem('healing_potion', 1, cx, cy);
          } else {
            this.spawnDroppedItem('cooked_meat', 1, cx, cy);
          }
        } else {
          // explosive_zombie eliminado antes de detonar
          this.spawnBurstParticles(cx, cy, '#facc15', 16);
          this.spawnDroppedItem('coal', 1 + Math.floor(Math.random() * 2), cx, cy);
          if (Math.random() < 0.4) {
            this.spawnDroppedItem('gel', 2, cx, cy);
          }
        }
      } else {
        alive.push(enemy);
      }
    }
    this.enemies = alive;
  }

  public getTotalDefense(): number {
    const slots: ArmorSlotType[] = ['helmet', 'chestplate', 'boots'];
    let total = 0;
    for (const s of slots) {
      const id = this.armor[s];
      if (id && ITEM_DEFS[id]?.defense) {
        total += ITEM_DEFS[id].defense ?? 0;
      }
    }
    return total;
  }

  public equipArmorFromInventory(invIdx: number): boolean {
    if (invIdx < 0 || invIdx >= INVENTORY_SIZE) return false;
    const slot = this.inventory[invIdx];
    if (!slot.itemId || slot.count <= 0) return false;
    const def = ITEM_DEFS[slot.itemId];
    if (def.category !== 'armor' || !def.armorSlot) return false;

    const targetArmorSlot = def.armorSlot;
    const prevEquipped = this.armor[targetArmorSlot];
    this.armor[targetArmorSlot] = slot.itemId;
    slot.itemId = prevEquipped;
    slot.count = prevEquipped ? 1 : 0;

    soundEngine.playPlace();
    this.saveToStorage();
    this.emitHudSnapshot();
    return true;
  }

  public unequipArmorSlot(slotType: ArmorSlotType): boolean {
    const equippedId = this.armor[slotType];
    if (!equippedId) return false;
    const emptySlot = this.inventory.find((s) => s.itemId === null);
    if (!emptySlot) {
      this.addFloatingText(
        this.player.x + this.player.width / 2,
        this.player.y - 10,
        'Inventario lleno',
        '#fbbf24'
      );
      return false;
    }
    emptySlot.itemId = equippedId;
    emptySlot.count = 1;
    this.armor[slotType] = null;
    soundEngine.playPlace();
    this.saveToStorage();
    this.emitHudSnapshot();
    return true;
  }

  public handleArmorSlotClick(slotType: ArmorSlotType, selectedInvIdx: number | null): boolean {
    if (selectedInvIdx !== null) {
      const invSlot = this.inventory[selectedInvIdx];
      const def = invSlot?.itemId ? ITEM_DEFS[invSlot.itemId] : null;
      if (def?.category === 'armor' && def.armorSlot === slotType) {
        return this.equipArmorFromInventory(selectedInvIdx);
      }
    }
    return this.unequipArmorSlot(slotType);
  }

  private applyPlayerDamage(
    rawDamage: number,
    sourceKind: EnemyKind | 'explosion',
    knockDir: number,
    knockX: number,
    knockY: number
  ) {
    const defense = this.getTotalDefense();
    const finalDmg = Math.max(1, Math.round(rawDamage - defense * 0.6));
    const pcx = this.player.x + this.player.width / 2;
    const pcy = this.player.y + this.player.height / 2;

    this.player.hp = Math.max(0, this.player.hp - finalDmg);
    this.player.invulnTimer = 0.9;
    this.player.vx = knockDir * knockX;
    this.player.vy = knockY;
    this.playerSquashX = 0.82;
    this.playerSquashY = 1.2;
    this.cameraShakeIntensity = 4.2;
    this.cameraShakeTimer = 0.14;
    this.spawnDirectionalSparks(pcx, pcy, knockDir, '#f87171', 8);
    this.spawnImpactRing(pcx, pcy, 26, '#f87171', 2.5);
    soundEngine.playHurt();
    this.addFloatingText(pcx, this.player.y - 8, `-${finalDmg}`, '#f87171', knockDir * 24);
    this.emitHudSnapshot();

    if (this.player.hp <= 0) {
      if (sourceKind === 'shadow_stalker' || sourceKind === 'colossus_reaper') {
        this.onGameOver(sourceKind);
      } else {
        this.onGameOver();
      }
    }
  }

  private cleanupDeadAnimals() {
    const alive: AnimalEntity[] = [];
    for (const animal of this.animals) {
      if (animal.hp <= 0) {
        const cx = animal.x + animal.width / 2;
        const cy = animal.y + animal.height / 2;
        this.spawnBurstParticles(cx, cy, '#f8fafc', 12);
        this.spawnDroppedItem('raw_meat', animal.kind === 'chicken' ? 1 : 1 + Math.floor(Math.random() * 2), cx, cy);
        if (animal.kind === 'cow') {
          this.spawnDroppedItem('leather', 1 + Math.floor(Math.random() * 2), cx, cy);
        } else if (animal.kind === 'chicken') {
          this.spawnDroppedItem('feather', 1 + Math.floor(Math.random() * 2), cx, cy);
        } else if (animal.kind === 'pig' && Math.random() < 0.35) {
          this.spawnDroppedItem('leather', 1, cx, cy);
        }
      } else {
        alive.push(animal);
      }
    }
    this.animals = alive;
  }

  private getTargetTile(): { tx: number; ty: number; inReach: boolean } {
    const { wx, wy } = this.getWorldPointer();
    const tx = Math.floor(wx / TILE_SIZE);
    const ty = Math.floor(wy / TILE_SIZE);

    const pcx = this.player.x + this.player.width / 2;
    const pcy = this.player.y + this.player.height / 2;
    const tcx = tx * TILE_SIZE + TILE_SIZE / 2;
    const tcy = ty * TILE_SIZE + TILE_SIZE / 2;
    const distTiles = Math.hypot(tcx - pcx, tcy - pcy) / TILE_SIZE;

    const inBounds = tx >= 0 && tx < WORLD_WIDTH && ty >= 0 && ty < WORLD_HEIGHT;
    const maxReach = MAX_REACH_TILES + this.getCharacterDef().reachBonusTiles;
    return { tx, ty, inReach: inBounds && distTiles <= maxReach };
  }

  // Smart Cursor: selecciona automáticamente el recurso más útil dentro de un radio de 16px del puntero
  private getSmartMiningTarget(): { tx: number; ty: number; inReach: boolean; snapped: boolean } {
    const { wx, wy } = this.getWorldPointer();
    const exactTx = Math.floor(wx / TILE_SIZE);
    const exactTy = Math.floor(wy / TILE_SIZE);

    const pcx = this.player.x + this.player.width / 2;
    const pcy = this.player.y + this.player.height / 2;
    const snapRadiusPx = 16;

    let bestScore = -Infinity;
    let bestTx = exactTx;
    let bestTy = exactTy;
    let found = false;

    const getTilePriority = (tile: TileId): number => {
      switch (tile) {
        case TileId.DIAMOND_ORE:
        case TileId.OBSIDIAN:
        case TileId.GOLD_ORE:
        case TileId.IRON_ORE:
        case TileId.COPPER_ORE:
        case TileId.COAL_ORE:
          return 125;
        case TileId.CHEST:
        case TileId.FURNACE:
        case TileId.BED:
        case TileId.WOOD_LOG:
        case TileId.WORKBENCH:
          return 108;
        case TileId.STONE:
        case TileId.COBBLE:
        case TileId.PLANKS:
        case TileId.COPPER_BLOCK:
        case TileId.IRON_BLOCK:
        case TileId.GOLD_BLOCK:
        case TileId.DIAMOND_BLOCK:
          return 90;
        case TileId.GRASS:
        case TileId.DIRT:
          return 75;
        case TileId.TORCH:
        case TileId.SAPLING:
          return 58;
        case TileId.LEAVES:
          return 32;
        default:
          return 0;
      }
    };

    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = exactTx + dx;
        const cy = exactTy + dy;
        if (cx < 0 || cx >= WORLD_WIDTH || cy < 0 || cy >= WORLD_HEIGHT) continue;

        const tile = this.getTile(cx, cy);
        if (tile === TileId.AIR || tile === TileId.BEDROCK || tile === TileId.LAVA) continue;

        const tcx = cx * TILE_SIZE + TILE_SIZE / 2;
        const tcy = cy * TILE_SIZE + TILE_SIZE / 2;
        const maxReach = MAX_REACH_TILES + this.getCharacterDef().reachBonusTiles;
        if (Math.hypot(tcx - pcx, tcy - pcy) / TILE_SIZE > maxReach) continue;

        const nearestX = Math.max(cx * TILE_SIZE, Math.min(wx, (cx + 1) * TILE_SIZE));
        const nearestY = Math.max(cy * TILE_SIZE, Math.min(wy, (cy + 1) * TILE_SIZE));
        const distToBox = Math.hypot(wx - nearestX, wy - nearestY);
        if (distToBox > snapRadiusPx) continue;

        const score = getTilePriority(tile) - distToBox * 3.0;
        if (score > bestScore) {
          bestScore = score;
          bestTx = cx;
          bestTy = cy;
          found = true;
        }
      }
    }

    if (found) {
      return {
        tx: bestTx,
        ty: bestTy,
        inReach: true,
        snapped: bestTx !== exactTx || bestTy !== exactTy,
      };
    }

    const fallback = this.getTargetTile();
    return { ...fallback, snapped: false };
  }

  private aabbOverlapsTile(
    box: { x: number; y: number; width: number; height: number },
    tx: number,
    ty: number
  ): boolean {
    const rx = tx * TILE_SIZE;
    const ry = ty * TILE_SIZE;
    return (
      box.x < rx + TILE_SIZE &&
      box.x + box.width > rx &&
      box.y < ry + TILE_SIZE &&
      box.y + box.height > ry
    );
  }

  private moveWithCollision(
    entity: { x: number; y: number; vx: number; vy: number; width: number; height: number; onGround: boolean },
    dt: number
  ) {
    // Eje X
    entity.x += entity.vx * dt;
    entity.x = Math.max(TILE_SIZE, Math.min((WORLD_WIDTH - 1) * TILE_SIZE - entity.width, entity.x));

    const minTyX = Math.floor(entity.y / TILE_SIZE);
    const maxTyX = Math.floor((entity.y + entity.height - 0.01) / TILE_SIZE);
    const minTxX = Math.floor(entity.x / TILE_SIZE);
    const maxTxX = Math.floor((entity.x + entity.width - 0.01) / TILE_SIZE);

    for (let ty = minTyX; ty <= maxTyX; ty++) {
      for (let tx = minTxX; tx <= maxTxX; tx++) {
        if (this.isSolidAt(tx, ty)) {
          if (entity.vx > 0) {
            entity.x = tx * TILE_SIZE - entity.width;
            entity.vx = 0;
          } else if (entity.vx < 0) {
            entity.x = (tx + 1) * TILE_SIZE;
            entity.vx = 0;
          }
        }
      }
    }

    // Eje Y
    entity.y += entity.vy * dt;
    entity.onGround = false;

    const minTyY = Math.floor(entity.y / TILE_SIZE);
    const maxTyY = Math.floor((entity.y + entity.height - 0.01) / TILE_SIZE);
    const minTxY = Math.floor(entity.x / TILE_SIZE);
    const maxTxY = Math.floor((entity.x + entity.width - 0.01) / TILE_SIZE);

    for (let ty = minTyY; ty <= maxTyY; ty++) {
      for (let tx = minTxY; tx <= maxTxY; tx++) {
        if (this.isSolidAt(tx, ty)) {
          if (entity.vy > 0) {
            entity.y = ty * TILE_SIZE - entity.height;
            entity.vy = 0;
            entity.onGround = true;
          } else if (entity.vy < 0) {
            entity.y = (ty + 1) * TILE_SIZE;
            entity.vy = 0;
          }
        }
      }
    }
  }

  private isOverlappingLava(box: { x: number; y: number; width: number; height: number }): boolean {
    const minTx = Math.floor(box.x / TILE_SIZE);
    const maxTx = Math.floor((box.x + box.width - 0.01) / TILE_SIZE);
    const minTy = Math.floor(box.y / TILE_SIZE);
    const maxTy = Math.floor((box.y + box.height - 0.01) / TILE_SIZE);
    for (let ty = minTy; ty <= maxTy; ty++) {
      for (let tx = minTx; tx <= maxTx; tx++) {
        if (this.getTile(tx, ty) === TileId.LAVA) return true;
      }
    }
    return false;
  }

  private spawnDroppedItem(
    itemId: ItemId,
    count: number,
    x: number,
    y: number,
    atk?: number,
    options?: { vx?: number; vy?: number; pickupDelay?: number }
  ) {
    this.droppedItems.push({
      id: this.nextEntityId++,
      itemId,
      count,
      atk,
      x: x - 8,
      y: y - 8,
      vx: options?.vx ?? (Math.random() - 0.5) * 90,
      vy: options?.vy ?? -140 - Math.random() * 60,
      age: 0,
      pickupDelay: options?.pickupDelay ?? 0.18,
    });
  }

  private spawnDirectionalSparks(
    x: number,
    y: number,
    dirX: number,
    color: string,
    count: number
  ) {
    for (let i = 0; i < count; i++) {
      const spreadY = (Math.random() - 0.5) * 180 - 40;
      const spdX = dirX * (135 + Math.random() * 145);
      this.particles.push({
        x,
        y,
        vx: spdX,
        vy: spreadY,
        life: 0.18 + Math.random() * 0.16,
        maxLife: 0.34,
        color: i % 3 === 0 ? '#ffffff' : color,
        size: 3 + Math.floor(Math.random() * 2),
        gravity: 230,
        drag: 0.9,
        glow: true,
        shape: 'spark',
      });
    }
  }

  private spawnImpactRing(
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    lineWidth = 2
  ) {
    this.impactRings.push({
      x,
      y,
      radius: 4,
      maxRadius,
      life: 0.22,
      maxLife: 0.22,
      color,
      lineWidth,
    });
  }

  private spawnDustPuff(x: number, y: number, count: number, vxBias = 0) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 10,
        y: y - Math.random() * 2,
        vx: vxBias + (Math.random() - 0.5) * 55,
        vy: -18 - Math.random() * 35,
        life: 0.2 + Math.random() * 0.14,
        maxLife: 0.34,
        color: Math.random() < 0.5 ? '#cbd5e1' : '#94a3b8',
        size: 2 + Math.floor(Math.random() * 2),
        gravity: 90,
        drag: 0.9,
      });
    }
  }

  private spawnBurstParticles(x: number, y: number, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 180,
        vy: -60 - Math.random() * 140,
        life: 0.3 + Math.random() * 0.25,
        maxLife: 0.55,
        color,
        size: 3 + Math.floor(Math.random() * 3),
      });
    }
  }

  private addFloatingText(x: number, y: number, text: string, color: string, vx = 0) {
    this.floatingTexts.push({
      x,
      y,
      vx,
      vy: -42,
      text,
      color,
      life: 0.88,
      maxLife: 0.88,
    });
  }

  public update(dtRaw: number) {
    const dt = Math.min(0.05, dtRaw);

    if (this.cameraShakeTimer > 0) this.cameraShakeTimer = Math.max(0, this.cameraShakeTimer - dt);

    // Micro hit-stop de impacto cuerpo a cuerpo para mayor contundencia
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      this.updateEffects(dt * 0.45);
      return;
    }

    // Ciclo día/noche
    this.timeOfDay += dt / DAY_DURATION_SEC;
    if (this.timeOfDay >= 1) {
      this.timeOfDay -= 1;
      this.dayCount += 1;
    }

    const currentAmbient = this.getAmbientSkyLight();
    if (this.lightDirty || currentAmbient !== this.lastAmbientLight) {
      this.recomputeLighting();
    }

    // Cooldowns y buffers de combate / minería
    this.updateAimAngle();
    if (this.attackCooldown > 0) this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    if (this.attackBufferTimer > 0) this.attackBufferTimer = Math.max(0, this.attackBufferTimer - dt);
    if (this.miningSwingCooldown > 0) this.miningSwingCooldown = Math.max(0, this.miningSwingCooldown - dt);
    if (this.miningBufferTimer > 0) this.miningBufferTimer = Math.max(0, this.miningBufferTimer - dt);
    if (this.digSoundCooldown > 0) this.digSoundCooldown -= dt;
    if (this.hintCooldown > 0) this.hintCooldown -= dt;
    if (this.foodCooldown > 0) this.foodCooldown = Math.max(0, this.foodCooldown - dt);
    if (this.fuseSoundCooldown > 0) this.fuseSoundCooldown = Math.max(0, this.fuseSoundCooldown - dt);
    if (this.player.swingTimer > 0) {
      this.player.swingTimer = Math.max(0, this.player.swingTimer - dt);
      if (this.player.swingTimer === 0) {
        this.activeSwingIsMelee = false;
      }
    }
    if (this.player.invulnTimer > 0) this.player.invulnTimer = Math.max(0, this.player.invulnTimer - dt);
    if (this.playerBurnTimer > 0) this.playerBurnTimer = Math.max(0, this.playerBurnTimer - dt);
    if (this.playerLavaCooldown > 0) this.playerLavaCooldown = Math.max(0, this.playerLavaCooldown - dt);

    // Actualizar pulsos de bloques, colapso en cascada de árboles y crecimiento de retoños
    this.updateEnvironmentProcesses(dt);

    // Regeneración pasiva lenta
    this.regenTimer += dt;
    if (this.regenTimer >= 4.5 && this.player.hp < this.player.maxHp) {
      this.regenTimer = 0;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 2);
    }

    // Coyote time y buffer de salto
    if (this.player.onGround) {
      this.coyoteTimer = 0.095;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    // Movimiento horizontal del jugador (teclado + joystick circular táctil)
    const charDef = this.getCharacterDef();
    const maxWalkSpeed = 218 * charDef.moveSpeedMult;
    if (!this.inventoryOpen) {
      const moveLeft = this.keys.has('KeyA') || this.keys.has('ArrowLeft');
      const moveRight = this.keys.has('KeyD') || this.keys.has('ArrowRight');
      const kbDir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);
      const moveAxis = kbDir !== 0 ? kbDir : this.touchMoveAxis;

      const targetSpeed = moveAxis * maxWalkSpeed;
      const accel = (this.player.onGround ? 1950 : 1260) * charDef.moveSpeedMult;
      if (this.player.vx < targetSpeed) {
        this.player.vx = Math.min(targetSpeed, this.player.vx + accel * dt);
      } else if (this.player.vx > targetSpeed) {
        this.player.vx = Math.max(targetSpeed, this.player.vx - accel * dt);
      }

      if (Math.abs(moveAxis) > 0.05) {
        this.player.facing = moveAxis > 0 ? 1 : -1;
        this.player.walkCycle += dt * 11.5 * charDef.moveSpeedMult * Math.max(0.45, Math.abs(moveAxis));
        if (this.player.onGround && Math.abs(this.player.vx) > 95) {
          this.stepDustTimer -= dt;
          if (this.stepDustTimer <= 0) {
            this.stepDustTimer = 0.19;
            this.spawnDustPuff(
              this.player.x + this.player.width / 2 - this.player.facing * 4,
              this.player.y + this.player.height,
              2,
              -this.player.facing * 26
            );
          }
        }
      } else {
        this.player.walkCycle = 0;
        this.stepDustTimer = 0;
      }

      const holdingJump =
        this.keys.has('Space') || this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touchJumpHeld;
      if ((this.jumpBufferTimer > 0 || (holdingJump && this.player.onGround)) && this.coyoteTimer > 0) {
        this.player.vy = -445 * charDef.jumpMult;
        this.player.onGround = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.playerSquashX = 0.82;
        this.playerSquashY = 1.22;
        this.spawnDustPuff(this.player.x + this.player.width / 2, this.player.y + this.player.height, 5);
        soundEngine.playJump();
      }
    } else {
      this.player.vx *= 0.8;
    }

    // Gravedad + colisión del jugador + squash/stretch de aterrizaje
    const wasOnGround = this.player.onGround;
    const preLandingVy = this.player.vy;
    this.player.vy = Math.min(640, this.player.vy + 1220 * dt);
    this.moveWithCollision(this.player, dt);

    if (!wasOnGround && this.player.onGround && preLandingVy > 130) {
      const impact = Math.min(1, (preLandingVy - 120) / 420);
      this.playerSquashX = 1 + 0.24 * impact;
      this.playerSquashY = 1 - 0.21 * impact;
      this.spawnDustPuff(
        this.player.x + this.player.width / 2,
        this.player.y + this.player.height,
        Math.round(3 + impact * 6)
      );
      if (preLandingVy > 360) {
        this.cameraShakeIntensity = Math.max(this.cameraShakeIntensity, 1.8);
        this.cameraShakeTimer = Math.max(this.cameraShakeTimer, 0.07);
      }
    }

    // Recuperación elástica de escala e inclinación dinámica al correr
    const spring = Math.min(1, dt * 15);
    this.playerSquashX += (1 - this.playerSquashX) * spring;
    this.playerSquashY += (1 - this.playerSquashY) * spring;
    const targetLean = Math.max(-0.11, Math.min(0.11, (this.player.vx / maxWalkSpeed) * 0.09));
    this.playerLeanAngle += (targetLean - this.playerLeanAngle) * Math.min(1, dt * 14);

    // Contacto con Lava: 5 de daño por tick, partículas de chispas/humo y tinte de quemadura
    if (this.isOverlappingLava(this.player)) {
      this.player.vx *= Math.pow(0.32, dt);
      if (this.player.vy > 140) {
        this.player.vy *= Math.pow(0.24, dt);
      }
      if (
        (this.keys.has('Space') || this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touchJumpHeld) &&
        this.player.vy > -260
      ) {
        this.player.vy = -315;
      }
      if (Math.random() < dt * 24) {
        const px = this.player.x + Math.random() * this.player.width;
        const py = this.player.y + this.player.height - 4;
        this.particles.push({
          x: px,
          y: py,
          vx: (Math.random() - 0.5) * 70,
          vy: -45 - Math.random() * 85,
          life: 0.35 + Math.random() * 0.25,
          maxLife: 0.6,
          color: Math.random() < 0.65 ? '#f97316' : '#475569',
          size: 3,
        });
      }
      if (this.playerLavaCooldown <= 0) {
        const pcx = this.player.x + this.player.width / 2;
        const pcy = this.player.y + this.player.height / 2;
        this.playerLavaCooldown = 0.45;
        this.playerBurnTimer = 0.42;
        this.player.hp = Math.max(0, this.player.hp - 5);
        this.cameraShakeIntensity = 2.4;
        this.cameraShakeTimer = 0.09;
        soundEngine.playLavaBurn();
        this.spawnBurstParticles(pcx, pcy, '#f97316', 9);
        this.spawnBurstParticles(pcx, pcy - 6, '#334155', 5);
        this.addFloatingText(pcx, this.player.y - 10, '-5', '#fb923c');
        this.emitHudSnapshot();
        if (this.player.hp <= 0) {
          this.onGameOver();
          return;
        }
      }
    }

    // Minería / ataque mantenido con clic izquierdo
    this.updateMiningAndCombat(dt);

    // Actualizar ítems tirados en el suelo
    this.updateDroppedItems(dt);

    // Actualizar fauna pasiva y enemigos
    this.updateAnimals(dt);
    this.updateEnemies(dt);

    // Actualizar partículas, ondas de choque y textos flotantes + atmósfera
    this.updateEffects(dt);
    this.updateAmbientAtmosphere(dt);

    // Cámara suave centrada en el jugador y limitada al mundo
    const targetCamX = this.player.x + this.player.width / 2 - this.viewW / 2;
    const targetCamY = this.player.y + this.player.height / 2 - this.viewH / 2;
    const maxCamX = Math.max(0, WORLD_WIDTH * TILE_SIZE - this.viewW);
    const maxCamY = Math.max(0, WORLD_HEIGHT * TILE_SIZE - this.viewH);
    this.camX += (Math.max(0, Math.min(maxCamX, targetCamX)) - this.camX) * Math.min(1, dt * 10);
    this.camY += (Math.max(0, Math.min(maxCamY, targetCamY)) - this.camY) * Math.min(1, dt * 10);

    // Auto-guardado cada 30 segundos
    this.autoSaveTimer += dt;
    if (this.autoSaveTimer >= 30) {
      this.autoSaveTimer = 0;
      this.saveToStorage();
    }

    // Sincronización periódica del HUD (~10 Hz)
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.1) {
      this.hudSyncTimer = 0;
      this.emitHudSnapshot();
    }
  }

  private updateMiningAndCombat(dt: number) {
    if (this.inventoryOpen) {
      this.miningProgress = 0;
      this.miningTileX = -1;
      this.miningTileY = -1;
      this.attackBufferTimer = 0;
      this.miningBufferTimer = 0;
      return;
    }

    // Evaluar impactos durante el barrido activo del arma
    if (this.activeSwingIsMelee && this.player.swingTimer > 0) {
      this.evaluateActiveMeleeHits();
    }

    const activeSlot = this.inventory[this.selectedSlot];
    const itemDef = activeSlot.itemId ? ITEM_DEFS[activeSlot.itemId] : null;

    // Ejecutar ataque por Auto-Swing (clic/botón táctil mantenido) o por Input Buffering (120ms)
    const primaryHeld = this.mouseLeftDown || this.touchPrimaryDown;
    const wantsCombatSwing =
      itemDef !== null &&
      (primaryHeld || this.attackBufferTimer > 0) &&
      this.shouldPrioritizeCombat(itemDef);

    if (wantsCombatSwing && itemDef) {
      this.miningProgress = 0;
      if (this.attackCooldown <= 0) {
        this.startMeleeSwing(itemDef);
      }
      return;
    }

    const wantsMine = primaryHeld || this.miningBufferTimer > 0;
    if (!wantsMine) {
      this.miningProgress = 0;
      this.miningTileX = -1;
      this.miningTileY = -1;
      return;
    }

    // Si es espada y no pudo atacar aún por cooldown, mantener en espera sin minar
    if (itemDef?.category === 'sword') {
      return;
    }

    const { tx, ty, inReach } = this.getSmartMiningTarget();
    if (!inReach) {
      this.miningProgress = 0;
      return;
    }

    const tile = this.getTile(tx, ty);
    if (tile === TileId.AIR || tile === TileId.BEDROCK || tile === TileId.LAVA) {
      this.miningProgress = 0;
      return;
    }

    const tileDef = TILE_DEFS[tile];
    const toolTier =
      itemDef?.category === 'pickaxe' || itemDef?.category === 'axe'
        ? itemDef.tier ?? 1
        : 0;

    if (tileDef.preferredTool === 'pickaxe' && toolTier < tileDef.requiredTier) {
      if (this.hintCooldown <= 0) {
        this.hintCooldown = 1.2;
        const msg =
          tileDef.requiredTier >= 4
            ? 'Requiere Pico de Diamante'
            : tileDef.requiredTier === 3
            ? 'Requiere Pico de Hierro/Oro'
            : tileDef.requiredTier === 2
            ? 'Requiere Pico de Piedra/Cobre'
            : 'Requiere Pico';
        this.addFloatingText(tx * TILE_SIZE + 12, ty * TILE_SIZE, msg, '#f87171');
      }
      this.miningProgress = 0;
      return;
    }

    // Calcular velocidad según herramienta y atributo de minado del personaje
    let speed = 1.0;
    if (itemDef) {
      if (itemDef.category === 'axe' && tileDef.preferredTool === 'axe') {
        speed = getSlotAxePower(activeSlot);
      } else if (itemDef.category === tileDef.preferredTool) {
        speed = itemDef.power ?? 1.5;
      } else if (itemDef.category === 'pickaxe' || itemDef.category === 'axe') {
        speed = 1.15;
      }
    }
    speed *= this.getCharacterDef().miningSpeedMult;

    // Cambio suave de objetivo si el bloque anterior ya se rompió o movimos el cursor
    if (tx !== this.miningTileX || ty !== this.miningTileY) {
      this.miningTileX = tx;
      this.miningTileY = ty;
      this.miningProgress = 0;
      this.miningMax = Math.max(0.06, tileDef.hardness / speed);
    }

    this.activeSwingIsMelee = false;
    this.player.facing = tx * TILE_SIZE + 12 >= this.player.x + this.player.width / 2 ? 1 : -1;
    this.player.swingAimAngle = this.player.aimAngle;

    // Las hojas y retoños se rompen de 1 golpe instantáneo con cualquier herramienta o mano
    if (tile === TileId.LEAVES || tile === TileId.SAPLING) {
      if (this.miningSwingCooldown <= 0) {
        this.miningBufferTimer = 0;
        this.miningSwingCooldown = 0.14;
        this.player.swingDuration = 0.14;
        this.player.swingTimer = 0.14;
        this.breakTile(tx, ty, true);
        this.miningProgress = 0;
        this.miningTileX = -1;
        this.miningTileY = -1;
      }
      return;
    }

    // Auto-swing de minería/tala con pulso visual y chispas/astillas por golpe
    if (this.miningSwingCooldown <= 0) {
      const swingInterval = itemDef?.attackCooldown ? Math.max(0.16, itemDef.attackCooldown * 0.68) : 0.22;
      this.miningBufferTimer = 0;
      this.miningSwingCooldown = swingInterval;
      this.player.swingDuration = Math.min(0.18, swingInterval);
      this.player.swingTimer = this.player.swingDuration;

      this.addBlockPulse(tx, ty, 0.13);
      this.spawnTileHitParticles(tx, ty, tile, 3);
      if (this.digSoundCooldown <= 0) {
        this.digSoundCooldown = 0.15;
        soundEngine.playDig();
      }
    }

    this.miningProgress += dt;
    if (this.miningProgress >= this.miningMax) {
      this.breakTile(tx, ty, true);
      this.miningProgress = 0;
      this.miningTileX = -1;
      this.miningTileY = -1;
    }
  }

  private addBlockPulse(tx: number, ty: number, duration = 0.13) {
    const existing = this.blockPulses.find((b) => b.tx === tx && b.ty === ty);
    if (existing) {
      existing.timer = duration;
      existing.maxTimer = duration;
    } else {
      this.blockPulses.push({ tx, ty, timer: duration, maxTimer: duration });
    }
  }

  private getTileParticleColor(tile: TileId): string {
    if (tile === TileId.GRASS || tile === TileId.LEAVES || tile === TileId.SAPLING) {
      return Math.random() < 0.5 ? '#4ade80' : '#22c55e';
    }
    if (
      tile === TileId.DIRT ||
      tile === TileId.WOOD_LOG ||
      tile === TileId.PLANKS ||
      tile === TileId.WORKBENCH ||
      tile === TileId.CHEST
    ) {
      return Math.random() < 0.5 ? '#854d27' : '#a16207';
    }
    if (tile === TileId.BED) return '#ef4444';
    if (tile === TileId.FURNACE || tile === TileId.LAVA) return '#fb923c';
    if (tile === TileId.DIAMOND_ORE || tile === TileId.DIAMOND_BLOCK) return '#22d3ee';
    if (tile === TileId.OBSIDIAN) return '#7e22ce';
    if (tile === TileId.COPPER_ORE || tile === TileId.COPPER_BLOCK) return '#e07a47';
    if (tile === TileId.GOLD_ORE || tile === TileId.GOLD_BLOCK) return '#facc15';
    if (tile === TileId.IRON_ORE || tile === TileId.IRON_BLOCK) return '#e2e8f0';
    if (tile === TileId.COAL_ORE) return '#334155';
    return '#94a3b8';
  }

  private spawnTileHitParticles(tx: number, ty: number, tile: TileId, count: number) {
    const cx = tx * TILE_SIZE + TILE_SIZE / 2;
    const cy = ty * TILE_SIZE + TILE_SIZE / 2;
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 14,
        y: cy + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 140,
        vy: tile === TileId.LEAVES ? -25 + Math.random() * 40 : -50 - Math.random() * 110,
        life: tile === TileId.LEAVES ? 0.55 + Math.random() * 0.35 : 0.28 + Math.random() * 0.2,
        maxLife: 0.9,
        color: this.getTileParticleColor(tile),
        size: tile === TileId.LEAVES ? 4 : 3,
      });
    }
  }

  private breakTile(tx: number, ty: number, triggerCascade = true) {
    const tile = this.getTile(tx, ty);
    if (tile === TileId.AIR || tile === TileId.BEDROCK || tile === TileId.LAVA) return;
    const tileDef = TILE_DEFS[tile];

    this.setTile(tx, ty, TileId.AIR);
    soundEngine.playBreak();

    const cx = tx * TILE_SIZE + TILE_SIZE / 2;
    const cy = ty * TILE_SIZE + TILE_SIZE / 2;
    this.spawnTileHitParticles(tx, ty, tile, tile === TileId.LEAVES ? 10 : 8);

    // Si es un cofre, expulsar todo su contenido y cerrar si estaba abierto
    if (tile === TileId.CHEST) {
      const key = this.getChestKey(tx, ty);
      const slots = this.chests[key];
      if (slots) {
        for (const s of slots) {
          if (s.itemId && s.count > 0) {
            this.spawnDroppedItem(s.itemId, s.count, cx, cy, s.atk);
          }
        }
        delete this.chests[key];
      }
      if (this.activeChestKey === key) {
        this.activeChestKey = null;
        this.inventoryOpen = false;
        this.emitHudSnapshot();
      }
    }

    // Micro-sacudido de cámara + chispas al romper bloques duros (piedra/minerales/obsidiana)
    if (
      tile === TileId.STONE ||
      tile === TileId.COBBLE ||
      tile === TileId.COAL_ORE ||
      tile === TileId.COPPER_ORE ||
      tile === TileId.IRON_ORE ||
      tile === TileId.GOLD_ORE ||
      tile === TileId.DIAMOND_ORE ||
      tile === TileId.OBSIDIAN ||
      tile === TileId.COPPER_BLOCK ||
      tile === TileId.IRON_BLOCK ||
      tile === TileId.GOLD_BLOCK ||
      tile === TileId.DIAMOND_BLOCK
    ) {
      this.cameraShakeIntensity = 2.0;
      this.cameraShakeTimer = 0.08;
      this.spawnImpactRing(cx, cy, 18, this.getTileParticleColor(tile), 1.8);
    }

    if (tile === TileId.LEAVES) {
      const r = Math.random();
      if (r < 0.45) this.spawnDroppedItem('fiber', 1, cx, cy);
      if (Math.random() < 0.28) this.spawnDroppedItem('sapling', 1, cx, cy);
      if (Math.random() < 0.18) this.spawnDroppedItem('apple', 1, cx, cy);
      if (Math.random() < 0.14) this.spawnDroppedItem('berries', 1, cx, cy);
      if (Math.random() < 0.22) this.spawnDroppedItem('wood', 1, cx, cy);
    } else if (tileDef.dropItem) {
      this.spawnDroppedItem(tileDef.dropItem, tileDef.dropCount ?? 1, cx, cy);
    }

    // Si encima había una mesa de trabajo, cofre, cama, horno o retoño sin soporte, romperlo también
    const above = this.getTile(tx, ty - 1);
    if (TILE_DEFS[above].requiresSupportBelow) {
      this.breakTile(tx, ty - 1, false);
    }

    // Colapso en cascada de tronco superior y copa cuando se tala un árbol
    if (triggerCascade && tile === TileId.WOOD_LOG) {
      this.scheduleTreeCollapse(tx, ty - 1);
    }
  }

  private isTreeTrunkGrounded(startX: number, startY: number): boolean {
    const visited = new Set<number>();
    const queue: [number, number][] = [[startX, startY]];
    let steps = 0;

    while (queue.length > 0 && steps < 45) {
      const [cx, cy] = queue.shift()!;
      const key = cy * WORLD_WIDTH + cx;
      if (visited.has(key)) continue;
      visited.add(key);
      steps++;

      const below = this.getTile(cx, cy + 1);
      if (below === TileId.GRASS || below === TileId.DIRT || below === TileId.STONE || below === TileId.PLANKS) {
        return true;
      }

      const neighbors: [number, number][] = [
        [cx, cy + 1],
        [cx, cy - 1],
        [cx - 1, cy],
        [cx + 1, cy],
      ];
      for (const [nx, ny] of neighbors) {
        if (this.getTile(nx, ny) === TileId.WOOD_LOG) {
          queue.push([nx, ny]);
        }
      }
    }
    return false;
  }

  private scheduleTreeCollapse(startX: number, startY: number) {
    if (this.getTile(startX, startY) !== TileId.WOOD_LOG) return;
    if (this.isTreeTrunkGrounded(startX, startY)) return;

    // Recopilar troncos superiores conectados y hojas de la copa
    const trunkLogs: [number, number][] = [];
    const visitedLogs = new Set<number>();
    const logQueue: [number, number][] = [[startX, startY]];

    while (logQueue.length > 0 && trunkLogs.length < 24) {
      const [cx, cy] = logQueue.shift()!;
      const key = cy * WORLD_WIDTH + cx;
      if (visitedLogs.has(key) || this.getTile(cx, cy) !== TileId.WOOD_LOG) continue;
      visitedLogs.add(key);
      trunkLogs.push([cx, cy]);

      for (const [nx, ny] of [
        [cx, cy - 1],
        [cx - 1, cy],
        [cx + 1, cy],
      ]) {
        if (this.getTile(nx, ny) === TileId.WOOD_LOG) {
          logQueue.push([nx, ny]);
        }
      }
    }

    // Ordenar de abajo hacia arriba para efecto cascada natural
    trunkLogs.sort((a, b) => b[1] - a[1]);

    const queuedKeys = new Set<number>(
      this.collapseQueue.map((item) => item.ty * WORLD_WIDTH + item.tx)
    );

    trunkLogs.forEach(([lx, ly], idx) => {
      const logDelay = 0.085 * (idx + 1);
      const logKey = ly * WORLD_WIDTH + lx;
      if (!queuedKeys.has(logKey)) {
        queuedKeys.add(logKey);
        this.collapseQueue.push({ tx: lx, ty: ly, delay: logDelay });
      }

      // Buscar hojas de la copa alrededor de los troncos que caen
      for (let dy = -2; dy <= 1; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const fx = lx + dx;
          const fy = ly + dy;
          if (fx < 0 || fx >= WORLD_WIDTH || fy < 0 || fy >= WORLD_HEIGHT) continue;
          if (this.getTile(fx, fy) !== TileId.LEAVES) continue;
          const fKey = fy * WORLD_WIDTH + fx;
          if (queuedKeys.has(fKey)) continue;
          queuedKeys.add(fKey);
          this.collapseQueue.push({
            tx: fx,
            ty: fy,
            delay: logDelay + 0.08 + (Math.abs(dx) + Math.abs(dy)) * 0.035,
          });
        }
      }
    });
  }

  private updateEnvironmentProcesses(dt: number) {
    // 1. Pulsos de impacto en bloques
    this.blockPulses = this.blockPulses.filter((p) => {
      p.timer -= dt;
      return p.timer > 0;
    });

    // 2. Cola de colapso en cascada de árboles
    if (this.collapseQueue.length > 0) {
      const remaining: { tx: number; ty: number; delay: number }[] = [];
      for (const item of this.collapseQueue) {
        item.delay -= dt;
        if (item.delay <= 0) {
          const current = this.getTile(item.tx, item.ty);
          if (current === TileId.WOOD_LOG || current === TileId.LEAVES) {
            this.breakTile(item.tx, item.ty, false);
          }
        } else {
          remaining.push(item);
        }
      }
      this.collapseQueue = remaining;
    }

    // 3. Crecimiento de retoños plantados
    if (this.plantedSaplings.length > 0) {
      const nextSaplings: { tx: number; ty: number; timer: number }[] = [];
      for (const sap of this.plantedSaplings) {
        if (this.getTile(sap.tx, sap.ty) !== TileId.SAPLING) continue;
        sap.timer -= dt;
        if (sap.timer <= 0) {
          this.growSaplingTree(sap.tx, sap.ty);
        } else {
          nextSaplings.push(sap);
        }
      }
      this.plantedSaplings = nextSaplings;
    }
  }

  private growSaplingTree(tx: number, ty: number) {
    const trunkHeight = 4 + Math.floor(Math.random() * 3);
    for (let h = 0; h < trunkHeight; h++) {
      const curY = ty - h;
      if (curY <= 2) break;
      const cur = this.getTile(tx, curY);
      if (cur === TileId.AIR || cur === TileId.SAPLING || cur === TileId.LEAVES) {
        this.setTile(tx, curY, TileId.WOOD_LOG);
      } else {
        break;
      }
    }
    const topY = ty - trunkHeight + 1;
    for (let dy = -2; dy <= 1; dy++) {
      const radius = dy === -2 ? 1 : 2;
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx === 0 && dy >= 0) continue;
        const lx = tx + dx;
        const ly = topY + dy;
        if (lx > 1 && lx < WORLD_WIDTH - 1 && ly > 1 && this.getTile(lx, ly) === TileId.AIR) {
          this.setTile(lx, ly, TileId.LEAVES);
        }
      }
    }
    this.spawnTileHitParticles(tx, topY, TileId.LEAVES, 10);
  }

  private updateDroppedItems(dt: number) {
    const pcx = this.player.x + this.player.width / 2;
    const pcy = this.player.y + this.player.height / 2;
    const remaining: DroppedItem[] = [];
    const magnetRadius = 76;

    for (const drop of this.droppedItems) {
      drop.age += dt;
      drop.vy = Math.min(520, drop.vy + 900 * dt);
      drop.vx *= 0.93;

      const prevVy = drop.vy;
      const box = {
        x: drop.x,
        y: drop.y,
        vx: drop.vx,
        vy: drop.vy,
        width: 14,
        height: 14,
        onGround: false,
      };
      this.moveWithCollision(box, dt);
      drop.x = box.x;
      drop.y = box.y;
      drop.vx = box.vx;
      // Rebote suave al caer sobre suelo sólido
      drop.vy = box.onGround && prevVy > 115 ? -prevVy * 0.34 : box.vy;

      const dcx = drop.x + 7;
      const dcy = drop.y + 7;
      const dist = Math.hypot(pcx - dcx, pcy - dcy);
      const minPickupAge = drop.pickupDelay ?? 0.18;

      // Magnetismo suave hacia el jugador dentro del radio de recolección
      if (drop.age >= minPickupAge && dist < magnetRadius) {
        const pullSpeed = 240 + (magnetRadius - dist) * 2.8;
        drop.x += ((pcx - dcx) / Math.max(1, dist)) * pullSpeed * dt;
        drop.y += ((pcy - dcy) / Math.max(1, dist)) * pullSpeed * dt;
      }

      if (drop.age >= minPickupAge && dist < 24) {
        const picked = this.addItem(drop.itemId, drop.count, drop.atk);
        if (picked > 0) {
          soundEngine.playPickup();
          drop.count -= picked;
        }
      }

      if (drop.count > 0 && drop.age < 120) {
        remaining.push(drop);
      }
    }
    this.droppedItems = remaining;
  }

  private updateAnimals(dt: number) {
    this.animalSpawnTimer -= dt;
    if (this.animalSpawnTimer <= 0 && this.animals.length < 7) {
      this.animalSpawnTimer = 5.0 + Math.random() * 4.5;
      this.trySpawnAnimal();
    }

    const pcx = this.player.x + this.player.width / 2;
    const pcy = this.player.y + this.player.height / 2;

    for (const animal of this.animals) {
      if (animal.hitFlash > 0) animal.hitFlash = Math.max(0, animal.hitFlash - dt);
      if (animal.hitCooldown > 0) animal.hitCooldown = Math.max(0, animal.hitCooldown - dt);
      if (animal.stunTimer > 0) animal.stunTimer = Math.max(0, animal.stunTimer - dt);

      if (animal.stunTimer > 0) {
        if (animal.onGround) {
          animal.vx *= Math.pow(0.05, dt);
        }
      } else {
        if (animal.aiState === 'flee') {
          animal.fleeTimer -= dt;
          if (animal.fleeTimer <= 0) {
            animal.aiState = 'idle';
            animal.aiTimer = 1.2 + Math.random() * 1.5;
          }
        } else {
          animal.aiTimer -= dt;
          if (animal.aiTimer <= 0) {
            const roll = Math.random();
            if (roll < 0.35) {
              animal.aiState = 'idle';
              animal.aiTimer = 1.4 + Math.random() * 2.0;
            } else if (roll < 0.58) {
              animal.aiState = 'graze';
              animal.aiTimer = 1.8 + Math.random() * 1.8;
            } else {
              animal.aiState = 'wander';
              animal.aiTimer = 2.0 + Math.random() * 2.5;
              animal.walkDir = Math.random() < 0.5 ? -1 : 1;
              animal.facing = animal.walkDir;
            }
          }
        }

        const baseSpeed =
          animal.kind === 'chicken' ? 56 : animal.kind === 'pig' ? 50 : 44;

        if (animal.aiState === 'wander' || animal.aiState === 'flee') {
          const speed = animal.aiState === 'flee' ? baseSpeed * 2.35 : baseSpeed;
          animal.vx = animal.walkDir * speed;
          animal.facing = animal.walkDir;
          animal.walkCycle += dt * (animal.aiState === 'flee' ? 14 : 7);

          // Saltar obstáculos de 1 bloque al caminar o huir
          const frontX =
            animal.walkDir > 0
              ? Math.floor((animal.x + animal.width + 4) / TILE_SIZE)
              : Math.floor((animal.x - 4) / TILE_SIZE);
          const feetTy = Math.floor((animal.y + animal.height - 2) / TILE_SIZE);
          if (
            animal.onGround &&
            this.isSolidAt(frontX, feetTy) &&
            !this.isSolidAt(frontX, feetTy - 1)
          ) {
            animal.vy = -295;
            animal.onGround = false;
          } else if (
            animal.onGround &&
            this.isSolidAt(frontX, feetTy) &&
            this.isSolidAt(frontX, feetTy - 1)
          ) {
            animal.walkDir = animal.walkDir === 1 ? -1 : 1;
            animal.facing = animal.walkDir;
          }
        } else {
          animal.vx *= 0.8;
          animal.walkCycle = 0;
        }
      }

      if ((animal.burnTimer ?? 0) > 0) animal.burnTimer = Math.max(0, (animal.burnTimer ?? 0) - dt);
      if ((animal.lavaCooldown ?? 0) > 0) animal.lavaCooldown = Math.max(0, (animal.lavaCooldown ?? 0) - dt);

      animal.vy = Math.min(580, animal.vy + 1150 * dt);
      this.moveWithCollision(animal, dt);

      if (this.isOverlappingLava(animal)) {
        animal.vx *= Math.pow(0.35, dt);
        if (animal.vy > 130) animal.vy *= Math.pow(0.3, dt);
        if ((animal.lavaCooldown ?? 0) <= 0) {
          const acx = animal.x + animal.width / 2;
          const acy = animal.y + animal.height / 2;
          animal.lavaCooldown = 0.5;
          animal.burnTimer = 0.4;
          animal.hp -= 5;
          animal.hitFlash = 0.08;
          this.spawnBurstParticles(acx, acy, '#f97316', 5);
          this.addFloatingText(acx, animal.y - 8, '-5', '#fb923c');
        }
      }
    }

    this.cleanupDeadAnimals();
    this.animals = this.animals.filter((a) => {
      const dist = Math.hypot(a.x - pcx, a.y - pcy);
      return a.hp > 0 && dist < 1200;
    });
  }

  private trySpawnAnimal() {
    // Los animales aparecen en superficie durante el día o atardecer suave
    if (this.getAmbientSkyLight() <= 7) return;
    const ptx = Math.floor(this.player.x / TILE_SIZE);
    const offset = (Math.random() < 0.5 ? -1 : 1) * (10 + Math.floor(Math.random() * 20));
    const tx = Math.max(4, Math.min(WORLD_WIDTH - 5, ptx + offset));

    for (let y = 8; y < 58; y++) {
      const ground = this.getTile(tx, y + 1);
      if (
        this.getTile(tx, y) === TileId.AIR &&
        this.getTile(tx, y - 1) === TileId.AIR &&
        (ground === TileId.GRASS || ground === TileId.DIRT) &&
        this.getWall(tx, y) === WallId.NONE
      ) {
        const roll = Math.random();
        const kind: AnimalKind = roll < 0.36 ? 'cow' : roll < 0.72 ? 'pig' : 'chicken';
        const spec =
          kind === 'cow'
            ? { width: 24, height: 18, hp: 38 }
            : kind === 'pig'
            ? { width: 20, height: 14, hp: 28 }
            : { width: 14, height: 14, hp: 16 };

        this.animals.push({
          id: this.nextEntityId++,
          kind,
          x: tx * TILE_SIZE,
          y: y * TILE_SIZE - 4,
          vx: 0,
          vy: 0,
          width: spec.width,
          height: spec.height,
          hp: spec.hp,
          maxHp: spec.hp,
          onGround: false,
          aiState: 'wander',
          aiTimer: 1.5 + Math.random() * 2,
          walkDir: Math.random() < 0.5 ? -1 : 1,
          walkCycle: 0,
          fleeTimer: 0,
          hitFlash: 0,
          stunTimer: 0,
          hitCooldown: 0,
          lastHitSwingId: -1,
          facing: 1,
        });
        break;
      }
    }
  }

  private detonateExplosiveZombie(source: EnemyEntity) {
    const ex = source.x + source.width / 2;
    const ey = source.y + source.height / 2;
    const blastRadiusPx = 80;
    const maxDmg = 36;

    // Marcar como muerto
    source.hp = 0;

    soundEngine.playExplosion();
    this.cameraShakeIntensity = 7.5;
    this.cameraShakeTimer = 0.28;

    this.spawnBurstParticles(ex, ey, '#f97316', 20);
    this.spawnBurstParticles(ex, ey, '#fde047', 14);
    this.spawnBurstParticles(ex, ey, '#475569', 12);
    this.spawnDirectionalSparks(ex, ey, 1, '#fde047', 6);
    this.spawnDirectionalSparks(ex, ey, -1, '#fb923c', 6);
    this.spawnImpactRing(ex, ey, blastRadiusPx, '#fb923c', 3.5);

    // Destrucción de bloques dentro del radio (protegiendo bedrock, cofres, camas y hornos)
    const centerTx = Math.floor(ex / TILE_SIZE);
    const centerTy = Math.floor(ey / TILE_SIZE);
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (dx * dx + dy * dy > 5) continue;
        const tx = centerTx + dx;
        const ty = centerTy + dy;
        if (tx <= 0 || tx >= WORLD_WIDTH - 1 || ty <= 0 || ty >= WORLD_HEIGHT - 1) continue;
        const tile = this.getTile(tx, ty);
        if (
          tile === TileId.AIR ||
          tile === TileId.BEDROCK ||
          tile === TileId.OBSIDIAN ||
          tile === TileId.LAVA ||
          tile === TileId.CHEST ||
          tile === TileId.BED ||
          tile === TileId.FURNACE ||
          tile === TileId.WORKBENCH
        ) {
          continue;
        }
        const def = TILE_DEFS[tile];
        this.setTile(tx, ty, TileId.AIR);
        if (def.dropItem && Math.random() < 0.55) {
          this.spawnDroppedItem(def.dropItem, 1, tx * TILE_SIZE + 12, ty * TILE_SIZE + 12);
        }
      }
    }

    // Daño y empuje radial al jugador (reducido por armadura)
    const pcx = this.player.x + this.player.width / 2;
    const pcy = this.player.y + this.player.height / 2;
    const playerDist = Math.hypot(pcx - ex, pcy - ey);
    if (playerDist < blastRadiusPx && this.player.invulnTimer <= 0) {
      const falloff = 1 - playerDist / blastRadiusPx;
      const rawDmg = Math.max(8, Math.round(maxDmg * falloff));
      const knockDir = pcx >= ex ? 1 : -1;
      this.applyPlayerDamage(rawDmg, 'explosion', knockDir, 260 + falloff * 180, -290);
    }

    // Daño radial a otras entidades cercanas
    for (const other of this.enemies) {
      if (other.id === source.id || other.hp <= 0) continue;
      const ocx = other.x + other.width / 2;
      const ocy = other.y + other.height / 2;
      const d = Math.hypot(ocx - ex, ocy - ey);
      if (d < blastRadiusPx) {
        const falloff = 1 - d / blastRadiusPx;
        other.hp -= Math.round(35 * falloff);
        other.hitFlash = 0.09;
        other.vx = (ocx >= ex ? 1 : -1) * 240;
        other.vy = -220;
      }
    }

    for (const animal of this.animals) {
      const acx = animal.x + animal.width / 2;
      const acy = animal.y + animal.height / 2;
      const d = Math.hypot(acx - ex, acy - ey);
      if (d < blastRadiusPx) {
        const falloff = 1 - d / blastRadiusPx;
        animal.hp -= Math.round(32 * falloff);
        animal.hitFlash = 0.09;
        animal.vx = (acx >= ex ? 1 : -1) * 240;
        animal.vy = -200;
      }
    }
    this.cleanupDeadAnimals();
  }

  private updateEnemies(dt: number) {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.enemies.length < 9) {
      this.spawnTimer = 5.0 + Math.random() * 4.5;
      this.trySpawnEnemy();
    }

    const pcx = this.player.x + this.player.width / 2;
    const pcy = this.player.y + this.player.height / 2;
    let explodedAny = false;

    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;
      if (enemy.hitFlash > 0) enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
      if (enemy.hitCooldown > 0) enemy.hitCooldown = Math.max(0, enemy.hitCooldown - dt);
      if (enemy.stunTimer > 0) enemy.stunTimer = Math.max(0, enemy.stunTimer - dt);

      const ecx = enemy.x + enemy.width / 2;
      const ecy = enemy.y + enemy.height / 2;
      const distToPlayer = Math.hypot(pcx - ecx, pcy - ecy);
      const dirToPlayer: 1 | -1 = pcx >= ecx ? 1 : -1;

      if (enemy.kind === 'explosive_zombie') {
        if (!enemy.fuseActive && distToPlayer <= 58) {
          enemy.fuseActive = true;
          enemy.fuseTimer = enemy.fuseDuration;
          soundEngine.playFuse();
        }
        if (enemy.fuseActive) {
          enemy.fuseTimer -= dt;
          if (this.fuseSoundCooldown <= 0) {
            this.fuseSoundCooldown = 0.24;
            soundEngine.playFuse();
          }
          if (enemy.fuseTimer <= 0) {
            this.detonateExplosiveZombie(enemy);
            explodedAny = true;
            continue;
          }
        }
      }

      if (enemy.stunTimer > 0) {
        if (enemy.onGround) {
          enemy.vx *= Math.pow(0.05, dt);
        }
      } else if (enemy.kind === 'slime') {
        enemy.facing = dirToPlayer;
        if (enemy.onGround) {
          enemy.vx *= 0.8;
          enemy.jumpCooldown -= dt;
          if (enemy.jumpCooldown <= 0) {
            enemy.jumpCooldown = 1.0 + Math.random() * 1.1;
            enemy.vy = enemy.variant === 'cave' ? -380 : -340;
            enemy.vx = dirToPlayer * (enemy.variant === 'blue' ? 145 : 115);
            enemy.onGround = false;
          }
        }
      } else if (enemy.kind === 'shadow_stalker' || enemy.kind === 'colossus_reaper') {
        // Entidades aterradoras de élite: acechan en oscuridad y emiten niebla sombría
        enemy.facing = dirToPlayer;
        enemy.mistTimer = (enemy.mistTimer ?? 0) - dt;
        if (enemy.mistTimer <= 0) {
          enemy.mistTimer = 0.14;
          this.particles.push({
            x: ecx + (Math.random() - 0.5) * enemy.width,
            y: enemy.y + Math.random() * enemy.height,
            vx: (Math.random() - 0.5) * 28,
            vy: -18 - Math.random() * 25,
            life: 0.45 + Math.random() * 0.25,
            maxLife: 0.7,
            color: Math.random() < 0.7 ? '#09090b' : '#7f1d1d',
            size: 4,
          });
        }

        if (enemy.kind === 'colossus_reaper') {
          if ((enemy.attackCooldown ?? 0) > 0) {
            enemy.attackCooldown = Math.max(0, (enemy.attackCooldown ?? 0) - dt);
          }
          if ((enemy.swingTimer ?? 0) > 0) {
            enemy.swingTimer = Math.max(0, (enemy.swingTimer ?? 0) - dt);
          }
          // Ataque de espada colosal de amplio alcance (10 de daño base equilibrado)
          if (distToPlayer <= 80 && (enemy.attackCooldown ?? 0) <= 0) {
            enemy.swingDuration = 0.34;
            enemy.swingTimer = 0.34;
            enemy.attackCooldown = 1.45;
            enemy.swingAimAngle = Math.atan2(pcy - ecy, pcx - ecx);
            soundEngine.playColossalSlash();
            this.cameraShakeIntensity = 3.2;
            this.cameraShakeTimer = 0.14;

            if (this.player.invulnTimer <= 0) {
              const slashDmg = enemy.damage + (enemy.bonusSwordDamage ?? 0);
              const knockDir = pcx >= ecx ? 1 : -1;
              this.applyPlayerDamage(slashDmg, enemy.kind, knockDir, 330, -270);
              if (this.player.hp <= 0) return;
            }
          }
        }

        const chases = distToPlayer < 560;
        const stalkingPulse =
          enemy.kind === 'shadow_stalker'
            ? 106 + Math.sin(this.timeOfDay * 400 + enemy.id) * 22
            : (enemy.swingTimer ?? 0) > 0
            ? 40
            : 88;

        if (chases) {
          enemy.vx = dirToPlayer * stalkingPulse;
          enemy.walkCycle += dt * 10;
          const frontX =
            dirToPlayer > 0
              ? Math.floor((enemy.x + enemy.width + 4) / TILE_SIZE)
              : Math.floor((enemy.x - 4) / TILE_SIZE);
          const feetTy = Math.floor((enemy.y + enemy.height - 2) / TILE_SIZE);
          if (
            enemy.onGround &&
            this.isSolidAt(frontX, feetTy) &&
            !this.isSolidAt(frontX, feetTy - 2)
          ) {
            enemy.vy = -370;
            enemy.onGround = false;
          }
        } else {
          enemy.vx *= 0.85;
          enemy.walkCycle = 0;
        }
      } else {
        // Zombie o Zombie Explosivo: camina hacia el jugador y salta obstáculos de 1 bloque
        enemy.facing = dirToPlayer;
        const chases = distToPlayer < 480;
        const targetSpeed =
          enemy.kind === 'explosive_zombie'
            ? enemy.fuseActive
              ? 35
              : 105
            : 88;
        if (chases) {
          enemy.vx = dirToPlayer * targetSpeed;
          enemy.walkCycle += dt * 9;
          const frontX =
            dirToPlayer > 0
              ? Math.floor((enemy.x + enemy.width + 4) / TILE_SIZE)
              : Math.floor((enemy.x - 4) / TILE_SIZE);
          const feetTy = Math.floor((enemy.y + enemy.height - 2) / TILE_SIZE);
          if (
            enemy.onGround &&
            this.isSolidAt(frontX, feetTy) &&
            !this.isSolidAt(frontX, feetTy - 2)
          ) {
            enemy.vy = -340;
            enemy.onGround = false;
          }
        } else {
          enemy.vx *= 0.85;
          enemy.walkCycle = 0;
        }
      }

      if ((enemy.burnTimer ?? 0) > 0) enemy.burnTimer = Math.max(0, (enemy.burnTimer ?? 0) - dt);
      if ((enemy.lavaCooldown ?? 0) > 0) enemy.lavaCooldown = Math.max(0, (enemy.lavaCooldown ?? 0) - dt);

      enemy.vy = Math.min(600, enemy.vy + 1150 * dt);
      this.moveWithCollision(enemy, dt);

      // Daño por contacto con Lava en enemigos (5 por tick)
      if (this.isOverlappingLava(enemy)) {
        enemy.vx *= Math.pow(0.35, dt);
        if (enemy.vy > 130) enemy.vy *= Math.pow(0.3, dt);
        if (Math.random() < dt * 14) {
          this.particles.push({
            x: enemy.x + Math.random() * enemy.width,
            y: enemy.y + enemy.height - 4,
            vx: (Math.random() - 0.5) * 60,
            vy: -40 - Math.random() * 60,
            life: 0.3,
            maxLife: 0.45,
            color: '#fb923c',
            size: 3,
          });
        }
        if ((enemy.lavaCooldown ?? 0) <= 0) {
          enemy.lavaCooldown = 0.5;
          enemy.burnTimer = 0.4;
          enemy.hp -= 5;
          enemy.hitFlash = 0.08;
          this.spawnBurstParticles(ecx, ecy, '#f97316', 5);
          this.addFloatingText(ecx, enemy.y - 8, '-5', '#fb923c');
        }
      }

      // Colisión por contacto con el jugador
      if (
        enemy.hp > 0 &&
        enemy.kind !== 'explosive_zombie' &&
        this.player.invulnTimer <= 0 &&
        enemy.x < this.player.x + this.player.width &&
        enemy.x + enemy.width > this.player.x &&
        enemy.y < this.player.y + this.player.height &&
        enemy.y + enemy.height > this.player.y
      ) {
        const knockDir = pcx >= ecx ? 1 : -1;
        this.applyPlayerDamage(enemy.damage, enemy.kind, knockDir, 245, -240);
        if (this.player.hp <= 0) {
          return;
        }
      }
    }

    this.cleanupDeadEnemies();
    if (explodedAny) {
      this.cleanupDeadEnemies();
    }

    // Despawn enemigos muy lejanos
    this.enemies = this.enemies.filter((e) => {
      if (e.hp <= 0) return false;
      const dist = Math.hypot(e.x - pcx, e.y - pcy);
      return dist < 1100;
    });
  }

  private trySpawnEnemy() {
    const ptx = Math.floor(this.player.x / TILE_SIZE);
    const isNight = this.getAmbientSkyLight() <= 7;
    const offset = (Math.random() < 0.5 ? -1 : 1) * (12 + Math.floor(Math.random() * 16));
    const tx = Math.max(4, Math.min(WORLD_WIDTH - 5, ptx + offset));

    // Buscar una superficie o piso de cueva oscuro
    const candidates: { y: number; cave: boolean }[] = [];
    for (let y = 8; y < WORLD_HEIGHT - 4; y++) {
      if (
        this.getTile(tx, y) === TileId.AIR &&
        this.getTile(tx, y - 1) === TileId.AIR &&
        this.isSolidAt(tx, y + 1)
      ) {
        const light = this.lightGrid[y * WORLD_WIDTH + tx];
        const hasWall = this.getWall(tx, y) !== WallId.NONE;
        if (hasWall && light <= 5) {
          candidates.push({ y, cave: true });
        } else if (!hasWall && isNight) {
          candidates.push({ y, cave: false });
        }
      }
    }

    if (candidates.length === 0) return;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];

    const enemyRoll = Math.random();
    let kind: EnemyKind = 'slime';
    if (enemyRoll < 0.13) {
      kind = 'colossus_reaper';
    } else if (enemyRoll < 0.26) {
      kind = 'shadow_stalker';
    } else if (enemyRoll < 0.44) {
      kind = 'explosive_zombie';
    } else if (enemyRoll < 0.72) {
      kind = 'zombie';
    }

    const variant: SlimeVariant = pick.cave
      ? 'cave'
      : Math.random() < 0.35
      ? 'blue'
      : 'green';

    if (kind === 'slime') {
      const stats =
        variant === 'green'
          ? { hp: 32, dmg: 10 }
          : variant === 'blue'
          ? { hp: 50, dmg: 15 }
          : { hp: 72, dmg: 20 };

      this.enemies.push({
        id: this.nextEntityId++,
        kind: 'slime',
        variant,
        x: tx * TILE_SIZE,
        y: pick.y * TILE_SIZE,
        vx: 0,
        vy: 0,
        width: 22,
        height: 16,
        hp: stats.hp,
        maxHp: stats.hp,
        damage: stats.dmg,
        onGround: false,
        jumpCooldown: 0.6 + Math.random(),
        hitFlash: 0,
        stunTimer: 0,
        hitCooldown: 0,
        lastHitSwingId: -1,
        facing: 1,
        walkCycle: 0,
        fuseActive: false,
        fuseTimer: 0,
        fuseDuration: 0.75,
      });
    } else if (kind === 'shadow_stalker' || kind === 'colossus_reaper') {
      const cfg = HORROR_ENEMY_CONFIG[kind];
      this.enemies.push({
        id: this.nextEntityId++,
        kind,
        variant,
        x: tx * TILE_SIZE,
        y: pick.y * TILE_SIZE - 26,
        vx: 0,
        vy: 0,
        width: cfg.width,
        height: cfg.height,
        hp: cfg.maxHp,
        maxHp: cfg.maxHp,
        damage: cfg.damage,
        bonusSwordDamage: cfg.bonusSwordDamage,
        onGround: false,
        jumpCooldown: 0,
        hitFlash: 0,
        stunTimer: 0,
        hitCooldown: 0,
        lastHitSwingId: -1,
        facing: 1,
        walkCycle: 0,
        fuseActive: false,
        fuseTimer: 0,
        fuseDuration: 0.75,
        attackCooldown: 0.8,
        swingTimer: 0,
        swingDuration: 0.34,
        swingAimAngle: 0,
        mistTimer: 0.1,
      });
    } else {
      const isExplosive = kind === 'explosive_zombie';
      const hp = isExplosive ? (pick.cave ? 52 : 42) : pick.cave ? 64 : 48;
      const dmg = isExplosive ? 36 : pick.cave ? 18 : 14;
      this.enemies.push({
        id: this.nextEntityId++,
        kind,
        variant,
        x: tx * TILE_SIZE,
        y: pick.y * TILE_SIZE - 14,
        vx: 0,
        vy: 0,
        width: 18,
        height: 34,
        hp,
        maxHp: hp,
        damage: dmg,
        onGround: false,
        jumpCooldown: 0,
        hitFlash: 0,
        stunTimer: 0,
        hitCooldown: 0,
        lastHitSwingId: -1,
        facing: 1,
        walkCycle: 0,
        fuseActive: false,
        fuseTimer: 0,
        fuseDuration: 0.75,
      });
    }
  }

  private updateEffects(dt: number) {
    this.particles = this.particles.filter((p) => {
      p.life -= dt;
      const grav = p.gravity ?? 520;
      p.vy += grav * dt;
      if (p.drag !== undefined) {
        const factor = Math.pow(p.drag, dt * 60);
        p.vx *= factor;
        p.vy *= factor;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      return p.life > 0;
    });

    this.impactRings = this.impactRings.filter((r) => {
      r.life -= dt;
      const t = 1 - Math.max(0, r.life / r.maxLife);
      r.radius = 4 + (r.maxRadius - 4) * (1 - Math.pow(1 - t, 2.5));
      return r.life > 0;
    });

    this.floatingTexts = this.floatingTexts.filter((ft) => {
      ft.life -= dt;
      if (ft.vx) {
        ft.x += ft.vx * dt;
        ft.vx *= Math.pow(0.92, dt * 60);
      }
      ft.y += ft.vy * dt;
      ft.vy *= Math.pow(0.96, dt * 60);
      return ft.life > 0;
    });
  }

  private updateAmbientAtmosphere(dt: number) {
    if (this.particles.length >= 165) return;
    this.ambientParticleTimer -= dt;
    if (this.ambientParticleTimer > 0) return;
    this.ambientParticleTimer = 0.22;

    const startTx = Math.max(1, Math.floor(this.camX / TILE_SIZE));
    const endTx = Math.min(WORLD_WIDTH - 2, Math.ceil((this.camX + this.viewW) / TILE_SIZE));
    const startTy = Math.max(1, Math.floor(this.camY / TILE_SIZE));
    const endTy = Math.min(WORLD_HEIGHT - 2, Math.ceil((this.camY + this.viewH) / TILE_SIZE));

    // Buscar una antorcha/horno/lava visible al azar para chispas ascendentes sutiles
    for (let attempt = 0; attempt < 6; attempt++) {
      const rx = startTx + Math.floor(Math.random() * Math.max(1, endTx - startTx + 1));
      const ry = startTy + Math.floor(Math.random() * Math.max(1, endTy - startTy + 1));
      const tile = this.getTile(rx, ry);
      if (tile === TileId.TORCH || tile === TileId.LAVA || tile === TileId.FURNACE) {
        this.particles.push({
          x: rx * TILE_SIZE + 6 + Math.random() * 12,
          y: ry * TILE_SIZE + 4 + Math.random() * 8,
          vx: (Math.random() - 0.5) * 18,
          vy: -22 - Math.random() * 24,
          life: 0.55 + Math.random() * 0.4,
          maxLife: 0.95,
          color: tile === TileId.LAVA ? '#fb923c' : '#fde047',
          size: 2,
          gravity: -28,
          glow: true,
        });
        break;
      }
    }

    // Luciérnagas en superficie durante el atardecer/noche
    const isNightOrDusk = this.getAmbientSkyLight() <= 9;
    if (isNightOrDusk && Math.random() < 0.65) {
      const rx = startTx + Math.floor(Math.random() * Math.max(1, endTx - startTx + 1));
      const ry = startTy + Math.floor(Math.random() * Math.max(1, Math.min(52, endTy) - startTy + 1));
      if (ry < 52 && this.getTile(rx, ry) === TileId.AIR && this.getWall(rx, ry) === WallId.NONE) {
        this.particles.push({
          x: rx * TILE_SIZE + Math.random() * TILE_SIZE,
          y: ry * TILE_SIZE + Math.random() * TILE_SIZE,
          vx: (Math.random() - 0.5) * 20,
          vy: (Math.random() - 0.5) * 14,
          life: 1.4 + Math.random() * 0.9,
          maxLife: 2.3,
          color: '#bef264',
          size: 2,
          gravity: -4,
          drag: 0.98,
          glow: true,
        });
      }
    }
  }

  public emitHudSnapshot() {
    const pty = Math.floor(this.player.y / TILE_SIZE);
    const depthLabel =
      pty < 42 ? 'Superficie' : pty < 72 ? 'Subsuelo' : 'Cavernas Profundas';
    const chestSlots =
      this.activeChestKey && this.chests[this.activeChestKey]
        ? this.chests[this.activeChestKey].map((s) => ({ ...s }))
        : null;

    this.onHudUpdate({
      hp: Math.ceil(this.player.hp),
      maxHp: this.player.maxHp,
      characterId: this.characterId,
      selectedSlot: this.selectedSlot,
      inventory: this.inventory.map((s) => ({ ...s })),
      armor: { ...this.armor },
      defense: this.getTotalDefense(),
      timeOfDay: this.timeOfDay,
      dayCount: this.dayCount,
      depthLabel,
      nearWorkbench: this.isNearWorkbench(),
      nearFurnace: this.isNearFurnace(),
      inventoryOpen: this.inventoryOpen,
      activeChestKey: this.activeChestKey,
      activeChestSlots: chestSlots,
      foodCooldown: this.foodCooldown,
      enemiesCount: this.enemies.length,
      lastSavedAt: this.lastSavedAt,
      zoom: this.zoom,
    });
  }

  public render(ctx: CanvasRenderingContext2D, width: number, height: number, nowSec: number) {
    this.viewW = width / this.zoom;
    this.viewH = height / this.zoom;
    ctx.imageSmoothingEnabled = false;

    // 1. Cielo dinámico según hora del día
    this.renderSky(ctx, width, height);

    const startTx = Math.max(0, Math.floor(this.camX / TILE_SIZE) - 1);
    const endTx = Math.min(WORLD_WIDTH - 1, Math.ceil((this.camX + this.viewW) / TILE_SIZE) + 1);
    const startTy = Math.max(0, Math.floor(this.camY / TILE_SIZE) - 1);
    const endTy = Math.min(WORLD_HEIGHT - 1, Math.ceil((this.camY + this.viewH) / TILE_SIZE) + 1);

    const shakeMag =
      this.cameraShakeTimer > 0
        ? this.cameraShakeIntensity * Math.min(1, this.cameraShakeTimer / 0.12)
        : 0;
    const shakeX = shakeMag > 0 ? (Math.random() * 2 - 1) * shakeMag : 0;
    const shakeY = shakeMag > 0 ? (Math.random() * 2 - 1) * shakeMag : 0;

    ctx.save();
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-Math.round(this.camX + shakeX), -Math.round(this.camY + shakeY));

    // 2. Paredes de fondo + Bloques + Iluminación por tile
    for (let ty = startTy; ty <= endTy; ty++) {
      for (let tx = startTx; tx <= endTx; tx++) {
        const idx = ty * WORLD_WIDTH + tx;
        const wall = this.walls[idx] as WallId;
        const tile = this.tiles[idx] as TileId;
        const light = this.lightGrid[idx];
        const px = tx * TILE_SIZE;
        const py = ty * TILE_SIZE;

        if (wall !== WallId.NONE && (tile === TileId.AIR || TILE_DEFS[tile].transparent)) {
          ctx.drawImage(this.atlas.walls[wall], px, py);
        }

        if (tile !== TileId.AIR) {
          const pulse = this.blockPulses.find((b) => b.tx === tx && b.ty === ty);
          if (pulse) {
            const pRatio = pulse.timer / Math.max(0.01, pulse.maxTimer);
            const blockShakeX = Math.sin(pRatio * Math.PI * 4) * 1.8 * pRatio;
            const scale = 1 + 0.06 * Math.sin(pRatio * Math.PI);
            ctx.save();
            ctx.translate(px + TILE_SIZE / 2 + blockShakeX, py + TILE_SIZE / 2);
            ctx.scale(scale, scale);
            ctx.drawImage(this.atlas.tiles[tile], -TILE_SIZE / 2, -TILE_SIZE / 2);
            ctx.restore();
          } else {
            ctx.drawImage(this.atlas.tiles[tile], px, py);
          }

          // Halo cálido de antorcha, horno y lava incandescente
          if (tile === TileId.TORCH || tile === TileId.FURNACE || tile === TileId.LAVA) {
            const flicker = 0.85 + Math.sin(nowSec * 12 + tx * 3) * 0.15;
            if (tile === TileId.LAVA) {
              const shimmer = 0.14 + Math.sin(nowSec * 5 + tx * 1.7 + ty) * 0.08;
              ctx.fillStyle = `rgba(253, 224, 71, ${shimmer.toFixed(2)})`;
              ctx.fillRect(px, py, TILE_SIZE, 4);
            }
            const radius =
              tile === TileId.TORCH ? 64 * flicker : tile === TileId.LAVA ? 58 * flicker : 52 * flicker;
            const grad = ctx.createRadialGradient(px + 12, py + 10, 2, px + 12, py + 12, radius);
            grad.addColorStop(
              0,
              tile === TileId.LAVA ? 'rgba(249, 115, 22, 0.34)' : 'rgba(255, 190, 80, 0.35)'
            );
            grad.addColorStop(1, 'rgba(255, 140, 30, 0)');
            ctx.fillStyle = grad;
            ctx.fillRect(px - 56, py - 56, 136, 136);
          }
        }

        // Aplicar sombra por propagación de luz si hay pared o bloque
        if (tile !== TileId.AIR || wall !== WallId.NONE) {
          if (light < 15) {
            const darkness = Math.min(0.94, 1 - light / 15);
            ctx.fillStyle = `rgba(6, 9, 18, ${darkness.toFixed(2)})`;
            ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
          }
        }
      }
    }

    // 3. Progreso de minería (grietas sobre tile)
    if (this.miningProgress > 0 && this.miningTileX >= 0 && this.miningTileY >= 0) {
      const ratio = Math.min(0.99, this.miningProgress / Math.max(0.01, this.miningMax));
      const stage = Math.min(3, Math.floor(ratio * 4));
      ctx.drawImage(
        this.atlas.crackStages[stage],
        this.miningTileX * TILE_SIZE,
        this.miningTileY * TILE_SIZE
      );
    }

    // 4. Cursor inteligente de tile objetivo (con snap visual si está asistiendo) + Retícula de apuntado táctil
    if (!this.inventoryOpen) {
      const activeSlot = this.inventory[this.selectedSlot];
      const activeDef = activeSlot.itemId ? ITEM_DEFS[activeSlot.itemId] : null;
      const isHoldingPlaceable = activeDef?.placesTile !== undefined;
      const target = isHoldingPlaceable
        ? { ...this.getTargetTile(), snapped: false }
        : this.getSmartMiningTarget();

      const { tx, ty, inReach, snapped } = target;
      if (tx >= 0 && tx < WORLD_WIDTH && ty >= 0 && ty < WORLD_HEIGHT) {
        const rx = tx * TILE_SIZE;
        const ry = ty * TILE_SIZE;
        ctx.strokeStyle = inReach
          ? snapped
            ? 'rgba(56, 189, 248, 0.95)'
            : 'rgba(250, 204, 21, 0.9)'
          : 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = inReach ? 2 : 1;
        ctx.strokeRect(rx + 1, ry + 1, TILE_SIZE - 2, TILE_SIZE - 2);
      }

      // Retícula de apuntado táctil clara para móvil
      if (this.touchControlsActive) {
        const { wx, wy } = this.getWorldPointer();
        const pcx = this.player.x + this.player.width / 2;
        const pcy = this.player.y + this.player.height / 2;
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.4)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(pcx, pcy);
        ctx.lineTo(wx, wy);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = inReach ? 'rgba(56, 189, 248, 0.95)' : 'rgba(248, 113, 113, 0.85)';
        ctx.lineWidth = 1.75;
        ctx.beginPath();
        ctx.arc(wx, wy, 10, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = inReach ? '#38bdf8' : '#f87171';
        ctx.beginPath();
        ctx.arc(wx, wy, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // 5. Ítems tirados en el mundo (con sombra de contacto y halo sutil en ítems raros)
    for (const drop of this.droppedItems) {
      const bob = Math.sin(nowSec * 5 + drop.id) * 2;
      const sprite = this.atlas.items[drop.itemId];
      if (sprite) {
        this.renderGroundShadow(ctx, drop.x + 7, drop.y + 14, 12);
        const def = ITEM_DEFS[drop.itemId];
        if (
          def.toolMaterial === 'diamond' ||
          def.toolMaterial === 'obsidian' ||
          drop.itemId === 'diamond' ||
          drop.itemId === 'obsidian' ||
          drop.itemId === 'gold_ingot'
        ) {
          const pulse = 0.2 + Math.sin(nowSec * 6 + drop.id) * 0.08;
          ctx.fillStyle =
            def.toolMaterial === 'obsidian' || drop.itemId === 'obsidian'
              ? `rgba(192, 132, 252, ${pulse.toFixed(2)})`
              : def.toolMaterial === 'diamond' || drop.itemId === 'diamond'
              ? `rgba(34, 211, 238, ${pulse.toFixed(2)})`
              : `rgba(250, 204, 21, ${pulse.toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(Math.round(drop.x + 7), Math.round(drop.y + 7 + bob), 10, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.drawImage(sprite, Math.round(drop.x - 2), Math.round(drop.y - 2 + bob), 18, 18);
      }
    }

    // 6. Fauna pasiva (Vacas, Cerdos, Gallinas)
    for (const animal of this.animals) {
      const sprite = this.atlas.animals[animal.kind];
      const hop = animal.walkCycle > 0 ? Math.abs(Math.sin(animal.walkCycle)) * 2.4 : 0;
      const sprW = sprite.width;
      const sprH = sprite.height;
      const hitJitter = animal.hitFlash > 0 ? (Math.random() - 0.5) * 3 : 0;

      this.renderGroundShadow(ctx, animal.x + animal.width / 2, animal.y + animal.height, animal.width + 4);

      ctx.save();
      ctx.translate(animal.x + animal.width / 2 + hitJitter, animal.y + animal.height - hop);
      ctx.scale(animal.facing, 1);
      if (animal.hitFlash > 0) {
        ctx.filter = 'brightness(0) invert(1)';
      } else if ((animal.burnTimer ?? 0) > 0) {
        ctx.filter = 'sepia(0.8) saturate(3) hue-rotate(-25deg) brightness(1.15)';
      }
      ctx.drawImage(sprite, -sprW / 2, -sprH, sprW, sprH);
      ctx.restore();

      if (animal.hp < animal.maxHp) {
        const barW = 22;
        const pct = Math.max(0, animal.hp / animal.maxHp);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(animal.x + animal.width / 2 - barW / 2 - 1, animal.y - 8, barW + 2, 4);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(animal.x + animal.width / 2 - barW / 2, animal.y - 7, barW * pct, 2);
      }
    }

    // 7. Enemigos (Slimes, Zombies, Zombies Explosivos y Entidades Aterradoras de Élite)
    for (const enemy of this.enemies) {
      const hitJitter = enemy.hitFlash > 0 ? (Math.random() - 0.5) * 3 : 0;
      this.renderGroundShadow(ctx, enemy.x + enemy.width / 2, enemy.y + enemy.height, enemy.width + 4);

      if (enemy.kind === 'slime') {
        const sprite = this.atlas.slimes[enemy.variant];
        const idleSquish = enemy.onGround ? Math.sin(nowSec * 5 + enemy.id) * 0.05 : 0;
        const stretchY = enemy.onGround ? 1 - idleSquish : 1.14;
        const stretchX = enemy.onGround ? 1 + idleSquish : 0.88;
        ctx.save();
        ctx.translate(enemy.x + enemy.width / 2 + hitJitter, enemy.y + enemy.height);
        ctx.scale(enemy.facing * stretchX, stretchY);
        if (enemy.hitFlash > 0) {
          ctx.filter = 'brightness(0) invert(1)';
        } else if ((enemy.burnTimer ?? 0) > 0) {
          ctx.filter = 'sepia(0.8) saturate(3) hue-rotate(-25deg) brightness(1.15)';
        }
        ctx.drawImage(sprite, -12, -18, 24, 18);
        ctx.restore();
      } else if (enemy.kind === 'shadow_stalker' || enemy.kind === 'colossus_reaper') {
        const sprite = this.atlas.horrors[enemy.kind];
        const sprW = sprite.width;
        const sprH = sprite.height;
        const bob = enemy.walkCycle > 0 ? Math.abs(Math.sin(enemy.walkCycle)) * 2.5 : 0;
        const twitch = Math.sin(nowSec * 19 + enemy.id) * 1.1;
        const ecx = enemy.x + enemy.width / 2;
        const ecy = enemy.y + enemy.height / 2;

        // Aura sombría ominosa
        const aura = ctx.createRadialGradient(ecx, ecy, 4, ecx, ecy, 38);
        aura.addColorStop(0, 'rgba(127, 29, 29, 0.35)');
        aura.addColorStop(1, 'rgba(9, 9, 11, 0)');
        ctx.fillStyle = aura;
        ctx.fillRect(ecx - 38, ecy - 38, 76, 76);

        // Estela de corte oscura si el Segador está blandiendo la espada colosal
        if (enemy.kind === 'colossus_reaper' && (enemy.swingTimer ?? 0) > 0) {
          const swingT = 1 - (enemy.swingTimer ?? 0) / Math.max(0.01, enemy.swingDuration ?? 0.34);
          const aim = enemy.swingAimAngle ?? 0;
          const arcHalf = 1.35;
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(ecx, ecy);
          ctx.arc(ecx, ecy, 76, aim - arcHalf, aim + arcHalf);
          ctx.closePath();
          ctx.fillStyle = `rgba(127, 29, 29, ${(0.35 * (1 - swingT)).toFixed(2)})`;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(ecx, ecy, 75, aim - arcHalf, aim + arcHalf);
          ctx.strokeStyle = `rgba(239, 68, 68, ${(0.85 * (1 - swingT)).toFixed(2)})`;
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        ctx.translate(ecx + twitch, enemy.y + enemy.height - bob);
        ctx.scale(enemy.facing, 1);
        if (enemy.hitFlash > 0) {
          ctx.filter = 'brightness(0) invert(1)';
        } else if ((enemy.burnTimer ?? 0) > 0) {
          ctx.filter = 'sepia(0.8) saturate(3) hue-rotate(-25deg) brightness(1.15)';
        }
        ctx.drawImage(sprite, -sprW / 2, -sprH, sprW, sprH);
        ctx.restore();

        // Espada Colosal sobredimensionada (56px de alto > 1.5x la altura del jugador)
        if (enemy.kind === 'colossus_reaper') {
          const swordSprite = this.atlas.colossalSword;
          ctx.save();
          if ((enemy.swingTimer ?? 0) > 0) {
            const t = 1 - (enemy.swingTimer ?? 0) / Math.max(0.01, enemy.swingDuration ?? 0.34);
            const aim = enemy.swingAimAngle ?? 0;
            const swingAngle = aim + enemy.facing * (-1.2 + t * 2.4);
            ctx.translate(ecx, ecy - 2);
            ctx.rotate(swingAngle + Math.PI / 2);
            ctx.drawImage(swordSprite, -9, -54, 18, 56);
          } else {
            ctx.translate(ecx + enemy.facing * 8, ecy + 2);
            ctx.rotate(enemy.facing * 0.42);
            ctx.drawImage(swordSprite, -9, -50, 18, 56);
          }
          ctx.restore();
        }
      } else {
        const isExplosive = enemy.kind === 'explosive_zombie';
        const sprite = isExplosive ? this.atlas.zombies.explosive : this.atlas.zombies.normal;
        const bob = enemy.walkCycle > 0 ? Math.abs(Math.sin(enemy.walkCycle)) * 2 : 0;
        let swell = 1;
        let fuseFlash = false;
        if (isExplosive && enemy.fuseActive) {
          const fuseProgress = 1 - Math.max(0, enemy.fuseTimer) / Math.max(0.01, enemy.fuseDuration);
          swell = 1 + fuseProgress * 0.24;
          fuseFlash = Math.floor(nowSec * (12 + fuseProgress * 18)) % 2 === 0;

          // Anillo visual de advertencia de detonación
          ctx.save();
          ctx.strokeStyle = `rgba(251, 146, 60, ${(0.35 + fuseProgress * 0.55).toFixed(2)})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(
            enemy.x + enemy.width / 2,
            enemy.y + enemy.height / 2,
            24 + fuseProgress * 54,
            0,
            Math.PI * 2
          );
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        ctx.translate(enemy.x + enemy.width / 2, enemy.y + enemy.height - bob);
        ctx.scale(enemy.facing * swell, swell);
        if (enemy.hitFlash > 0 || fuseFlash) {
          ctx.filter = 'brightness(0) invert(1)';
        } else if ((enemy.burnTimer ?? 0) > 0) {
          ctx.filter = 'sepia(0.8) saturate(3) hue-rotate(-25deg) brightness(1.15)';
        }
        ctx.drawImage(sprite, -10, -36, 20, 36);
        ctx.restore();
      }

      if (enemy.hp < enemy.maxHp) {
        const isHeavy =
          enemy.kind === 'colossus_reaper' ||
          enemy.kind === 'shadow_stalker' ||
          enemy.maxHp >= 150;
        const barW = isHeavy ? 36 : 24;
        const pct = Math.max(0, enemy.hp / enemy.maxHp);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(enemy.x + enemy.width / 2 - barW / 2 - 1, enemy.y - 8, barW + 2, 4);
        ctx.fillStyle = isHeavy ? '#dc2626' : '#ef4444';
        ctx.fillRect(enemy.x + enemy.width / 2 - barW / 2, enemy.y - 7, barW * pct, 2);
      }
    }

    // 7. Estela visual del arco de combate y jugador
    this.renderMeleeSweepVfx(ctx);
    this.renderPlayer(ctx, nowSec);

    // 8. Ondas de impacto, partículas (chispas/polvo) y textos flotantes
    for (const ring of this.impactRings) {
      const alpha = Math.max(0, ring.life / ring.maxLife);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.78;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = (ring.lineWidth ?? 2) * (0.4 + alpha * 0.6);
      ctx.beginPath();
      ctx.arc(Math.round(ring.x), Math.round(ring.y), ring.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.glow) {
        ctx.globalCompositeOperation = 'lighter';
      }
      ctx.fillStyle = p.color;
      if (p.shape === 'spark') {
        const ang = Math.atan2(p.vy, p.vx);
        const len = Math.max(p.size, Math.min(9, Math.hypot(p.vx, p.vy) * 0.032));
        ctx.translate(Math.round(p.x), Math.round(p.y));
        ctx.rotate(ang);
        ctx.fillRect(-len * 0.5, -Math.max(1, p.size * 0.35), len, Math.max(1.5, p.size * 0.7));
      } else {
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
      ctx.restore();
    }

    ctx.textAlign = 'center';
    for (const ft of this.floatingTexts) {
      const progress = 1 - Math.max(0, ft.life / ft.maxLife);
      const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
      const popScale = progress < 0.22 ? 1.32 - (progress / 0.22) * 0.32 : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(Math.round(ft.x), Math.round(ft.y));
      ctx.scale(popScale, popScale);
      ctx.font = 'bold 12px "JetBrains Mono", monospace';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(ft.text, 1, 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // Tinte / viñeta de quemadura por lava en pantalla
    if (this.playerBurnTimer > 0) {
      const burnRatio = Math.min(1, this.playerBurnTimer / 0.42);
      const grad = ctx.createRadialGradient(
        width / 2,
        height / 2,
        Math.min(width, height) * 0.25,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.72
      );
      grad.addColorStop(0, 'rgba(239, 68, 68, 0)');
      grad.addColorStop(1, `rgba(234, 88, 12, ${(0.42 * burnRatio).toFixed(3)})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }
  }

  private renderGroundShadow(
    ctx: CanvasRenderingContext2D,
    centerX: number,
    feetY: number,
    baseWidth: number
  ) {
    const tx = Math.floor(centerX / TILE_SIZE);
    const startTy = Math.floor(feetY / TILE_SIZE);
    for (let dy = 0; dy <= 2; dy++) {
      const ty = startTy + dy;
      if (this.isSolidAt(tx, ty)) {
        const groundY = ty * TILE_SIZE;
        const heightGap = Math.max(0, groundY - feetY);
        if (heightGap > TILE_SIZE * 2.2) return;
        const scale = Math.max(0.35, 1 - heightGap / (TILE_SIZE * 2.4));
        ctx.save();
        ctx.fillStyle = `rgba(5, 10, 20, ${(0.34 * scale).toFixed(2)})`;
        ctx.beginPath();
        ctx.ellipse(
          Math.round(centerX),
          groundY + 1,
          Math.max(4, baseWidth * 0.45 * scale),
          Math.max(1.5, 2.8 * scale),
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
        ctx.restore();
        return;
      }
    }
  }

  private renderMeleeSweepVfx(ctx: CanvasRenderingContext2D) {
    if (!this.activeSwingIsMelee || this.player.swingTimer <= 0) return;
    const p = this.player;
    const progress = 1 - p.swingTimer / Math.max(0.01, p.swingDuration);
    const alpha = Math.max(0, 1 - Math.pow(progress, 1.35));

    const pcx = Math.round(p.x + p.width / 2);
    const pcy = Math.round(p.y + p.height / 2);
    const halfArc = p.swingArcRad / 2;
    const dirSign = Math.cos(p.swingAimAngle) >= 0 ? 1 : -1;
    const startAngle = p.swingAimAngle - dirSign * halfArc;
    const sweepEndAngle = p.swingAimAngle + dirSign * (-halfArc + Math.min(1, progress * 1.15) * p.swingArcRad);
    const arcMin = Math.min(startAngle, sweepEndAngle);
    const arcMax = Math.max(startAngle, sweepEndAngle);
    const outerR = p.swingRangePx * (0.9 + progress * 0.11);
    const innerR = outerR * 0.56;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Media luna luminosa del tajo
    ctx.beginPath();
    ctx.arc(pcx, pcy, outerR, arcMin, arcMax);
    ctx.arc(pcx, pcy, innerR, arcMax, arcMin, true);
    ctx.closePath();
    ctx.globalAlpha = alpha * 0.85;
    ctx.fillStyle = this.swingTrailGlow;
    ctx.fill();

    // Filo exterior blanco/tintado de alto contraste
    ctx.beginPath();
    ctx.arc(pcx, pcy, outerR - 1.5, arcMin, arcMax);
    ctx.globalAlpha = alpha * 0.92;
    ctx.strokeStyle = this.swingTrailColor;
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Destello fino interior
    ctx.beginPath();
    ctx.arc(pcx, pcy, outerR * 0.78, arcMin, arcMax);
    ctx.globalAlpha = alpha * 0.45;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.restore();
  }

  private renderPlayer(ctx: CanvasRenderingContext2D, nowSec: number) {
    const p = this.player;
    this.renderGroundShadow(ctx, p.x + p.width / 2, p.y + p.height, p.width + 4);

    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    const charSprites = this.atlas.players[this.characterId] ?? this.atlas.players.explorer;
    let sprite = charSprites.idle;
    const isMoving = Math.abs(p.vx) > 20;
    if (!p.onGround) {
      sprite = charSprites.jump;
    } else if (isMoving) {
      sprite = Math.floor(p.walkCycle) % 2 === 0 ? charSprites.walkA : charSprites.walkB;
    }

    const walkBob = p.onGround && isMoving ? Math.abs(Math.sin(p.walkCycle * Math.PI * 0.5)) * 1.8 : 0;
    const idleBreathY = p.onGround && !isMoving ? 1 + Math.sin(nowSec * 3.6) * 0.022 : 1;
    const idleBreathX = p.onGround && !isMoving ? 1 - Math.sin(nowSec * 3.6) * 0.014 : 1;

    const centerX = Math.round(p.x + p.width / 2);
    const feetY = Math.round(p.y + p.height - walkBob);
    const centerY = Math.round(p.y + p.height / 2 - walkBob);

    ctx.save();
    ctx.translate(centerX, feetY);
    ctx.rotate(this.playerLeanAngle);
    ctx.scale(p.facing * this.playerSquashX * idleBreathX, this.playerSquashY * idleBreathY);
    if (this.playerBurnTimer > 0) {
      ctx.filter = 'sepia(0.8) saturate(3) hue-rotate(-25deg) brightness(1.15)';
    }
    ctx.drawImage(sprite, -10, -36, 20, 36);
    const armorOrder: ArmorSlotType[] = ['boots', 'chestplate', 'helmet'];
    for (const slotType of armorOrder) {
      const pieceId = this.armor[slotType];
      const mat = pieceId ? ITEM_DEFS[pieceId]?.armorMaterial : undefined;
      if (mat) {
        ctx.drawImage(this.atlas.armorOverlays[mat][slotType], -10, -36, 20, 36);
      }
    }
    ctx.restore();

    // Dibujar ítem equipado al golpear (con estela fantasma y orientación al cursor) o en reposo
    const activeSlot = this.inventory[this.selectedSlot];
    if (activeSlot.itemId) {
      const itemSprite = this.atlas.items[activeSlot.itemId];
      if (itemSprite) {
        if (p.swingTimer > 0) {
          const t = 1 - p.swingTimer / Math.max(0.01, p.swingDuration);
          const halfArc = this.activeSwingIsMelee ? p.swingArcRad * 0.45 : 1.05;
          const dirSign = Math.cos(p.swingAimAngle) >= 0 ? 1 : -1;
          const worldAngle = p.swingAimAngle + dirSign * (-halfArc + t * halfArc * 2);

          // Estela fantasma de 2 pasos detrás del arma durante el tajo
          for (let ghost = 2; ghost >= 1; ghost--) {
            const gt = Math.max(0, t - ghost * 0.14);
            const ghostAngle = p.swingAimAngle + dirSign * (-halfArc + gt * halfArc * 2);
            ctx.save();
            ctx.globalAlpha = ghost === 1 ? 0.34 : 0.16;
            ctx.translate(centerX, centerY + 1);
            ctx.rotate(ghostAngle + Math.PI / 4);
            ctx.drawImage(itemSprite, 4, -22, 20, 20);
            ctx.restore();
          }

          ctx.save();
          ctx.translate(centerX, centerY + 1);
          ctx.rotate(worldAngle + Math.PI / 4);
          ctx.drawImage(itemSprite, 4, -22, 20, 20);
          ctx.restore();
        } else {
          const idleItemBob = p.onGround ? Math.sin(nowSec * 3.6 + 0.5) * 0.8 : 0;
          ctx.save();
          ctx.translate(centerX, centerY + idleItemBob);
          ctx.rotate(this.playerLeanAngle * 0.7);
          ctx.scale(p.facing, 1);
          ctx.drawImage(itemSprite, 3, -4, 14, 14);
          ctx.restore();
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  private renderSky(ctx: CanvasRenderingContext2D, width: number, height: number) {
    // Factor diurno 0 (medianoche) .. 1 (mediodía)
    const sunWave = Math.sin((this.timeOfDay - 0.25) * Math.PI * 2);
    const dayFactor = Math.max(0, Math.min(1, (sunWave + 0.3) / 1.1));
    const duskFactor = Math.max(0, 1 - Math.abs(sunWave) * 3.5);

    const lerp = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);
    const topR = lerp(11, 56, dayFactor) + lerp(0, 45, duskFactor);
    const topG = lerp(16, 142, dayFactor) + lerp(0, 10, duskFactor);
    const topB = lerp(38, 224, dayFactor);

    const botR = lerp(22, 145, dayFactor) + lerp(0, 85, duskFactor);
    const botG = lerp(28, 205, dayFactor) + lerp(0, 35, duskFactor);
    const botB = lerp(58, 245, dayFactor);

    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, `rgb(${Math.min(255, topR)}, ${Math.min(255, topG)}, ${Math.min(255, topB)})`);
    grad.addColorStop(1, `rgb(${Math.min(255, botR)}, ${Math.min(255, botG)}, ${Math.min(255, botB)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Estrellas de noche
    if (dayFactor < 0.45) {
      const starAlpha = (0.45 - dayFactor) * 2;
      ctx.fillStyle = `rgba(241, 245, 249, ${Math.min(0.9, starAlpha).toFixed(2)})`;
      for (let i = 0; i < 45; i++) {
        const sx = ((i * 197 + 31) % width);
        const sy = ((i * 89 + 17) % Math.max(100, height * 0.55));
        ctx.fillRect(sx, sy, i % 3 === 0 ? 2 : 1, i % 3 === 0 ? 2 : 1);
      }
    }

    // Sol o Luna en arco celeste
    const angle = (this.timeOfDay - 0.25) * Math.PI * 2;
    const isDay = Math.sin(angle) >= 0;
    const bodyAngle = isDay ? angle : angle + Math.PI;
    const cx = width * 0.5 - Math.cos(bodyAngle) * (width * 0.42);
    const cy = height * 0.72 - Math.sin(bodyAngle) * (height * 0.58);

    if (cy < height * 0.85) {
      if (isDay) {
        ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
        ctx.beginPath();
        ctx.arc(cx, cy, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(cx, cy, 20, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.arc(cx, cy, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath();
        ctx.arc(cx - 4, cy - 3, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}
