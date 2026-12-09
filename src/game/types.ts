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
  | 'iron_ore'
  | 'gold_ore'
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
  | 'iron_pickaxe'
  | 'wood_axe'
  | 'stone_axe'
  | 'wood_sword'
  | 'stone_sword'
  | 'iron_sword'
  | 'gold_sword'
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
  tier?: number; // Nivel mínimo de pico requerido (0=mano, 1=madera, 2=piedra, 3=hierro)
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
  requiredTier: number; // 0 = mano/cualquiera, 1 = pico madera, 2 = pico piedra
  dropItem?: ItemId;
  dropCount?: number;
  emitsLight?: number; // 0..15
  requiresSupportBelow?: boolean;
}

export interface InventorySlot {
  itemId: ItemId | null;
  count: number;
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
}

export interface DroppedItem {
  id: number;
  itemId: ItemId;
  count: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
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
}

export interface FloatingText {
  x: number;
  y: number;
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

export interface SerializedWorld {
  version: number;
  seed: number;
  width: number;
  height: number;
  tilesRle: number[]; // [tileId, count, ...]
  wallsRle: number[]; // [wallId, count, ...]
  chests?: Record<string, InventorySlot[]>;
  armor?: EquippedArmor;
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
    description: 'Combustible ideal para antorchas y hornos.',
  },
  iron_ore: {
    id: 'iron_ore',
    name: 'Mineral de Hierro',
    category: 'material',
    stackable: true,
    description: 'Metal resistente para herramientas avanzadas.',
  },
  gold_ore: {
    id: 'gold_ore',
    name: 'Mineral de Oro',
    category: 'material',
    stackable: true,
    description: 'Metal precioso de gran filo y valor.',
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
    description: 'Mina piedra, carbón y hierro básico.',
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
    description: 'Mina más rápido y extrae mena de oro.',
  },
  iron_pickaxe: {
    id: 'iron_pickaxe',
    name: 'Pico de Hierro',
    category: 'pickaxe',
    stackable: false,
    power: 4.5,
    meleeDamage: 13,
    knockback: 205,
    attackCooldown: 0.29,
    attackRange: 64,
    tier: 3,
    description: 'Herramienta de minería de alto rendimiento.',
  },
  wood_axe: {
    id: 'wood_axe',
    name: 'Hacha de Madera',
    category: 'axe',
    stackable: false,
    power: 2.4,
    meleeDamage: 10,
    knockback: 195,
    attackCooldown: 0.33,
    attackRange: 62,
    tier: 1,
    description: 'Tala troncos y hojas rápidamente.',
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
    description: 'Tala árboles con gran velocidad.',
  },
  wood_sword: {
    id: 'wood_sword',
    name: 'Espada de Madera',
    category: 'sword',
    stackable: false,
    power: 15,
    meleeDamage: 15,
    knockback: 245,
    attackCooldown: 0.28,
    attackRange: 68,
    description: 'Arma ligera (15 Daño · Arco amplio).',
  },
  stone_sword: {
    id: 'stone_sword',
    name: 'Espada de Piedra',
    category: 'sword',
    stackable: false,
    power: 24,
    meleeDamage: 24,
    knockback: 280,
    attackCooldown: 0.26,
    attackRange: 72,
    description: 'Hoja afilada de roca (24 Daño · Arco amplio).',
  },
  iron_sword: {
    id: 'iron_sword',
    name: 'Espada de Hierro',
    category: 'sword',
    stackable: false,
    power: 36,
    meleeDamage: 36,
    knockback: 315,
    attackCooldown: 0.23,
    attackRange: 75,
    description: 'Arma de acero resistente (36 Daño · Alcance extendido).',
  },
  gold_sword: {
    id: 'gold_sword',
    name: 'Espada Dorada',
    category: 'sword',
    stackable: false,
    power: 52,
    meleeDamage: 52,
    knockback: 360,
    attackCooldown: 0.2,
    attackRange: 77,
    description: 'Espada real devastadora (52 Daño · Alcance máximo).',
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
    id: 'iron_pickaxe_craft',
    result: 'iron_pickaxe',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 2 },
      { itemId: 'iron_ore', count: 4 },
      { itemId: 'coal', count: 1 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'iron_sword_craft',
    result: 'iron_sword',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 1 },
      { itemId: 'iron_ore', count: 5 },
      { itemId: 'coal', count: 1 },
    ],
    requiresWorkbench: true,
  },
  {
    id: 'gold_sword_craft',
    result: 'gold_sword',
    resultCount: 1,
    ingredients: [
      { itemId: 'planks', count: 1 },
      { itemId: 'gold_ore', count: 5 },
      { itemId: 'coal', count: 2 },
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
