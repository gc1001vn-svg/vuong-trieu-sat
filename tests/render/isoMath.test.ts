import { describe, it, expect } from 'vitest';
import {
  TILE_W,
  TILE_H,
  getTileElevation,
  gridToIso,
  isoToScreen,
  screenToGrid,
  type IsoCamera,
} from '../../src/render/isoMath';
import { makeTile } from '../engine/testHelpers';
import type { TileState, TileType } from '../../src/engine/types';

describe('Isometric 2.5D Math & Elevated Diamond Hit-Testing (Review Focus #1)', () => {
  it('roundtrips every tile on a 12x12 mixed-elevation board across zooms and pans', () => {
    const types: TileType[] = ['plains', 'forest', 'hill', 'mountain', 'river', 'citadel', 'bridge'];
    const width = 12;
    const height = 12;
    const tiles: TileState[][] = [];
    for (let r = 0; r < height; r++) {
      const row: TileState[] = [];
      for (let c = 0; c < width; c++) {
        row.push(makeTile(c, r, types[(r * 5 + c * 3) % types.length], 'neutral'));
      }
      tiles.push(row);
    }

    expect(TILE_W).toBe(88);
    expect(TILE_H).toBe(44);

    const cameras: IsoCamera[] = [
      { x: 0, y: 200, zoom: 0.65 },
      { x: -120, y: 260, zoom: 1.0 },
      { x: 95, y: 180, zoom: 1.6 },
    ];
    const vpW = 390;
    const vpH = 844;

    for (const cam of cameras) {
      for (let r = 0; r < height; r++) {
        for (let c = 0; c < width; c++) {
          const elev = getTileElevation(tiles[r][c]);
          const iso = gridToIso(c, r, elev);
          const scr = isoToScreen(iso.x, iso.y, cam, vpW, vpH);
          const picked = screenToGrid(scr.x, scr.y, cam, tiles, vpW, vpH);
          expect(picked).toEqual({ col: c, row: r });

          // Also verify slightly off-center tap within top diamond hits the exact same tile
          const offScr = isoToScreen(iso.x + 8, iso.y - 3, cam, vpW, vpH);
          const offPicked = screenToGrid(offScr.x, offScr.y, cam, tiles, vpW, vpH);
          expect(offPicked).toEqual({ col: c, row: r });
        }
      }

      // Clicks clearly outside the board slab return null
      expect(screenToGrid(-500, -500, cam, tiles, vpW, vpH)).toBeNull();
      expect(screenToGrid(2500, 2500, cam, tiles, vpW, vpH)).toBeNull();
    }
  });
});
