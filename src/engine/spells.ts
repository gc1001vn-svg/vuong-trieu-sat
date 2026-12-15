import { COMMANDER_SKILL_CONFIG, SPELL_CONFIG, STRUCTURE_CONFIG } from './constants';
import { checkDestroyFortsWin, clampMorale } from './morale';
import { getStructureAt, getUnitAt, inBounds, manhattan } from './pathfinding';
import type {
  ArmoryState,
  BattleState,
  CommanderSkillId,
  Coord,
  Faction,
  SpellId,
} from './types';

export function getSpellCost(spellId: SpellId, armory: ArmoryState): number {
  const base = SPELL_CONFIG[spellId].manaCost;
  return armory.magic >= 2 ? Math.max(10, base - 10) : base;
}

export function getValidSpellTargets(
  state: BattleState,
  spellId: SpellId,
  faction: Faction,
): Coord[] {
  const coords: Coord[] = [];

  if (spellId === 'revival_horn') {
    const cmd = state.units.find((u) => u.hp > 0 && u.faction === faction && u.type === 'commander');
    return cmd ? [{ col: cmd.col, row: cmd.row }] : [];
  }

  if (spellId === 'stone_wall') {
    const allowed = STRUCTURE_CONFIG.stone_wall.allowedTiles;
    for (let r = 0; r < state.height; r++) {
      for (let c = 0; c < state.width; c++) {
        const tile = state.tiles[r][c];
        if (!allowed.includes(tile.type)) continue;
        if (getUnitAt(state, c, r) || getStructureAt(state, c, r)) continue;
        coords.push({ col: c, row: r });
      }
    }
    return coords;
  }

  for (let r = 0; r < state.height; r++) {
    for (let c = 0; c < state.width; c++) {
      coords.push({ col: c, row: r });
    }
  }
  return coords;
}

function get3x3Coords(state: BattleState, center: Coord): Coord[] {
  const out: Coord[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const nc = center.col + dc;
      const nr = center.row + dr;
      if (inBounds(state, nc, nr)) out.push({ col: nc, row: nr });
    }
  }
  return out;
}

function getCrossCoords(state: BattleState, center: Coord): Coord[] {
  const deltas = [
    { col: 0, row: 0 },
    { col: 0, row: -1 },
    { col: 1, row: 0 },
    { col: 0, row: 1 },
    { col: -1, row: 0 },
  ];
  return deltas
    .map((d) => ({ col: center.col + d.col, row: center.row + d.row }))
    .filter((c) => inBounds(state, c.col, c.row));
}

export function castSpell(
  state: BattleState,
  spellId: SpellId,
  target: Coord,
): { state: BattleState; affectedCoords: Coord[] } {
  const faction = state.currentFaction;
  if (state.winner || state.spellUsedThisTurn[faction]) {
    return { state, affectedCoords: [] };
  }
  const allowedSpells = faction === 'enemy' ? state.unlocks.aiSpells : state.unlocks.spells;
  if (!allowedSpells.includes(spellId)) {
    return { state, affectedCoords: [] };
  }

  const cost = getSpellCost(spellId, state.armory[faction]);
  if (state.mana[faction] < cost) {
    return { state, affectedCoords: [] };
  }

  const valid = getValidSpellTargets(state, spellId, faction);
  if (
    spellId !== 'revival_horn' &&
    !valid.some((v) => v.col === target.col && v.row === target.row)
  ) {
    return { state, affectedCoords: [] };
  }

  const next: BattleState = structuredClone(state);
  next.mana[faction] -= cost;
  next.spellUsedThisTurn[faction] = true;
  next.undoSnapshot = null;

  let affectedCoords: Coord[] = [];

  if (spellId === 'fortify_will') {
    affectedCoords = getCrossCoords(next, target);
    for (const c of affectedCoords) {
      const u = getUnitAt(next, c.col, c.row);
      if (u && u.faction === faction) {
        u.atkBuffBonus += 0.25;
        u.morale = clampMorale(u.morale + 20);
      }
    }
  } else if (spellId === 'stone_wall') {
    affectedCoords = [target];
    const cfg = STRUCTURE_CONFIG.stone_wall;
    next.structures.push({
      id: `struct_${next.nextEntityId++}`,
      type: 'stone_wall',
      owner: faction,
      col: target.col,
      row: target.row,
      hp: cfg.hp,
      maxHp: cfg.hp,
      def: cfg.def,
      turnsRemaining: 3,
    });
  } else if (spellId === 'meteor_rain') {
    affectedCoords = get3x3Coords(next, target);
    for (const c of affectedCoords) {
      const tile = next.tiles[c.row][c.col];
      if (tile.type !== 'river' && tile.type !== 'mountain' && tile.type !== 'citadel') {
        tile.hazard = 'fire';
        tile.hazardTurns = 2;
      }
      // Hits BOTH enemy unit AND enemy structure on shared tile (Review Focus #2)
      const u = getUnitAt(next, c.col, c.row);
      if (u && u.faction !== faction) {
        const minHp = u.type === 'commander' ? 1 : 0;
        u.hp = Math.max(minHp, u.hp - 4);
        if (u.hp <= 0) {
          if (u.faction === 'player') next.playerLosses += 1;
          else next.enemyLosses += 1;
          if (tile.capturingUnitId === u.id) {
            tile.capturePoints = tile.maxCapturePoints;
            tile.capturingUnitId = null;
          }
        }
      }
      const s = getStructureAt(next, c.col, c.row);
      if (s && s.owner !== faction) {
        s.hp = Math.max(0, s.hp - 4);
      }
    }
    next.units = next.units.filter((u) => u.hp > 0);
    next.structures = next.structures.filter((s) => s.hp > 0);
    if (faction === 'player') {
      checkDestroyFortsWin(next);
    }
  } else if (spellId === 'frost_storm') {
    affectedCoords = get3x3Coords(next, target);
    for (const c of affectedCoords) {
      const tile = next.tiles[c.row][c.col];
      if (tile.type !== 'river' && tile.type !== 'mountain' && tile.type !== 'citadel') {
        tile.hazard = 'ice';
        tile.hazardTurns = 2;
      }
      const u = getUnitAt(next, c.col, c.row);
      if (u && u.faction !== faction) {
        u.moveBuffBonus -= 2;
        u.morale = clampMorale(u.morale - 20);
      }
    }
  } else if (spellId === 'revival_horn') {
    const cmd = next.units.find((u) => u.hp > 0 && u.faction === faction && u.type === 'commander');
    if (cmd) {
      affectedCoords = get3x3Coords(next, { col: cmd.col, row: cmd.row });
      for (const c of affectedCoords) {
        const u = getUnitAt(next, c.col, c.row);
        if (u && u.faction === faction) {
          u.hp = Math.min(u.maxHp, u.hp + 4);
          u.morale = clampMorale(u.morale + 30);
        }
      }
    }
  }

  return { state: next, affectedCoords };
}

export function castCommanderSkill(
  state: BattleState,
  skillId: CommanderSkillId,
  target?: Coord,
): { state: BattleState; affectedCoords: Coord[] } {
  const faction = state.currentFaction;
  if (state.winner) return { state, affectedCoords: [] };

  const cfg = COMMANDER_SKILL_CONFIG[skillId];
  if (state.commanderLevel[faction] < cfg.unlockLevel) return { state, affectedCoords: [] };
  if (state.rage[faction] < cfg.rageCost) return { state, affectedCoords: [] };

  const cmd = state.units.find((u) => u.hp > 0 && u.faction === faction && u.type === 'commander');
  if (!cmd) return { state, affectedCoords: [] };

  if (skillId === 'royal_arrow_storm') {
    if (!target || !inBounds(state, target.col, target.row) || manhattan(cmd, target) > 5) {
      return { state, affectedCoords: [] };
    }
  }

  const next: BattleState = structuredClone(state);
  next.rage[faction] -= cfg.rageCost;
  next.undoSnapshot = null;

  let affectedCoords: Coord[] = [];

  if (skillId === 'charge_order') {
    for (const u of next.units) {
      if (u.hp > 0 && u.faction === faction && manhattan(u, cmd) <= 2) {
        u.atkBuffBonus += 0.2;
        u.moveBuffBonus += 1;
        affectedCoords.push({ col: u.col, row: u.row });
      }
    }
  } else if (skillId === 'rally_ranks') {
    for (const u of next.units) {
      if (u.hp > 0 && u.faction === faction && manhattan(u, cmd) <= 2) {
        u.hp = Math.min(u.maxHp, u.hp + 3);
        u.morale = clampMorale(u.morale + 15);
        affectedCoords.push({ col: u.col, row: u.row });
      }
    }
  } else if (skillId === 'royal_arrow_storm' && target) {
    affectedCoords = get3x3Coords(next, target);
    for (const c of affectedCoords) {
      const u = getUnitAt(next, c.col, c.row);
      if (u && u.faction !== faction) {
        const minHp = u.type === 'commander' ? 1 : 0;
        u.hp = Math.max(minHp, u.hp - 3);
        if (u.hp <= 0) {
          if (u.faction === 'player') next.playerLosses += 1;
          else next.enemyLosses += 1;
          const tile = next.tiles[u.row][u.col];
          if (tile.capturingUnitId === u.id) {
            tile.capturePoints = tile.maxCapturePoints;
            tile.capturingUnitId = null;
          }
        }
      }
    }
    next.units = next.units.filter((u) => u.hp > 0);
  }

  return { state: next, affectedCoords };
}
