import { describe, it, expect } from 'vitest';
import { CAMPAIGN_MISSIONS, getMissionUnlocks } from '../../src/engine/maps/campaignMaps';
import { generateSkirmishMap } from '../../src/engine/maps/skirmishGenerator';
import { TERRAIN_CONFIG } from '../../src/engine/constants';
import { CARDINAL_DIRS, coordKey } from '../../src/engine/pathfinding';
import type { Coord, SkirmishBiome, TileState } from '../../src/engine/types';

function checkInfantryBfsConnectivity(tiles: TileState[][], width: number, height: number): boolean {
  const passable = (col: number, row: number) =>
    Number.isFinite(TERRAIN_CONFIG[tiles[row][col].type].moveCost.infantry);

  let start: Coord | null = null;
  const required: Coord[] = [];

  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const t = tiles[r][c];
      if (t.type === 'citadel' && t.owner === 'player') {
        start = { col: c, row: r };
      }
      if (TERRAIN_CONFIG[t.type].capturable) {
        required.push({ col: c, row: r });
      }
    }
  }

  if (!start) return false;
  const visited = new Set<string>([coordKey(start)]);
  const queue: Coord[] = [start];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const d of CARDINAL_DIRS) {
      const nc = cur.col + d.col;
      const nr = cur.row + d.row;
      if (nc < 0 || nc >= width || nr < 0 || nr >= height) continue;
      if (!passable(nc, nr)) continue;
      const k = coordKey({ col: nc, row: nr });
      if (!visited.has(k)) {
        visited.add(k);
        queue.push({ col: nc, row: nr });
      }
    }
  }

  return required.every((req) => visited.has(coordKey(req)));
}

describe('Campaign Maps (10 Missions)', () => {
  it('defines 10 valid missions from 8x8 to 12x12 with citadels, commanders, shrines, and BFS connectivity', () => {
    expect(CAMPAIGN_MISSIONS).toHaveLength(10);

    for (let i = 0; i < 10; i++) {
      const m = CAMPAIGN_MISSIONS[i];
      expect(m.index).toBe(i);
      expect(m.width).toBeGreaterThanOrEqual(8);
      expect(m.width).toBeLessThanOrEqual(12);
      expect(m.height).toBeGreaterThanOrEqual(8);
      expect(m.height).toBeLessThanOrEqual(12);
      expect(m.briefing.length).toBeGreaterThan(10);

      let playerCitadels = 0;
      let enemyCitadels = 0;
      let crystalShrines = 0;

      for (let r = 0; r < m.height; r++) {
        for (let c = 0; c < m.width; c++) {
          const tile = m.tiles[r][c];
          if (tile.type === 'citadel' && tile.owner === 'player') playerCitadels++;
          if (tile.type === 'citadel' && tile.owner === 'enemy') enemyCitadels++;
          if (tile.type === 'crystal_shrine') crystalShrines++;
        }
      }

      expect(playerCitadels).toBe(1);
      expect(enemyCitadels).toBe(1);
      expect(crystalShrines).toBeGreaterThanOrEqual(1);

      const playerCmds = m.units.filter((u) => u.faction === 'player' && u.type === 'commander');
      const enemyCmds = m.units.filter((u) => u.faction === 'enemy' && u.type === 'commander');
      expect(playerCmds).toHaveLength(1);
      expect(enemyCmds).toHaveLength(1);

      // Verify pre-placed structures sit on allowedTiles and never overlap impassable units or duplicate tiles
      const structKeys = new Set<string>();
      for (const s of m.structures) {
        const key = `${s.col},${s.row}`;
        expect(structKeys.has(key), `M${i + 1} duplicate structure at ${key}`).toBe(false);
        structKeys.add(key);

        const tile = m.tiles[s.row][s.col];
        expect(
          TERRAIN_CONFIG[tile.type].capturable,
          `M${i + 1} structure ${s.type} placed on capturable tile ${tile.type} at ${key}`,
        ).toBe(false);

        const allowed =
          s.type === 'barricade'
            ? ['plains', 'road', 'bridge']
            : ['plains', 'hill'];
        expect(
          allowed.includes(tile.type),
          `M${i + 1} structure ${s.type} invalid tile ${tile.type} at ${key}`,
        ).toBe(true);

        const unitOnTile = m.units.find((u) => u.col === s.col && u.row === s.row);
        if (unitOnTile) {
          expect(s.type, `M${i + 1} unit ${unitOnTile.type} overlaps impassable ${s.type} at ${key}`).toBe(
            'barricade',
          );
          expect(unitOnTile.faction).toBe(s.owner);
        }
      }

      expect(checkInfantryBfsConnectivity(m.tiles, m.width, m.height)).toBe(true);
    }
  });

  it('unlocks units, spells, and AI capabilities progressively across missions', () => {
    const u0 = getMissionUnlocks(0);
    expect(u0.units).toEqual(['commander', 'swordsman', 'archer']);
    expect(u0.spells).toEqual(['fortify_will']);
    expect(u0.aiStructures).toEqual(['barricade']);

    const u1 = getMissionUnlocks(1);
    expect(u1.units).toContain('spearman');
    expect(u1.units).toContain('cavalry');
    expect(u1.spells).toContain('stone_wall');

    const u9 = getMissionUnlocks(9);
    expect(u9.units).toHaveLength(7);
    expect(u9.spells).toHaveLength(5);
    expect(u9.aiCanBuild).toBe(true);
    expect(u9.aiCanUpgrade).toBe(true);
  });
});

describe('Symmetric Skirmish Generator', () => {
  it('generates 180-degree symmetric, BFS-connected maps across sizes, biomes, and 20 seeds', () => {
    const sizes: Array<8 | 10 | 12> = [8, 10, 12];
    const biomes: SkirmishBiome[] = ['plains', 'mountain', 'river', 'mixed'];

    let seedCounter = 1;
    for (const size of sizes) {
      for (const biome of biomes) {
        const seed = seedCounter * 97 + 13;
        seedCounter++;
        const gen = generateSkirmishMap(size, biome, seed);
        expect(gen.width).toBe(size);
        expect(gen.height).toBe(size);

        // Verify 180-degree point symmetry
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            const t1 = gen.tiles[r][c];
            const t2 = gen.tiles[size - 1 - r][size - 1 - c];
            expect(t1.type).toBe(t2.type);
            if (t1.owner === 'player') expect(t2.owner).toBe('enemy');
            else if (t1.owner === 'enemy') expect(t2.owner).toBe('player');
            else expect(t2.owner).toBe('neutral');
          }
        }

        expect(checkInfantryBfsConnectivity(gen.tiles, size, size)).toBe(true);
      }
    }

    // Check 20 random seeds on mixed 10x10
    for (let s = 1; s <= 20; s++) {
      const gen = generateSkirmishMap(10, 'mixed', s * 1337);
      expect(checkInfantryBfsConnectivity(gen.tiles, 10, 10)).toBe(true);
    }
  });
});
