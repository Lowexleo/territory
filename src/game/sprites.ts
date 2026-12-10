import {
  AnimalKind,
  ArmorMaterial,
  ArmorSlotType,
  HorrorEnemyKind,
  ITEM_DEFS,
  ItemId,
  PLAYABLE_CHARACTERS,
  PlayableCharacterId,
  SlimeVariant,
  TILE_SIZE,
  TileId,
  WallId,
} from './types';

function createOffscreenCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function hash2D(x: number, y: number, seed = 1337): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function drawMatrix(
  ctx: CanvasRenderingContext2D,
  matrix: string[],
  palette: Record<string, string>,
  scale = 1,
  offsetX = 0,
  offsetY = 0
) {
  for (let y = 0; y < matrix.length; y++) {
    const row = matrix[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || !palette[ch]) continue;
      ctx.fillStyle = palette[ch];
      ctx.fillRect(offsetX + x * scale, offsetY + y * scale, scale, scale);
    }
  }
}

export interface PlayerSpriteSet {
  idle: HTMLCanvasElement;
  walkA: HTMLCanvasElement;
  walkB: HTMLCanvasElement;
  jump: HTMLCanvasElement;
}

export interface SpriteAtlas {
  tiles: Record<TileId, HTMLCanvasElement>;
  walls: Record<WallId, HTMLCanvasElement>;
  items: Record<ItemId, HTMLCanvasElement>;
  itemDataUrls: Record<ItemId, string>;
  slimes: Record<SlimeVariant, HTMLCanvasElement>;
  zombies: {
    normal: HTMLCanvasElement;
    explosive: HTMLCanvasElement;
  };
  horrors: Record<HorrorEnemyKind, HTMLCanvasElement>;
  colossalSword: HTMLCanvasElement;
  screamerPortraits: Record<HorrorEnemyKind, HTMLCanvasElement>;
  armorOverlays: Record<ArmorMaterial, Record<ArmorSlotType, HTMLCanvasElement>>;
  animals: Record<AnimalKind, HTMLCanvasElement>;
  players: Record<PlayableCharacterId, PlayerSpriteSet>;
  crackStages: HTMLCanvasElement[];
}

let cachedAtlas: SpriteAtlas | null = null;

function generateTileSprite(tileId: TileId): HTMLCanvasElement {
  const size = TILE_SIZE; // 24x24
  const px = 2; // 12x12 pixel grid scaled 2x for crisp retro look
  const grid = size / px; // 12
  const canvas = createOffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d')!;

  if (tileId === TileId.AIR) return canvas;

  if (tileId === TileId.DIRT || tileId === TileId.GRASS) {
    const dirtPalette = ['#6d4528', '#5c3920', '#7a4f2f', '#4e2f19'];
    for (let y = 0; y < grid; y++) {
      for (let x = 0; x < grid; x++) {
        const r = hash2D(x, y, 101);
        ctx.fillStyle = dirtPalette[Math.floor(r * dirtPalette.length)];
        ctx.fillRect(x * px, y * px, px, px);
      }
    }
    // Guijarros pequeños
    ctx.fillStyle = '#432714';
    ctx.fillRect(3 * px, 6 * px, px, px);
    ctx.fillRect(8 * px, 9 * px, px * 2, px);

    if (tileId === TileId.GRASS) {
      for (let x = 0; x < grid; x++) {
        const depth = hash2D(x, 0, 55) > 0.45 ? 3 : 2;
        for (let y = 0; y < depth; y++) {
          ctx.fillStyle = y === 0 ? '#52b748' : y === 1 ? '#3b9635' : '#2c7729';
          ctx.fillRect(x * px, y * px, px, px);
        }
        // Brizna superior iluminada
        if (hash2D(x, 1, 77) > 0.6) {
          ctx.fillStyle = '#73d45c';
          ctx.fillRect(x * px, 0, px, px);
        }
      }
    }
    return canvas;
  }

  if (
    tileId === TileId.STONE ||
    tileId === TileId.COAL_ORE ||
    tileId === TileId.COPPER_ORE ||
    tileId === TileId.IRON_ORE ||
    tileId === TileId.GOLD_ORE ||
    tileId === TileId.DIAMOND_ORE
  ) {
    const stoneColors = ['#69717d', '#5c6470', '#78818e', '#4f5661'];
    for (let y = 0; y < grid; y++) {
      for (let x = 0; x < grid; x++) {
        const r = hash2D(x, y, 202);
        ctx.fillStyle = stoneColors[Math.floor(r * stoneColors.length)];
        ctx.fillRect(x * px, y * px, px, px);
      }
    }
    // Grietas sutiles
    ctx.fillStyle = '#434954';
    ctx.fillRect(2 * px, 3 * px, 3 * px, px);
    ctx.fillRect(7 * px, 8 * px, 3 * px, px);
    ctx.fillStyle = '#8b95a3';
    ctx.fillRect(2 * px, 2 * px, 2 * px, px);

    if (tileId !== TileId.STONE) {
      const oreMain =
        tileId === TileId.COAL_ORE
          ? '#1e2229'
          : tileId === TileId.COPPER_ORE
          ? '#d96b38'
          : tileId === TileId.IRON_ORE
          ? '#cbd5e1'
          : tileId === TileId.GOLD_ORE
          ? '#f5c542'
          : '#22d3ee';
      const oreHighlight =
        tileId === TileId.COAL_ORE
          ? '#3b424f'
          : tileId === TileId.COPPER_ORE
          ? '#f7b281'
          : tileId === TileId.IRON_ORE
          ? '#f8fafc'
          : tileId === TileId.GOLD_ORE
          ? '#fff099'
          : '#cffafe';
      const spots = [
        [2, 2],
        [3, 2],
        [2, 3],
        [7, 4],
        [8, 4],
        [8, 5],
        [4, 8],
        [5, 8],
        [5, 9],
        [9, 9],
      ];
      for (const [sx, sy] of spots) {
        ctx.fillStyle = oreMain;
        ctx.fillRect(sx * px, sy * px, px, px);
      }
      ctx.fillStyle = oreHighlight;
      ctx.fillRect(2 * px, 2 * px, px, px);
      ctx.fillRect(7 * px, 4 * px, px, px);
      ctx.fillRect(4 * px, 8 * px, px, px);
    }
    return canvas;
  }

  if (tileId === TileId.COBBLE) {
    ctx.fillStyle = '#474d57';
    ctx.fillRect(0, 0, size, size);
    const stones = [
      [1, 1, 5, 4, '#707885'],
      [7, 1, 4, 5, '#626a75'],
      [1, 6, 4, 5, '#5e6570'],
      [6, 7, 5, 4, '#757d8a'],
    ] as const;
    for (const [x, y, w, h, col] of stones) {
      ctx.fillStyle = col;
      ctx.fillRect(x * px, y * px, w * px, h * px);
      ctx.fillStyle = '#8b94a3';
      ctx.fillRect(x * px, y * px, w * px, px);
    }
    return canvas;
  }

  if (tileId === TileId.WOOD_LOG) {
    for (let y = 0; y < grid; y++) {
      for (let x = 1; x < grid - 1; x++) {
        const edge = x === 1 || x === grid - 2;
        const stripe = x === 4 || x === 7;
        ctx.fillStyle = edge ? '#4a2c16' : stripe ? '#5c381c' : '#734826';
        ctx.fillRect(x * px, y * px, px, px);
      }
    }
    ctx.fillStyle = '#8a5931';
    ctx.fillRect(5 * px, 2 * px, px, 5 * px);
    ctx.fillRect(8 * px, 6 * px, px, 4 * px);
    return canvas;
  }

  if (tileId === TileId.LEAVES) {
    const leafColors = ['#2d7a31', '#38943c', '#236326', '#4ab04e'];
    for (let y = 0; y < grid; y++) {
      for (let x = 0; x < grid; x++) {
        const corner =
          (x === 0 || x === grid - 1) && (y === 0 || y === grid - 1);
        if (corner && hash2D(x, y, 404) > 0.3) continue;
        if (hash2D(x, y, 405) < 0.14) continue;
        const idx = Math.floor(hash2D(x, y, 406) * leafColors.length);
        ctx.fillStyle = leafColors[idx];
        ctx.fillRect(x * px, y * px, px, px);
      }
    }
    return canvas;
  }

  if (tileId === TileId.PLANKS) {
    ctx.fillStyle = '#9c6838';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < grid; y += 3) {
      ctx.fillStyle = '#6b4421';
      ctx.fillRect(0, (y + 2) * px, size, px);
      ctx.fillStyle = '#b57b45';
      ctx.fillRect(0, y * px, size, px);
    }
    ctx.fillStyle = '#6b4421';
    ctx.fillRect(5 * px, 0, px, 3 * px);
    ctx.fillRect(9 * px, 3 * px, px, 3 * px);
    ctx.fillRect(3 * px, 6 * px, px, 3 * px);
    ctx.fillRect(8 * px, 9 * px, px, 3 * px);
    return canvas;
  }

  if (tileId === TileId.TORCH) {
    // Palo de madera vertical centrado + llama brillante
    ctx.fillStyle = '#6e4523';
    ctx.fillRect(10, 10, 4, 14);
    ctx.fillStyle = '#8f5d32';
    ctx.fillRect(10, 10, 2, 14);
    // Carbón / punta
    ctx.fillStyle = '#2d241f';
    ctx.fillRect(9, 8, 6, 3);
    // Llama exterior naranja
    ctx.fillStyle = '#ff7b00';
    ctx.fillRect(8, 3, 8, 6);
    ctx.fillRect(10, 1, 4, 2);
    // Centro amarillo brillante
    ctx.fillStyle = '#ffd93d';
    ctx.fillRect(10, 4, 4, 4);
    ctx.fillStyle = '#fff9c4';
    ctx.fillRect(11, 5, 2, 2);
    return canvas;
  }

  if (tileId === TileId.WORKBENCH) {
    // Mesa de trabajo pixel art
    // Tablero superior
    ctx.fillStyle = '#b87b44';
    ctx.fillRect(1, 8, 22, 4);
    ctx.fillStyle = '#d49557';
    ctx.fillRect(1, 8, 22, 2);
    // Travesaño
    ctx.fillStyle = '#754922';
    ctx.fillRect(2, 12, 20, 3);
    // Patas
    ctx.fillStyle = '#5e3919';
    ctx.fillRect(3, 15, 4, 9);
    ctx.fillRect(17, 15, 4, 9);
    // Herramienta pequeña dibujada encima
    ctx.fillStyle = '#9ca3af';
    ctx.fillRect(6, 6, 5, 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(15, 5, 3, 3);
    return canvas;
  }

  if (tileId === TileId.BEDROCK) {
    const cols = ['#1a1c23', '#272a34', '#111318', '#323642'];
    for (let y = 0; y < grid; y++) {
      for (let x = 0; x < grid; x++) {
        ctx.fillStyle = cols[Math.floor(hash2D(x, y, 999) * cols.length)];
        ctx.fillRect(x * px, y * px, px, px);
      }
    }
    return canvas;
  }

  if (tileId === TileId.SAPLING) {
    drawMatrix(
      ctx,
      [
        '....GGGG....',
        '...GGHHGG...',
        '..GGHGGGGG..',
        '...GGGGGG...',
        '.....SS.....',
        '.....SS.....',
        '.....SS.....',
        '....SSSS....',
      ],
      { G: '#22c55e', H: '#86efac', S: '#7c4b23' },
      2,
      0,
      8
    );
    return canvas;
  }

  if (tileId === TileId.CHEST) {
    drawMatrix(
      ctx,
      [
        '..BBBBBBBB..',
        '.BMMMMMMMMB.',
        '.BMMMMMMMMB.',
        '.BBBBLLBBBB.',
        '.BDDDKKDDDB.',
        '.BDDDDDDDDB.',
        '.BDDDDDDDDB.',
        '.BBBBBBBBBB.',
      ],
      { B: '#4a2c14', M: '#a96b34', D: '#875224', L: '#fbbf24', K: '#d97706' },
      2,
      0,
      8
    );
    return canvas;
  }

  if (tileId === TileId.BED) {
    drawMatrix(
      ctx,
      [
        '.WW.........',
        '.WWWWBBBBBB.',
        '.PPPPBBBBBB.',
        '.SSSSSSSSSS.',
        '.W........W.',
        '.W........W.',
      ],
      { W: '#f8fafc', P: '#cbd5e1', B: '#dc2626', S: '#784621' },
      2,
      0,
      12
    );
    return canvas;
  }

  if (tileId === TileId.FURNACE) {
    drawMatrix(
      ctx,
      [
        '..SSSSSSSS..',
        '.SSDDDDDDSS.',
        '.SDDDDDDDDS.',
        '.SDDFFFFDDS.',
        '.SDFFYYFFDS.',
        '.SDFFOOFFDS.',
        '.SDDDDDDDDS.',
        '.SSSSSSSSSS.',
      ],
      { S: '#64748b', D: '#475569', F: '#ea580c', Y: '#fde047', O: '#f97316' },
      2,
      0,
      8
    );
    return canvas;
  }

  if (tileId === TileId.OBSIDIAN) {
    const obsColors = ['#181024', '#221733', '#0f0917', '#2f1f47'];
    for (let y = 0; y < grid; y++) {
      for (let x = 0; x < grid; x++) {
        const r = hash2D(x, y, 717);
        ctx.fillStyle = obsColors[Math.floor(r * obsColors.length)];
        ctx.fillRect(x * px, y * px, px, px);
      }
    }
    ctx.fillStyle = '#4c3275';
    ctx.fillRect(2 * px, 2 * px, 2 * px, px);
    ctx.fillRect(7 * px, 5 * px, 2 * px, px);
    ctx.fillRect(3 * px, 9 * px, 3 * px, px);
    ctx.fillStyle = '#6d4aa3';
    ctx.fillRect(2 * px, 2 * px, px, px);
    ctx.fillRect(8 * px, 5 * px, px, px);
    return canvas;
  }

  if (tileId === TileId.LAVA) {
    const lavaColors = ['#ea580c', '#dc2626', '#f97316', '#facc15'];
    for (let y = 0; y < grid; y++) {
      for (let x = 0; x < grid; x++) {
        const r = hash2D(x, y, 818);
        const col =
          y === 0 && r > 0.45
            ? '#fde047'
            : y === 1 && r > 0.55
            ? '#fb923c'
            : lavaColors[Math.floor(r * 3)];
        ctx.fillStyle = col;
        ctx.fillRect(x * px, y * px, px, px);
      }
    }
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(2 * px, 2 * px, 2 * px, px);
    ctx.fillRect(7 * px, 6 * px, 2 * px, px);
    return canvas;
  }

  if (
    tileId === TileId.COPPER_BLOCK ||
    tileId === TileId.IRON_BLOCK ||
    tileId === TileId.GOLD_BLOCK ||
    tileId === TileId.DIAMOND_BLOCK
  ) {
    const blockPal =
      tileId === TileId.COPPER_BLOCK
        ? { M: '#d96b38', H: '#f7b281', D: '#8c3c19' }
        : tileId === TileId.IRON_BLOCK
        ? { M: '#cbd5e1', H: '#f8fafc', D: '#64748b' }
        : tileId === TileId.GOLD_BLOCK
        ? { M: '#eab308', H: '#fef08a', D: '#a16207' }
        : { M: '#06b6d4', H: '#cffafe', D: '#0e7490' };
    ctx.fillStyle = blockPal.M;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = blockPal.H;
    ctx.fillRect(0, 0, size, px);
    ctx.fillRect(0, 0, px, size);
    ctx.fillRect(3 * px, 3 * px, 2 * px, 2 * px);
    ctx.fillStyle = blockPal.D;
    ctx.fillRect(0, size - px, size, px);
    ctx.fillRect(size - px, 0, px, size);
    ctx.strokeStyle = blockPal.D;
    ctx.lineWidth = 2;
    ctx.strokeRect(3, 3, size - 6, size - 6);
    return canvas;
  }

  return canvas;
}

function generateWallSprite(wallId: WallId): HTMLCanvasElement {
  const size = TILE_SIZE;
  const px = 2;
  const grid = size / px;
  const canvas = createOffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d')!;
  if (wallId === WallId.NONE) return canvas;

  const palette =
    wallId === WallId.DIRT
      ? ['#362213', '#2e1c10', '#3d2716']
      : wallId === WallId.STONE
      ? ['#2d323b', '#262a33', '#353b45']
      : ['#4a3019', '#3d2714', '#54371e'];

  for (let y = 0; y < grid; y++) {
    for (let x = 0; x < grid; x++) {
      ctx.fillStyle = palette[Math.floor(hash2D(x, y, wallId * 91) * palette.length)];
      ctx.fillRect(x * px, y * px, px, px);
    }
  }
  return canvas;
}

function generateItemSprite(itemId: ItemId, tiles: Record<TileId, HTMLCanvasElement>): HTMLCanvasElement {
  const size = 24;
  const canvas = createOffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  const tileMap: Partial<Record<ItemId, TileId>> = {
    dirt: TileId.DIRT,
    stone: TileId.STONE,
    cobble: TileId.COBBLE,
    wood: TileId.WOOD_LOG,
    planks: TileId.PLANKS,
    torch: TileId.TORCH,
    workbench: TileId.WORKBENCH,
    sapling: TileId.SAPLING,
    chest: TileId.CHEST,
    bed: TileId.BED,
    furnace: TileId.FURNACE,
    obsidian: TileId.OBSIDIAN,
    copper_block: TileId.COPPER_BLOCK,
    iron_block: TileId.IRON_BLOCK,
    gold_block: TileId.GOLD_BLOCK,
    diamond_block: TileId.DIAMOND_BLOCK,
  };

  const mappedTile = tileMap[itemId];
  if (mappedTile !== undefined) {
    if (
      mappedTile === TileId.TORCH ||
      mappedTile === TileId.WORKBENCH ||
      mappedTile === TileId.SAPLING ||
      mappedTile === TileId.CHEST ||
      mappedTile === TileId.BED ||
      mappedTile === TileId.FURNACE
    ) {
      ctx.drawImage(tiles[mappedTile], 0, 0);
    } else {
      ctx.drawImage(tiles[mappedTile], 3, 3, 18, 18);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(3.5, 3.5, 17, 17);
    }
    return canvas;
  }

  // Matrices 12x12 escaladas x2 para ítems y herramientas
  const scale = 2;
  const pickPalettes: Partial<Record<ItemId, { head: string; edge: string }>> = {
    wood_pickaxe: { head: '#b87d44', edge: '#855326' },
    stone_pickaxe: { head: '#94a3b8', edge: '#64748b' },
    copper_pickaxe: { head: '#e07a47', edge: '#a34a1f' },
    gold_pickaxe: { head: '#facc15', edge: '#ca8a04' },
    iron_pickaxe: { head: '#e2e8f0', edge: '#94a3b8' },
    diamond_pickaxe: { head: '#22d3ee', edge: '#0891b2' },
    obsidian_pickaxe: { head: '#6d4aa3', edge: '#2a1847' },
  };
  if (pickPalettes[itemId]) {
    const pal = pickPalettes[itemId]!;
    drawMatrix(
      ctx,
      [
        '....HHHHH...',
        '...HHEEEHH..',
        '..HH..S..HH.',
        '.....S.H..H.',
        '....S.......',
        '...S........',
        '..S.........',
        '.S..........',
        'S...........',
      ],
      { H: pal.head, E: pal.edge, S: '#7c4b23' },
      scale,
      0,
      2
    );
    return canvas;
  }

  const axePalettes: Partial<Record<ItemId, { head: string; edge: string }>> = {
    wood_axe: { head: '#b87d44', edge: '#855326' },
    stone_axe: { head: '#94a3b8', edge: '#cbd5e1' },
    copper_axe: { head: '#e07a47', edge: '#f7b281' },
    gold_axe: { head: '#facc15', edge: '#fef08a' },
    iron_axe: { head: '#cbd5e1', edge: '#f8fafc' },
    diamond_axe: { head: '#22d3ee', edge: '#cffafe' },
    obsidian_axe: { head: '#6d4aa3', edge: '#c084fc' },
  };
  if (axePalettes[itemId]) {
    const pal = axePalettes[itemId]!;
    drawMatrix(
      ctx,
      [
        '.....HHH....',
        '....HEEEH...',
        '....HEESH...',
        '.....HHS....',
        '.....S......',
        '....S.......',
        '...S........',
        '..S.........',
        '.S..........',
      ],
      { H: pal.head, E: pal.edge, S: '#7c4b23' },
      scale,
      0,
      2
    );
    return canvas;
  }

  const swordPalettes: Partial<Record<ItemId, { blade: string; shine: string; guard: string }>> = {
    wood_sword: { blade: '#b87d44', shine: '#d99e62', guard: '#64748b' },
    stone_sword: { blade: '#94a3b8', shine: '#cbd5e1', guard: '#475569' },
    copper_sword: { blade: '#e07a47', shine: '#f7b281', guard: '#78350f' },
    gold_sword: { blade: '#fbbf24', shine: '#fef08a', guard: '#b45309' },
    iron_sword: { blade: '#cbd5e1', shine: '#ffffff', guard: '#475569' },
    diamond_sword: { blade: '#06b6d4', shine: '#cffafe', guard: '#0e7490' },
    obsidian_sword: { blade: '#4c1d95', shine: '#e879f9', guard: '#1e1b4b' },
  };
  if (swordPalettes[itemId]) {
    const pal = swordPalettes[itemId]!;
    drawMatrix(
      ctx,
      [
        '.........BB.',
        '........BSB.',
        '.......BSB..',
        '......BSB...',
        '.....BSB....',
        '..G.BSB.....',
        '...GGS......',
        '..HGG.......',
        '.H..........',
      ],
      { B: pal.blade, S: pal.shine, G: pal.guard, H: '#6b3e1b' },
      scale,
      0,
      2
    );
    return canvas;
  }

  if (
    itemId === 'coal' ||
    itemId === 'copper_ore' ||
    itemId === 'iron_ore' ||
    itemId === 'gold_ore'
  ) {
    const main =
      itemId === 'coal'
        ? '#1e222a'
        : itemId === 'copper_ore'
        ? '#d96b38'
        : itemId === 'iron_ore'
        ? '#cbd5e1'
        : '#f5c038';
    const hi =
      itemId === 'coal'
        ? '#444c5c'
        : itemId === 'copper_ore'
        ? '#f7b281'
        : itemId === 'iron_ore'
        ? '#ffffff'
        : '#fff3a1';
    const dark =
      itemId === 'coal'
        ? '#0f1116'
        : itemId === 'copper_ore'
        ? '#8c3c19'
        : itemId === 'iron_ore'
        ? '#64748b'
        : '#b88214';
    drawMatrix(
      ctx,
      [
        '...MMMM...',
        '..MHHMMM..',
        '.MHMMMMDM.',
        '.MMMMMDDM.',
        '..MMMMDM..',
        '...DDDD...',
      ],
      { M: main, H: hi, D: dark },
      scale,
      2,
      5
    );
    return canvas;
  }

  if (itemId === 'copper_ingot' || itemId === 'iron_ingot' || itemId === 'gold_ingot') {
    const pal =
      itemId === 'copper_ingot'
        ? { M: '#d96b38', H: '#f7b281', D: '#8c3c19' }
        : itemId === 'iron_ingot'
        ? { M: '#cbd5e1', H: '#ffffff', D: '#64748b' }
        : { M: '#eab308', H: '#fef08a', D: '#a16207' };
    drawMatrix(
      ctx,
      [
        '..HHHHHH..',
        '.HHMMMMMH.',
        '.MMMMMMMD.',
        '.DDDDDDDD.',
      ],
      pal,
      scale,
      2,
      7
    );
    return canvas;
  }

  if (itemId === 'diamond') {
    drawMatrix(
      ctx,
      [
        '..HHHHHH..',
        '.HHMMMMMD.',
        '.HMMMMDDD.',
        '..MMDDDD..',
        '...MDDD...',
        '....DD....',
      ],
      { M: '#06b6d4', H: '#cffafe', D: '#0e7490' },
      scale,
      2,
      5
    );
    return canvas;
  }

  if (itemId === 'gel') {
    drawMatrix(
      ctx,
      [
        '...GGGG...',
        '..GHHGGG..',
        '.GHGGGGGG.',
        '.GGGGGGGG.',
        '.GDDDDDDG.',
        '..DDDDDD..',
      ],
      { G: '#38bdf8', H: '#bae6fd', D: '#0284c7' },
      scale,
      2,
      6
    );
    return canvas;
  }

  if (itemId === 'apple') {
    drawMatrix(
      ctx,
      [
        '....LL....',
        '....S.....',
        '..RRRRRR..',
        '.RHRRRRRR.',
        '.RRRRRRRR.',
        '.RRRRDRRR.',
        '..RRDDRR..',
        '...RRRR...',
      ],
      { L: '#4ade80', S: '#7c4b23', R: '#ef4444', H: '#fca5a5', D: '#b91c1c' },
      scale,
      2,
      3
    );
    return canvas;
  }

  if (itemId === 'fiber') {
    drawMatrix(
      ctx,
      [
        '..LL..LL..',
        '...LL.L...',
        '..GLLLLG..',
        '.GGDDDDGG.',
        '..GDDDDG..',
        '...GGGG...',
      ],
      { L: '#86efac', G: '#22c55e', D: '#15803d' },
      scale,
      2,
      5
    );
    return canvas;
  }

  if (itemId === 'healing_potion') {
    drawMatrix(
      ctx,
      [
        '...CCCC...',
        '....GG....',
        '...GGGG...',
        '..GLLLLG..',
        '.GLHLLLLG.',
        '.GLLLLLLG.',
        '.GDDDDDDG.',
        '..GGGGGG..',
      ],
      { C: '#a16207', G: '#cbd5e1', L: '#ef4444', H: '#fecaca', D: '#b91c1c' },
      scale,
      2,
      4
    );
    return canvas;
  }

  if (itemId === 'berries') {
    drawMatrix(
      ctx,
      [
        '...LLLL...',
        '..PPRRPP..',
        '.PRRRRRPP.',
        '..PPRRPP..',
        '...PPPP...',
      ],
      { L: '#4ade80', P: '#9333ea', R: '#c084fc' },
      scale,
      2,
      6
    );
    return canvas;
  }

  if (itemId === 'raw_meat' || itemId === 'cooked_meat') {
    const meat = itemId === 'raw_meat' ? '#f87171' : '#9a3412';
    const shade = itemId === 'raw_meat' ? '#dc2626' : '#7c2d12';
    const hi = itemId === 'raw_meat' ? '#fecaca' : '#fdba74';
    drawMatrix(
      ctx,
      [
        '..MMMMMM..',
        '.MHHMMMMM.',
        '.MMMMMMBM.',
        '.MMMMBBBM.',
        '..SSSDDD..',
      ],
      { M: meat, S: shade, D: shade, H: hi, B: '#f8fafc' },
      scale,
      2,
      6
    );
    return canvas;
  }

  if (itemId === 'bread') {
    drawMatrix(
      ctx,
      [
        '..CCCCCC..',
        '.CHHCCHHC.',
        '.CCCCCCCC.',
        '.DDDDDDDD.',
      ],
      { C: '#d97706', H: '#fde68a', D: '#92400e' },
      scale,
      2,
      7
    );
    return canvas;
  }

  if (itemId === 'leather') {
    drawMatrix(
      ctx,
      [
        '.MM....MM.',
        '.MMMMMMMM.',
        '..MMMMMM..',
        '..DDDDDD..',
        '.DD....DD.',
      ],
      { M: '#a16207', D: '#713f12' },
      scale,
      2,
      6
    );
    return canvas;
  }

  if (itemId === 'feather') {
    drawMatrix(
      ctx,
      [
        '......WWW.',
        '.....WWWS.',
        '....WWWS..',
        '...WWWS...',
        '..WWWS....',
        '.SS.......',
      ],
      { W: '#f8fafc', S: '#94a3b8' },
      scale,
      2,
      5
    );
    return canvas;
  }

  const def = ITEM_DEFS[itemId];
  if (def.category === 'armor' && def.armorSlot && def.armorMaterial) {
    const palMap: Record<ArmorMaterial, { M: string; H: string; D: string }> = {
      wood: { M: '#a16207', H: '#ca8a04', D: '#713f12' },
      leather: { M: '#9a3412', H: '#c2410c', D: '#7c2d12' },
      iron: { M: '#cbd5e1', H: '#f8fafc', D: '#64748b' },
      gold: { M: '#eab308', H: '#fef08a', D: '#a16207' },
    };
    const pal = palMap[def.armorMaterial];

    if (def.armorSlot === 'helmet') {
      drawMatrix(
        ctx,
        [
          '..HHHHHH..',
          '.HHMMMMMM.',
          '.MMDDDDMM.',
          '.MM....MM.',
          '.DD....DD.',
        ],
        pal,
        scale,
        2,
        6
      );
    } else if (def.armorSlot === 'chestplate') {
      drawMatrix(
        ctx,
        [
          '.HH....HH.',
          'HHMMMMMMHH',
          'MMDDDDDDMM',
          '.MMMMMMMM.',
          '.MMDDDDMM.',
          '..DDDDDD..',
        ],
        pal,
        scale,
        2,
        5
      );
    } else {
      drawMatrix(
        ctx,
        [
          '.MM....MM.',
          '.MM....MM.',
          '.DD....DD.',
          'HHDD..HHDD',
          'DDDD..DDDD',
        ],
        pal,
        scale,
        2,
        6
      );
    }
    return canvas;
  }

  return canvas;
}

function generateSlimeSprite(variant: SlimeVariant): HTMLCanvasElement {
  const canvas = createOffscreenCanvas(24, 18);
  const ctx = canvas.getContext('2d')!;
  const colors =
    variant === 'green'
      ? { M: '#22c55e', H: '#86efac', D: '#15803d', E: '#0f172a' }
      : variant === 'blue'
      ? { M: '#3b82f6', H: '#93c5fd', D: '#1d4ed8', E: '#0f172a' }
      : { M: '#a855f7', H: '#d8b4fe', D: '#6b21a8', E: '#fef08a' };

  drawMatrix(
    ctx,
    [
      '....MMMM....',
      '..MMHHHHMM..',
      '.MMHHMMMMMM.',
      '.MMEMMMMEMM.',
      'MMMMMMMMMMMM',
      'MMDDDDDDDDMM',
      '.DDDDDDDDDD.',
    ],
    colors,
    2,
    0,
    2
  );
  return canvas;
}

function generateZombieSprite(explosive: boolean): HTMLCanvasElement {
  const canvas = createOffscreenCanvas(20, 36);
  const ctx = canvas.getContext('2d')!;
  const palette = explosive
    ? {
        S: '#65a30d', // Piel verde ácido
        E: '#ef4444', // Ojos rojos brillantes
        T: '#991b1b', // Torso carmesí peligro
        C: '#fbbf24', // Núcleo explosivo brillante
        P: '#334155',
        F: '#1e293b',
      }
    : {
        S: '#6b8e5a', // Piel zombie
        E: '#0f172a',
        T: '#0f766e', // Camisa raída
        C: '#115e59',
        P: '#334155',
        F: '#1e293b',
      };

  drawMatrix(
    ctx,
    [
      '..SSSSSS..',
      '.SSSSSSSS.',
      '.SSSSESSS.',
      '.SSSSSSSS.',
      '..TTTTTT..',
      '.TTTCCCTT.',
      '.SSCCCCTT.',
      '.SSSTTTTT.',
      '..PPPPPP..',
      '..PP..PP..',
      '..PP..PP..',
      '..FF..FF..',
    ],
    palette,
    2,
    0,
    6
  );
  return canvas;
}

function generateAnimalSprite(kind: AnimalKind): HTMLCanvasElement {
  if (kind === 'cow') {
    const canvas = createOffscreenCanvas(28, 22);
    const ctx = canvas.getContext('2d')!;
    drawMatrix(
      ctx,
      [
        '.........HHHH.',
        '.WWWWWWWWWWWW.',
        'WWBBWWBBWWWEW.',
        'WWWWBBWWWWPPW.',
        '.WWWWWWWWWW...',
        '.WW......WW...',
        '.BB......BB...',
      ],
      { W: '#f1f5f9', B: '#334155', H: '#cbd5e1', E: '#0f172a', P: '#fda4af' },
      2,
      0,
      6
    );
    return canvas;
  }

  if (kind === 'pig') {
    const canvas = createOffscreenCanvas(24, 18);
    const ctx = canvas.getContext('2d')!;
    drawMatrix(
      ctx,
      [
        '.PPPPPPPP...',
        'PPPPPPPPEP..',
        'PPPPPPPPNN..',
        '.PPPPPPPP...',
        '.DD....DD...',
      ],
      { P: '#f9a8d4', D: '#db2777', E: '#0f172a', N: '#f472b6' },
      2,
      0,
      6
    );
    return canvas;
  }

  // chicken
  const canvas = createOffscreenCanvas(18, 18);
  const ctx = canvas.getContext('2d')!;
  drawMatrix(
    ctx,
    [
      '....RRR.',
      '....WWE.',
      '.WWWWWWB',
      'WWWWWWW.',
      '.WWWWW..',
      '..Y..Y..',
    ],
    { W: '#f8fafc', R: '#ef4444', E: '#0f172a', B: '#f59e0b', Y: '#eab308' },
    2,
    1,
    4
  );
  return canvas;
}

interface CharacterSpriteTemplate {
  headAndTorso: string[];
  palette: Record<string, string>;
}

const CHARACTER_SPRITE_TEMPLATES: Record<PlayableCharacterId, CharacterSpriteTemplate> = {
  explorer: {
    palette: {
      H: '#4a2e1b', // Pelo castaño
      S: '#f1c29b', // Piel
      E: '#1e293b', // Ojo
      T: '#2563eb', // Camisa azul aventurero
      B: '#1d4ed8', // Sombra camisa
      C: '#f59e0b', // Hebilla cinturón
      P: '#475569', // Pantalón
      F: '#3b2414', // Botas
    },
    headAndTorso: [
      '..HHHHHH..',
      '.HHHHHHHH.',
      '.HHSSSSSH.',
      '..SSSSESS.',
      '..SSSSSSS.',
      '...SSSS...',
      '..TTTTTT..',
      '.TTTTTTTT.',
      '.TTBBBBTT.',
      '.SSBCCBSS.',
      '..PPPPPP..',
    ],
  },
  miner: {
    palette: {
      H: '#eab308', // Casco minero amarillo
      L: '#fef08a', // Lámpara frontal
      M: '#78350f', // Barba / patillas castaño oscuro
      S: '#ecc098', // Piel
      E: '#1e293b', // Ojo
      T: '#d97706', // Chaleco ocre
      B: '#92400e', // Tirantes / sombra
      C: '#cbd5e1', // Hebilla metálica
      P: '#334155', // Pantalón trabajo
      F: '#292524', // Botas reforzadas
    },
    headAndTorso: [
      '..HHHHHH..',
      '.HHHHHHHL.',
      '.MMSSSSSM.',
      '..MSSSESS.',
      '..MMMMMMM.',
      '...MMMM...',
      '..BTTTTB..',
      '.BTTTTTTB.',
      '.TTBBBBTT.',
      '.SSBCCBSS.',
      '..PPPPPP..',
    ],
  },
  warrior: {
    palette: {
      H: '#1e293b', // Pelo oscuro
      A: '#dc2626', // Cinta carmesí
      S: '#eab892', // Piel
      E: '#0f172a', // Ojo firme
      T: '#b91c1c', // Túnica roja
      B: '#64748b', // Hombreras/peto acero
      C: '#e2e8f0', // Filo metálico
      P: '#3f3f46', // Pantalón oscuro
      F: '#18181b', // Grebas oscuras
    },
    headAndTorso: [
      '..HHHHHH..',
      '.AAAAAAAA.',
      '.HHSSSSSH.',
      '..SSSSESS.',
      '..SSSSSSS.',
      '...SSSS...',
      '..BTTTTB..',
      '.BBTTTTBB.',
      '.TCBBBBCT.',
      '.SSBBBBSS.',
      '..PPPPPP..',
    ],
  },
  ranger: {
    palette: {
      H: '#065f46', // Capucha bosque
      C: '#34d399', // Pañuelo / ribete esmeralda
      S: '#f1c29b', // Piel
      E: '#1e293b', // Ojo
      T: '#059669', // Abrigo verde
      B: '#047857', // Sombra abrigo
      P: '#3f6212', // Pantalón oliva
      F: '#451a03', // Botas ágiles
    },
    headAndTorso: [
      '..HHHHHH..',
      '.HHHHHHHH.',
      '.HHSSSSSH.',
      '.HHSSSESS.',
      '..HCCCCCC.',
      '...CCCC...',
      '..TTTTTT..',
      '.TTTTTTTT.',
      '.TTBBBBTT.',
      '.SSBBBBSS.',
      '..PPPPPP..',
    ],
  },
  arcane: {
    palette: {
      H: '#e2e8f0', // Cabello plateado
      G: '#c084fc', // Halo/diadema amatista
      S: '#f5d0b5', // Piel clara
      E: '#22d3ee', // Ojos místicos brillantes
      T: '#6d28d9', // Túnica arcana
      B: '#4c1d95', // Sombra túnica
      C: '#facc15', // Ribete dorado
      P: '#312e81', // Pantalón índigo
      F: '#1e1b4b', // Botas arcanas
    },
    headAndTorso: [
      '..GGGGGG..',
      '.HHHHHHHH.',
      '.HHSSSSSH.',
      '.HHSSSESH.',
      '.HHSSSSSH.',
      '...SSSS...',
      '..CTTTTCC.',
      '.TTTTTTTT.',
      '.TTBBBBTT.',
      '.SSBCCBSS.',
      '..PPPPPP..',
    ],
  },
};

function generateCharacterSprite(
  characterId: PlayableCharacterId,
  pose: 'idle' | 'walkA' | 'walkB' | 'jump'
): HTMLCanvasElement {
  const canvas = createOffscreenCanvas(20, 36);
  const ctx = canvas.getContext('2d')!;
  const template = CHARACTER_SPRITE_TEMPLATES[characterId];

  drawMatrix(ctx, template.headAndTorso, template.palette, 2, 0, 2);

  if (pose === 'idle') {
    drawMatrix(
      ctx,
      [
        '..PP..PP..',
        '..PP..PP..',
        '..FF..FF..',
      ],
      template.palette,
      2,
      0,
      24
    );
  } else if (pose === 'walkA') {
    drawMatrix(
      ctx,
      [
        '.PP....PP.',
        'PP......PP',
        'FF......FF',
      ],
      template.palette,
      2,
      0,
      24
    );
  } else if (pose === 'walkB') {
    drawMatrix(
      ctx,
      [
        '...PPPP...',
        '..PP..PP..',
        '..FF..FF..',
      ],
      template.palette,
      2,
      0,
      24
    );
  } else {
    drawMatrix(
      ctx,
      [
        '.PP...PP..',
        '.FF...PP..',
        '......FF..',
      ],
      template.palette,
      2,
      0,
      24
    );
  }

  return canvas;
}

function generateCrackStages(): HTMLCanvasElement[] {
  const stages: HTMLCanvasElement[] = [];
  for (let i = 0; i < 4; i++) {
    const c = createOffscreenCanvas(TILE_SIZE, TILE_SIZE);
    const ctx = c.getContext('2d')!;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(12, 12);
    ctx.lineTo(6, 5);
    if (i >= 1) {
      ctx.moveTo(12, 12);
      ctx.lineTo(19, 8);
      ctx.moveTo(12, 12);
      ctx.lineTo(9, 20);
    }
    if (i >= 2) {
      ctx.moveTo(6, 5);
      ctx.lineTo(2, 9);
      ctx.moveTo(19, 8);
      ctx.lineTo(22, 16);
    }
    if (i >= 3) {
      ctx.moveTo(9, 20);
      ctx.lineTo(18, 22);
      ctx.moveTo(12, 4);
      ctx.lineTo(14, 12);
    }
    ctx.stroke();
    stages.push(c);
  }
  return stages;
}

function generateArmorOverlay(material: ArmorMaterial, slot: ArmorSlotType): HTMLCanvasElement {
  const canvas = createOffscreenCanvas(20, 36);
  const ctx = canvas.getContext('2d')!;
  const palMap: Record<ArmorMaterial, { M: string; H: string; D: string }> = {
    wood: { M: '#a16207', H: '#ca8a04', D: '#713f12' },
    leather: { M: '#9a3412', H: '#c2410c', D: '#7c2d12' },
    iron: { M: '#cbd5e1', H: '#f8fafc', D: '#64748b' },
    gold: { M: '#eab308', H: '#fef08a', D: '#a16207' },
  };
  const pal = palMap[material];

  if (slot === 'helmet') {
    drawMatrix(
      ctx,
      [
        '..HHHHHH..',
        '.HHMMMMMM.',
        '.MMDDDDMM.',
        '.MM.......',
      ],
      pal,
      2,
      0,
      2
    );
  } else if (slot === 'chestplate') {
    drawMatrix(
      ctx,
      [
        '..HHHHHH..',
        '.HHMMMMMM.',
        '.MMDDDDMM.',
        '.DDMMMMDD.',
      ],
      pal,
      2,
      0,
      14
    );
  } else {
    drawMatrix(
      ctx,
      [
        '..MM..MM..',
        '..HH..HH..',
        '.DDD..DDD.',
      ],
      pal,
      2,
      0,
      24
    );
  }
  return canvas;
}

function generateHorrorSprite(kind: HorrorEnemyKind): HTMLCanvasElement {
  if (kind === 'shadow_stalker') {
    const canvas = createOffscreenCanvas(24, 52);
    const ctx = canvas.getContext('2d')!;
    drawMatrix(
      ctx,
      [
        '....KKKK....',
        '...KKKKKK...',
        '..KKRRRRKK..',
        '..KKWKKWKK..',
        '...KKKKKK...',
        '...KKGGKK...',
        '.KKKKKKKKKK.',
        'K.KKGKKGKK.K',
        'K.KKGGGGKK.K',
        'K..KKKKKK..K',
        'K..KKGGKK..K',
        '...KKKKKK...',
        '...KK..KK...',
        '..KK....KK..',
        '..KK....KK..',
        '.KK......KK.',
        '.CC......CC.',
      ],
      { K: '#09090b', G: '#27272a', R: '#dc2626', W: '#fecaca', C: '#7f1d1d' },
      2,
      0,
      18
    );
    return canvas;
  }

  // colossus_reaper (26x54)
  const canvas = createOffscreenCanvas(26, 54);
  const ctx = canvas.getContext('2d')!;
  drawMatrix(
    ctx,
    [
      '.R.........R.',
      '.KK.KKKKK.KK.',
      '..KKKKKKKKK..',
      '..KKWWWWKKK..',
      '..KKRRRRKKK..',
      '...KKKKKKK...',
      '.KKKKKKKKKKK.',
      'KKKKKKKKKKKKK',
      'KK.KKDDDKK.KK',
      'KK.KKDDDKK.KK',
      'K..KKKKKKK..K',
      '...KKKKKKK...',
      '..KKK...KKK..',
      '..KK.....KK..',
      '..KK.....KK..',
      '.KK.......KK.',
      '.RR.......RR.',
    ],
    { K: '#050507', D: '#3f3f46', R: '#ef4444', W: '#ffffff' },
    2,
    0,
    20
  );
  return canvas;
}

function generateColossalSwordSprite(): HTMLCanvasElement {
  // Espada colosal de 56px de alto (> 1.5x la altura del jugador)
  const canvas = createOffscreenCanvas(18, 56);
  const ctx = canvas.getContext('2d')!;
  drawMatrix(
    ctx,
    [
      '....E....',
      '...ERE...',
      '...ERE...',
      '..EBBBE..',
      '..EBRBE..',
      '..EBBBE..',
      '..EBRBE..',
      '..EBBBE..',
      '..EBRBE..',
      '..EBBBE..',
      '..EBRBE..',
      '..EBBBE..',
      '..EBRBE..',
      '..EBBBE..',
      '..EBRBE..',
      '..EBBBE..',
      '..EBRBE..',
      '..EBBBE..',
      '..EBBBE..',
      '.GGGGGGG.',
      'RGGGGGGGR',
      '....H....',
      '....H....',
      '....H....',
      '...HHH...',
    ],
    { E: '#e2e8f0', B: '#18181b', R: '#ef4444', G: '#52525b', H: '#27272a' },
    2,
    0,
    4
  );
  return canvas;
}

function generateScreamerPortrait(kind: HorrorEnemyKind): HTMLCanvasElement {
  const canvas = createOffscreenCanvas(48, 48);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#030305';
  ctx.fillRect(0, 0, 48, 48);

  if (kind === 'shadow_stalker') {
    drawMatrix(
      ctx,
      [
        '....KKKKKKKKKKKKKKKK....',
        '...KKKKKKKKKKKKKKKKKK...',
        '..KKKKKKKKKKKKKKKKKKKK..',
        '.KKKKKKKKKKKKKKKKKKKKKK.',
        '.KKKBBBBKKKKKKKKBBBBKKK.',
        '.KKBRRRRBKKKKKKBRRRRBKK.',
        '.KKBRWWRBKKKKKKBRWWRBKK.',
        '.KKBRRRRBKKKKKKBRRRRBKK.',
        '.KKKBBBBKKKKKKKKBBBBKKK.',
        '.KKKKKKKKKKKKKKKKKKKKKK.',
        '..KKKKKKKKKRRKKKKKKKKK..',
        '..KKKKKKKRRRRRRKKKKKKK..',
        '..KKKKKRRRRRRRRRRKKKKK..',
        '..KKKKRWRWRWRWRWRWKKKK..',
        '..KKKKRRRRRRRRRRRRKKKK..',
        '..KKKKRWRWRWRWRWRWKKKK..',
        '...KKKKRRRRRRRRRRKKKK...',
        '...KKKKKKRRRRRRKKKKKK...',
        '....KKKKKKKKKKKKKKKK....',
        '.....KKKKKKKKKKKKKK.....',
      ],
      { K: '#09090b', B: '#450a0a', R: '#dc2626', W: '#ffffff' },
      2,
      0,
      4
    );
  } else {
    drawMatrix(
      ctx,
      [
        '.RR..................RR.',
        '.RRR....KKKKKKKK....RRR.',
        '..RRR.KKKKKKKKKKKK.RRR..',
        '..KKKKKKKKKKKKKKKKKKKK..',
        '..KKKKGGGGGGGGGGGGKKKK..',
        '.KKKKGGGGGGGGGGGGGGKKKK.',
        '.KKKGGGRRRRGGGRRRRGGKKK.',
        '.KKKGGRWWWWRGRWWWWRGKKK.',
        '.KKKGGGRRRRGGGRRRRGGKKK.',
        '.KKKKGGGGGGGGGGGGGGKKKK.',
        '.KKKKGGGKKKKKKKKGGGKKKK.',
        '..KKKKGGRRRRRRRRGGKKKK..',
        '..KKKKGRWWRWWWRWWRKKKK..',
        '..KKKKGRRRRRRRRRRRKKKK..',
        '..KKKKGRWWRWWWRWWRKKKK..',
        '...KKKKGRRRRRRRRGKKKK...',
        '...KKKKKKGGGGGGKKKKKK...',
        '....KKKKKKKKKKKKKKKK....',
      ],
      { K: '#050507', G: '#27272a', R: '#ef4444', W: '#ffffff' },
      2,
      0,
      6
    );
  }

  return canvas;
}

export function getSpriteAtlas(): SpriteAtlas {
  if (cachedAtlas) return cachedAtlas;

  const tiles = {} as Record<TileId, HTMLCanvasElement>;
  for (const key of Object.values(TileId)) {
    if (typeof key === 'number') {
      tiles[key] = generateTileSprite(key);
    }
  }

  const walls = {} as Record<WallId, HTMLCanvasElement>;
  for (const key of Object.values(WallId)) {
    if (typeof key === 'number') {
      walls[key] = generateWallSprite(key);
    }
  }

  const allItemIds = Object.keys(ITEM_DEFS) as ItemId[];

  const items = {} as Record<ItemId, HTMLCanvasElement>;
  const itemDataUrls = {} as Record<ItemId, string>;
  for (const id of allItemIds) {
    const sprite = generateItemSprite(id, tiles);
    items[id] = sprite;
    itemDataUrls[id] = sprite.toDataURL('image/png');
  }

  const materials: ArmorMaterial[] = ['wood', 'leather', 'iron', 'gold'];
  const armorOverlays = {} as Record<ArmorMaterial, Record<ArmorSlotType, HTMLCanvasElement>>;
  for (const mat of materials) {
    armorOverlays[mat] = {
      helmet: generateArmorOverlay(mat, 'helmet'),
      chestplate: generateArmorOverlay(mat, 'chestplate'),
      boots: generateArmorOverlay(mat, 'boots'),
    };
  }

  const players = {} as Record<PlayableCharacterId, PlayerSpriteSet>;
  for (const ch of PLAYABLE_CHARACTERS) {
    players[ch.id] = {
      idle: generateCharacterSprite(ch.id, 'idle'),
      walkA: generateCharacterSprite(ch.id, 'walkA'),
      walkB: generateCharacterSprite(ch.id, 'walkB'),
      jump: generateCharacterSprite(ch.id, 'jump'),
    };
  }

  cachedAtlas = {
    tiles,
    walls,
    items,
    itemDataUrls,
    slimes: {
      green: generateSlimeSprite('green'),
      blue: generateSlimeSprite('blue'),
      cave: generateSlimeSprite('cave'),
    },
    zombies: {
      normal: generateZombieSprite(false),
      explosive: generateZombieSprite(true),
    },
    horrors: {
      shadow_stalker: generateHorrorSprite('shadow_stalker'),
      colossus_reaper: generateHorrorSprite('colossus_reaper'),
    },
    colossalSword: generateColossalSwordSprite(),
    screamerPortraits: {
      shadow_stalker: generateScreamerPortrait('shadow_stalker'),
      colossus_reaper: generateScreamerPortrait('colossus_reaper'),
    },
    armorOverlays,
    animals: {
      cow: generateAnimalSprite('cow'),
      pig: generateAnimalSprite('pig'),
      chicken: generateAnimalSprite('chicken'),
    },
    players,
    crackStages: generateCrackStages(),
  };

  return cachedAtlas;
}
