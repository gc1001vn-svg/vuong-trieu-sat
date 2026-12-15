import { TERRAIN_CONFIG } from '../constants';
import { CARDINAL_DIRS, coordKey } from '../pathfinding';
import type { Coord, Owner, SkirmishBiome, TileState, TileType } from '../types';
import type { UnitPlacement } from './campaignMaps';

export interface GeneratedMap {
  width: number;
  height: number;
  tiles: TileState[][];
  units: UnitPlacement[];
}

function createRng(seed: number): () => number {
  let a = seed | 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeTile(col: number, row: number, type: TileType, owner: Owner = 'neutral'): TileState {
  const cfg = TERRAIN_CONFIG[type];
  return {
    col,
    row,
    type,
    owner,
    capturePoints: cfg.capturePoints,
    maxCapturePoints: cfg.capturePoints,
    capturingUnitId: null,
  };
}

function setSymmetric(
  tiles: TileState[][],
  size: number,
  col: number,
  row: number,
  type: TileType,
  owner: Owner = 'neutral',
): void {
  const mCol = size - 1 - col;
  const mRow = size - 1 - row;
  const mirrorOwner: Owner =
    owner === 'player' ? 'enemy' : owner === 'enemy' ? 'player' : 'neutral';

  tiles[row][col] = makeTile(col, row, type, owner);
  if (col !== mCol || row !== mRow) {
    tiles[mRow][mCol] = makeTile(mCol, mRow, type, mirrorOwner);
  }
}

function repairConnectivitySymmetrically(tiles: TileState[][], size: number): void {
  const passable = (c: number, r: number) =>
    Number.isFinite(TERRAIN_CONFIG[tiles[r][c].type].moveCost.infantry);

  // Ensure every capturable tile and both citadels are reachable from Player Citadel
  let start: Coord = { col: 1, row: size - 2 };
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (tiles[r][c].type === 'citadel' && tiles[r][c].owner === 'player') {
        start = { col: c, row: r };
      }
    }
  }

  for (let attempt = 0; attempt < size * 2; attempt++) {
    const visited = new Set<string>([coordKey(start)]);
    const queue: Coord[] = [start];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const d of CARDINAL_DIRS) {
        const nc = cur.col + d.col;
        const nr = cur.row + d.row;
        if (nc < 0 || nc >= size || nr < 0 || nr >= size) continue;
        if (!passable(nc, nr)) continue;
        const k = coordKey({ col: nc, row: nr });
        if (!visited.has(k)) {
          visited.add(k);
          queue.push({ col: nc, row: nr });
        }
      }
    }

    // Find first unreachable capturable tile
    let disconnected: Coord | null = null;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (TERRAIN_CONFIG[tiles[r][c].type].capturable && !visited.has(coordKey({ col: c, row: r }))) {
          disconnected = { col: c, row: r };
          break;
        }
      }
      if (disconnected) break;
    }

    if (!disconnected) return;

    // Carve an L-shaped road/bridge path from disconnected back to start, symmetrically!
    let c = disconnected.col;
    let r = disconnected.row;
    while (c !== start.col || r !== start.row) {
      if (c !== start.col) c += c < start.col ? 1 : -1;
      else if (r !== start.row) r += r < start.row ? 1 : -1;

      const t = tiles[r][c];
      if (!passable(c, r)) {
        const replacement: TileType = t.type === 'river' ? 'bridge' : 'road';
        setSymmetric(tiles, size, c, r, replacement, 'neutral');
      }
      if (visited.has(coordKey({ col: c, row: r }))) break;
    }
  }
}

export function generateSkirmishMap(
  size: 8 | 10 | 12,
  biome: SkirmishBiome,
  seed: number,
): GeneratedMap {
  const rng = createRng(seed);
  const tiles: TileState[][] = Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (__, col) => makeTile(col, row, 'plains', 'neutral')),
  );

  // 1. Base scatter by biome (fill half-grid and mirror)
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (r * size + c > (size - 1 - r) * size + (size - 1 - c)) continue;
      const roll = rng();
      let type: TileType = 'plains';

      if (biome === 'plains') {
        if (roll < 0.16) type = 'forest';
        else if (roll < 0.25) type = 'hill';
        else if (roll < 0.29) type = 'mountain';
      } else if (biome === 'mountain') {
        if (roll < 0.22) type = 'mountain';
        else if (roll < 0.42) type = 'hill';
        else if (roll < 0.52) type = 'forest';
      } else if (biome === 'river') {
        if (roll < 0.14) type = 'forest';
        else if (roll < 0.22) type = 'hill';
      } else {
        // mixed
        if (roll < 0.18) type = 'forest';
        else if (roll < 0.30) type = 'hill';
        else if (roll < 0.38) type = 'mountain';
      }
      setSymmetric(tiles, size, c, r, type, 'neutral');
    }
  }

  // 2. River & symmetric bridges for river / mixed biomes
  if (biome === 'river' || biome === 'mixed') {
    const midRow = Math.floor(size / 2);
    for (let c = 0; c < size; c++) {
      const r = c < Math.floor(size / 2) ? midRow : size - 1 - midRow;
      setSymmetric(tiles, size, c, r, 'river', 'neutral');
    }
    const bridgeCol1 = Math.max(1, Math.floor(size * 0.25));
    const bridgeCol2 = Math.floor(size / 2);
    setSymmetric(tiles, size, bridgeCol1, midRow, 'bridge', 'neutral');
    setSymmetric(tiles, size, bridgeCol2, midRow, 'bridge', 'neutral');
  }

  // 3. Roads connecting Citadel corridors
  const pCit = { col: 1, row: size - 2 };
  for (let i = 1; i < size - 1; i++) {
    const r = size - 1 - i;
    if (tiles[r][i].type !== 'river' && tiles[r][i].type !== 'bridge') {
      setSymmetric(tiles, size, i, r, 'road', 'neutral');
    }
  }

  // 4. Key landmarks (180-degree symmetric)
  // Player Citadel + owned Barracks + home Village
  setSymmetric(tiles, size, pCit.col, pCit.row, 'citadel', 'player');
  setSymmetric(tiles, size, 2, size - 2, 'barracks', 'player');
  setSymmetric(tiles, size, 1, size - 3, 'village', 'player');

  // Clear tactical staging around Citadel
  setSymmetric(tiles, size, 0, size - 2, 'plains', 'neutral');
  setSymmetric(tiles, size, 1, size - 1, 'plains', 'neutral');
  setSymmetric(tiles, size, 2, size - 3, 'road', 'neutral');

  // Contested neutral Villages & Barracks
  setSymmetric(tiles, size, Math.floor(size * 0.25), Math.floor(size * 0.3), 'village', 'neutral');
  setSymmetric(tiles, size, Math.floor(size * 0.72), Math.floor(size * 0.65), 'village', 'neutral');
  setSymmetric(tiles, size, 2, Math.floor(size * 0.5), 'barracks', 'neutral');

  // Crystal Shrines (at least 2 symmetric shrines -> >= 2 shrines total)
  const shrineCol = Math.max(2, Math.floor(size * 0.38));
  const shrineRow = Math.max(2, Math.floor(size * 0.62));
  setSymmetric(tiles, size, shrineCol, shrineRow, 'crystal_shrine', 'neutral');

  if (size >= 10) {
    setSymmetric(tiles, size, Math.floor(size * 0.15), Math.floor(size * 0.18), 'village', 'neutral');
  }

  // Ensure connectivity
  repairConnectivitySymmetrically(tiles, size);

  const units: UnitPlacement[] = [
    { type: 'commander', faction: 'player', col: 1, row: size - 2 },
    { type: 'swordsman', faction: 'player', col: 2, row: size - 3 },
    { type: 'archer', faction: 'player', col: 1, row: size - 3 },
    { type: 'commander', faction: 'enemy', col: size - 2, row: 1 },
    { type: 'swordsman', faction: 'enemy', col: size - 3, row: 2 },
    { type: 'archer', faction: 'enemy', col: size - 2, row: 2 },
  ];

  return { width: size, height: size, tiles, units };
}
