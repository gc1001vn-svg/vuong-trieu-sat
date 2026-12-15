import { TERRAIN_CONFIG } from '../engine/constants';
import type { Coord, TileState } from '../engine/types';

export const TILE_W = 88;
export const TILE_H = 44;

export interface IsoCamera {
  x: number;
  y: number;
  zoom: number;
}

export function getTileElevation(tile: TileState): number {
  return TERRAIN_CONFIG[tile.type].elevation;
}

export function gridToIso(col: number, row: number, elevation = 0): { x: number; y: number } {
  return {
    x: (col - row) * (TILE_W / 2),
    y: (col + row) * (TILE_H / 2) - elevation,
  };
}

export function isoToScreen(
  isoX: number,
  isoY: number,
  camera: IsoCamera,
  viewportWidth: number,
  viewportHeight: number,
): { x: number; y: number } {
  return {
    x: (isoX - camera.x) * camera.zoom + viewportWidth / 2,
    y: (isoY - camera.y) * camera.zoom + viewportHeight / 2,
  };
}

export function screenToIso(
  sx: number,
  sy: number,
  camera: IsoCamera,
  viewportWidth: number,
  viewportHeight: number,
): { x: number; y: number } {
  return {
    x: (sx - viewportWidth / 2) / camera.zoom + camera.x,
    y: (sy - viewportHeight / 2) / camera.zoom + camera.y,
  };
}

export function screenToGrid(
  sx: number,
  sy: number,
  camera: IsoCamera,
  tiles: TileState[][],
  viewportWidth: number,
  viewportHeight: number,
): Coord | null {
  const height = tiles.length;
  if (height === 0) return null;
  const width = tiles[0].length;

  const { x: wx, y: wy } = screenToIso(sx, sy, camera, viewportWidth, viewportHeight);
  const hw = TILE_W / 2;
  const hh = TILE_H / 2;

  // Iterate strictly in reverse painter's order (highest col + row first)
  const maxSum = width - 1 + (height - 1);
  for (let sum = maxSum; sum >= 0; sum--) {
    const rMin = Math.max(0, sum - (width - 1));
    const rMax = Math.min(height - 1, sum);
    for (let row = rMax; row >= rMin; row--) {
      const col = sum - row;
      const tile = tiles[row][col];
      const elev = getTileElevation(tile);
      const center = gridToIso(col, row, elev);

      const dx = Math.abs(wx - center.x);
      const dy = Math.abs(wy - center.y);
      if (dx / hw + dy / hh <= 1.0001) {
        return { col, row };
      }

      // Also check extruded front cliff skirt (including 4px lip bordering sunken rivers)
      if (elev >= 0 && dx <= hw) {
        const lowerEdgeY = center.y + hh * (1 - dx / hw);
        const skirtBottomY = lowerEdgeY + Math.max(4, elev + 4);
        if (wy >= lowerEdgeY && wy <= skirtBottomY) {
          return { col, row };
        }
      }
    }
  }

  return null;
}
