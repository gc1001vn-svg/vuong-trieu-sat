import { STRUCTURE_CONFIG, TERRAIN_CONFIG, UNIT_CONFIG } from './constants';
import type { ArmoryState, BattleState, Coord, StructureState, TileState, UnitState } from './types';

export const CARDINAL_DIRS: readonly Coord[] = [
  { col: 0, row: -1 },
  { col: 1, row: 0 },
  { col: 0, row: 1 },
  { col: -1, row: 0 },
];

export function coordKey(c: Coord): string {
  return `${c.col},${c.row}`;
}

export function manhattan(a: Coord, b: Coord): number {
  return Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
}

export function inBounds(state: Pick<BattleState, 'width' | 'height'>, col: number, row: number): boolean {
  return col >= 0 && col < state.width && row >= 0 && row < state.height;
}

export function getUnitAt(state: BattleState, col: number, row: number): UnitState | undefined {
  return state.units.find((u) => u.hp > 0 && u.col === col && u.row === row);
}

export function getStructureAt(state: BattleState, col: number, row: number): StructureState | undefined {
  return state.structures.find((s) => s.hp > 0 && s.col === col && s.row === row);
}

export function getMoveCost(tile: TileState, unit: UnitState, armory: ArmoryState): number {
  const unitCfg = UNIT_CONFIG[unit.type];
  const terrainCfg = TERRAIN_CONFIG[tile.type];
  let cost = terrainCfg.moveCost[unitCfg.moveClass];
  if (unit.type === 'cavalry' && tile.type === 'forest' && armory.cavalry >= 2) {
    cost = 2;
  }
  return cost;
}

export function canPassTile(state: BattleState, unit: UnitState, col: number, row: number): boolean {
  if (!inBounds(state, col, row)) return false;
  const tile = state.tiles[row][col];
  const cost = getMoveCost(tile, unit, state.armory[unit.faction]);
  if (!Number.isFinite(cost)) return false;

  const occupant = getUnitAt(state, col, row);
  if (occupant && occupant.faction !== unit.faction) return false;

  const structure = getStructureAt(state, col, row);
  if (structure) {
    const sCfg = STRUCTURE_CONFIG[structure.type];
    const isAlly = structure.owner === unit.faction;
    if (isAlly && !sCfg.allyPassable) return false;
    if (!isAlly && !sCfg.enemyPassable) return false;
  }
  return true;
}

export function canStopOnTile(state: BattleState, unit: UnitState, col: number, row: number): boolean {
  if (col === unit.col && row === unit.row) return true;
  if (!canPassTile(state, unit, col, row)) return false;
  const occupant = getUnitAt(state, col, row);
  if (occupant && occupant.id !== unit.id) return false;
  return true;
}

export function getEffectiveMove(unit: UnitState): number {
  return Math.max(1, unit.move + unit.moveBuffBonus);
}

/**
 * Dijkstra reachability map: coordKey -> remaining move cost spent.
 * Only contains tiles the unit can legally STOP on (excluding its starting tile? Includes start with cost 0).
 */
export function getReachableTiles(state: BattleState, unitId: string): Map<string, number> {
  const unit = state.units.find((u) => u.id === unitId && u.hp > 0);
  const stoppable = new Map<string, number>();
  if (!unit) return stoppable;

  const maxMove = getEffectiveMove(unit);
  const startKey = coordKey({ col: unit.col, row: unit.row });
  const bestCost = new Map<string, number>([[startKey, 0]]);
  stoppable.set(startKey, 0);

  const queue: Array<{ col: number; row: number; cost: number }> = [
    { col: unit.col, row: unit.row, cost: 0 },
  ];

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift()!;
    const curKey = coordKey(cur);
    if (cur.cost > (bestCost.get(curKey) ?? Infinity)) continue;

    for (const d of CARDINAL_DIRS) {
      const nc = cur.col + d.col;
      const nr = cur.row + d.row;
      if (!canPassTile(state, unit, nc, nr)) continue;

      const stepCost = getMoveCost(state.tiles[nr][nc], unit, state.armory[unit.faction]);
      const nextCost = cur.cost + stepCost;
      if (nextCost > maxMove) continue;

      const nKey = coordKey({ col: nc, row: nr });
      if (nextCost < (bestCost.get(nKey) ?? Infinity)) {
        bestCost.set(nKey, nextCost);
        queue.push({ col: nc, row: nr, cost: nextCost });
        if (canStopOnTile(state, unit, nc, nr)) {
          stoppable.set(nKey, nextCost);
        }
      }
    }
  }

  return stoppable;
}

export function findShortestPath(state: BattleState, unitId: string, dest: Coord): Coord[] | null {
  const unit = state.units.find((u) => u.id === unitId && u.hp > 0);
  if (!unit) return null;
  if (unit.col === dest.col && unit.row === dest.row) return [{ col: unit.col, row: unit.row }];
  if (!canStopOnTile(state, unit, dest.col, dest.row)) return null;

  const maxMove = getEffectiveMove(unit);
  const startKey = coordKey({ col: unit.col, row: unit.row });
  const destKey = coordKey(dest);

  const gScore = new Map<string, number>([[startKey, 0]]);
  const cameFrom = new Map<string, Coord>();
  const open: Array<{ col: number; row: number; f: number; g: number }> = [
    { col: unit.col, row: unit.row, g: 0, f: manhattan(unit, dest) },
  ];

  while (open.length > 0) {
    open.sort((a, b) => a.f - b.f);
    const cur = open.shift()!;
    const curKey = coordKey(cur);
    if (curKey === destKey) {
      const path: Coord[] = [{ col: dest.col, row: dest.row }];
      let k = destKey;
      while (cameFrom.has(k)) {
        const prev = cameFrom.get(k)!;
        path.unshift(prev);
        k = coordKey(prev);
      }
      return path;
    }

    if (cur.g > (gScore.get(curKey) ?? Infinity)) continue;

    for (const d of CARDINAL_DIRS) {
      const nc = cur.col + d.col;
      const nr = cur.row + d.row;
      if (!canPassTile(state, unit, nc, nr)) continue;

      const step = getMoveCost(state.tiles[nr][nc], unit, state.armory[unit.faction]);
      const tentativeG = cur.g + step;
      if (tentativeG > maxMove) continue;

      const nKey = coordKey({ col: nc, row: nr });
      if (tentativeG < (gScore.get(nKey) ?? Infinity)) {
        gScore.set(nKey, tentativeG);
        cameFrom.set(nKey, { col: cur.col, row: cur.row });
        open.push({
          col: nc,
          row: nr,
          g: tentativeG,
          f: tentativeG + manhattan({ col: nc, row: nr }, dest),
        });
      }
    }
  }

  return null;
}

export function getAttackableCoords(
  state: BattleState,
  unit: UnitState,
  fromPos?: Coord,
): Coord[] {
  const cfg = UNIT_CONFIG[unit.type];
  const origin = fromPos ?? { col: unit.col, row: unit.row };
  const movedThisTurn = fromPos ? (fromPos.col !== unit.col || fromPos.row !== unit.row) : unit.moved;
  if (!cfg.canMoveAndAttack && movedThisTurn) return [];

  const targets: Coord[] = [];
  for (let row = 0; row < state.height; row++) {
    for (let col = 0; col < state.width; col++) {
      const dist = manhattan(origin, { col, row });
      if (dist < cfg.minRange || dist > cfg.maxRange) continue;
      const enemyUnit = getUnitAt(state, col, row);
      if (enemyUnit && enemyUnit.faction !== unit.faction) {
        targets.push({ col, row });
        continue;
      }
      const enemyStruct = getStructureAt(state, col, row);
      if (enemyStruct && enemyStruct.owner !== unit.faction) {
        targets.push({ col, row });
      }
    }
  }
  return targets;
}
