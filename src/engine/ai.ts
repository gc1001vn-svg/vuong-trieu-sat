import {
  COMMANDER_SKILL_CONFIG,
  TERRAIN_CONFIG,
  UNIT_CONFIG,
} from './constants';
import {
  canRecruitOnTile,
  getRecruitCost,
  moveUnit,
  recruitUnit,
  waitUnit,
} from './battle';
import { previewCombat, executeAttack } from './combat';
import {
  canCaptureTile,
  executeBuild,
  executeCapture,
  getBuildableOptions,
} from './construction';
import {
  coordKey,
  getAttackableCoords,
  getReachableTiles,
  getStructureAt,
  getUnitAt,
  inBounds,
  manhattan,
} from './pathfinding';
import { castCommanderSkill, castSpell, getSpellCost, getValidSpellTargets } from './spells';
import type {
  AiAction,
  BattleState,
  Coord,
  Faction,
  SpellId,
  UnitState,
  UnitType,
} from './types';

function parseCoord(key: string): Coord {
  const [c, r] = key.split(',').map(Number);
  return { col: c, row: r };
}

interface AiBlackboard {
  faction: Faction;
  opponent: Faction;
  ownUnits: UnitState[];
  enemyUnits: UnitState[];
  ownCommander: UnitState | undefined;
  enemyCommander: UnitState | undefined;
  ownCitadel: Coord | null;
  enemyCitadel: Coord | null;
  healingTiles: Coord[];
  objectives: Coord[];
  enemyThreatSet: Set<string>;
  canBuild: boolean;
  canUpgrade: boolean;
  allowedSpells: SpellId[];
  allowedStructures: Array<'barricade' | 'watchtower' | 'field_forge'>;
}

function buildBlackboard(state: BattleState): AiBlackboard {
  const faction = state.currentFaction;
  const opponent: Faction = faction === 'enemy' ? 'player' : 'enemy';
  const ownUnits = state.units.filter((u) => u.hp > 0 && u.faction === faction);
  const enemyUnits = state.units.filter((u) => u.hp > 0 && u.faction === opponent);
  const ownCommander = ownUnits.find((u) => u.type === 'commander');
  const enemyCommander = enemyUnits.find((u) => u.type === 'commander');

  let ownCitadel: Coord | null = null;
  let enemyCitadel: Coord | null = null;
  const healingTiles: Coord[] = [];
  const objectives: Coord[] = [];

  for (let r = 0; r < state.height; r++) {
    for (let c = 0; c < state.width; c++) {
      const t = state.tiles[r][c];
      if (t.type === 'citadel') {
        if (t.owner === faction) ownCitadel = { col: c, row: r };
        else enemyCitadel = { col: c, row: r };
      }
      if (t.owner === faction && TERRAIN_CONFIG[t.type].healAmount > 0) {
        healingTiles.push({ col: c, row: r });
      }
      if (TERRAIN_CONFIG[t.type].capturable && t.owner !== faction) {
        objectives.push({ col: c, row: r });
      }
    }
  }

  // Approximate enemy threat zone cleanly in O(E * R^2)
  const enemyThreatSet = new Set<string>();
  for (const e of enemyUnits) {
    const cfg = UNIT_CONFIG[e.type];
    const moveRadius = cfg.canMoveAndAttack ? Math.max(1, e.move + e.moveBuffBonus) : 0;
    const totalRange = moveRadius + cfg.maxRange;
    const minR = Math.max(0, e.row - totalRange);
    const maxR = Math.min(state.height - 1, e.row + totalRange);
    const minC = Math.max(0, e.col - totalRange);
    const maxC = Math.min(state.width - 1, e.col + totalRange);
    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (manhattan(e, { col: c, row: r }) <= totalRange) {
          enemyThreatSet.add(`${c},${r}`);
        }
      }
    }
  }

  const isEnemy = faction === 'enemy';
  const canBuild = isEnemy ? state.unlocks.aiCanBuild : true;
  const canUpgrade = isEnemy ? state.unlocks.aiCanUpgrade : true;
  const allowedSpells = isEnemy ? state.unlocks.aiSpells : state.unlocks.spells;
  const allowedStructures = isEnemy
    ? state.unlocks.aiStructures
    : (state.unlocks.structures.filter(
        (s) => s === 'barricade' || s === 'watchtower' || s === 'field_forge',
      ) as Array<'barricade' | 'watchtower' | 'field_forge'>);

  return {
    faction,
    opponent,
    ownUnits,
    enemyUnits,
    ownCommander,
    enemyCommander,
    ownCitadel,
    enemyCitadel,
    healingTiles,
    objectives,
    enemyThreatSet,
    canBuild,
    canUpgrade,
    allowedSpells,
    allowedStructures,
  };
}

function considerSpellAction(state: BattleState, bb: AiBlackboard): AiAction | null {
  const faction = bb.faction;
  if (state.spellUsedThisTurn[faction]) return null;
  const armory = state.armory[faction];
  const mana = state.mana[faction];

  // 1. Meteor Rain when >= 2 player targets cluster in 3x3
  if (bb.allowedSpells.includes('meteor_rain')) {
    const cost = getSpellCost('meteor_rain', armory);
    if (mana >= cost) {
      let bestScore = 0;
      let bestCoord: Coord | null = null;
      for (let r = 0; r < state.height; r++) {
        for (let c = 0; c < state.width; c++) {
          let hits = 0;
          let score = 0;
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nc = c + dc;
              const nr = r + dr;
              if (!inBounds(state, nc, nr)) continue;
              const u = getUnitAt(state, nc, nr);
              if (u && u.faction === bb.opponent) {
                hits += 1;
                score += u.hp <= 4 && u.type !== 'commander' ? 3.5 : 2.0;
              }
              const s = getStructureAt(state, nc, nr);
              if (s && s.owner === bb.opponent) {
                hits += 1;
                score += 1.5;
              }
            }
          }
          if (hits >= 2 && score > bestScore) {
            bestScore = score;
            bestCoord = { col: c, row: r };
          }
        }
      }
      if (bestCoord) {
        return { kind: 'spell', spellId: 'meteor_rain', target: bestCoord };
      }
    }
  }

  // 2. Revival Horn when >= 7 total missing HP in 3x3 around own Commander
  if (bb.allowedSpells.includes('revival_horn') && bb.ownCommander) {
    const cost = getSpellCost('revival_horn', armory);
    if (mana >= cost) {
      let missingHp = 0;
      for (const u of bb.ownUnits) {
        if (Math.abs(u.col - bb.ownCommander.col) <= 1 && Math.abs(u.row - bb.ownCommander.row) <= 1) {
          missingHp += u.maxHp - u.hp;
        }
      }
      if (missingHp >= 7) {
        return {
          kind: 'spell',
          spellId: 'revival_horn',
          target: { col: bb.ownCommander.col, row: bb.ownCommander.row },
        };
      }
    }
  }

  // 3. Frost Storm on >= 2 clustered enemy units
  if (bb.allowedSpells.includes('frost_storm')) {
    const cost = getSpellCost('frost_storm', armory);
    if (mana >= cost) {
      let bestCount = 0;
      let bestCoord: Coord | null = null;
      for (let r = 0; r < state.height; r++) {
        for (let c = 0; c < state.width; c++) {
          let count = 0;
          for (const e of bb.enemyUnits) {
            if (Math.abs(e.col - c) <= 1 && Math.abs(e.row - r) <= 1) {
              count += e.type === 'cavalry' ? 1.5 : 1;
            }
          }
          if (count >= 2 && count > bestCount) {
            bestCount = count;
            bestCoord = { col: c, row: r };
          }
        }
      }
      if (bestCoord) {
        return { kind: 'spell', spellId: 'frost_storm', target: bestCoord };
      }
    }
  }

  // 4. Fortify Will on ready allied units in engagement range
  if (bb.allowedSpells.includes('fortify_will')) {
    const cost = getSpellCost('fortify_will', armory);
    if (mana >= cost) {
      let bestScore = 0;
      let bestCoord: Coord | null = null;
      const cross = [
        { col: 0, row: 0 },
        { col: 0, row: -1 },
        { col: 1, row: 0 },
        { col: 0, row: 1 },
        { col: -1, row: 0 },
      ];
      for (const center of bb.ownUnits) {
        if (center.acted) continue;
        let score = 0;
        for (const d of cross) {
          const u = getUnitAt(state, center.col + d.col, center.row + d.row);
          if (u && u.faction === faction && !u.acted && u.atkBuffBonus === 0) {
            const nearEnemy = bb.enemyUnits.some((e) => manhattan(u, e) <= 4);
            if (nearEnemy) score += 1;
          }
        }
        if (score >= 2 && score > bestScore) {
          bestScore = score;
          bestCoord = { col: center.col, row: center.row };
        }
      }
      if (bestCoord) {
        return { kind: 'spell', spellId: 'fortify_will', target: bestCoord };
      }
    }
  }

  // 5. Stone Wall to shield threatened Citadel
  if (bb.allowedSpells.includes('stone_wall') && bb.ownCitadel) {
    const cost = getSpellCost('stone_wall', armory);
    if (mana >= cost) {
      const nearbyEnemy = bb.enemyUnits.find((e) => manhattan(e, bb.ownCitadel!) <= 3);
      if (nearbyEnemy) {
        const valid = getValidSpellTargets(state, 'stone_wall', faction);
        let bestWall: Coord | null = null;
        let bestDist = Infinity;
        for (const c of valid) {
          const distToCit = manhattan(c, bb.ownCitadel);
          const distToEnemy = manhattan(c, nearbyEnemy);
          if (distToCit <= 2 && distToEnemy < bestDist) {
            bestDist = distToEnemy;
            bestWall = c;
          }
        }
        if (bestWall) {
          return { kind: 'spell', spellId: 'stone_wall', target: bestWall };
        }
      }
    }
  }

  return null;
}

function considerCommanderSkill(state: BattleState, bb: AiBlackboard): AiAction | null {
  const faction = bb.faction;
  const cmd = bb.ownCommander;
  if (!cmd) return null;
  const rage = state.rage[faction];
  const level = state.commanderLevel[faction];

  if (
    level >= COMMANDER_SKILL_CONFIG.royal_arrow_storm.unlockLevel &&
    rage >= COMMANDER_SKILL_CONFIG.royal_arrow_storm.rageCost
  ) {
    let bestHits = 0;
    let bestTarget: Coord | null = null;
    for (let r = 0; r < state.height; r++) {
      for (let c = 0; c < state.width; c++) {
        if (manhattan(cmd, { col: c, row: r }) > 5) continue;
        let hits = 0;
        for (const e of bb.enemyUnits) {
          if (Math.abs(e.col - c) <= 1 && Math.abs(e.row - r) <= 1) hits++;
        }
        if (hits >= 2 && hits > bestHits) {
          bestHits = hits;
          bestTarget = { col: c, row: r };
        }
      }
    }
    if (bestTarget) {
      return { kind: 'commander_skill', skillId: 'royal_arrow_storm', target: bestTarget };
    }
  }

  if (
    level >= COMMANDER_SKILL_CONFIG.rally_ranks.unlockLevel &&
    rage >= COMMANDER_SKILL_CONFIG.rally_ranks.rageCost
  ) {
    let missing = 0;
    for (const u of bb.ownUnits) {
      if (manhattan(u, cmd) <= 2) missing += u.maxHp - u.hp;
    }
    if (missing >= 6 || cmd.hp <= 5) {
      return { kind: 'commander_skill', skillId: 'rally_ranks' };
    }
  }

  if (
    level >= COMMANDER_SKILL_CONFIG.charge_order.unlockLevel &&
    rage >= COMMANDER_SKILL_CONFIG.charge_order.rageCost
  ) {
    const readyNearby = bb.ownUnits.filter(
      (u) => !u.acted && manhattan(u, cmd) <= 2 && bb.enemyUnits.some((e) => manhattan(u, e) <= 4),
    );
    if (readyNearby.length >= 2) {
      return { kind: 'commander_skill', skillId: 'charge_order' };
    }
  }

  return null;
}

function considerRecruitAction(state: BattleState, bb: AiBlackboard): AiAction | null {
  const faction = bb.faction;
  const gold = state.gold[faction];
  const armory = state.armory[faction];
  const purchasable = state.unlocks.units.filter((u) => u !== 'commander');
  if (purchasable.length === 0) return null;

  // Find empty owned recruitment tiles (prefer frontline War Fortress / Barracks first)
  const spawnCoords: Coord[] = [];
  for (let r = 0; r < state.height; r++) {
    for (let c = 0; c < state.width; c++) {
      if (canRecruitOnTile(state, { col: c, row: r })) {
        spawnCoords.push({ col: c, row: r });
      }
    }
  }
  if (spawnCoords.length === 0) return null;

  spawnCoords.sort((a, b) => {
    const ta = state.tiles[a.row][a.col].type;
    const tb = state.tiles[b.row][b.col].type;
    const prio = (t: string) => (t === 'war_fortress' ? 0 : t === 'barracks' ? 1 : 2);
    if (prio(ta) !== prio(tb)) return prio(ta) - prio(tb);
    if (!bb.enemyCitadel) return 0;
    return manhattan(a, bb.enemyCitadel) - manhattan(b, bb.enemyCitadel);
  });

  // Counter-pick scoring based on opponent army composition
  const enemyCounts: Record<UnitType, number> = {
    commander: 0,
    swordsman: 0,
    spearman: 0,
    archer: 0,
    cavalry: 0,
    mage: 0,
    catapult: 0,
  };
  for (const e of bb.enemyUnits) enemyCounts[e.type]++;

  const ownCounts: Record<UnitType, number> = {
    commander: 0,
    swordsman: 0,
    spearman: 0,
    archer: 0,
    cavalry: 0,
    mage: 0,
    catapult: 0,
  };
  for (const u of bb.ownUnits) ownCounts[u.type]++;

  const enemyStructs = state.structures.filter((s) => s.owner === bb.opponent).length;

  let bestUnit: UnitType | null = null;
  let bestScore = -Infinity;

  for (const uType of purchasable) {
    const cost = getRecruitCost(uType, armory);
    if (cost > gold) continue;

    let score = 20;
    if (uType === 'spearman') {
      score += enemyCounts.cavalry * 30 + (ownCounts.spearman === 0 ? 10 : -ownCounts.spearman * 6);
    } else if (uType === 'swordsman') {
      score += enemyCounts.spearman * 22 + (ownCounts.swordsman < 2 ? 12 : -ownCounts.swordsman * 5);
    } else if (uType === 'archer') {
      score +=
        (enemyCounts.swordsman + enemyCounts.spearman + enemyCounts.mage) * 14 -
        ownCounts.archer * 8;
    } else if (uType === 'cavalry') {
      score +=
        (enemyCounts.archer + enemyCounts.mage + enemyCounts.catapult) * 24 -
        enemyCounts.spearman * 14 -
        ownCounts.cavalry * 8;
    } else if (uType === 'mage') {
      score += 22 + enemyCounts.cavalry * 6 - ownCounts.mage * 10;
    } else if (uType === 'catapult') {
      score += enemyStructs * 16 - ownCounts.catapult * 22;
    }

    // Slight preference for stronger units when gold is abundant
    if (gold >= cost + 150) score += cost * 0.03;

    if (score > bestScore) {
      bestScore = score;
      bestUnit = uType;
    }
  }

  if (!bestUnit) return null;
  return { kind: 'recruit', coord: spawnCoords[0], unitType: bestUnit };
}

function evaluateUnitAction(
  state: BattleState,
  unit: UnitState,
  bb: AiBlackboard,
): { action: AiAction; score: number } {
  const faction = bb.faction;
  const reachable = getReachableTiles(state, unit.id);
  const destinations = Array.from(reachable.keys()).map(parseCoord);

  let bestAction: AiAction = { kind: 'move_wait', unitId: unit.id, dest: { col: unit.col, row: unit.row } };
  let bestScore = -Infinity;

  const isLowHpCmd = unit.type === 'commander' && unit.hp < unit.maxHp * 0.5;
  const isInjured = unit.hp <= Math.floor(unit.maxHp * 0.4);

  // Determine strategic nearest target for movement guidance
  const primaryGoal =
    bb.objectives.length > 0 && UNIT_CONFIG[unit.type].canCapture
      ? bb.objectives.reduce((best, obj) =>
          manhattan(unit, obj) < manhattan(unit, best) ? obj : best,
        )
      : bb.enemyUnits.length > 0
        ? bb.enemyUnits.reduce((best, e) =>
            manhattan(unit, e) < manhattan(unit, best) ? e : best,
          )
        : bb.enemyCitadel ?? { col: unit.col, row: unit.row };

  for (const dest of destinations) {
    const destKey = coordKey(dest);
    const destTile = state.tiles[dest.row][dest.col];
    const inThreat = bb.enemyThreatSet.has(destKey);
    const tileDefBonus = TERRAIN_CONFIG[destTile.type].defBonus * 18;
    const safetyPenalty =
      unit.type === 'commander'
        ? inThreat
          ? isLowHpCmd
            ? -180
            : -28
          : 0
        : inThreat
          ? -8
          : 0;

    // 1. Evaluate Attack from dest
    const attackTargets = getAttackableCoords(state, unit, dest);
    for (const target of attackTargets) {
      try {
        const prev = previewCombat(state, unit.id, target, dest);
        let score = 45 + prev.attackerDamage * 9 - prev.counterDamage * 6 + tileDefBonus + safetyPenalty;

        if (prev.targetType === 'unit' && prev.targetUnitId) {
          const targetUnit = state.units.find((u) => u.id === prev.targetUnitId)!;
          if (prev.targetHpAfter <= 0) {
            score += targetUnit.type === 'commander' ? 2000 : 85;
          }
          if (targetUnit.type === 'commander') score += 35;
          if (prev.matchupLabel === 'advantage') score += 16;
          if (prev.attackerHpAfter <= 0) {
            score -= unit.type === 'commander' ? 2500 : 65;
          }
        } else {
          // Attacking enemy structure
          score += prev.targetHpAfter <= 0 ? 55 : 22;
          if (unit.type === 'catapult') score += 25;
        }

        // Low-HP Commander avoids trading into suicide attacks unless it kills Enemy Commander
        if (isLowHpCmd && prev.counterDamage > 0 && !(prev.targetType === 'unit' && prev.targetHpAfter <= 0)) {
          score -= 120;
        }

        if (score > bestScore) {
          bestScore = score;
          bestAction = { kind: 'move_attack', unitId: unit.id, dest, target };
        }
      } catch {
        // Ignore invalid target
      }
    }

    // 2. Evaluate Capture on dest
    const tCfg = TERRAIN_CONFIG[destTile.type];
    if (UNIT_CONFIG[unit.type].canCapture && tCfg.capturable && destTile.owner !== faction) {
      let score = 90 + tileDefBonus + (isLowHpCmd ? safetyPenalty * 0.5 : safetyPenalty * 0.25);
      if (destTile.type === 'citadel') score += 1500;
      else if (destTile.type === 'crystal_shrine') score += 48;
      else if (destTile.type === 'war_fortress') score += 45;
      else if (destTile.type === 'barracks') score += 38;
      else if (destTile.type === 'fortified_village') score += 34;
      else score += 26;

      if (destTile.capturePoints <= unit.hp) score += 35; // instant capture!

      if (score > bestScore) {
        bestScore = score;
        bestAction = { kind: 'move_capture', unitId: unit.id, dest };
      }
    }

    // 3. Evaluate Build / Upgrade on dest (temporarily place unit logically via modified clone only when needed)
    if (bb.canBuild && UNIT_CONFIG[unit.type].canCapture && !isLowHpCmd) {
      const probeState =
        dest.col === unit.col && dest.row === unit.row
          ? state
          : {
              ...state,
              units: state.units.map((u) =>
                u.id === unit.id ? { ...u, col: dest.col, row: dest.row, moved: false, acted: false } : u,
              ),
            };
      const buildOpts = getBuildableOptions(probeState, unit.id);
      for (const opt of buildOpts) {
        if (!opt.canAfford) continue;
        if (
          (opt.kind === 'upgrade_village' || opt.kind === 'upgrade_barracks') &&
          !bb.canUpgrade
        ) {
          continue;
        }
        if (
          (opt.kind === 'barricade' || opt.kind === 'watchtower' || opt.kind === 'field_forge') &&
          !bb.allowedStructures.includes(opt.kind)
        ) {
          continue;
        }

        for (const bTarget of opt.targets) {
          let score = -Infinity;
          if (opt.kind === 'upgrade_barracks') {
            score = 88;
          } else if (opt.kind === 'upgrade_village') {
            score = 72;
          } else if (opt.kind === 'watchtower') {
            const enemiesInBand = bb.enemyUnits.filter((e) => {
              const d = manhattan(bTarget, e);
              return d >= 2 && d <= 4;
            }).length;
            const nearCit = bb.ownCitadel ? manhattan(bTarget, bb.ownCitadel) <= 4 : false;
            score = 46 + enemiesInBand * 16 + (nearCit ? 18 : 0);
          } else if (opt.kind === 'field_forge') {
            const alliesNear = bb.ownUnits.filter((u) => manhattan(u, bTarget) <= 2).length;
            score = 40 + alliesNear * 14;
          } else if (opt.kind === 'barricade') {
            const nearestEnemyDist =
              bb.enemyUnits.length > 0
                ? Math.min(...bb.enemyUnits.map((e) => manhattan(bTarget, e)))
                : 99;
            const onBridgeOrRoad =
              state.tiles[bTarget.row][bTarget.col].type === 'bridge' ||
              state.tiles[bTarget.row][bTarget.col].type === 'road';
            score =
              (nearestEnemyDist <= 5 ? 64 : 38) +
              (onBridgeOrRoad ? 14 : 0) +
              (bb.ownCitadel && manhattan(bTarget, bb.ownCitadel) <= 4 ? 10 : 0);
          } else if (opt.kind === 'wood_bridge') {
            score = 35;
          }

          score += safetyPenalty * 0.4;
          if (score > bestScore) {
            bestScore = score;
            bestAction = {
              kind: 'move_build',
              unitId: unit.id,
              dest,
              build: { kind: opt.kind, target: bTarget },
            };
          }
        }
      }
    }

    // 4. Evaluate pure Move / Retreat / Wait
    let moveScore = tileDefBonus + safetyPenalty;

    if (isLowHpCmd || isInjured) {
      // Retreat toward nearest own healing building or own Citadel
      const safeTarget =
        bb.healingTiles.length > 0
          ? bb.healingTiles.reduce((best, h) =>
              manhattan(dest, h) < manhattan(dest, best) ? h : best,
            )
          : bb.ownCitadel;
      if (safeTarget) {
        const distNow = manhattan(unit, safeTarget);
        const distDest = manhattan(dest, safeTarget);
        moveScore += (distNow - distDest) * 28;
        if (destTile.owner === faction && TERRAIN_CONFIG[destTile.type].healAmount > 0) {
          moveScore += 45;
        }
      }
    } else {
      const distDestToGoal = manhattan(dest, primaryGoal);
      moveScore -= distDestToGoal * 6;

      // Stay near Commander or Field Forge for Morale when not chasing capture
      if (bb.ownCommander && unit.type !== 'commander' && manhattan(dest, bb.ownCommander) <= 2) {
        moveScore += 5;
      }
      // Keep healthy Commander slightly behind frontline vanguard unless engaging
      if (unit.type === 'commander') {
        const allyNear = bb.ownUnits.filter((u) => u.id !== unit.id && manhattan(dest, u) <= 2).length;
        moveScore += allyNear * 4;
      }
    }

    if (moveScore > bestScore) {
      bestScore = moveScore;
      bestAction = { kind: 'move_wait', unitId: unit.id, dest };
    }
  }

  return { action: bestAction, score: bestScore };
}

export function planNextAiAction(state: BattleState): AiAction | null {
  if (state.winner) return null;
  const bb = buildBlackboard(state);
  const unacted = bb.ownUnits.filter((u) => !u.acted);

  // Check immediate win first (capture enemy Citadel or lethal on enemy Commander)
  let bestImmediateWin: { action: AiAction; score: number } | null = null;
  let bestThreatenedCmdRetreat: { action: AiAction; score: number } | null = null;

  for (const unit of unacted) {
    const evaluated = evaluateUnitAction(state, unit, bb);
    if (evaluated.score >= 1000) {
      if (!bestImmediateWin || evaluated.score > bestImmediateWin.score) {
        bestImmediateWin = evaluated;
      }
    }
    if (unit.type === 'commander' && unit.hp < unit.maxHp * 0.5) {
      bestThreatenedCmdRetreat = evaluated;
    }
  }
  if (bestImmediateWin) return bestImmediateWin.action;
  if (bestThreatenedCmdRetreat && bestThreatenedCmdRetreat.action.kind === 'move_wait') {
    return bestThreatenedCmdRetreat.action;
  }

  // Phase 1: Spells & Commander Skills
  const skillAction = considerCommanderSkill(state, bb);
  if (skillAction) return skillAction;

  const spellAction = considerSpellAction(state, bb);
  if (spellAction) return spellAction;

  // Phase 2: Recruit on open Barracks / Citadel
  const recruitAction = considerRecruitAction(state, bb);
  if (recruitAction) return recruitAction;

  // Phase 3: Best scoring unit action
  if (unacted.length === 0) return null;

  let chosen: { action: AiAction; score: number } | null = null;
  for (const unit of unacted) {
    const res = evaluateUnitAction(state, unit, bb);
    if (!chosen || res.score > chosen.score) {
      chosen = res;
    }
  }

  return chosen ? chosen.action : null;
}

export function executeAiAction(
  state: BattleState,
  action: AiAction,
): { state: BattleState; log: string } {
  if (action.kind === 'spell') {
    const res = castSpell(state, action.spellId, action.target);
    return { state: res.state, log: `Địch tung phép ${action.spellId}` };
  }

  if (action.kind === 'commander_skill') {
    const res = castCommanderSkill(state, action.skillId, action.target);
    return { state: res.state, log: `Tướng địch kích hoạt ${action.skillId}` };
  }

  if (action.kind === 'recruit') {
    const next = recruitUnit(state, action.coord, action.unitType);
    return {
      state: next,
      log: `Địch chiêu mộ ${UNIT_CONFIG[action.unitType].name}`,
    };
  }

  let next = state;
  const unit = next.units.find((u) => u.id === action.unitId);
  if (!unit) return { state, log: '' };

  if (unit.col !== action.dest.col || unit.row !== action.dest.row) {
    next = moveUnit(next, action.unitId, action.dest);
  }

  if (action.kind === 'move_attack') {
    const res = executeAttack(next, action.unitId, action.target);
    return {
      state: res.state,
      log: `${UNIT_CONFIG[unit.type].name} tấn công (${action.target.col},${action.target.row})`,
    };
  }

  if (action.kind === 'move_capture') {
    if (canCaptureTile(next, action.unitId)) {
      const res = executeCapture(next, action.unitId);
      return {
        state: res.state,
        log: `${UNIT_CONFIG[unit.type].name} chiếm cứ điểm`,
      };
    }
    return { state: waitUnit(next, action.unitId), log: '' };
  }

  if (action.kind === 'move_build') {
    const afterBuild = executeBuild(next, action.unitId, action.build);
    if (afterBuild !== next) {
      return {
        state: afterBuild,
        log: `Địch xây ${action.build.kind}`,
      };
    }
    return { state: waitUnit(next, action.unitId), log: '' };
  }

  return {
    state: waitUnit(next, action.unitId),
    log: `${UNIT_CONFIG[unit.type].name} giữ vị trí`,
  };
}

export function runFullAiTurn(state: BattleState): { state: BattleState; actions: AiAction[] } {
  let cur = state;
  const actions: AiAction[] = [];
  const maxSteps = Math.max(12, cur.units.length * 3 + 12);

  for (let i = 0; i < maxSteps && !cur.winner; i++) {
    const action = planNextAiAction(cur);
    if (!action) break;

    const beforeSig = `${cur.gold[cur.currentFaction]}|${cur.mana[cur.currentFaction]}|${cur.rage[cur.currentFaction]}|${cur.units.filter((u) => u.faction === cur.currentFaction && !u.acted).length}`;
    const res = executeAiAction(cur, action);
    cur = res.state;
    actions.push(action);

    const afterSig = `${cur.gold[cur.currentFaction]}|${cur.mana[cur.currentFaction]}|${cur.rage[cur.currentFaction]}|${cur.units.filter((u) => u.faction === cur.currentFaction && !u.acted).length}`;
    if (beforeSig === afterSig) {
      // Safeguard against stalled action: mark involved unit acted if applicable
      if ('unitId' in action) {
        cur = waitUnit(cur, action.unitId);
      } else {
        break;
      }
    }
  }

  return { state: cur, actions };
}

/**
 * Exact danger zone (union of attackable coords from all reachable destinations)
 * for every living opponent unit. Returns keys like "col,row".
 */
export function computeDangerZone(state: BattleState, threatFaction: Faction): Set<string> {
  const threatKeys = new Set<string>();
  const units = state.units.filter((u) => u.hp > 0 && u.faction === threatFaction);

  for (const u of units) {
    const cfg = UNIT_CONFIG[u.type];
    const reachable = cfg.canMoveAndAttack
      ? Array.from(getReachableTiles(state, u.id).keys()).map(parseCoord)
      : [{ col: u.col, row: u.row }];

    for (const pos of reachable) {
      const minR = Math.max(0, pos.row - cfg.maxRange);
      const maxR = Math.min(state.height - 1, pos.row + cfg.maxRange);
      const minC = Math.max(0, pos.col - cfg.maxRange);
      const maxC = Math.min(state.width - 1, pos.col + cfg.maxRange);
      for (let r = minR; r <= maxR; r++) {
        for (let c = minC; c <= maxC; c++) {
          const dist = Math.abs(c - pos.col) + Math.abs(r - pos.row);
          if (dist >= cfg.minRange && dist <= cfg.maxRange) {
            threatKeys.add(`${c},${r}`);
          }
        }
      }
    }
  }

  return threatKeys;
}

/**
 * Compute top telegraphed strike intents for enemy units so the player can anticipate
 * incoming attacks and counter-position / knockback threats (Into the Breach style).
 */
export function computeEnemyIntents(state: BattleState): import('./types').EnemyIntent[] {
  const intents: import('./types').EnemyIntent[] = [];
  const enemies = state.units.filter((u) => u.hp > 0 && u.faction === 'enemy');
  const playerUnits = state.units.filter((u) => u.hp > 0 && u.faction === 'player');
  if (enemies.length === 0 || playerUnits.length === 0) return intents;

  for (const enemy of enemies) {
    const cfg = UNIT_CONFIG[enemy.type];
    const reachable = cfg.canMoveAndAttack
      ? Array.from(getReachableTiles(state, enemy.id).keys()).map(parseCoord)
      : [{ col: enemy.col, row: enemy.row }];

    let best: import('./types').EnemyIntent | null = null;
    let bestScore = -Infinity;

    for (const dest of reachable) {
      for (const target of playerUnits) {
        const dist = manhattan(dest, target);
        if (dist < cfg.minRange || dist > cfg.maxRange) continue;
        const preview = previewCombat(state, enemy.id, { col: target.col, row: target.row }, dest);
        let score = preview.attackerDamage * 10 - preview.counterDamage * 4;
        if (preview.targetHpAfter <= 0) score += 35;
        if (target.type === 'commander') score += 20;
        if (score > bestScore) {
          bestScore = score;
          best = {
            unitId: enemy.id,
            from: { col: enemy.col, row: enemy.row },
            dest,
            target: { col: target.col, row: target.row },
            predictedDamage: preview.attackerDamage,
          };
        }
      }
    }

    if (best) intents.push(best);
  }

  intents.sort((a, b) => b.predictedDamage - a.predictedDamage);
  return intents.slice(0, 4);
}
