import { CHEST_SIZE, InventorySlot, ItemId, TileId, WORLD_HEIGHT, WORLD_WIDTH, WallId } from './types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashInt(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise1D(x: number, seed: number): number {
  const x0 = Math.floor(x);
  const x1 = x0 + 1;
  const f = smoothstep(x - x0);
  const v0 = hashInt(x0, 0, seed);
  const v1 = hashInt(x1, 0, seed);
  return v0 + (v1 - v0) * f;
}

function fbm1D(x: number, seed: number): number {
  let total = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < 4; i++) {
    total += valueNoise1D(x * freq, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return total / norm;
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = x0 + 1;
  const y1 = y0 + 1;
  const fx = smoothstep(x - x0);
  const fy = smoothstep(y - y0);

  const a = hashInt(x0, y0, seed);
  const b = hashInt(x1, y0, seed);
  const c = hashInt(x0, y1, seed);
  const d = hashInt(x1, y1, seed);

  const top = a + (b - a) * fx;
  const bottom = c + (d - c) * fx;
  return top + (bottom - top) * fy;
}

export interface GeneratedWorld {
  seed: number;
  tiles: Uint8Array;
  walls: Uint8Array;
  surfaceHeights: Int16Array;
  spawnTileX: number;
  spawnTileY: number;
  chests: Record<string, InventorySlot[]>;
}

export function generateWorld(seed = Math.floor(Math.random() * 1_000_000)): GeneratedWorld {
  const rand = mulberry32(seed);
  const tiles = new Uint8Array(WORLD_WIDTH * WORLD_HEIGHT);
  const walls = new Uint8Array(WORLD_WIDTH * WORLD_HEIGHT);
  const surfaceHeights = new Int16Array(WORLD_WIDTH);

  const idx = (x: number, y: number) => y * WORLD_WIDTH + x;
  const spawnTileX = Math.floor(WORLD_WIDTH / 2);

  // 1. Perfil de altura de superficie con ruido 1D + meseta suave en spawn
  for (let x = 0; x < WORLD_WIDTH; x++) {
    const n = fbm1D(x * 0.045, seed);
    const distFromSpawn = Math.abs(x - spawnTileX);
    const flattenFactor = Math.min(1, distFromSpawn / 14);
    const rawHeight = Math.round(32 + (n - 0.5) * 18);
    const baseHeight = 36;
    surfaceHeights[x] = Math.round(baseHeight + (rawHeight - baseHeight) * flattenFactor);
  }

  // 2. Rellenar capas base (Césped -> Tierra -> Piedra -> Roca Madre)
  for (let x = 0; x < WORLD_WIDTH; x++) {
    const surfY = surfaceHeights[x];
    const dirtThickness = 5 + Math.floor(fbm1D(x * 0.15, seed + 500) * 5);

    for (let y = 0; y < WORLD_HEIGHT; y++) {
      if (y >= WORLD_HEIGHT - 2) {
        tiles[idx(x, y)] = TileId.BEDROCK;
        walls[idx(x, y)] = WallId.STONE;
      } else if (y < surfY) {
        tiles[idx(x, y)] = TileId.AIR;
        walls[idx(x, y)] = WallId.NONE;
      } else if (y === surfY) {
        tiles[idx(x, y)] = TileId.GRASS;
        walls[idx(x, y)] = WallId.DIRT;
      } else if (y <= surfY + dirtThickness) {
        tiles[idx(x, y)] = TileId.DIRT;
        walls[idx(x, y)] = WallId.DIRT;
      } else {
        tiles[idx(x, y)] = TileId.STONE;
        walls[idx(x, y)] = WallId.STONE;
      }
    }
  }

  // 3. Cuevas subterráneas con ruido 2D + Cellular Automata (suavizado)
  const caveGrid = new Uint8Array(WORLD_WIDTH * WORLD_HEIGHT);
  for (let x = 2; x < WORLD_WIDTH - 2; x++) {
    const surfY = surfaceHeights[x];
    for (let y = surfY + 4; y < WORLD_HEIGHT - 4; y++) {
      const n1 = valueNoise2D(x * 0.11, y * 0.11, seed + 1200);
      const n2 = valueNoise2D(x * 0.24, y * 0.24, seed + 2400);
      const combined = n1 * 0.7 + n2 * 0.3;
      // Más cuevas en profundidad media
      const depthBoost = y > surfY + 18 ? 0.04 : 0;
      if (combined + depthBoost > 0.61) {
        caveGrid[idx(x, y)] = 1; // hueco
      }
    }
  }

  // 2 pasadas de Cellular Automata para suavizar cavernas
  let nextCave = new Uint8Array(caveGrid);
  for (let pass = 0; pass < 2; pass++) {
    for (let x = 2; x < WORLD_WIDTH - 2; x++) {
      const surfY = surfaceHeights[x];
      for (let y = surfY + 5; y < WORLD_HEIGHT - 4; y++) {
        let openNeighbors = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            if (caveGrid[idx(x + dx, y + dy)] === 1) openNeighbors++;
          }
        }
        if (caveGrid[idx(x, y)] === 1) {
          nextCave[idx(x, y)] = openNeighbors >= 3 ? 1 : 0;
        } else {
          nextCave[idx(x, y)] = openNeighbors >= 5 ? 1 : 0;
        }
      }
    }
    caveGrid.set(nextCave);
    nextCave = new Uint8Array(caveGrid);
  }

  // Tallar cuevas manteniendo un suelo sólido bajo el spawn inicial
  for (let x = 2; x < WORLD_WIDTH - 2; x++) {
    const surfY = surfaceHeights[x];
    for (let y = surfY + 5; y < WORLD_HEIGHT - 4; y++) {
      if (Math.abs(x - spawnTileX) <= 5 && y < surfY + 12) continue;
      if (caveGrid[idx(x, y)] === 1) {
        tiles[idx(x, y)] = TileId.AIR;
      }
    }
  }

  // 4. Vetas de Minerales (Carbón, Hierro, Oro) según profundidad
  const placeOreVein = (
    startX: number,
    startY: number,
    ore: TileId,
    veinSize: number
  ) => {
    let cx = startX;
    let cy = startY;
    for (let i = 0; i < veinSize; i++) {
      if (
        cx > 1 &&
        cx < WORLD_WIDTH - 2 &&
        cy > surfaceHeights[cx] + 6 &&
        cy < WORLD_HEIGHT - 3
      ) {
        if (tiles[idx(cx, cy)] === TileId.STONE) {
          tiles[idx(cx, cy)] = ore;
        }
      }
      const dir = Math.floor(rand() * 4);
      if (dir === 0) cx++;
      else if (dir === 1) cx--;
      else if (dir === 2) cy++;
      else cy--;
    }
  };

  // Carbón (abundante en piedra superior y media)
  for (let i = 0; i < 105; i++) {
    const x = 4 + Math.floor(rand() * (WORLD_WIDTH - 8));
    const minY = surfaceHeights[x] + 7;
    const y = minY + Math.floor(rand() * Math.max(1, WORLD_HEIGHT - 6 - minY));
    placeOreVein(x, y, TileId.COAL_ORE, 4 + Math.floor(rand() * 5));
  }

  // Cobre (capas superficiales-medias)
  for (let i = 0; i < 95; i++) {
    const x = 4 + Math.floor(rand() * (WORLD_WIDTH - 8));
    const minY = surfaceHeights[x] + 10;
    const maxY = Math.max(minY + 4, WORLD_HEIGHT - 14);
    const y = minY + Math.floor(rand() * (maxY - minY));
    placeOreVein(x, y, TileId.COPPER_ORE, 3 + Math.floor(rand() * 4));
  }

  // Hierro (profundidad media-baja)
  for (let i = 0; i < 82; i++) {
    const x = 4 + Math.floor(rand() * (WORLD_WIDTH - 8));
    const minY = surfaceHeights[x] + 20;
    const y = minY + Math.floor(rand() * Math.max(1, WORLD_HEIGHT - 6 - minY));
    placeOreVein(x, y, TileId.IRON_ORE, 3 + Math.floor(rand() * 4));
  }

  // Oro (profundo)
  for (let i = 0; i < 50; i++) {
    const x = 4 + Math.floor(rand() * (WORLD_WIDTH - 8));
    const minY = Math.min(WORLD_HEIGHT - 14, surfaceHeights[x] + 35);
    const y = minY + Math.floor(rand() * Math.max(1, WORLD_HEIGHT - 5 - minY));
    placeOreVein(x, y, TileId.GOLD_ORE, 2 + Math.floor(rand() * 4));
  }

  // Diamante (capas más profundas, vetas raras)
  for (let i = 0; i < 28; i++) {
    const x = 4 + Math.floor(rand() * (WORLD_WIDTH - 8));
    const minY = Math.min(WORLD_HEIGHT - 10, surfaceHeights[x] + 50);
    const y = minY + Math.floor(rand() * Math.max(1, WORLD_HEIGHT - 4 - minY));
    placeOreVein(x, y, TileId.DIAMOND_ORE, 2 + Math.floor(rand() * 3));
  }

  // 4b. Bolsas profundas de Lava con vetas y bordes de Obsidiana adyacentes
  const lavaPoolCount = 7;
  for (let p = 0; p < lavaPoolCount; p++) {
    const sectorMin = 10 + Math.floor((p * (WORLD_WIDTH - 20)) / lavaPoolCount);
    const sectorMax = 10 + Math.floor(((p + 1) * (WORLD_WIDTH - 20)) / lavaPoolCount) - 8;
    const lx = sectorMin + Math.floor(rand() * Math.max(1, sectorMax - sectorMin));
    const minLavaY = Math.max(surfaceHeights[lx] + 46, WORLD_HEIGHT - 28);
    const ly = Math.min(WORLD_HEIGHT - 7, minLavaY + Math.floor(rand() * 14));
    const halfW = 2 + Math.floor(rand() * 3); // ancho total 5..9
    const poolDepth = 2 + Math.floor(rand() * 2); // profundidad 2..3

    // Cavidad de aire sobre el pozo + líquido de lava contenido en cuenca de obsidiana
    for (let dx = -halfW - 1; dx <= halfW + 1; dx++) {
      const tx = lx + dx;
      if (tx <= 2 || tx >= WORLD_WIDTH - 3) continue;
      const isOuterWall = Math.abs(dx) === halfW + 1;

      // Techo y aire sobre la lava
      for (let dy = -3; dy < 0; dy++) {
        const ty = ly + dy;
        if (ty <= surfaceHeights[tx] + 10) continue;
        if (!isOuterWall && tiles[idx(tx, ty)] !== TileId.BEDROCK) {
          tiles[idx(tx, ty)] = TileId.AIR;
          walls[idx(tx, ty)] = WallId.STONE;
        }
      }

      // Cuenca de lava y bordes laterales/inferiores de obsidiana
      for (let dy = 0; dy <= poolDepth; dy++) {
        const ty = ly + dy;
        if (ty >= WORLD_HEIGHT - 2) continue;
        if (isOuterWall || dy === poolDepth) {
          if (tiles[idx(tx, ty)] !== TileId.BEDROCK) {
            tiles[idx(tx, ty)] = TileId.OBSIDIAN;
            walls[idx(tx, ty)] = WallId.STONE;
          }
        } else {
          tiles[idx(tx, ty)] = TileId.LAVA;
          walls[idx(tx, ty)] = WallId.STONE;
        }
      }
    }

    // Vetas extra de obsidiana enfriada tocando los bordes de la bolsa de lava
    for (let v = 0; v < 4; v++) {
      const side = v % 2 === 0 ? -halfW - 1 : halfW + 1;
      let vx = lx + side;
      let vy = ly + Math.floor(rand() * poolDepth);
      const len = 3 + Math.floor(rand() * 4);
      for (let step = 0; step < len; step++) {
        if (vx > 2 && vx < WORLD_WIDTH - 3 && vy > surfaceHeights[vx] + 12 && vy < WORLD_HEIGHT - 3) {
          const cur = tiles[idx(vx, vy)];
          if (cur === TileId.STONE || cur === TileId.COAL_ORE || cur === TileId.IRON_ORE) {
            tiles[idx(vx, vy)] = TileId.OBSIDIAN;
          }
        }
        vx += side > 0 ? (rand() < 0.7 ? 1 : 0) : (rand() < 0.7 ? -1 : 0);
        vy += rand() < 0.5 ? 1 : -1;
      }
    }
  }

  // 5. Árboles en la superficie
  let lastTreeX = -10;
  for (let x = 6; x < WORLD_WIDTH - 6; x++) {
    if (Math.abs(x - spawnTileX) <= 3) continue; // Dejar despejado el punto exacto de spawn
    if (x - lastTreeX < 5) continue;
    if (rand() > 0.28) continue;

    const surfY = surfaceHeights[x];
    if (tiles[idx(x, surfY)] !== TileId.GRASS) continue;

    lastTreeX = x;
    const trunkHeight = 4 + Math.floor(rand() * 4);
    for (let h = 1; h <= trunkHeight; h++) {
      const ty = surfY - h;
      if (ty > 2) tiles[idx(x, ty)] = TileId.WOOD_LOG;
    }

    const topY = surfY - trunkHeight;
    for (let dy = -2; dy <= 1; dy++) {
      const radius = dy === -2 ? 1 : 2;
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx === 0 && dy >= 0) continue; // tronco ya colocado
        const lx = x + dx;
        const ly = topY + dy;
        if (lx > 1 && lx < WORLD_WIDTH - 1 && ly > 1) {
          if (tiles[idx(lx, ly)] === TileId.AIR) {
            tiles[idx(lx, ly)] = TileId.LEAVES;
          }
        }
      }
    }
    if (topY - 2 > 1 && tiles[idx(x, topY - 2)] === TileId.AIR) {
      tiles[idx(x, topY - 2)] = TileId.LEAVES;
    }
  }

  // 6. Cámaras subterráneas naturales con Cofres del Explorador
  const chests: Record<string, InventorySlot[]> = {};
  const lootPools: { itemId: ItemId; min: number; max: number; chance: number }[] = [
    { itemId: 'torch', min: 6, max: 14, chance: 0.9 },
    { itemId: 'bread', min: 2, max: 4, chance: 0.8 },
    { itemId: 'berries', min: 3, max: 7, chance: 0.65 },
    { itemId: 'coal', min: 4, max: 10, chance: 0.75 },
    { itemId: 'copper_ore', min: 3, max: 7, chance: 0.7 },
    { itemId: 'iron_ore', min: 3, max: 8, chance: 0.65 },
    { itemId: 'gold_ore', min: 2, max: 5, chance: 0.4 },
    { itemId: 'diamond', min: 1, max: 2, chance: 0.2 },
    { itemId: 'healing_potion', min: 1, max: 2, chance: 0.55 },
    { itemId: 'stone_pickaxe', min: 1, max: 1, chance: 0.35 },
  ];

  const roomTargets = [
    Math.floor(WORLD_WIDTH * 0.22),
    Math.floor(WORLD_WIDTH * 0.41),
    Math.floor(WORLD_WIDTH * 0.61),
    Math.floor(WORLD_WIDTH * 0.8),
  ];

  for (const baseX of roomTargets) {
    const rx = baseX + Math.floor((rand() - 0.5) * 14);
    const ry = Math.min(WORLD_HEIGHT - 14, surfaceHeights[rx] + 18 + Math.floor(rand() * 28));

    // Tallar una cámara 7x5 con suelo de tablones, pared de madera, antorcha y cofre
    for (let dy = -3; dy <= 1; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const tx = rx + dx;
        const ty = ry + dy;
        if (tx <= 2 || tx >= WORLD_WIDTH - 2 || ty <= 2 || ty >= WORLD_HEIGHT - 3) continue;

        if (dy === 1) {
          tiles[idx(tx, ty)] = TileId.PLANKS;
          walls[idx(tx, ty)] = WallId.WOOD;
        } else if (dy === -3) {
          tiles[idx(tx, ty)] = TileId.PLANKS;
          walls[idx(tx, ty)] = WallId.WOOD;
        } else {
          tiles[idx(tx, ty)] = TileId.AIR;
          walls[idx(tx, ty)] = WallId.WOOD;
        }
      }
    }

    // Pilares laterales parciales y cofre centrado
    tiles[idx(rx - 3, ry)] = TileId.WOOD_LOG;
    tiles[idx(rx - 3, ry - 1)] = TileId.WOOD_LOG;
    tiles[idx(rx + 3, ry)] = TileId.WOOD_LOG;
    tiles[idx(rx + 3, ry - 1)] = TileId.WOOD_LOG;
    tiles[idx(rx - 1, ry - 1)] = TileId.TORCH;
    tiles[idx(rx, ry)] = TileId.CHEST;

    const slots: InventorySlot[] = Array.from({ length: CHEST_SIZE }, () => ({
      itemId: null,
      count: 0,
    }));
    let slotIdx = 0;
    for (const entry of lootPools) {
      if (slotIdx >= CHEST_SIZE) break;
      if (rand() <= entry.chance) {
        const count = entry.min + Math.floor(rand() * (entry.max - entry.min + 1));
        slots[slotIdx++] = { itemId: entry.itemId, count };
      }
    }
    chests[`${rx},${ry}`] = slots;
  }

  const spawnTileY = surfaceHeights[spawnTileX] - 2;

  return {
    seed,
    tiles,
    walls,
    surfaceHeights,
    spawnTileX,
    spawnTileY,
    chests,
  };
}
