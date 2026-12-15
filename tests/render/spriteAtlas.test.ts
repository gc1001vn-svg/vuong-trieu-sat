import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { SPRITE_MANIFEST, getUnitSpriteKey, getBuildingSpriteKey, getStructureSpriteKey } from '../../src/render/spriteAtlas';
import type { Faction, StructureType, UnitType } from '../../src/engine/types';

const PUBLIC_DIR = join(process.cwd(), 'public');

describe('SpriteAtlas & Style-3 Asset Pack', () => {
  it('maps every UnitType x Faction, renderable building/terrain, structure, and portrait', () => {
    const factions: Faction[] = ['player', 'enemy'];
    const units: UnitType[] = [
      'commander',
      'swordsman',
      'spearman',
      'archer',
      'cavalry',
      'mage',
      'catapult',
    ];
    for (const f of factions) {
      for (const u of units) {
        const key = getUnitSpriteKey(f, u);
        expect(SPRITE_MANIFEST[key]).toBeDefined();
      }
    }

    const structures: StructureType[] = ['barricade', 'watchtower', 'field_forge', 'stone_wall'];
    for (const s of structures) {
      expect(SPRITE_MANIFEST[getStructureSpriteKey(s)]).toBeDefined();
    }

    expect(SPRITE_MANIFEST[getBuildingSpriteKey('citadel', 'player')!]).toBeDefined();
    expect(SPRITE_MANIFEST[getBuildingSpriteKey('citadel', 'enemy')!]).toBeDefined();
    expect(SPRITE_MANIFEST[getBuildingSpriteKey('village', 'neutral')!]).toBeDefined();
    expect(SPRITE_MANIFEST[getBuildingSpriteKey('fortified_village', 'player')!]).toBeDefined();
    expect(SPRITE_MANIFEST[getBuildingSpriteKey('barracks', 'enemy')!]).toBeDefined();
    expect(SPRITE_MANIFEST[getBuildingSpriteKey('war_fortress', 'player')!]).toBeDefined();
    expect(SPRITE_MANIFEST[getBuildingSpriteKey('crystal_shrine', 'neutral')!]).toBeDefined();
    expect(SPRITE_MANIFEST.portrait_player).toBeDefined();
    expect(SPRITE_MANIFEST.portrait_enemy).toBeDefined();
  });

  it('verifies all referenced sprite files exist on disk and total sprite pack is under 3.5 MB', () => {
    for (const relPath of Object.values(SPRITE_MANIFEST)) {
      const cleanRel = relPath.replace(/^\.\//, '');
      const absPath = join(PUBLIC_DIR, cleanRel);
      expect(existsSync(absPath), `Missing sprite file: ${absPath}`).toBe(true);
    }

    const spritesDir = join(PUBLIC_DIR, 'assets', 'sprites');
    const files = readdirSync(spritesDir);
    let totalBytes = 0;
    for (const f of files) {
      totalBytes += statSync(join(spritesDir, f)).size;
    }
    expect(totalBytes).toBeLessThan(3.5 * 1024 * 1024);
  });
});
