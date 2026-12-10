export const TILE_SIZE = 24;
export const WORLD_WIDTH = 220;
export const WORLD_HEIGHT = 120;
export const HOTBAR_SIZE = 9;
export const INVENTORY_SIZE = 27; // 9 hotbar + 18 backpack
export const CHEST_SIZE = 18;
export const MAX_STACK = 99;
export const MAX_REACH_TILES = 5.5;
export const DAY_DURATION_SEC = 240; // Ciclo completo de 4 min (~120s de día y ~120s de noche)

export enum TileId {
  AIR = 0,
  GRASS = 1,
  DIRT = 2,
  STONE = 3,
  WOOD_LOG = 4,
  LEAVES = 5,
  COAL_ORE = 6,
  IRON_ORE = 7,
  GOLD_ORE = 8,
  PLANKS = 9,
  COBBLE = 10,
  TORCH = 11,
  WORKBENCH = 12,
  BEDROCK = 13,
  SAPLING = 14,
  CHEST = 15,
  BED = 16,
  FURNACE = 17,
  COPPER_ORE = 18,
  DIAMOND_ORE = 19,
  OBSIDIAN = 20,
  LAVA = 21,
  COPPER_BLOCK = 22,
  IRON_BLOCK = 23,
  GOLD_BLOCK = 24,
  DIAMOND_BLOCK = 25,
}

export enum WallId {
  NONE = 0,
  DIRT = 1,
  STONE = 2,
  WOOD = 3,
}

export type ItemId =
  | 'dirt'
  | 'stone'
  | 'wood'
  | 'planks'
  | 'cobble'
  | 'torch'
  | 'workbench'
  | 'chest'
  | 'bed'
  | 'furnace'
  | 'coal'
  | 'copper_ore'
  | 'copper_ingot'
  | 'copper_block'
  | 'iron_ore'
  | 'iron_ingot'
  | 'iron_block'
  | 'gold_ore'
  | 'gold_ingot'
  | 'gold_block'
  | 'diamond'
  | 'diamond_block'
  | 'obsidian'
  | 'gel'
  | 'apple'
  | 'berries'
  | 'raw_meat'
  | 'cooked_meat'
  | 'bread'
  | 'leather'
  | 'feather'
  | 'sapling'
  | 'fiber'
  | 'healing_potion'
  | 'wood_pickaxe'
  | 'stone_pickaxe'
  | 'copper_pickaxe'
  | 'gold_pickaxe'
  | 'iron_pickaxe'
  | 'diamond_pickaxe'
  | 'obsidian_pickaxe'
  | 'wood_axe'
  | 'stone_axe'
  | 'copper_axe'
  | 'gold_axe'
  | 'iron_axe'
  | 'diamond_axe'
  | 'obsidian_axe'
  | 'wood_sword'
  | 'stone_sword'
  | 'copper_sword'
  | 'gold_sword'
  | 'iron_sword'
  | 'diamond_sword'
  | 'obsidian_sword'
  | 'wood_helmet'
  | 'wood_chestplate'
  | 'wood_boots'
  | 'leather_helmet'
  | 'leather_chestplate'
  | 'leather_boots'
  | 'iron_helmet'
  | 'iron_chestplate'
  | 'iron_boots'
  | 'gold_helmet'
  | 'gold_chestplate'
  | 'gold_boots';

export type ItemCategory = 'block' | 'pickaxe' | 'axe' | 'sword' | 'consumable' | 'material' | 'armor';
export type ArmorSlotType = 'helmet' | 'chestplate' | 'boots';
export type ArmorMaterial = 'wood' | 'leather' | 'iron' | 'gold';
export type EquippedArmor = Record<ArmorSlotType, ItemId | null>;

export type ToolMaterialId = 'wood' | 'copper' | 'gold' | 'iron' | 'diamond' | 'obsidian';

export const MATERIAL_BASE_VALUES: Record<
  ToolMaterialId,
  { base: number; tier: number; label: string }
> = {
  wood: { base: 10, tier: 1, label: 'Madera' },
  copper: { base: 15, tier: 2, label: 'Cobre' },
  gold: { base: 25, tier: 3, label: 'Oro' },
  iron: { base: 30, tier: 4, label: 'Hierro' },
  diamond: { base: 50, tier: 5, label: 'Diamante' },
  obsidian: { base: 80, tier: 6, label: 'Obsidiana' },
};

export function getScaledWeaponDamage(
  material: ToolMaterialId,
  category: 'sword' | 'axe'
): number {
  const { base, tier } = MATERIAL_BASE_VALUES[material];
  const mult = category === 'sword' ? 1.1 + tier * 0.05 : 1.0 + tier * 0.05;
  return Math.round(base * mult);
}

export function getForgedWeaponDamage(itemDef: ItemDef): number {
  if (itemDef.category !== 'sword' && itemDef.category !== 'axe') {
    return itemDef.meleeDamage ?? 0;
  }
  if (!itemDef.toolMaterial) {
    return itemDef.meleeDamage ?? 12;
  }
  const scaled = getScaledWeaponDamage(itemDef.toolMaterial, itemDef.category);
  const { tier } = MATERIAL_BASE_VALUES[itemDef.toolMaterial];
  const forgeBonus = Math.floor(Math.random() * (1 + Math.ceil(tier / 2)));
  return scaled + forgeBonus;
}

export interface ItemDef {
  id: ItemId;
  name: string;
  category: ItemCategory;
  stackable: boolean;
  placesTile?: TileId;
  power?: number; // Velocidad de minado/tala o daño base de espada
  meleeDamage?: number; // Daño cuerpo a cuerpo (espadas y herramientas)
  attackCooldown?: number; // Tiempo entre golpes en segundos
  attackRange?: number; // Alcance del arco en píxeles (2.5 a 3.2 tiles)
  knockback?: number;
  healAmount?: number;
  tier?: number; // Nivel mínimo de pico requerido (0=mano, 1=madera, 2=piedra/cobre, 3=oro/hierro, 4=diamante, 5=obsidiana)
  toolMaterial?: ToolMaterialId;
  materialValue?: number;
  armorSlot?: ArmorSlotType;
  defense?: number;
  armorMaterial?: ArmorMaterial;
  description: string;
}

export interface TileDef {
  id: TileId;
  name: string;
  solid: boolean;
  transparent: boolean; // Permite paso de luz solar directa
  hardness: number; // Segundos base con mano o pico lvl 1
  preferredTool: 'pickaxe' | 'axe' | 'any';
  requiredTier: number; // 0 = mano/cualquiera, 1 = madera, 2 = piedra/cobre, 3 = hierro/oro
  dropItem?: ItemId;
  dropCount?: number;
  emitsLight?: number; // 0..15
  requiresSupportBelow?: boolean;
}

export interface InventorySlot {
  itemId: ItemId | null;
  count: number;
  atk?: number;
}

export function getSlotMeleeDamage(slot: InventorySlot | null | undefined): number {
  if (!slot?.itemId) return 0;
  const def = ITEM_DEFS[slot.itemId];
  return slot.atk ?? def.meleeDamage ?? def.power ?? 0;
}

export function getSlotAxePower(slot: InventorySlot | null | undefined): number {
  if (!slot?.itemId) return 1;
  const def = ITEM_DEFS[slot.itemId];
  if (def.category !== 'axe') return def.power ?? 1;
  const atk = getSlotMeleeDamage(slot);
  return Math.max(def.power ?? 2, Number((atk / 4.2).toFixed(1)));
}

export interface RecipeIngredient {
  itemId: ItemId;
  count: number;
}

export interface CraftingRecipe {
  id: string;
  result: ItemId;
  resultCount: number;
  ingredients: RecipeIngredient[];
  requiresWorkbench: boolean;
  requiresFurnace?: boolean;
}

export type PlayableCharacterId = 'explorer' | 'miner' | 'warrior' | 'ranger' | 'arcane';

export interface PlayableCharacterDef {
  id: PlayableCharacterId;
  name: string;
  role: string;
  summary: string;
  accentColor: string;
  maxHp: number;
  moveSpeedMult: number;
  jumpMult: number;
  miningSpeedMult: number;
  meleeDamageMult: number;
  reachBonusTiles: number;
}

export const SELECTED_CHARACTER_STORAGE_KEY = 'terrarialite_selected_character_v1';

export const PLAYABLE_CHARACTERS: PlayableCharacterDef[] = [
  {
    id: 'explorer',
    name: 'Explorador',
    role: 'Aventurero Versátil',
    summary: 'Equilibrado para construir, explorar cavernas y combatir sin penalizaciones.',
    accentColor: '#3b82f6',
    maxHp: 100,
    moveSpeedMult: 1.0,
    jumpMult: 1.0,
    miningSpeedMult: 1.0,
    meleeDamageMult: 1.0,
    reachBonusTiles: 0,
  },
  {
    id: 'miner',
    name: 'Minero',
    role: 'Excavador Subterráneo',
    summary: 'Pica bloques mucho más rápido, resiste más golpes y alcanza vetas lejanas.',
    accentColor: '#f59e0b',
    maxHp: 110,
    moveSpeedMult: 0.96,
    jumpMult: 0.98,
    miningSpeedMult: 1.32,
    meleeDamageMult: 0.95,
    reachBonusTiles: 0.5,
  },
  {
    id: 'warrior',
    name: 'Guerrero',
    role: 'Vanguardia de Acero',
    summary: 'Mayor vitalidad y golpes cuerpo a cuerpo devastadores frente a jefes nocturnos.',
    accentColor: '#ef4444',
    maxHp: 125,
    moveSpeedMult: 0.95,
    jumpMult: 0.97,
    miningSpeedMult: 0.95,
    meleeDamageMult: 1.2,
    reachBonusTiles: 0,
  },
  {
    id: 'ranger',
    name: 'Rastreador',
    role: 'Explorador Ágil',
    summary: 'Corre y salta con gran agilidad para esquivar emboscadas y recorrer cuevas.',
    accentColor: '#10b981',
    maxHp: 95,
    moveSpeedMult: 1.16,
    jumpMult: 1.1,
    miningSpeedMult: 1.05,
    meleeDamageMult: 0.95,
    reachBonusTiles: 0.5,
  },
  {
    id: 'arcane',
    name: 'Arcano',
    role: 'Erudito Místico',
    summary: 'Alcance extendido para minar y construir a distancia con daño místico adicional.',
    accentColor: '#a855f7',
    maxHp: 95,
    moveSpeedMult: 1.04,
    jumpMult: 1.04,
    miningSpeedMult: 1.12,
    meleeDamageMult: 1.1,
    reachBonusTiles: 1.0,
  },
];

export const CHARACTER_DEFS: Record<PlayableCharacterId, PlayableCharacterDef> = {
  explorer: PLAYABLE_CHARACTERS[0],
  miner: PLAYABLE_CHARACTERS[1],
  warrior: PLAYABLE_CHARACTERS[2],
  ranger: PLAYABLE_CHARACTERS[3],
  arcane: PLAYABLE_CHARACTERS[4],
};

export interface PlayerState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  facing: 1 | -1;
  onGround: boolean;
  walkCycle: number;
  swingTimer: number; // > 0 mientras ataca o mina
  swingDuration: number;
  aimAngle: number; // Ángulo actual hacia el cursor
  swingAimAngle: number; // Ángulo fijado durante el swing activo
  swingRangePx: number;
  swingArcRad: number;
  invulnTimer: number;
  spawnX: number;
  spawnY: number;
}

export type SlimeVariant = 'green' | 'blue' | 'cave';
export type HorrorEnemyKind = 'shadow_stalker' | 'colossus_reaper';

export interface HorrorEnemyConfig {
  label: string;
  maxHp: number;
  damage: number;
  bonusSwordDamage: number;
  width: number;
  height: number;
}

export const HORROR_ENEMY_CONFIG: Record<HorrorEnemyKind, HorrorEnemyConfig> = {
  colossus_reaper: {
    label: 'El Guardián Colosal',
    maxHp: 150,
    damage: 10,
    bonusSwordDamage: 0,
    width: 24,
    height: 50,
  },
  shadow_stalker: {
    label: 'Acechador Sombrío',
    maxHp: 150,
    damage: 10,
    bonusSwordDamage: 0,
    width: 22,
    height: 48,
  },
};

export type EnemyKind = 'slime' | 'zombie' | 'explosive_zombie' | HorrorEnemyKind;
export type AnimalKind = 'cow' | 'pig' | 'chicken';

export interface EnemyEntity {
  id: number;
  kind: EnemyKind;
  variant: SlimeVariant;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  damage: number;
  bonusSwordDamage?: number;
  onGround: boolean;
  jumpCooldown: number;
  hitFlash: number;
  stunTimer: number;
  hitCooldown: number;
  lastHitSwingId: number;
  facing: 1 | -1;
  walkCycle: number;
  fuseActive: boolean;
  fuseTimer: number;
  fuseDuration: number;
  attackCooldown?: number;
  swingTimer?: number;
  swingDuration?: number;
  swingAimAngle?: number;
  mistTimer?: number;
  burnTimer?: number;
  lavaCooldown?: number;
}

export interface AnimalEntity {
  id: number;
  kind: AnimalKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  hp: number;
  maxHp: number;
  onGround: boolean;
  aiState: 'idle' | 'wander' | 'graze' | 'flee';
  aiTimer: number;
  walkDir: 1 | -1;
  walkCycle: number;
  fleeTimer: number;
  hitFlash: number;
  stunTimer: number;
  hitCooldown: number;
  lastHitSwingId: number;
  facing: 1 | -1;
  burnTimer?: number;
  lavaCooldown?: number;
}

export interface DroppedItem {
  id: number;
  itemId: ItemId;
  count: number;
  atk?: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  pickupDelay?: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  gravity?: number;
  drag?: number;
  glow?: boolean;
  shape?: 'square' | 'spark';
}

export interface ImpactRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth?: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vx?: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export type GameScreenState = 'TITLE_MENU' | 'PLAYING' | 'SCREAMER' | 'GAME_OVER';

export interface HudSnapshot {
  hp: number;
  maxHp: number;
  characterId: PlayableCharacterId;
  selectedSlot: number;
  inventory: InventorySlot[];
  armor: EquippedArmor;
  defense: number;
  timeOfDay: number; // 0..1 (0.25 = amanecer, 0.5 = mediodía, 0.75 = atardecer, 0.0 = medianoche)
  dayCount: number;
  depthLabel: string;
  nearWorkbench: boolean;
  nearFurnace: boolean;
  inventoryOpen: boolean;
  activeChestKey: string | null;
  activeChestSlots: InventorySlot[] | null;
  foodCooldown: number;
  enemiesCount: number;
  lastSavedAt: number | null;
  zoom: number;
}

export interface SerializedDroppedItem {
  itemId: ItemId;
  count: number;
  atk?: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  pickupDelay?: number;
}

export interface SerializedWorld {
  version: number;
  seed: number;
  width: number;
  height: number;
  tilesRle: number[]; // [tileId, count, ...]
  wallsRle: number[]; // [wallId, count, ...]
  chests?: Record<string, InventorySlot[]>;
  armor?: EquippedArmor;
  characterId?: PlayableCharacterId;
  droppedItems?: SerializedDroppedItem[];
  player: {
    x: number;
    y: number;
    hp: number;
    spawnX: number;
    spawnY: number;
  };
  inventory: InventorySlot[];
  selectedSlot: number;
  timeOfDay: number;
  dayCount: number;
  savedAt: number;
}

const VALUABLE_MATERIAL_IDS = new Set<ItemId>([
  'copper_block',
  'iron_block',
  'gold_ore',
  'gold_ingot',
  'gold_block',
  'diamond',
  'diamond_block',
  'obsidian',
]);

export function isValuableItem(itemId: ItemId | null | undefined): boolean {
  if (!itemId) return false;
  const def = ITEM_DEFS[itemId];
  if (!def) return false;
  if (
    def.category === 'sword' ||
    def.category === 'pickaxe' ||
    def.category === 'axe' ||
    def.category === 'armor'
  ) {
    return true;
  }
  return VALUABLE_MATERIAL_IDS.has(itemId);
}

export const TILE_DEFS: Record<TileId, TileDef> = {
  [TileId.AIR]: {
    id: TileId.AIR,
    name: 'Aire',
    solid: false,
    transparent: true,
    hardness: 0,
    preferredTool: 'any',
    requiredTier: 0,
  },
  [TileId.GRASS]: {
    id: TileId.GRASS,
    name: 'Césped',
    solid: true,
    transparent: false,
    hardness: 0.45,
    preferredTool: 'pickaxe',
    requiredTier: 0,
    dropItem: 'dirt',
    dropCount: 1,
  },
  [TileId.DIRT]: {
    id: TileId.DIRT,
    name: 'Tierra',
    solid: true,
    transparent: false,
    hardness: 0.4,
    preferredTool: 'pickaxe',
    requiredTier: 0,
    dropItem: 'dirt',
    dropCount: 1,
  },
  [TileId.STONE]: {
    id: TileId.STONE,
    name: 'Piedra',
    solid: true,
    transparent: false,
    hardness: 1.1,
    preferredTool: 'pickaxe',
    requiredTier: 1,
    dropItem: 'cobble',
    dropCount: 1,
  },
  [TileId.WOOD_LOG]: {
    id: TileId.WOOD_LOG,
    name: 'Tronco',
    solid: false,
    transparent: true,
    hardness: 0.75,
    preferredTool: 'axe',
    requiredTier: 0,
    dropItem: 'wood',
    dropCount: 1,
  },
  [TileId.LEAVES]: {
    id: TileId.LEAVES,
    name: 'Hojas',
    solid: false,
    transparent: true,
    hardness: 0.25,
    preferredTool: 'axe',
    requiredTier: 0,
    dropItem: 'wood',
    dropCount: 1,
  },
  [TileId.COAL_ORE]: {
    id: TileId.COAL_ORE,
    name: 'Mena de Carbón',
    solid: true,
    transparent: false,
    hardness: 1.35,
    preferredTool: 'pickaxe',
    requiredTier: 1,
    dropItem: 'coal',
    dropCount: 1,
  },
  [TileId.IRON_ORE]: {
    id: TileId.IRON_ORE,
    name: 'Mena de Hierro',
    solid: true,
    transparent: false,
    hardness: 1.8,
    preferredTool: 'pickaxe',
    requiredTier: 1,
    dropItem: 'iron_ore',
    dropCount: 1,
  },
  [TileId.GOLD_ORE]: {
    id: TileId.GOLD_ORE,
    name: 'Mena de Oro',
    solid: true,
    transparent: false,
    hardness: 2.3,
    preferredTool: 'pickaxe',
    requiredTier: 2,
    dropItem: 'gold_ore',
    dropCount: 1,
  },
  [TileId.PLANKS]: {
    id: TileId.PLANKS,
    name: 'Tablones de Madera',
    solid: true,
    transparent: false,
    hardness: 0.65,
    preferredTool: 'axe',
    requiredTier: 0,
    dropItem: 'planks',
    dropCount: 1,
  },
  [TileId.COBBLE]: {
    id: TileId.COBBLE,
    name: 'Roca Labrada',
    solid: true,
    transparent: false,
    hardness: 1.0,
    preferredTool: 'pickaxe',
    requiredTier: 1,
    dropItem: 'cobble',
    dropCount: 1,
  },
  [TileId.TORCH]: {
    id: TileId.TORCH,
    name: 'Antorcha',
    solid: false,
    transparent: true,
    hardness: 0.12,
    preferredTool: 'any',
    requiredTier: 0,
    dropItem: 'torch',
    dropCount: 1,
    emitsLight: 14,
  },
  [TileId.WORKBENCH]: {
    id: TileId.WORKBENCH,
    name: 'Mesa de Trabajo',
    solid: false,
    transparent: true,
    hardness: 0.6,
    preferredTool: 'axe',
    requiredTier: 0,
    dropItem: 'workbench',
    dropCount: 1,
    requiresSupportBelow: true,
  },
  [TileId.BEDROCK]: {
    id: TileId.BEDROCK,
    name: 'Roca Madre',
    solid: true,
    transparent: false,
    hardness: 999999,
    preferredTool: 'pickaxe',
    requiredTier: 99,
  },
  [TileId.SAPLING]: {
    id: TileId.SAPLING,
    name: 'Retoño de Árbol',
    solid: false,
    transparent: true,
    hardness: 0.05,
    preferredTool: 'any',
    requiredTier: 0,
    dropItem: 'sapling',
    dropCount: 1,
    requiresSupportBelow: true,
  },
  [TileId.CHEST]: {
    id: TileId.CHEST,
    name: 'Cofre',
    solid: false,
    transparent: true,
    hardness: 0.85,
    preferredTool: 'axe',
    requiredTier: 0,
    dropItem: 'chest',
    dropCount: 1,
    requiresSupportBelow: true,
  },
  [TileId.BED]: {
    id: TileId.BED,
    name: 'Cama',
    solid: false,
    transparent: true,
    hardness: 0.55,
    preferredTool: 'axe',
    requiredTier: 0,
    dropItem: 'bed',
    dropCount: 1,
    requiresSupportBelow: true,
  },
  [TileId.FURNACE]: {
    id: TileId.FURNACE,
    name: 'Horno de Piedra',
    solid: false,
    transparent: true,
    hardness: 1.1,
    preferredTool: 'pickaxe',
    requiredTier: 1,
    dropItem: 'furnace',
    dropCount: 1,
    emitsLight: 11,
    requiresSupportBelow: true,
  },
  [TileId.COPPER_ORE]: {
    id: TileId.COPPER_ORE,
    name: 'Mena de Cobre',
    solid: true,
    transparent: false,
    hardness: 1.5,
    preferredTool: 'pickaxe',
    requiredTier: 1,
    dropItem: 'copper_ore',
    dropCount: 1,
  },
  [TileId.DIAMOND_ORE]: {
    id: TileId.DIAMOND_ORE,
    name: 'Mena de Diamante',
    solid: true,
    transparent: false,
    hardness: 3.0,
    preferredTool: 'pickaxe',
    requiredTier: 3,
    dropItem: 'diamond',
    dropCount: 1,
  },
  [TileId.OBSIDIAN]: {
    id: TileId.OBSIDIAN,
    name: 'Obsidiana',
    solid: true,
    transparent: false,
    hardness: 4.8,
    preferredTool: 'pickaxe',
    requiredTier: 3,
    dropItem: 'obsidian',
    dropCount: 1,
  },
  [TileId.LAVA]: {
    id: TileId.LAVA,
    name: 'Lava',
    solid: false,
    transparent: true,
    hardness: 999999,
    preferredTool: 'pickaxe',
    requiredTier: 99,
    emitsLight: 13,
  },
  [TileId.COPPER_BLOCK]: {
    id: TileId.COPPER_BLOCK,
    name: 'Bloque de Cobre',
    solid: true,
    transparent: false,
    hardness: 1.6,
    preferredTool: 'pickaxe',
    requiredTier: 1,
    dropItem: 'copper_block',
    dropCount: 1,
  },
  [TileId.IRON_BLOCK]: {
    id: TileId.IRON_BLOCK,
    name: 'Bloque de Hierro',
    solid: true,
    transparent: false,
    hardness: 2.1,
    preferredTool: 'pickaxe',
    requiredTier: 2,
    dropItem: 'iron_block',
    dropCount: 1,
  },
  [TileId.GOLD_BLOCK]: {
    id: TileId.GOLD_BLOCK,
    name: 'Bloque de Oro',
    solid: true,
    transparent: false,
    hardness: 2.2,
    preferredTool: 'pickaxe',
    requiredTier: 2,
    dropItem: 'gold_block',
    dropCount: 1,
  },
  [TileId.DIAMOND_BLOCK]: {
    id: TileId.DIAMOND_BLOCK,
    name: 'Bloque de Diamante',
    solid: true,
    transparent: false,
    hardness: 3.1,
    preferredTool: 'pickaxe',
    requiredTier: 3,
    dropItem: 'diamond_block',
    dropCount: 1,
  },
};

export const ITEM_DEFS: Record<ItemId, ItemDef> = {
  dirt: {
    id: 'dirt',
    name: 'Tierra',
    category: 'block',
    stackable: true,
    placesTile: TileId.DIRT,
    description: 'Bloque básico de terreno.',
  },
  stone: {
    id: 'stone',
    name: 'Piedra Lisa',
    category: 'block',
    stackable: true,
    placesTile: TileId.STONE,
    description: 'Bloque sólido de piedra.',
  },
  cobble: {
    id: 'cobble',
    name: 'Roca',
    category: 'block',
    stackable: true,
    placesTile: TileId.COBBLE,
    description: 'Piedra extraída para construir y craftear.',
  },
  wood: {
    id: 'wood',
    name: 'Madera',
    category: 'block',
    stackable: true,
    placesTile: TileId.WOOD_LOG,
    description: 'Tronco obtenido de árboles.',
  },
  planks: {
    id: 'planks',
    name: 'Tablones',
    category: 'block',
    stackable: true,
    placesTile: TileId.PLANKS,
    description: 'Material versátil de construcción.',
  },
  torch: {
    id: 'torch',
    name: 'Antorcha',
    category: 'block',
    stackable: true,
    placesTile: TileId.TORCH,
    description: 'Ilumina cuevas y ahuyenta la oscuridad.',
  },
  workbench: {
    id: 'workbench',
    name: 'Mesa de Trabajo',
    category: 'block',
    stackable: true,
    placesTile: TileId.WORKBENCH,
    description: 'Colócala en el suelo para desbloquear recetas avanzadas.',
  },
  chest: {
    id: 'chest',
    name: 'Cofre',
    category: 'block',
    stackable: true,
    placesTile: TileId.CHEST,
    description: 'Almacena hasta 18 tipos de objetos con clic derecho.',
  },
  bed: {
    id: 'bed',
    name: 'Cama',
    category: 'block',
    stackable: true,
    placesTile: TileId.BED,
    description: 'Clic derecho para guardar reaparición y dormir hasta el amanecer.',
  },
  furnace: {
    id: 'furnace',
    name: 'Horno de Piedra',
    category: 'block',
    stackable: true,
    placesTile: TileId.FURNACE,
    description: 'Cocina carne, hornea pan e ilumina su alrededor.',
  },
  coal: {
    id: 'coal',
    name: 'Carbón',
    category: 'material',
    stackable: true,
    description: 'Combustible ideal para antorchas y fundir lingotes en el Horno.',
  },
  copper_ore: {
    id: 'copper_ore',
    name: 'Mineral de Cobre',
    category: 'material',
    stackable: true,
    materialValue: 15,
    description: 'Fúndelo en un Horno para obtener Lingotes de Cobre (Tier 15).',
  },
  copper_ingot: {
    id: 'copper_ingot',
    name: 'Lingote de Cobre',
    category: 'material',
    stackable: true,
    materialValue: 15,
    description: 'Metal fundido de Nivel 15 para armas, herramientas y bloques.',
  },
  copper_block: {
    id: 'copper_block',
    name: 'Bloque de Cobre',
    category: 'block',
    stackable: true,
    placesTile: TileId.COPPER_BLOCK,
    materialValue: 15,
    description: 'Bloque metálico sólido forjado con lingotes de cobre.',
  },
  iron_ore: {
    id: 'iron_ore',
    name: 'Mineral de Hierro',
    category: 'material',
    stackable: true,
    materialValue: 30,
    description: 'Fúndelo en un Horno para forjar Lingotes de Hierro (Tier 30).',
  },
  iron_ingot: {
    id: 'iron_ingot',
    name: 'Lingote de Hierro',
    category: 'material',
    stackable: true,
    materialValue: 30,
    description: 'Acero resistente de Nivel 30 para armas y herramientas superiores.',
  },
  iron_block: {
    id: 'iron_block',
    name: 'Bloque de Hierro',
    category: 'block',
    stackable: true,
    placesTile: TileId.IRON_BLOCK,
    materialValue: 30,
    description: 'Bloque compacto de hierro forjado.',
  },
  gold_ore: {
    id: 'gold_ore',
    name: 'Mineral de Oro',
    category: 'material',
    stackable: true,
    materialValue: 25,
    description: 'Fúndelo en un Horno para obtener Lingotes de Oro (Tier 25).',
  },
  gold_ingot: {
    id: 'gold_ingot',
    name: 'Lingote de Oro',
    category: 'material',
    stackable: true,
    materialValue: 25,
    description: 'Metal precioso de Nivel 25 de gran velocidad de corte.',
  },
  gold_block: {
    id: 'gold_block',
    name: 'Bloque de Oro',
    category: 'block',
    stackable: true,
    placesTile: TileId.GOLD_BLOCK,
    materialValue: 25,
    description: 'Bloque áureo macizo forjado con lingotes de oro.',
  },
  diamond: {
    id: 'diamond',
    name: 'Diamante',
    category: 'material',
    stackable: true,
    materialValue: 50,
    description: 'Gema profunda de Nivel 50 para armas y herramientas legendarias.',
  },
  diamond_block: {
    id: 'diamond_block',
    name: 'Bloque de Diamante',
    category: 'block',
    stackable: true,
    placesTile: TileId.DIAMOND_BLOCK,
    materialValue: 50,
    description: 'Bloque cristalino ultrarresistente de diamante.',
  },
  obsidian: {
    id: 'obsidian',
    name: 'Obsidiana',
    category: 'block',
    stackable: true,
    placesTile: TileId.OBSIDIAN,
    materialValue: 80,
    description: 'Roca volcánica formada junto a la lava (Tier 80).',
  },
  gel: {
    id: 'gel',
    name: 'Gel de Slime',
    category: 'material',
    stackable: true,
    description: 'Sustancia inflamable útil para antorchas y pociones.',
  },
  apple: {
    id: 'apple',
    name: 'Manzana Silvestre',
    category: 'consumable',
    stackable: true,
    healAmount: 20,
    description: 'Alimento: restaura 20 HP al consumirlo.',
  },
  berries: {
    id: 'berries',
    name: 'Bayas Silvestres',
    category: 'consumable',
    stackable: true,
    healAmount: 14,
    description: 'Alimento ligero: restaura 14 HP al consumirlo.',
  },
  raw_meat: {
    id: 'raw_meat',
    name: 'Carne Cruda',
    category: 'consumable',
    stackable: true,
    healAmount: 12,
    description: 'Restaura 12 HP cruda o 45 HP cocinada en un Horno.',
  },
  cooked_meat: {
    id: 'cooked_meat',
    name: 'Carne Asada',
    category: 'consumable',
    stackable: true,
    healAmount: 45,
    description: 'Alimento nutritivo: restaura 45 HP al instante.',
  },
  bread: {
    id: 'bread',
    name: 'Pan Rústico',
    category: 'consumable',
    stackable: true,
    healAmount: 32,
    description: 'Horneado con fibra vegetal: restaura 32 HP.',
  },
  leather: {
    id: 'leather',
    name: 'Cuero',
    category: 'material',
    stackable: true,
    description: 'Obtenido de vacas; útil para camas y equipo.',
  },
  feather: {
    id: 'feather',
    name: 'Pluma',
    category: 'material',
    stackable: true,
    description: 'Obtenida de gallinas; ideal para camas cómodas.',
  },
  sapling: {
    id: 'sapling',
    name: 'Retoño de Árbol',
    category: 'block',
    stackable: true,
    placesTile: TileId.SAPLING,
    description: 'Plántalo sobre césped o tierra para hacer crecer un árbol.',
  },
  fiber: {
    id: 'fiber',
    name: 'Fibra Vegetal',
    category: 'material',
    stackable: true,
    description: 'Fibra natural de hojas, útil para tablones, pan o antorchas.',
  },
  healing_potion: {
    id: 'healing_potion',
    name: 'Poción Curativa',
    category: 'consumable',
    stackable: true,
    healAmount: 55,
    description: 'Clic derecho o usar para restaurar 55 HP.',
  },
  wood_pickaxe: {
    id: 'wood_pickaxe',
    name: 'Pico de Madera',
    category: 'pickaxe',
    stackable: false,
    power: 1.7,
    meleeDamage: 7,
    knockback: 165,
    attackCooldown: 0.34,
    attackRange: 60,
    tier: 1,
    toolMaterial: 'wood',
    materialValue: 10,
    description: 'Mina piedra, carbón y cobre (Tier 1).',
  },
  stone_pickaxe: {
    id: 'stone_pickaxe',
    name: 'Pico de Piedra',
    category: 'pickaxe',
    stackable: false,
    power: 2.8,
    meleeDamage: 10,
    knockback: 185,
    attackCooldown: 0.32,
    attackRange: 62,
    tier: 2,
    description: 'Mina hierro y mena de oro (Tier 2).',
  },
  copper_pickaxe: {
    id: 'copper_pickaxe',
    name: 'Pico de Cobre',
    category: 'pickaxe',
    stackable: false,
    power: 3.3,
    meleeDamage: 11,
    knockback: 195,
    attackCooldown: 0.3,
    attackRange: 63,
    tier: 2,
    toolMaterial: 'copper',
    materialValue: 15,
    description: 'Pico ágil de Cobre (Tier 2 · Base 15).',
  },
  gold_pickaxe: {
    id: 'gold_pickaxe',
    name: 'Pico de Oro',
    category: 'pickaxe',
    stackable: false,
    power: 4.3,
    meleeDamage: 14,
    knockback: 205,
    attackCooldown: 0.27,
    attackRange: 64,
    tier: 3,
    toolMaterial: 'gold',
    materialValue: 25,
    description: 'Extrae diamante y obsidiana junto a la lava (Tier 3 · Base 25).',
  },
  iron_pickaxe: {
    id: 'iron_pickaxe',
    name: 'Pico de Hierro',
    category: 'pickaxe',
    stackable: false,
    power: 5.2,
    meleeDamage: 16,
    knockback: 215,
    attackCooldown: 0.28,
    attackRange: 65,
    tier: 3,
    toolMaterial: 'iron',
    materialValue: 30,
    description: 'Extrae diamante y obsidiana con potencia (Tier 3 · Base 30).',
  },
  diamond_pickaxe: {
    id: 'diamond_pickaxe',
    name: 'Pico de Diamante',
    category: 'pickaxe',
    stackable: false,
    power: 7.5,
    meleeDamage: 22,
    knockback: 235,
    attackCooldown: 0.24,
    attackRange: 67,
    tier: 4,
    toolMaterial: 'diamond',
    materialValue: 50,
    description: 'Minería ultrarrápida de rocas profundas y obsidiana (Tier 4 · Base 50).',
  },
  obsidian_pickaxe: {
    id: 'obsidian_pickaxe',
    name: 'Pico de Obsidiana',
    category: 'pickaxe',
    stackable: false,
    power: 10.5,
    meleeDamage: 30,
    knockback: 260,
    attackCooldown: 0.22,
    attackRange: 70,
    tier: 5,
    toolMaterial: 'obsidian',
    materialValue: 80,
    description: 'Pulveriza cualquier bloque minable al instante (Tier 5 · Base 80).',
  },
  wood_axe: {
    id: 'wood_axe',
    name: 'Hacha de Madera',
    category: 'axe',
    stackable: false,
    power: 2.6,
    meleeDamage: getScaledWeaponDamage('wood', 'axe'),
    knockback: 195,
    attackCooldown: 0.33,
    attackRange: 62,
    tier: 1,
    toolMaterial: 'wood',
    materialValue: 10,
    description: 'Tala básica y golpe ligero (Base 10).',
  },
  stone_axe: {
    id: 'stone_axe',
    name: 'Hacha de Piedra',
    category: 'axe',
    stackable: false,
    power: 4.0,
    meleeDamage: 15,
    knockback: 220,
    attackCooldown: 0.3,
    attackRange: 64,
    tier: 2,
    description: 'Tala árboles con buena velocidad.',
  },
  copper_axe: {
    id: 'copper_axe',
    name: 'Hacha de Cobre',
    category: 'axe',
    stackable: false,
    power: 4.2,
    meleeDamage: getScaledWeaponDamage('copper', 'axe'),
    knockback: 230,
    attackCooldown: 0.29,
    attackRange: 65,
    tier: 2,
    toolMaterial: 'copper',
    materialValue: 15,
    description: 'Corte afilado de cobre para troncos y combate (Base 15).',
  },
  gold_axe: {
    id: 'gold_axe',
    name: 'Hacha de Oro',
    category: 'axe',
    stackable: false,
    power: 6.9,
    meleeDamage: getScaledWeaponDamage('gold', 'axe'),
    knockback: 255,
    attackCooldown: 0.24,
    attackRange: 67,
    tier: 3,
    toolMaterial: 'gold',
    materialValue: 25,
    description: 'Tala veloz de alto impacto (Base 25).',
  },
  iron_axe: {
    id: 'iron_axe',
    name: 'Hacha de Hierro',
    category: 'axe',
    stackable: false,
    power: 8.6,
    meleeDamage: getScaledWeaponDamage('iron', 'axe'),
    knockback: 280,
    attackCooldown: 0.26,
    attackRange: 68,
    tier: 3,
    toolMaterial: 'iron',
    materialValue: 30,
    description: 'Hacha pesada de acero para troncos gruesos (Base 30).',
  },
  diamond_axe: {
    id: 'diamond_axe',
    name: 'Hacha de Diamante',
    category: 'axe',
    stackable: false,
    power: 15.0,
    meleeDamage: getScaledWeaponDamage('diamond', 'axe'),
    knockback: 325,
    attackCooldown: 0.23,
    attackRange: 72,
    tier: 4,
    toolMaterial: 'diamond',
    materialValue: 50,
    description: 'Tala instantánea y golpes devastadores (Base 50).',
  },
  obsidian_axe: {
    id: 'obsidian_axe',
    name: 'Hacha de Obsidiana',
    category: 'axe',
    stackable: false,
    power: 24.8,
    meleeDamage: getScaledWeaponDamage('obsidian', 'axe'),
    knockback: 370,
    attackCooldown: 0.22,
    attackRange: 75,
    tier: 5,
    toolMaterial: 'obsidian',
    materialValue: 80,
    description: 'Hacha volcánica imparable para tala y combate (Base 80).',
  },
  wood_sword: {
    id: 'wood_sword',
    name: 'Espada de Madera',
    category: 'sword',
    stackable: false,
    power: getScaledWeaponDamage('wood', 'sword'),
    meleeDamage: getScaledWeaponDamage('wood', 'sword'),
    knockback: 245,
    attackCooldown: 0.28,
    attackRange: 68,
    toolMaterial: 'wood',
    materialValue: 10,
    description: 'Arma ligera de madera (Base 10 · Arco amplio).',
  },
  stone_sword: {
    id: 'stone_sword',
    name: 'Espada de Piedra',
    category: 'sword',
    stackable: false,
    power: 16,
    meleeDamage: 16,
    knockback: 265,
    attackCooldown: 0.27,
    attackRange: 70,
    description: 'Hoja afilada de roca (Arco amplio).',
  },
  copper_sword: {
    id: 'copper_sword',
    name: 'Espada de Cobre',
    category: 'sword',
    stackable: false,
    power: getScaledWeaponDamage('copper', 'sword'),
    meleeDamage: getScaledWeaponDamage('copper', 'sword'),
    knockback: 275,
    attackCooldown: 0.26,
    attackRange: 71,
    toolMaterial: 'copper',
    materialValue: 15,
    description: 'Espada forjada en cobre (Base 15 · Arco amplio).',
  },
  gold_sword: {
    id: 'gold_sword',
    name: 'Espada Dorada',
    category: 'sword',
    stackable: false,
    power: getScaledWeaponDamage('gold', 'sword'),
    meleeDamage: getScaledWeaponDamage('gold', 'sword'),
    knockback: 310,
    attackCooldown: 0.19,
    attackRange: 74,
    toolMaterial: 'gold',
    materialValue: 25,
    description: 'Hoja real ultrarrápida (Base 25 · Cadencia alta).',
  },
  iron_sword: {
    id: 'iron_sword',
    name: 'Espada de Hierro',
    category: 'sword',
    stackable: false,
    power: getScaledWeaponDamage('iron', 'sword'),
    meleeDamage: getScaledWeaponDamage('iron', 'sword'),
    knockback: 335,
    attackCooldown: 0.23,
    attackRange: 76,
    toolMaterial: 'iron',
    materialValue: 30,
    description: 'Espada de acero resistente (Base 30 · Alcance extendido).',
  },
  diamond_sword: {
    id: 'diamond_sword',
    name: 'Espada de Diamante',
    category: 'sword',
    stackable: false,
    power: getScaledWeaponDamage('diamond', 'sword'),
    meleeDamage: getScaledWeaponDamage('diamond', 'sword'),
    knockback: 380,
    attackCooldown: 0.21,
    attackRange: 80,
    toolMaterial: 'diamond',
    materialValue: 50,
    description: 'Filo cristalino letal (Base 50 · Alcance maestro).',
  },
  obsidian_sword: {
    id: 'obsidian_sword',
    name: 'Espada de Obsidiana',
    category: 'sword',
    stackable: false,
    power: getScaledWeaponDamage('obsidian', 'sword'),
    meleeDamage: getScaledWeaponDamage('obsidian', 'sword'),
    knockback: 430,
    attackCooldown: 0.2,
    attackRange: 84,
    toolMaterial: 'obsidian',
    materialValue: 80,
    description: 'Mandoble volcánico definitivo (Base 80 · Alcance colosal).',
  },
  wood_helmet: {
    id: 'wood_helmet',
    name: 'Casco de Madera',
    category: 'armor',
    stackable: false,
    armorSlot: 'helmet',
    defense: 2,
    armorMaterial: 'wood',
    description: 'Protección ligera (+2 Defensa).',
  },
  wood_chestplate: {
    id: 'wood_chestplate',
    name: 'Pechera de Madera',
    category: 'armor',
    stackable: false,
    armorSlot: 'chestplate',
    defense: 3,
    armorMaterial: 'wood',
    description: 'Coraza rústica de tablones (+3 Defensa).',
  },
  wood_boots: {
    id: 'wood_boots',
    name: 'Grebas de Madera',
    category: 'armor',
    stackable: false,
    armorSlot: 'boots',
    defense: 2,
    armorMaterial: 'wood',
    description: 'Botas reforzadas de madera (+2 Defensa).',
  },
  leather_helmet: {
    id: 'leather_helmet',
    name: 'Capucha de Cuero',
    category: 'armor',
    stackable: false,
    armorSlot: 'helmet',
    defense: 3,
    armorMaterial: 'leather',
    description: 'Casco flexible de explorador (+3 Defensa).',
  },
  leather_chestplate: {
    id: 'leather_chestplate',
    name: 'Chaleco de Cuero',
    category: 'armor',
    stackable: false,
    armorSlot: 'chestplate',
    defense: 5,
    armorMaterial: 'leather',
    description: 'Pechera resistente de cuero (+5 Defensa).',
  },
  leather_boots: {
    id: 'leather_boots',
    name: 'Botas de Cuero',
    category: 'armor',
    stackable: false,
    armorSlot: 'boots',
    defense: 3,
    armorMaterial: 'leather',
    description: 'Calzado firme de cuero (+3 Defensa).',
  },
  iron_helmet: {
    id: 'iron_helmet',
    name: 'Yelmo de Hierro',
    category: 'armor',
    stackable: false,
    armorSlot: 'helmet',
    defense: 5,
    armorMaterial: 'iron',
    description: 'Casco forjado de hierro (+5 Defensa).',
  },
  iron_chestplate: {
    id: 'iron_chestplate',
    name: 'Coraza de Hierro',
    category: 'armor',
    stackable: false,
    armorSlot: 'chestplate',
    defense: 8,
    armorMaterial: 'iron',
    description: 'Armadura pesada de hierro (+8 Defensa).',
  },
  iron_boots: {
    id: 'iron_boots',
    name: 'Grebas de Hierro',
    category: 'armor',
    stackable: false,
    armorSlot: 'boots',
    defense: 5,
    armorMaterial: 'iron',
    description: 'Botas blindadas de hierro (+5 Defensa).',
  },
  gold_helmet: {
    id: 'gold_helmet',
    name: 'Corona de Oro',
    category: 'armor',
    stackable: false,
    armorSlot: 'helmet',
    defense: 7,
    armorMaterial: 'gold',
    description: 'Yelmo real dorado (+7 Defensa).',
  },
  gold_chestplate: {
    id: 'gold_chestplate',
    name: 'Pechera Dorada',
    category: 'armor',
    stackable: false,
    armorSlot: 'chestplate',
    defense: 11,
    armorMaterial: 'gold',
    description: 'Coraza áurea de élite (+11 Defensa).',
  },
  gold_boots: {
    id: 'gold_boots',
    name: 'Grebas Doradas',
    category: 'armor',
    stackable: false,
    armorSlot: 'boots',
    defense: 7,
    armorMaterial: 'gold',
    description: 'Botas reales doradas (+7 Defensa).',
  },
};

export const CRAFTING_RECIPES: CraftingRecipe[] = [
  {
    id: 'planks_from_wood',
    result: 'planks',
    resultCount: 4,
    ingredients: [{ itemId: 'wood', count: 1 }],
    requiresWorkbench: false,
  },
  {
    id: 'planks_from_fiber',
    result: 'planks',
    resultCount: 2,
    ingredients: [{ itemId: 'fiber', count: 4 }],
    requiresWorkbench: false,
  },
  {
    id: 'workbench_craft',
    result: 'workbench',
    resultCount: 1,
    ingredients: [{ itemId: 'planks', count: 4 }],
    requiresWorkbench: false,
  },
  {
    id: 'torch_from_coal',
    result: 'torch',
    resultCount: 4,
    ingredients: [
      { itemId: 'wood', count: 1 },
      { itemId: 'coal', count: 1 },
    ],
    requiresWorkbench: false,
  },
  {
    id: 'torch_from_gel',
    result: 'torch',
    resultCount: 3,
    ingredients: [
      { itemId: 'wood', count: 1 },
      { itemId: 'gel', count: 1 },
    ],
    requiresWorkbench: false,
  },
  {
    id: 'torch_from_fiber',
    result: 'torch',
    resultCount: 2,
    ingredients: [
      { itemId: 'wood', count: 1 },
      { itemId: 'fiber', count: 3 },
    ],
    requiresWorkbench: false,
  },
  {
    id: 'wood_pickaxe_craft',
    result: 'wood_pickaxe',
    resultCount: 1,
    ingredients: [{ itemId: 'planks', count: 5 }],
    requiresWorkbench: false,
  },
  {
    id: 'wood_axe_craft',
    result: 'wood_axe',
    resultCount: 1,
    ingredients: [{ itemId: 'planks', count: 4 }],
    requiresWorkbench: false,
  },
  {
    id: 'wood_sword_craft',
    result: 'wood_sword',
    resultCount: 1,
    ingredients: [{ itemId: 'planks', count: 4 }],
    requiresWorkbench: false,
  },
  {
    id: 'stone_pickaxe_craft',
    result: 'stone_pickaxe',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 2 },
      { itemId: 'cobble', count: 4 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'stone_axe_craft',
    result: 'stone_axe',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 2 },
      { itemId: 'cobble', count: 3 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'stone_sword_craft',
    result: 'stone_sword',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 1 },
      { itemId: 'cobble', count: 4 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'copper_ingot_coal_craft',
    result: 'copper_ingot',
    resultCount: 2,
    ingredients: [
      { itemId: 'copper_ore', count: 1 },
      { itemId: 'coal', count: 1 },
    ],
    requiresWorkbench: false,
    requiresFurnace: true,
  },
  {
    id: 'iron_ingot_coal_craft',
    result: 'iron_ingot',
    resultCount: 2,
    ingredients: [
      { itemId: 'iron_ore', count: 1 },
      { itemId: 'coal', count: 1 },
    ],
    requiresWorkbench: false,
    requiresFurnace: true,
  },
  {
    id: 'gold_ingot_coal_craft',
    result: 'gold_ingot',
    resultCount: 2,
    ingredients: [
      { itemId: 'gold_ore', count: 1 },
      { itemId: 'coal', count: 1 },
    ],
    requiresWorkbench: false,
    requiresFurnace: true,
  },
  {
    id: 'copper_block_craft',
    result: 'copper_block',
    resultCount: 1,
    ingredients: [{ itemId: 'copper_ingot', count: 4 }],
    requiresWorkbench: true,
  },
  {
    id: 'iron_block_craft',
    result: 'iron_block',
    resultCount: 1,
    ingredients: [{ itemId: 'iron_ingot', count: 4 }],
    requiresWorkbench: true,
  },
  {
    id: 'gold_block_craft',
    result: 'gold_block',
    resultCount: 1,
    ingredients: [{ itemId: 'gold_ingot', count: 4 }],
    requiresWorkbench: true,
  },
  {
    id: 'diamond_block_craft',
    result: 'diamond_block',
    resultCount: 1,
    ingredients: [{ itemId: 'diamond', count: 4 }],
    requiresWorkbench: true,
  },
  {
    id: 'copper_pickaxe_craft',
    result: 'copper_pickaxe',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 2 },
      { itemId: 'copper_ingot', count: 4 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'copper_axe_craft',
    result: 'copper_axe',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 2 },
      { itemId: 'copper_ingot', count: 3 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'copper_sword_craft',
    result: 'copper_sword',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 1 },
      { itemId: 'copper_ingot', count: 4 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'gold_pickaxe_craft',
    result: 'gold_pickaxe',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 2 },
      { itemId: 'gold_ingot', count: 4 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'gold_axe_craft',
    result: 'gold_axe',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 2 },
      { itemId: 'gold_ingot', count: 3 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'gold_sword_craft',
    result: 'gold_sword',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 1 },
      { itemId: 'gold_ingot', count: 4 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'iron_pickaxe_craft',
    result: 'iron_pickaxe',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 2 },
      { itemId: 'iron_ingot', count: 4 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'iron_axe_craft',
    result: 'iron_axe',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 2 },
      { itemId: 'iron_ingot', count: 3 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'iron_sword_craft',
    result: 'iron_sword',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 1 },
      { itemId: 'iron_ingot', count: 4 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'diamond_pickaxe_craft',
    result: 'diamond_pickaxe',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 2 },
      { itemId: 'diamond', count: 3 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'diamond_axe_craft',
    result: 'diamond_axe',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 2 },
      { itemId: 'diamond', count: 3 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'diamond_sword_craft',
    result: 'diamond_sword',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 1 },
      { itemId: 'diamond', count: 4 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'obsidian_pickaxe_craft',
    result: 'obsidian_pickaxe',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 2 },
      { itemId: 'obsidian', count: 5 },
      { itemId: 'diamond', count: 1 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'obsidian_axe_craft',
    result: 'obsidian_axe',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 2 },
      { itemId: 'obsidian', count: 4 },
      { itemId: 'diamond', count: 1 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'obsidian_sword_craft',
    result: 'obsidian_sword',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 1 },
      { itemId: 'obsidian', count: 5 },
      { itemId: 'diamond', count: 1 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'healing_potion_craft',
    result: 'healing_potion',
    resultCount: 1,
    ingredients: [
      { itemId: 'gel', count: 2 },
      { itemId: 'apple', count: 1 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'chest_craft',
    result: 'chest',
    resultCount: 1,
    ingredients: [{ itemId: 'planks', count: 6 }],
    requiresWorkbench: true,
  },
  {
    id: 'furnace_craft',
    result: 'furnace',
    resultCount: 1,
    ingredients: [
      { itemId: 'cobble', count: 6 },
      { itemId: 'wood', count: 2 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'bed_leather_craft',
    result: 'bed',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 4 },
      { itemId: 'leather', count: 2 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'bed_fiber_craft',
    result: 'bed',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 4 },
      { itemId: 'fiber', count: 5 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'cooked_meat_coal_craft',
    result: 'cooked_meat',
    resultCount: 1,
    ingredients: [
      { itemId: 'raw_meat', count: 1 },
      { itemId: 'coal', count: 1 },
    ],
    requiresWorkbench: false,
    requiresFurnace: true,
  },
  {
    id: 'cooked_meat_wood_craft',
    result: 'cooked_meat',
    resultCount: 1,
    ingredients: [
      { itemId: 'raw_meat', count: 1 },
      { itemId: 'wood', count: 1 },
    ],
    requiresWorkbench: false,
    requiresFurnace: true,
  },
  {
    id: 'bread_craft',
    result: 'bread',
    resultCount: 1,
    ingredients: [{ itemId: 'fiber', count: 4 }],
    requiresWorkbench: false,
    requiresFurnace: true,
  },
  {
    id: 'wood_helmet_craft',
    result: 'wood_helmet',
    resultCount: 1,
    ingredients: [{ itemId: 'planks', count: 5 }],
    requiresWorkbench: false,
  },
  {
    id: 'wood_chestplate_craft',
    result: 'wood_chestplate',
    resultCount: 1,
    ingredients: [{ itemId: 'planks', count: 8 }],
    requiresWorkbench: false,
  },
  {
    id: 'wood_boots_craft',
    result: 'wood_boots',
    resultCount: 1,
    ingredients: [{ itemId: 'planks', count: 4 }],
    requiresWorkbench: false,
  },
  {
    id: 'leather_helmet_craft',
    result: 'leather_helmet',
    resultCount: 1,
    ingredients: [{ itemId: 'leather', count: 3 }],
    requiresWorkbench: true,
  },
  {
    id: 'leather_chestplate_craft',
    result: 'leather_chestplate',
    resultCount: 1,
    ingredients: [{ itemId: 'leather', count: 5 }],
    requiresWorkbench: true,
  },
  {
    id: 'leather_boots_craft',
    result: 'leather_boots',
    resultCount: 1,
    ingredients: [{ itemId: 'leather', count: 3 }],
    requiresWorkbench: true,
  },
  {
    id: 'iron_helmet_craft',
    result: 'iron_helmet',
    resultCount: 1,
    ingredients: [
      { itemId: 'iron_ore', count: 4 },
      { itemId: 'coal', count: 1 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'iron_chestplate_craft',
    result: 'iron_chestplate',
    resultCount: 1,
    ingredients: [
      { itemId: 'iron_ore', count: 7 },
      { itemId: 'coal', count: 2 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'iron_boots_craft',
    result: 'iron_boots',
    resultCount: 1,
    ingredients: [
      { itemId: 'iron_ore', count: 4 },
      { itemId: 'coal', count: 1 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'gold_helmet_craft',
    result: 'gold_helmet',
    resultCount: 1,
    ingredients: [
      { itemId: 'gold_ore', count: 4 },
      { itemId: 'coal', count: 2 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'gold_chestplate_craft',
    result: 'gold_chestplate',
    resultCount: 1,
    ingredients: [
      { itemId: 'gold_ore', count: 7 },
      { itemId: 'coal', count: 2 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'gold_boots_craft',
    result: 'gold_boots',
    resultCount: 1,
    ingredients: [
      { itemId: 'gold_ore', count: 4 },
      { itemId: 'coal', count: 2 },
    ],
    requiresWorkbench: true,
  },
];
