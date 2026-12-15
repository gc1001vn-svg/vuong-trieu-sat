import {
  MAX_FIELD_STRUCTURES,
  STRUCTURE_CONFIG,
  TERRAIN_CONFIG,
  UNIT_CONFIG,
  UPGRADE_BARRACKS_GOLD,
  UPGRADE_BARRACKS_MANA,
  UPGRADE_VILLAGE_GOLD,
  WOOD_BRIDGE_COST,
} from './constants';
import { checkDestroyFortsWin } from './morale';
import { CARDINAL_DIRS, getStructureAt, getUnitAt, inBounds, manhattan } from './pathfinding';
import type {
  ArmoryState,
  BattleState,
  BuildAction,
  BuildOption,
  Coord,
  Faction,
  StructureType,
  UnitState,
} from './types';

export function countFieldStructures(state: BattleState, faction: Faction): number {
  return state.structures.filter(
    (s) => s.hp > 0 && s.owner === faction && STRUCTURE_CONFIG[s.type].countsTowardCap,
  ).length;
}

export function getFieldStructureCost(type: Exclude<StructureType, 'stone_wall'>, armory: ArmoryState): number {
  const base = STRUCTURE_CONFIG[type].goldCost;
  return armory.infantry >= 2 ? Math.round(base * 0.8) : base;
}

export function canCaptureTile(state: BattleState, unitId: string): boolean {
  const unit = state.units.find((u) => u.id === unitId && u.hp > 0);
  if (!unit || unit.acted) return false;
  if (!UNIT_CONFIG[unit.type].canCapture) return false;
  const tile = state.tiles[unit.row][unit.col];
  const tCfg = TERRAIN_CONFIG[tile.type];
  return tCfg.capturable && tile.owner !== unit.faction;
}

export function applyXpAndRank(unit: UnitState, xpGain: number): { unit: UnitState; promoted: boolean } {
  const nextXp = unit.xp + xpGain;
  let nextRank = unit.rank;
  let nextHp = unit.hp;
  let promoted = false;

  if (nextRank === 0 && nextXp >= 100) {
    nextRank = 1;
    nextHp = Math.min(unit.maxHp, nextHp + 2);
    promoted = true;
  }
  if (nextRank === 1 && nextXp >= 250) {
    nextRank = 2;
    nextHp = Math.min(unit.maxHp, nextHp + 3);
    promoted = true;
  }

  return {
    unit: { ...unit, xp: nextXp, rank: nextRank, hp: nextHp },
    promoted,
  };
}

function clampMorale(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

export function executeCapture(
  state: BattleState,
  unitId: string,
): { state: BattleState; captured: boolean; remainingCp: number } {
  if (!canCaptureTile(state, unitId)) {
    return { state, captured: false, remainingCp: 0 };
  }

  const next: BattleState = structuredClone(state);
  const unit = next.units.find((u) => u.id === unitId)!;
  const tile = next.tiles[unit.row][unit.col];
  const captureBonus = next.armory[unit.faction].infantry >= 2 ? 2 : 0;
  const power = unit.hp + captureBonus;

  tile.capturePoints = Math.max(0, tile.capturePoints - power);
  tile.capturingUnitId = unit.id;
  unit.acted = true;
  unit.moved = true;
  next.undoSnapshot = null;

  const { unit: leveled } = applyXpAndRank(unit, 30);
  Object.assign(unit, leveled);
  if (unit.type === 'commander' && unit.faction === 'player') {
    next.playerCommanderXpEarned += 30;
  }

  let captured = false;
  if (tile.capturePoints <= 0) {
    captured = true;
    const prevOwner = tile.owner;
    tile.owner = unit.faction;
    tile.capturePoints = tile.maxCapturePoints;
    tile.capturingUnitId = null;

    // Morale ripple on capture: +15 self, +8 adjacent allies, -12 adjacent enemies
    unit.morale = clampMorale(unit.morale + 15);
    for (const other of next.units) {
      if (other.id === unit.id || other.hp <= 0) continue;
      if (manhattan(other, unit) === 1) {
        if (other.faction === unit.faction) {
          other.morale = clampMorale(other.morale + 8);
        } else {
          other.morale = clampMorale(other.morale - 12);
        }
      }
    }

    if (tile.type === 'citadel' && prevOwner !== unit.faction) {
      next.winner = unit.faction;
      next.winReason = 'citadel_captured';
    } else if (unit.faction === 'player') {
      checkDestroyFortsWin(next);
    }
  }

  return { state: next, captured, remainingCp: tile.capturePoints };
}

export function getBuildableOptions(state: BattleState, unitId: string): BuildOption[] {
  const unit = state.units.find((u) => u.id === unitId && u.hp > 0);
  if (!unit || unit.acted || !UNIT_CONFIG[unit.type].canCapture) return [];

  const faction = unit.faction;
  const armory = state.armory[faction];
  const gold = state.gold[faction];
  const mana = state.mana[faction];
  const currentCap = countFieldStructures(state, faction);
  const atCap = currentCap >= MAX_FIELD_STRUCTURES;
  const allowedByMission = state.unlocks.structures;

  const adjacentCoords: Coord[] = [];
  for (const d of CARDINAL_DIRS) {
    const nc = unit.col + d.col;
    const nr = unit.row + d.row;
    if (inBounds(state, nc, nr)) adjacentCoords.push({ col: nc, row: nr });
  }

  const options: BuildOption[] = [];

  const fieldTypes: Array<Exclude<StructureType, 'stone_wall'>> = [
    'barricade',
    'watchtower',
    'field_forge',
  ];

  for (const sType of fieldTypes) {
    if (!allowedByMission.includes(sType)) continue;
    const cfg = STRUCTURE_CONFIG[sType];
    const targets = adjacentCoords.filter((c) => {
      const tile = state.tiles[c.row][c.col];
      if (!cfg.allowedTiles.includes(tile.type)) return false;
      if (getStructureAt(state, c.col, c.row)) return false;
      if (getUnitAt(state, c.col, c.row)) return false;
      return true;
    });
    if (targets.length === 0) continue;

    const cost = getFieldStructureCost(sType, armory);
    let blockedReason: string | undefined;
    if (atCap) {
      blockedReason = `Đã đạt giới hạn ${MAX_FIELD_STRUCTURES} công trình (hãy tháo dỡ công trình cũ).`;
    } else if (gold < cost) {
      blockedReason = `Cần ${cost} Vàng.`;
    }

    options.push({
      kind: sType,
      label: cfg.name,
      description: cfg.description,
      goldCost: cost,
      manaCost: 0,
      targets,
      canAfford: !atCap && gold >= cost,
      blockedReason,
    });
  }

  // Wood bridge on adjacent river
  if (allowedByMission.includes('wood_bridge')) {
    const riverTargets = adjacentCoords.filter((c) => {
      const tile = state.tiles[c.row][c.col];
      return tile.type === 'river' && !getStructureAt(state, c.col, c.row);
    });
    if (riverTargets.length > 0) {
      options.push({
        kind: 'wood_bridge',
        label: 'Cầu Gỗ',
        description: 'Bắc cầu vĩnh viễn qua ô sông liền kề (cả 2 phe qua được).',
        goldCost: WOOD_BRIDGE_COST,
        manaCost: 0,
        targets: riverTargets,
        canAfford: gold >= WOOD_BRIDGE_COST,
        blockedReason: gold < WOOD_BRIDGE_COST ? `Cần ${WOOD_BRIDGE_COST} Vàng.` : undefined,
      });
    }
  }

  // Upgrade current tile if standing on own village or barracks
  const currentTile = state.tiles[unit.row][unit.col];
  if (
    allowedByMission.includes('upgrade_village') &&
    currentTile.type === 'village' &&
    currentTile.owner === faction
  ) {
    options.push({
      kind: 'upgrade_village',
      label: 'Nâng Thị Trấn Kiên Cố',
      description: '+160 Vàng/lượt, hồi +3 HP, Thủ +35%, 30 CP.',
      goldCost: UPGRADE_VILLAGE_GOLD,
      manaCost: 0,
      targets: [{ col: unit.col, row: unit.row }],
      canAfford: gold >= UPGRADE_VILLAGE_GOLD,
      blockedReason: gold < UPGRADE_VILLAGE_GOLD ? `Cần ${UPGRADE_VILLAGE_GOLD} Vàng.` : undefined,
    });
  }

  if (
    allowedByMission.includes('upgrade_barracks') &&
    currentTile.type === 'barracks' &&
    currentTile.owner === faction
  ) {
    const ok = gold >= UPGRADE_BARRACKS_GOLD && mana >= UPGRADE_BARRACKS_MANA;
    options.push({
      kind: 'upgrade_barracks',
      label: 'Nâng Pháo Đài Chiến Tranh',
      description: 'Quân mới có +40 XP & 85 Sĩ Khí, tự bắn 3 DMG tầm 1–2 ô.',
      goldCost: UPGRADE_BARRACKS_GOLD,
      manaCost: UPGRADE_BARRACKS_MANA,
      targets: [{ col: unit.col, row: unit.row }],
      canAfford: ok,
      blockedReason: !ok ? `Cần ${UPGRADE_BARRACKS_GOLD} Vàng & ${UPGRADE_BARRACKS_MANA} Ma Tinh.` : undefined,
    });
  }

  return options;
}

export function executeBuild(state: BattleState, unitId: string, action: BuildAction): BattleState {
  const options = getBuildableOptions(state, unitId);
  const opt = options.find((o) => o.kind === action.kind);
  if (!opt || !opt.canAfford) return state;
  const validTarget = opt.targets.some(
    (t) => t.col === action.target.col && t.row === action.target.row,
  );
  if (!validTarget) return state;

  const next: BattleState = structuredClone(state);
  const unit = next.units.find((u) => u.id === unitId)!;
  const faction = unit.faction;
  const armory = next.armory[faction];

  next.gold[faction] -= opt.goldCost;
  next.mana[faction] -= opt.manaCost;

  if (action.kind === 'wood_bridge') {
    const t = next.tiles[action.target.row][action.target.col];
    t.type = 'bridge';
    t.owner = 'neutral';
    t.capturePoints = 0;
    t.maxCapturePoints = 0;
  } else if (action.kind === 'upgrade_village') {
    const t = next.tiles[action.target.row][action.target.col];
    t.type = 'fortified_village';
    t.capturePoints = TERRAIN_CONFIG.fortified_village.capturePoints;
    t.maxCapturePoints = TERRAIN_CONFIG.fortified_village.capturePoints;
  } else if (action.kind === 'upgrade_barracks') {
    const t = next.tiles[action.target.row][action.target.col];
    t.type = 'war_fortress';
    t.capturePoints = TERRAIN_CONFIG.war_fortress.capturePoints;
    t.maxCapturePoints = TERRAIN_CONFIG.war_fortress.capturePoints;
  } else {
    const cfg = STRUCTURE_CONFIG[action.kind];
    const bonusHp =
      armory.economy >= 3 && (action.kind === 'watchtower' || action.kind === 'field_forge') ? 4 : 0;
    const id = `struct_${next.nextEntityId++}`;
    next.structures.push({
      id,
      type: action.kind,
      owner: faction,
      col: action.target.col,
      row: action.target.row,
      hp: cfg.hp + bonusHp,
      maxHp: cfg.hp + bonusHp,
      def: cfg.def,
      turnsRemaining: null,
    });
  }

  unit.acted = true;
  unit.moved = true;
  next.undoSnapshot = null;

  const { unit: leveled } = applyXpAndRank(unit, 30);
  Object.assign(unit, leveled);
  if (unit.type === 'commander' && unit.faction === 'player') {
    next.playerCommanderXpEarned += 30;
  }

  return next;
}

export function executeDismantle(state: BattleState, coord: Coord): BattleState {
  const structure = getStructureAt(state, coord.col, coord.row);
  if (!structure) return state;
  if (structure.owner !== state.currentFaction) return state;
  if (structure.type === 'stone_wall') return state;
  if (getUnitAt(state, coord.col, coord.row)) return state; // must be empty

  const next: BattleState = structuredClone(state);
  next.structures = next.structures.filter((s) => s.id !== structure.id);
  return next;
}
