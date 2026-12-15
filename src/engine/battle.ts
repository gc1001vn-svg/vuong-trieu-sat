import {
  COMMANDER_XP_THRESHOLDS,
  INITIAL_MORALE,
  MAX_MANA,
  TERRAIN_CONFIG,
  UNIT_CONFIG,
} from './constants';
import {
  buildStructureFromPlacement,
  CAMPAIGN_MISSIONS,
  createInitialUnitFromTemplate,
} from './maps/campaignMaps';
import { generateSkirmishMap } from './maps/skirmishGenerator';
import { clampMorale, processTurnStart } from './morale';
import { getReachableTiles, getStructureAt, getUnitAt, manhattan } from './pathfinding';
import type {
  ArmoryState,
  BattleRewardSummary,
  BattleState,
  CampaignProgress,
  Coord,
  Difficulty,
  SkirmishConfig,
  TurnStartEvent,
  UnitType,
  VeteranRecord,
} from './types';

function emptyArmory(): ArmoryState {
  return { infantry: 0, cavalry: 0, ranged: 0, economy: 0, magic: 0 };
}

function scaleArmory(playerArmory: ArmoryState, difficulty: Difficulty): ArmoryState {
  if (difficulty === 'easy') return emptyArmory();
  if (difficulty === 'hard') return { ...playerArmory };
  return {
    infantry: Math.floor(playerArmory.infantry * 0.5),
    cavalry: Math.floor(playerArmory.cavalry * 0.5),
    ranged: Math.floor(playerArmory.ranged * 0.5),
    economy: Math.floor(playerArmory.economy * 0.5),
    magic: Math.floor(playerArmory.magic * 0.5),
  };
}

export function createCampaignBattle(
  missionIndex: number,
  progress: CampaignProgress,
): BattleState {
  const def = CAMPAIGN_MISSIONS[missionIndex];
  if (!def) {
    throw new Error(`Invalid mission index: ${missionIndex}`);
  }

  let nextId = 1;
  const playerArmory = { ...progress.armory };
  const enemyArmory = { ...def.enemyArmory };

  const tiles = structuredClone(def.tiles);
  const structures = def.structures.map((s) =>
    buildStructureFromPlacement(`struct_${nextId++}`, s, enemyArmory),
  );

  // Inject Royal Guard into up to 3 starting non-Commander player slots on Mission 2+ (index >= 1)
  const units = def.units.map((u) => structuredClone(u));
  const guardIndices: number[] = [];
  if (missionIndex >= 1 && progress.royalGuard.length > 0) {
    let gIdx = 0;
    for (let i = 0; i < units.length && gIdx < progress.royalGuard.length && gIdx < 3; i++) {
      if (units[i].faction === 'player' && units[i].type !== 'commander') {
        const guard = progress.royalGuard[gIdx];
        units[i].type = guard.type;
        units[i].xp = guard.xp;
        units[i].rank = guard.rank;
        guardIndices.push(i);
        gIdx++;
      }
    }
  }

  const builtUnits = units.map((u, idx) => {
    const armory = u.faction === 'player' ? playerArmory : enemyArmory;
    const cmdLv = u.faction === 'player' ? progress.commanderLevel : def.enemyCommanderLevel;
    return createInitialUnitFromTemplate(
      `unit_${nextId++}`,
      u,
      armory,
      cmdLv,
      guardIndices.includes(idx) ? { isRoyalGuard: true } : undefined,
    );
  });

  const playerStartGold = def.startingGold.player + (playerArmory.economy >= 1 ? 100 : 0);
  const playerStartMana = Math.min(
    MAX_MANA,
    def.startingMana.player + (playerArmory.magic >= 1 ? 15 : 0),
  );
  const enemyStartGold = def.startingGold.enemy + (enemyArmory.economy >= 1 ? 100 : 0);
  const enemyStartMana = Math.min(
    MAX_MANA,
    def.startingMana.enemy + (enemyArmory.magic >= 1 ? 15 : 0),
  );

  return {
    id: `campaign_${missionIndex}_${Date.now()}`,
    mode: 'campaign',
    missionIndex,
    title: def.title,
    briefing: def.briefing,
    parTurns: def.parTurns,
    difficulty: def.difficulty,
    width: def.width,
    height: def.height,
    turn: 1,
    currentFaction: 'player',
    winner: null,
    winReason: null,
    gold: { player: playerStartGold, enemy: enemyStartGold },
    mana: { player: playerStartMana, enemy: enemyStartMana },
    rage: { player: 0, enemy: 0 },
    spellUsedThisTurn: { player: false, enemy: false },
    commanderLevel: { player: progress.commanderLevel, enemy: def.enemyCommanderLevel },
    armory: { player: playerArmory, enemy: enemyArmory },
    unlocks: structuredClone(def.unlocks),
    tiles,
    structures,
    units: builtUnits,
    undoSnapshot: null,
    playerLosses: 0,
    enemyLosses: 0,
    playerCommanderXpEarned: 0,
    nextEntityId: nextId,
    objective: def.objective ? structuredClone(def.objective) : undefined,
    supplyChests: def.supplyChests ? structuredClone(def.supplyChests) : undefined,
    reinforcements: def.reinforcements ? structuredClone(def.reinforcements) : undefined,
  };
}

export function createSkirmishBattle(
  config: SkirmishConfig,
  progress: CampaignProgress,
): BattleState {
  const gen = generateSkirmishMap(config.size, config.biome, config.seed);
  const playerArmory = { ...progress.armory };
  const enemyArmory = scaleArmory(playerArmory, config.difficulty);
  const enemyCmdLv =
    config.difficulty === 'easy'
      ? 1
      : config.difficulty === 'medium'
        ? Math.max(1, Math.floor(progress.commanderLevel * 0.5))
        : progress.commanderLevel;

  let nextId = 1;
  const builtUnits = gen.units.map((u) =>
    createInitialUnitFromTemplate(
      `unit_${nextId++}`,
      u,
      u.faction === 'player' ? playerArmory : enemyArmory,
      u.faction === 'player' ? progress.commanderLevel : enemyCmdLv,
    ),
  );

  const biomeLabel =
    config.biome === 'plains'
      ? 'Thảo Nguyên'
      : config.biome === 'mountain'
        ? 'Đèo Núi'
        : config.biome === 'river'
          ? 'Sông Cầu'
          : 'Hỗn Hợp';

  return {
    id: `skirmish_${config.size}_${config.seed}_${Date.now()}`,
    mode: 'skirmish',
    missionIndex: null,
    title: `Giao Tranh ${config.size}×${config.size} — ${biomeLabel}`,
    briefing: 'Chiếm Thành Chính hoặc hạ gục Tướng Chỉ Huy địch trên sa bàn đối xứng.',
    parTurns: config.size + 4,
    difficulty: config.difficulty,
    width: gen.width,
    height: gen.height,
    turn: 1,
    currentFaction: 'player',
    winner: null,
    winReason: null,
    gold: {
      player: 550 + (playerArmory.economy >= 1 ? 100 : 0),
      enemy: 550 + (enemyArmory.economy >= 1 ? 100 : 0),
    },
    mana: {
      player: Math.min(MAX_MANA, 50 + (playerArmory.magic >= 1 ? 15 : 0)),
      enemy: Math.min(MAX_MANA, 50 + (enemyArmory.magic >= 1 ? 15 : 0)),
    },
    rage: { player: 0, enemy: 0 },
    spellUsedThisTurn: { player: false, enemy: false },
    commanderLevel: { player: progress.commanderLevel, enemy: enemyCmdLv },
    armory: { player: playerArmory, enemy: enemyArmory },
    unlocks: {
      units: ['commander', 'swordsman', 'spearman', 'archer', 'cavalry', 'mage', 'catapult'],
      structures: [
        'barricade',
        'watchtower',
        'field_forge',
        'wood_bridge',
        'upgrade_village',
        'upgrade_barracks',
      ],
      spells: ['fortify_will', 'stone_wall', 'meteor_rain', 'frost_storm', 'revival_horn'],
      aiCanBuild: true,
      aiCanUpgrade: true,
      aiSpells: ['fortify_will', 'stone_wall', 'meteor_rain', 'frost_storm', 'revival_horn'],
      aiStructures: ['barricade', 'watchtower', 'field_forge'],
    },
    tiles: gen.tiles,
    structures: [],
    units: builtUnits,
    undoSnapshot: null,
    playerLosses: 0,
    enemyLosses: 0,
    playerCommanderXpEarned: 0,
    nextEntityId: nextId,
    skirmishConfig: config,
  };
}

export function moveUnit(state: BattleState, unitId: string, dest: Coord): BattleState {
  if (state.winner) return state;
  const unit = state.units.find((u) => u.id === unitId && u.hp > 0);
  if (!unit || unit.faction !== state.currentFaction || unit.acted || unit.moved) return state;
  if (unit.col === dest.col && unit.row === dest.row) return state;

  const reachable = getReachableTiles(state, unitId);
  if (!reachable.has(`${dest.col},${dest.row}`)) return state;

  const next: BattleState = structuredClone(state);
  const movedUnit = next.units.find((u) => u.id === unitId)!;
  const prevTile = next.tiles[movedUnit.row][movedUnit.col];
  const dist = manhattan({ col: movedUnit.col, row: movedUnit.row }, dest);

  next.undoSnapshot = {
    unitId: movedUnit.id,
    fromCol: movedUnit.col,
    fromRow: movedUnit.row,
    prevCapturePoints: prevTile.capturePoints,
    prevCapturingUnitId: prevTile.capturingUnitId,
  };

  // Leaving a partially captured tile resets its CP
  if (prevTile.capturingUnitId === movedUnit.id) {
    prevTile.capturePoints = prevTile.maxCapturePoints;
    prevTile.capturingUnitId = null;
  }

  movedUnit.col = dest.col;
  movedUnit.row = dest.row;
  movedUnit.moved = true;
  movedUnit.lastMoveDist = dist;

  // Collect supply chest if present at destination
  if (next.supplyChests && next.supplyChests.length > 0) {
    const chestIdx = next.supplyChests.findIndex(
      (c) => c.col === dest.col && c.row === dest.row,
    );
    if (chestIdx >= 0) {
      const chest = next.supplyChests[chestIdx];
      next.supplyChests.splice(chestIdx, 1);
      if (chest.rewardType === 'gold') {
        next.gold[movedUnit.faction] += chest.amount;
      } else if (chest.rewardType === 'mana') {
        next.mana[movedUnit.faction] = Math.min(
          MAX_MANA,
          next.mana[movedUnit.faction] + chest.amount,
        );
      } else if (chest.rewardType === 'rally') {
        movedUnit.hp = Math.min(movedUnit.maxHp, movedUnit.hp + chest.amount);
        movedUnit.morale = clampMorale(movedUnit.morale + 20);
      }
      next.undoSnapshot = null; // Chest collection cannot be undone
    }
  }

  return next;
}

export function undoLastMove(state: BattleState): BattleState {
  const snap = state.undoSnapshot;
  if (!snap || state.winner) return state;

  const next: BattleState = structuredClone(state);
  const unit = next.units.find((u) => u.id === snap.unitId && u.hp > 0);
  if (!unit || unit.acted) {
    next.undoSnapshot = null;
    return next;
  }

  unit.col = snap.fromCol;
  unit.row = snap.fromRow;
  unit.moved = false;
  unit.lastMoveDist = 0;

  const tile = next.tiles[snap.fromRow][snap.fromCol];
  tile.capturePoints = snap.prevCapturePoints;
  tile.capturingUnitId = snap.prevCapturingUnitId;
  next.undoSnapshot = null;

  return next;
}

export function waitUnit(state: BattleState, unitId: string): BattleState {
  const unit = state.units.find((u) => u.id === unitId && u.hp > 0);
  if (!unit || unit.faction !== state.currentFaction || unit.acted) return state;

  const next: BattleState = structuredClone(state);
  const target = next.units.find((u) => u.id === unitId)!;
  target.moved = true;
  target.acted = true;
  next.undoSnapshot = null;
  return next;
}

export function getRecruitCost(unitType: UnitType, armory: ArmoryState): number {
  const base = UNIT_CONFIG[unitType].cost;
  return armory.economy >= 3 ? Math.round(base * 0.85) : base;
}

export function canRecruitOnTile(state: BattleState, coord: Coord): boolean {
  if (state.winner) return false;
  if (coord.row < 0 || coord.row >= state.height || coord.col < 0 || coord.col >= state.width) {
    return false;
  }
  const tile = state.tiles[coord.row][coord.col];
  if (tile.owner !== state.currentFaction) return false;
  if (!TERRAIN_CONFIG[tile.type].canRecruit) return false;
  if (getUnitAt(state, coord.col, coord.row)) return false;
  if (getStructureAt(state, coord.col, coord.row)) return false;
  return true;
}

export function recruitUnit(
  state: BattleState,
  tileCoord: Coord,
  unitType: UnitType,
): BattleState {
  if (unitType === 'commander') return state;
  if (!canRecruitOnTile(state, tileCoord)) return state;
  if (!state.unlocks.units.includes(unitType)) return state;

  const faction = state.currentFaction;
  const armory = state.armory[faction];
  const cost = getRecruitCost(unitType, armory);
  if (state.gold[faction] < cost) return state;

  const next: BattleState = structuredClone(state);
  next.gold[faction] -= cost;
  next.undoSnapshot = null;

  const tile = next.tiles[tileCoord.row][tileCoord.col];
  const isWarFortress = tile.type === 'war_fortress';
  const newUnit = createInitialUnitFromTemplate(
    `unit_${next.nextEntityId++}`,
    {
      type: unitType,
      faction,
      col: tileCoord.col,
      row: tileCoord.row,
      xp: isWarFortress ? 40 : 0,
      rank: 0,
    },
    armory,
    next.commanderLevel[faction],
    {
      moved: true,
      acted: true,
      morale: isWarFortress ? Math.max(armory.magic >= 2 ? 80 : INITIAL_MORALE, 85) : armory.magic >= 2 ? 80 : INITIAL_MORALE,
    },
  );

  next.units.push(newUnit);
  return next;
}

export function endTurn(state: BattleState): { state: BattleState; events: TurnStartEvent[] } {
  if (state.winner) {
    return { state, events: [] };
  }

  const next: BattleState = structuredClone(state);
  const finishingFaction = next.currentFaction;

  // Clear per-turn buffs/debuffs on units of the faction finishing its turn
  for (const u of next.units) {
    if (u.faction === finishingFaction) {
      u.atkBuffBonus = 0;
      u.moveBuffBonus = 0;
    }
  }

  next.undoSnapshot = null;
  if (finishingFaction === 'player') {
    next.currentFaction = 'enemy';
  } else {
    next.currentFaction = 'player';
    next.turn += 1;
  }

  return processTurnStart(next);
}

export function computeCommanderLevelFromXp(xp: number): number {
  let lv = 1;
  for (let i = 0; i < COMMANDER_XP_THRESHOLDS.length; i++) {
    if (xp >= COMMANDER_XP_THRESHOLDS[i]) {
      lv = i + 2;
    }
  }
  return Math.min(10, lv);
}

export function resolveBattleOutcome(
  state: BattleState,
  progress: CampaignProgress,
): { updatedProgress: CampaignProgress; rewardSummary: BattleRewardSummary } {
  const updated: CampaignProgress = structuredClone(progress);
  updated.totalBattles += 1;

  const won = state.winner === 'player';
  const fastClearBonus = won && state.turn <= state.parTurns;
  const lowLossBonus = won && state.playerLosses <= 2;

  let medalsEarned = 0;
  let starsEarned = 0;
  let royalGuardUpdated = false;

  if (won) {
    updated.totalWins += 1;
    starsEarned = 1 + (fastClearBonus ? 1 : 0) + (lowLossBonus ? 1 : 0);

    if (state.mode === 'campaign' && state.missionIndex !== null) {
      const mIdx = state.missionIndex;
      const isFrontierFirstClear =
        mIdx === progress.highestUnlockedMission && !progress.missionStars[mIdx];

      if (isFrontierFirstClear) {
        // 50..70 base + 0..40 bonuses => strictly within 50..110
        const base = 50 + Math.floor((mIdx * 20) / 9);
        medalsEarned = base + (fastClearBonus ? 20 : 0) + (lowLossBonus ? 20 : 0);
        updated.highestUnlockedMission = Math.min(9, mIdx + 1);

        // Review Focus #4: Update Royal Guard ONLY when clearing frontier campaign mission
        const survivors: VeteranRecord[] = state.units
          .filter((u) => u.hp > 0 && u.faction === 'player' && u.type !== 'commander')
          .sort((a, b) => b.xp - a.xp)
          .slice(0, 3)
          .map((u) => ({
            type: u.type as Exclude<UnitType, 'commander'>,
            xp: u.xp,
            rank: u.rank,
          }));
        updated.royalGuard = survivors;
        royalGuardUpdated = true;
      } else {
        // Replay already-cleared campaign mission: 30..60 Medals, NEVER touches Royal Guard
        medalsEarned = 30 + (fastClearBonus ? 15 : 0) + (lowLossBonus ? 15 : 0);
      }

      updated.missionStars[mIdx] = Math.max(updated.missionStars[mIdx] ?? 0, starsEarned);
    } else {
      // Skirmish win: 35 / 55 / 80
      medalsEarned = state.difficulty === 'easy' ? 35 : state.difficulty === 'medium' ? 55 : 80;
    }
  } else {
    // Defeat (>= 3 turns still awards 20 Medals)
    medalsEarned = state.turn >= 3 ? 20 : 0;
  }

  updated.medals += medalsEarned;

  const baseCmdXp = won ? 50 : state.turn >= 3 ? 20 : 0;
  const commanderXpEarned = baseCmdXp + Math.round(state.playerCommanderXpEarned * 0.5);
  updated.commanderXp += commanderXpEarned;

  const newLevel = computeCommanderLevelFromXp(updated.commanderXp);
  const commanderLeveledUp = newLevel > updated.commanderLevel;
  updated.commanderLevel = newLevel;

  return {
    updatedProgress: updated,
    rewardSummary: {
      won,
      medalsEarned,
      starsEarned,
      commanderXpEarned,
      commanderLeveledUp,
      newCommanderLevel: newLevel,
      fastClearBonus,
      lowLossBonus,
      royalGuardUpdated,
    },
  };
}
