import { MAX_MANA, MAX_RAGE, TERRAIN_CONFIG } from './constants';
import { getUnitAt, manhattan } from './pathfinding';
import type { BattleState, Faction, TurnStartEvent, UnitState } from './types';

export function clampMorale(val: number): number {
  return Math.max(0, Math.min(100, Math.round(val)));
}

export function getMoraleModifiers(morale: number): {
  atkMult: number;
  defBonus: number;
  tier: 'high' | 'normal' | 'panic';
} {
  if (morale >= 85) {
    return { atkMult: 1.15, defBonus: 0.1, tier: 'high' };
  }
  if (morale < 40) {
    return { atkMult: 0.8, defBonus: -0.15, tier: 'panic' };
  }
  return { atkMult: 1.0, defBonus: 0, tier: 'normal' };
}

export function applyMoraleDelta(unit: UnitState, delta: number): UnitState {
  return { ...unit, morale: clampMorale(unit.morale + delta) };
}

export function isEncircled(state: BattleState, unit: UnitState): boolean {
  let adjEnemies = 0;
  let adjAllies = 0;
  for (const other of state.units) {
    if (other.id === unit.id || other.hp <= 0) continue;
    if (manhattan(unit, other) === 1) {
      if (other.faction === unit.faction) adjAllies++;
      else adjEnemies++;
    }
  }
  return adjEnemies >= 2 && adjAllies === 0;
}

export function isNearCommanderOrForge(state: BattleState, unit: UnitState): boolean {
  const cmd = state.units.find(
    (u) => u.hp > 0 && u.faction === unit.faction && u.type === 'commander',
  );
  if (cmd && manhattan(unit, cmd) <= 2) return true;

  for (const s of state.structures) {
    if (s.hp > 0 && s.owner === unit.faction && s.type === 'field_forge') {
      if (manhattan(unit, s) <= 2) return true;
    }
  }
  return false;
}

export function isInSupply(state: BattleState, unit: UnitState): boolean {
  if (isNearCommanderOrForge(state, unit)) return true;
  for (let r = 0; r < state.height; r++) {
    for (let c = 0; c < state.width; c++) {
      const tile = state.tiles[r][c];
      if (tile.owner === unit.faction && TERRAIN_CONFIG[tile.type].capturable) {
        if (manhattan(unit, tile) <= 5) return true;
      }
    }
  }
  return false;
}

export function computeFactionIncome(
  state: BattleState,
  faction: Faction,
): { gold: number; mana: number } {
  let gold = 0;
  let mana = 0;
  const armory = state.armory[faction];
  for (let r = 0; r < state.height; r++) {
    for (let c = 0; c < state.width; c++) {
      const tile = state.tiles[r][c];
      if (tile.owner !== faction) continue;
      const cfg = TERRAIN_CONFIG[tile.type];
      gold += cfg.goldIncome;
      if (
        armory.economy >= 2 &&
        (tile.type === 'village' || tile.type === 'fortified_village')
      ) {
        gold += 20;
      }
      mana += cfg.manaIncome;
      if (armory.magic >= 1 && tile.type === 'crystal_shrine') {
        mana += 5;
      }
    }
  }
  return { gold, mana };
}

function addRage(state: BattleState, faction: Faction, baseAmount: number): void {
  const mult = state.armory[faction].magic >= 3 ? 1.25 : 1.0;
  state.rage[faction] = Math.min(MAX_RAGE, Math.round(state.rage[faction] + baseAmount * mult));
}

export function processTurnStart(
  state: BattleState,
): { state: BattleState; events: TurnStartEvent[] } {
  const next: BattleState = structuredClone(state);
  const events: TurnStartEvent[] = [];
  const faction = next.currentFaction;

  next.spellUsedThisTurn[faction] = false;
  next.undoSnapshot = null;

  // 1. Income & Rage
  const income = computeFactionIncome(next, faction);
  next.gold[faction] += income.gold;
  next.mana[faction] = Math.min(MAX_MANA, next.mana[faction] + income.mana);
  addRage(next, faction, 15);
  events.push({ type: 'income', faction, gold: income.gold, mana: income.mana });

  // 2. Expire Stone Walls owned by this faction
  const survivingStructures = [];
  for (const s of next.structures) {
    if (s.owner === faction && s.turnsRemaining !== null) {
      s.turnsRemaining -= 1;
      if (s.turnsRemaining <= 0) {
        events.push({ type: 'structure_expired', col: s.col, row: s.row, structureType: s.type });
        continue;
      }
    }
    survivingStructures.push(s);
  }
  next.structures = survivingStructures;

  // 3. Reset unit turn flags, heal on own buildings / adjacent Field Forge, update Morale
  for (const u of next.units) {
    if (u.hp <= 0 || u.faction !== faction) continue;
    u.moved = false;
    u.acted = false;

    const tile = next.tiles[u.row][u.col];
    const tCfg = TERRAIN_CONFIG[tile.type];
    let heal = tile.owner === faction ? tCfg.healAmount : 0;

    let nearForgeAdj = false;
    for (const s of next.structures) {
      if (s.hp > 0 && s.owner === faction && s.type === 'field_forge' && manhattan(u, s) === 1) {
        nearForgeAdj = true;
        break;
      }
    }
    if (nearForgeAdj) heal += 1;

    if (heal > 0 && u.hp < u.maxHp) {
      const actual = Math.min(u.maxHp - u.hp, heal);
      u.hp += actual;
      events.push({ type: 'heal', unitId: u.id, col: u.col, row: u.row, amount: actual });
    }

    // Morale updates
    let moraleDelta = 0;
    let reason = '';
    const onOwnBuilding = tile.owner === faction && tCfg.capturable;
    if (isEncircled(next, u)) {
      moraleDelta -= 15;
      reason = 'Bị bao vây';
    } else if (isNearCommanderOrForge(next, u) || onOwnBuilding) {
      moraleDelta += 10;
      reason = 'Tiếp tế ổn định';
    } else if (!isInSupply(next, u)) {
      moraleDelta -= 6;
      reason = 'Cắt tiếp tế';
    }

    if (moraleDelta !== 0) {
      u.morale = clampMorale(u.morale + moraleDelta);
      events.push({
        type: 'morale',
        unitId: u.id,
        col: u.col,
        row: u.row,
        delta: moraleDelta,
        reason,
      });
    }
  }

  // 4. Automated fire from Watchtowers (range 2-3) & War Fortresses (range 1-2)
  const fireSources: Array<{ col: number; row: number; minRange: number; maxRange: number }> = [];
  for (const s of next.structures) {
    if (s.hp > 0 && s.owner === faction && s.type === 'watchtower') {
      fireSources.push({ col: s.col, row: s.row, minRange: 2, maxRange: 3 });
    }
  }
  for (let r = 0; r < next.height; r++) {
    for (let c = 0; c < next.width; c++) {
      const t = next.tiles[r][c];
      if (t.owner === faction && t.type === 'war_fortress') {
        fireSources.push({ col: c, row: r, minRange: 1, maxRange: 2 });
      }
    }
  }

  for (const src of fireSources) {
    const candidates = next.units.filter((u) => {
      if (u.hp <= 0 || u.faction === faction) return false;
      const dist = manhattan(src, u);
      return dist >= src.minRange && dist <= src.maxRange;
    });
    if (candidates.length === 0) continue;

    // Target weakest HP (tie-break closest, prefer non-commander if commander already at 1 HP)
    candidates.sort((a, b) => {
      const aFloored = a.type === 'commander' && a.hp <= 1 ? 1 : 0;
      const bFloored = b.type === 'commander' && b.hp <= 1 ? 1 : 0;
      if (aFloored !== bFloored) return aFloored - bFloored;
      if (a.hp !== b.hp) return a.hp - b.hp;
      return manhattan(src, a) - manhattan(src, b);
    });

    const target = candidates[0];
    const minHp = target.type === 'commander' ? 1 : 0;
    const prevHp = target.hp;
    target.hp = Math.max(minHp, target.hp - 3);
    const dealt = prevHp - target.hp;
    const killed = target.hp <= 0;

    if (killed) {
      if (target.faction === 'player') next.playerLosses += 1;
      else next.enemyLosses += 1;
      const tile = next.tiles[target.row][target.col];
      if (tile.capturingUnitId === target.id) {
        tile.capturePoints = tile.maxCapturePoints;
        tile.capturingUnitId = null;
      }
    }

    events.push({
      type: 'tower_fire',
      fromCol: src.col,
      fromRow: src.row,
      toCol: target.col,
      toRow: target.row,
      targetUnitId: target.id,
      damage: dealt,
      killed,
    });
  }

  next.units = next.units.filter((u) => u.hp > 0);
  // Keep reference clean if a unit died on a tile
  for (let r = 0; r < next.height; r++) {
    for (let c = 0; c < next.width; c++) {
      const t = next.tiles[r][c];
      if (t.capturingUnitId && !getUnitAt(next, c, r)) {
        t.capturePoints = t.maxCapturePoints;
        t.capturingUnitId = null;
      }
    }
  }

  return { state: next, events };
}
