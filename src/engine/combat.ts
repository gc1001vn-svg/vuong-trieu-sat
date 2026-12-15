import {
  getMatchupMultiplier,
  MAX_RAGE,
  TERRAIN_CONFIG,
  UNIT_CONFIG,
} from './constants';
import { applyXpAndRank } from './construction';
import { checkDestroyFortsWin, clampMorale, getMoraleModifiers } from './morale';
import { getStructureAt, getUnitAt, inBounds, manhattan } from './pathfinding';
import type {
  BattleState,
  CombatPreview,
  Coord,
  KnockbackPreview,
  UnitState,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function getVeterancyBonuses(rank: 0 | 1 | 2): { atkMult: number; defBonus: number } {
  if (rank === 2) return { atkMult: 1.25, defBonus: 0.2 };
  if (rank === 1) return { atkMult: 1.12, defBonus: 0.1 };
  return { atkMult: 1.0, defBonus: 0 };
}

function hasCommanderAura(state: BattleState, unit: UnitState, pos: Coord): boolean {
  if (unit.type === 'commander') return false;
  return state.units.some(
    (u) => u.hp > 0 && u.faction === unit.faction && u.type === 'commander' && manhattan(u, pos) === 1,
  );
}

function hasFieldForgeAura(state: BattleState, faction: UnitState['faction'], pos: Coord): boolean {
  return state.structures.some(
    (s) => s.hp > 0 && s.owner === faction && s.type === 'field_forge' && manhattan(s, pos) <= 2,
  );
}

function isFlanking(state: BattleState, attacker: UnitState, targetCoord: Coord): boolean {
  return state.units.some(
    (u) =>
      u.hp > 0 &&
      u.id !== attacker.id &&
      u.faction === attacker.faction &&
      manhattan(u, targetCoord) === 1,
  );
}

export function evaluateCrit(
  state: BattleState,
  attacker: UnitState,
  pos: Coord,
  targetCoord: Coord,
  isCounter: boolean,
  hasMovedOverride?: boolean,
): { isCrit: boolean; reason: string | null } {
  if (isCounter) return { isCrit: false, reason: null };

  const dist = manhattan(pos, targetCoord);
  const tile = state.tiles[pos.row][pos.col];
  const isCurrentTurnFaction = attacker.faction === state.currentFaction;
  const movedThisTurn =
    hasMovedOverride ??
    ((isCurrentTurnFaction && attacker.moved) || pos.col !== attacker.col || pos.row !== attacker.row);

  switch (attacker.type) {
    case 'spearman': {
      const hasPhalanxAlly = state.units.some(
        (u) =>
          u.hp > 0 &&
          u.id !== attacker.id &&
          u.faction === attacker.faction &&
          u.type === 'spearman' &&
          manhattan(u, pos) === 1,
      );
      return hasPhalanxAlly
        ? { isCrit: true, reason: 'Trận Pháp Giáo (×1.35)' }
        : { isCrit: false, reason: null };
    }
    case 'cavalry': {
      const moveDist =
        pos.col !== attacker.col || pos.row !== attacker.row
          ? manhattan(attacker, pos)
          : isCurrentTurnFaction
            ? (attacker.lastMoveDist ?? 0)
            : 0;
      return moveDist >= 3
        ? { isCrit: true, reason: 'Xung Kích ≥3 ô (×1.35)' }
        : { isCrit: false, reason: null };
    }
    case 'archer': {
      return !movedThisTurn
        ? { isCrit: true, reason: 'Bắn Tỉa Tĩnh (×1.35)' }
        : { isCrit: false, reason: null };
    }
    case 'swordsman': {
      const nearCmd = hasCommanderAura(state, attacker, pos);
      const onOwnStronghold =
        tile.owner === attacker.faction && TERRAIN_CONFIG[tile.type].capturable;
      return nearCmd || onOwnStronghold
        ? { isCrit: true, reason: 'Hộ Vệ Hoàng Gia (×1.35)' }
        : { isCrit: false, reason: null };
    }
    case 'mage': {
      const arcaneGround =
        tile.type === 'hill' || tile.type === 'forest' || tile.type === 'crystal_shrine';
      return arcaneGround
        ? { isCrit: true, reason: 'Tụ Khí Địa Hình (×1.35)' }
        : { isCrit: false, reason: null };
    }
    case 'catapult': {
      return dist >= 4
        ? { isCrit: true, reason: 'Pháo Kích Tầm Xa (×1.35)' }
        : { isCrit: false, reason: null };
    }
    case 'commander': {
      const nearbyAllies = state.units.filter(
        (u) =>
          u.hp > 0 &&
          u.id !== attacker.id &&
          u.faction === attacker.faction &&
          manhattan(u, pos) <= 2,
      ).length;
      return nearbyAllies >= 2
        ? { isCrit: true, reason: 'Uy Lực Thống Soái (×1.35)' }
        : { isCrit: false, reason: null };
    }
  }
}

function findPincerAlly(
  state: BattleState,
  attacker: UnitState,
  pos: Coord,
  defender: UnitState,
): { allyId: string; damage: number } | null {
  if (manhattan(pos, defender) !== 1) return null;
  const oppCol = defender.col * 2 - pos.col;
  const oppRow = defender.row * 2 - pos.row;
  if (!inBounds(state, oppCol, oppRow)) return null;

  const ally = getUnitAt(state, oppCol, oppRow);
  if (!ally || ally.id === attacker.id || ally.faction !== attacker.faction || ally.type === 'catapult') {
    return null;
  }
  return {
    allyId: ally.id,
    damage: Math.max(1, Math.round(ally.atk * 0.35)),
  };
}

function evaluateKnockback(
  state: BattleState,
  attacker: UnitState,
  pos: Coord,
  defender: UnitState,
  isCrit: boolean,
): KnockbackPreview | null {
  const canPush =
    (attacker.type === 'cavalry' && isCrit) ||
    attacker.type === 'catapult' ||
    (attacker.type === 'commander' && isCrit);
  if (!canPush) return null;

  const dx = defender.col - pos.col;
  const dy = defender.row - pos.row;
  if (dx === 0 && dy === 0) return null;

  const stepCol = Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0;
  const stepRow = Math.abs(dy) > Math.abs(dx) ? Math.sign(dy) : 0;
  const to: Coord = { col: defender.col + stepCol, row: defender.row + stepRow };
  const from: Coord = { col: defender.col, row: defender.row };

  if (!inBounds(state, to.col, to.row)) {
    return { from, to, outcome: 'wall_slam', bonusDamage: 2 };
  }

  const destTile = state.tiles[to.row][to.col];
  if (destTile.type === 'river') {
    return { from, to, outcome: 'hazard_slam', bonusDamage: 3 };
  }

  if (
    destTile.type === 'mountain' ||
    destTile.type === 'citadel' ||
    destTile.type === 'barracks' ||
    destTile.type === 'war_fortress'
  ) {
    return { from, to, outcome: 'wall_slam', bonusDamage: 2 };
  }

  const destStruct = getStructureAt(state, to.col, to.row);
  if (destStruct && (destStruct.type !== 'barricade' || destStruct.owner !== defender.faction)) {
    return { from, to, outcome: 'wall_slam', bonusDamage: 2 };
  }

  const blocker = getUnitAt(state, to.col, to.row);
  if (blocker) {
    return {
      from,
      to,
      outcome: 'unit_slam',
      bonusDamage: 2,
      collidedUnitId: blocker.id,
    };
  }

  const fireBonus = destTile.hazard === 'fire' ? 2 : 0;
  return { from, to, outcome: 'pushed', bonusDamage: fireBonus };
}

function computeTerrainDefenseForUnit(state: BattleState, defender: UnitState): number {
  const tile = state.tiles[defender.row][defender.col];
  let def = TERRAIN_CONFIG[tile.type].defBonus;
  if (tile.hazard === 'ice') def -= 0.1;
  const armory = state.armory[defender.faction];

  const structure = getStructureAt(state, defender.col, defender.row);
  if (structure && structure.type === 'barricade' && structure.owner === defender.faction) {
    def += 0.15;
    if (armory.infantry >= 3) def += 0.1;
  } else if (
    armory.infantry >= 3 &&
    (tile.type === 'forest' || tile.type === 'village' || tile.type === 'fortified_village')
  ) {
    def += 0.1;
  }

  return def;
}

function calculateUnitVsUnitDamage(
  state: BattleState,
  attacker: UnitState,
  attackerPos: Coord,
  attackerHp: number,
  defender: UnitState,
  isCounter: boolean,
  hasMovedOverride?: boolean,
): { damage: number; matchupMult: number; terrainDef: number; isCrit: boolean; critReason: string | null } {
  const armoryAtk = state.armory[attacker.faction];
  const hpFactor = 0.5 + 0.5 * (attackerHp / attacker.maxHp);
  const matchupMult = getMatchupMultiplier(attacker.type, defender.type);

  const vetAtk = getVeterancyBonuses(attacker.rank).atkMult;
  const moraleAtk = getMoraleModifiers(attacker.morale).atkMult;
  const cmdAura = hasCommanderAura(state, attacker, attackerPos)
    ? armoryAtk.magic >= 3
      ? 1.15
      : 1.1
    : 1.0;

  const atkTile = state.tiles[attackerPos.row][attackerPos.col];
  let hillBonus = 1.0;
  if (atkTile.type === 'hill' && (attacker.type === 'archer' || attacker.type === 'mage')) {
    hillBonus = armoryAtk.ranged >= 2 ? 1.25 : 1.15;
  }

  const flanking = !isCounter && isFlanking(state, attacker, defender) ? 1.1 : 1.0;
  const forgeAtk = hasFieldForgeAura(state, attacker.faction, attackerPos) ? 1.15 : 1.0;
  const spellBuff = 1.0 + attacker.atkBuffBonus;
  const crit = evaluateCrit(
    state,
    attacker,
    attackerPos,
    { col: defender.col, row: defender.row },
    isCounter,
    hasMovedOverride,
  );
  const critMult = crit.isCrit ? 1.35 : 1.0;

  const situationalMult =
    cmdAura * hillBonus * vetAtk * flanking * forgeAtk * moraleAtk * spellBuff * critMult;
  const rawAtk = attacker.atk * hpFactor * matchupMult * situationalMult * (isCounter ? 0.75 : 1.0);

  const isMage = attacker.type === 'mage';
  const pierce = isMage ? 0.5 : 1.0;
  const terrainDef = computeTerrainDefenseForUnit(state, defender);
  const vetDef = getVeterancyBonuses(defender.rank).defBonus;
  const moraleDef = getMoraleModifiers(defender.morale).defBonus;
  const forgeDef = hasFieldForgeAura(state, defender.faction, defender) ? 0.15 : 0;

  const effDef =
    defender.def * pierce * 0.08 + terrainDef * pierce + vetDef + moraleDef + forgeDef;
  const damage = Math.max(1, Math.round(rawAtk * (1 - clamp(effDef, -0.15, 0.7))));

  return { damage, matchupMult, terrainDef, isCrit: crit.isCrit, critReason: crit.reason };
}

export function previewCombat(
  state: BattleState,
  attackerId: string,
  targetCoord: Coord,
  attackerPos?: Coord,
): CombatPreview {
  const attacker = state.units.find((u) => u.id === attackerId && u.hp > 0);
  if (!attacker) {
    throw new Error(`Attacker ${attackerId} not found`);
  }
  const pos = attackerPos ?? { col: attacker.col, row: attacker.row };
  const isCurrentTurnFaction = attacker.faction === state.currentFaction;
  const hasMovedOverride = attackerPos
    ? attackerPos.col !== attacker.col ||
      attackerPos.row !== attacker.row ||
      (isCurrentTurnFaction && attacker.moved)
    : isCurrentTurnFaction && attacker.moved;
  const dist = manhattan(pos, targetCoord);

  // Unit-first targeting (Review Focus #2: friendly unit standing on barricade is hit first)
  const targetUnit = getUnitAt(state, targetCoord.col, targetCoord.row);
  if (targetUnit && targetUnit.faction !== attacker.faction) {
    const { damage, matchupMult, terrainDef, isCrit, critReason } = calculateUnitVsUnitDamage(
      state,
      attacker,
      pos,
      attacker.hp,
      targetUnit,
      false,
      hasMovedOverride,
    );

    const pincer = findPincerAlly(state, attacker, pos, targetUnit);
    const pincerDamage = pincer?.damage ?? 0;

    // Knockback applies if target survives initial hit or collides
    const preKbHp = Math.max(0, targetUnit.hp - damage - pincerDamage);
    const knockback = preKbHp > 0 ? evaluateKnockback(state, attacker, pos, targetUnit, isCrit) : null;
    const kbDamage = knockback?.bonusDamage ?? 0;

    const totalAttackerDamage = damage + pincerDamage + kbDamage;
    const targetHpAfter = Math.max(0, targetUnit.hp - totalAttackerDamage);

    const defCfg = UNIT_CONFIG[targetUnit.type];
    const canCounter =
      targetHpAfter > 0 &&
      defCfg.canCounter &&
      (!knockback || knockback.outcome !== 'pushed') &&
      dist >= defCfg.minRange &&
      dist <= defCfg.maxRange;

    let counterDamage = 0;
    if (canCounter) {
      counterDamage = calculateUnitVsUnitDamage(
        state,
        targetUnit,
        { col: targetUnit.col, row: targetUnit.row },
        targetHpAfter,
        attacker,
        true,
      ).damage;
    }

    const attackerHpAfter = Math.max(0, attacker.hp - counterDamage);
    const matchupLabel =
      matchupMult > 1.05 ? 'advantage' : matchupMult < 0.95 ? 'disadvantage' : 'neutral';

    return {
      attackerId: attacker.id,
      targetType: 'unit',
      targetUnitId: targetUnit.id,
      targetStructureId: null,
      attackerDamage: totalAttackerDamage,
      counterDamage,
      attackerHpBefore: attacker.hp,
      attackerHpAfter,
      targetHpBefore: targetUnit.hp,
      targetHpAfter,
      matchupLabel,
      matchupMult,
      attackerXpGain: targetHpAfter <= 0 ? 65 : 20, // +20 attack +45 kill
      defenderXpGain: canCounter ? (attackerHpAfter <= 0 ? 60 : 15) : 0,
      canCounter,
      terrainDefPct: Math.round(terrainDef * 100),
      attackerMoraleTier: getMoraleModifiers(attacker.morale).tier,
      defenderMoraleTier: getMoraleModifiers(targetUnit.morale).tier,
      isCrit,
      critReason,
      pincerAllyId: pincer?.allyId ?? null,
      pincerDamage,
      knockback,
    };
  }

  // Otherwise attacking an enemy structure
  const targetStruct = getStructureAt(state, targetCoord.col, targetCoord.row);
  if (!targetStruct || targetStruct.owner === attacker.faction) {
    throw new Error(`No valid enemy target at (${targetCoord.col}, ${targetCoord.row})`);
  }

  const armoryAtk = state.armory[attacker.faction];
  const hpFactor = 0.5 + 0.5 * (attacker.hp / attacker.maxHp);
  const siegeMult = attacker.type === 'catapult' ? 1.5 : 1.0;
  const rangedArmoryBonus =
    armoryAtk.ranged >= 3 &&
    (attacker.type === 'archer' || attacker.type === 'mage' || attacker.type === 'catapult')
      ? 1.2
      : 1.0;
  const vetAtk = getVeterancyBonuses(attacker.rank).atkMult;
  const moraleAtk = getMoraleModifiers(attacker.morale).atkMult;
  const forgeAtk = hasFieldForgeAura(state, attacker.faction, pos) ? 1.15 : 1.0;
  const spellBuff = 1.0 + attacker.atkBuffBonus;

  const rawAtk =
    attacker.atk * hpFactor * siegeMult * rangedArmoryBonus * vetAtk * moraleAtk * forgeAtk * spellBuff;
  const isMage = attacker.type === 'mage';
  const effDef = targetStruct.def * (isMage ? 0.5 : 1.0) * 0.08;
  const damage = Math.max(1, Math.round(rawAtk * (1 - clamp(effDef, 0, 0.5))));
  const targetHpAfter = Math.max(0, targetStruct.hp - damage);

  // Watchtower counters at range 2-3 with flat 2 DMG (1-HP floor for Commander)
  const canCounter =
    targetHpAfter > 0 && targetStruct.type === 'watchtower' && dist >= 2 && dist <= 3;
  const rawCounter = canCounter ? 2 : 0;
  const minAtkHp = attacker.type === 'commander' ? 1 : 0;
  const attackerHpAfter = Math.max(minAtkHp, attacker.hp - rawCounter);
  const counterDamage = attacker.hp - attackerHpAfter;

  return {
    attackerId: attacker.id,
    targetType: 'structure',
    targetUnitId: null,
    targetStructureId: targetStruct.id,
    attackerDamage: damage,
    counterDamage,
    attackerHpBefore: attacker.hp,
    attackerHpAfter,
    targetHpBefore: targetStruct.hp,
    targetHpAfter,
    matchupLabel: attacker.type === 'catapult' ? 'advantage' : 'neutral',
    matchupMult: siegeMult,
    attackerXpGain: targetHpAfter <= 0 ? 35 : 20,
    defenderXpGain: 0,
    canCounter,
    terrainDefPct: Math.round(effDef * 100),
    attackerMoraleTier: getMoraleModifiers(attacker.morale).tier,
    defenderMoraleTier: 'normal',
  };
}

function grantRage(state: BattleState, faction: UnitState['faction'], base: number): void {
  const mult = state.armory[faction].magic >= 3 ? 1.25 : 1.0;
  state.rage[faction] = Math.min(MAX_RAGE, Math.round(state.rage[faction] + base * mult));
}

function applyKillMoraleRipple(state: BattleState, killer: UnitState, deadPos: Coord): void {
  killer.morale = clampMorale(killer.morale + 15);
  for (const u of state.units) {
    if (u.hp <= 0 || u.id === killer.id) continue;
    if (manhattan(u, deadPos) === 1) {
      if (u.faction === killer.faction) {
        u.morale = clampMorale(u.morale + 8);
      } else {
        u.morale = clampMorale(u.morale - 12);
      }
    }
  }
}

export function executeAttack(
  state: BattleState,
  attackerId: string,
  targetCoord: Coord,
): {
  state: BattleState;
  preview: CombatPreview;
  killedUnit: boolean;
  destroyedStructure: boolean;
  promoted: boolean;
} {
  const preview = previewCombat(state, attackerId, targetCoord);
  const next: BattleState = structuredClone(state);
  const attacker = next.units.find((u) => u.id === attackerId)!;
  attacker.acted = true;
  attacker.moved = true;
  next.undoSnapshot = null;

  let killedUnit = false;
  let destroyedStructure = false;
  let promoted = false;

  if (preview.targetType === 'unit' && preview.targetUnitId) {
    const defender = next.units.find((u) => u.id === preview.targetUnitId)!;
    defender.hp = preview.targetHpAfter;
    grantRage(next, attacker.faction, 10);

    // Cavalry armory tier 3 inflicts -10 Morale
    if (attacker.type === 'cavalry' && next.armory[attacker.faction].cavalry >= 3 && defender.hp > 0) {
      defender.morale = clampMorale(defender.morale - 10);
    }

    // Pincer ally XP & bonus rage
    if (preview.pincerAllyId && preview.pincerDamage && preview.pincerDamage > 0) {
      const ally = next.units.find((u) => u.id === preview.pincerAllyId && u.hp > 0);
      if (ally) {
        const allyXp = applyXpAndRank(ally, 10);
        Object.assign(ally, allyXp.unit);
      }
      grantRage(next, attacker.faction, 5);
    }

    // Knockback unit collision damage & displacement
    if (preview.knockback?.collidedUnitId) {
      const blocker = next.units.find((u) => u.id === preview.knockback!.collidedUnitId && u.hp > 0);
      if (blocker) {
        const minHp = blocker.type === 'commander' ? 1 : 0;
        blocker.hp = Math.max(minHp, blocker.hp - 1);
        if (blocker.hp <= 0) {
          if (blocker.faction === 'player') next.playerLosses += 1;
          else next.enemyLosses += 1;
          const bTile = next.tiles[blocker.row][blocker.col];
          if (bTile.capturingUnitId === blocker.id) {
            bTile.capturePoints = bTile.maxCapturePoints;
            bTile.capturingUnitId = null;
          }
        }
      }
    }

    if (defender.hp <= 0) {
      killedUnit = true;
      grantRage(next, attacker.faction, 15);
      if (defender.faction === 'player') next.playerLosses += 1;
      else next.enemyLosses += 1;

      const tile = next.tiles[defender.row][defender.col];
      if (tile.capturingUnitId === defender.id) {
        tile.capturePoints = tile.maxCapturePoints;
        tile.capturingUnitId = null;
      }

      applyKillMoraleRipple(next, attacker, { col: defender.col, row: defender.row });

      if (defender.type === 'commander') {
        next.winner = attacker.faction;
        next.winReason = 'commander_defeated';
      }
    } else {
      if (preview.knockback?.outcome === 'pushed') {
        const prevTile = next.tiles[defender.row][defender.col];
        if (prevTile.capturingUnitId === defender.id) {
          prevTile.capturePoints = prevTile.maxCapturePoints;
          prevTile.capturingUnitId = null;
        }
        defender.col = preview.knockback.to.col;
        defender.row = preview.knockback.to.row;
      }

      if (preview.canCounter) {
        attacker.hp = preview.attackerHpAfter;
        grantRage(next, defender.faction, 10);

        if (attacker.hp <= 0) {
          grantRage(next, defender.faction, 15);
          if (attacker.faction === 'player') next.playerLosses += 1;
          else next.enemyLosses += 1;

          const tile = next.tiles[attacker.row][attacker.col];
          if (tile.capturingUnitId === attacker.id) {
            tile.capturePoints = tile.maxCapturePoints;
            tile.capturingUnitId = null;
          }

          applyKillMoraleRipple(next, defender, { col: attacker.col, row: attacker.row });

          if (attacker.type === 'commander') {
            next.winner = defender.faction;
            next.winReason = 'commander_defeated';
          }
        }

        // Defender XP
        const defXp = applyXpAndRank(defender, preview.defenderXpGain);
        Object.assign(defender, defXp.unit);
        if (defender.type === 'commander' && defender.faction === 'player') {
          next.playerCommanderXpEarned += preview.defenderXpGain;
        }
      }
    }

    if (attacker.hp > 0) {
      const atkXp = applyXpAndRank(attacker, preview.attackerXpGain);
      Object.assign(attacker, atkXp.unit);
      promoted = atkXp.promoted;
      if (attacker.type === 'commander' && attacker.faction === 'player') {
        next.playerCommanderXpEarned += preview.attackerXpGain;
      }
    }
  } else if (preview.targetType === 'structure' && preview.targetStructureId) {
    const struct = next.structures.find((s) => s.id === preview.targetStructureId)!;
    struct.hp = preview.targetHpAfter;
    grantRage(next, attacker.faction, 10);

    if (struct.hp <= 0) {
      destroyedStructure = true;
    }

    if (preview.canCounter) {
      attacker.hp = preview.attackerHpAfter;
      if (attacker.hp <= 0) {
        if (attacker.faction === 'player') next.playerLosses += 1;
        else next.enemyLosses += 1;
        const tile = next.tiles[attacker.row][attacker.col];
        if (tile.capturingUnitId === attacker.id) {
          tile.capturePoints = tile.maxCapturePoints;
          tile.capturingUnitId = null;
        }
      }
    }

    if (attacker.hp > 0) {
      const atkXp = applyXpAndRank(attacker, preview.attackerXpGain);
      Object.assign(attacker, atkXp.unit);
      promoted = atkXp.promoted;
      if (attacker.type === 'commander' && attacker.faction === 'player') {
        next.playerCommanderXpEarned += preview.attackerXpGain;
      }
    }
  }

  next.units = next.units.filter((u) => u.hp > 0);
  next.structures = next.structures.filter((s) => s.hp > 0);

  checkDestroyFortsWin(next);

  return { state: next, preview, killedUnit, destroyedStructure, promoted };
}
