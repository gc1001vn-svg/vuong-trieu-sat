import type {
  ArmoryState,
  BattleState,
  Faction,
  Owner,
  StructureState,
  StructureType,
  TileState,
  TileType,
  UnitState,
  UnitType,
} from '../../src/engine/types';
import {
  INITIAL_MORALE,
  STRUCTURE_CONFIG,
  TERRAIN_CONFIG,
  UNIT_CONFIG,
} from '../../src/engine/constants';

export function emptyArmory(): ArmoryState {
  return { infantry: 0, cavalry: 0, ranged: 0, economy: 0, magic: 0 };
}

export function makeTile(col: number, row: number, type: TileType = 'plains', owner: Owner = 'neutral'): TileState {
  const cfg = TERRAIN_CONFIG[type];
  return {
    col,
    row,
    type,
    owner,
    capturePoints: cfg.capturePoints,
    maxCapturePoints: cfg.capturePoints,
    capturingUnitId: null,
  };
}

export function makeUnit(
  id: string,
  type: UnitType,
  faction: Faction,
  col: number,
  row: number,
  overrides: Partial<UnitState> = {},
): UnitState {
  const cfg = UNIT_CONFIG[type];
  return {
    id,
    type,
    faction,
    col,
    row,
    hp: cfg.hp,
    maxHp: cfg.hp,
    atk: cfg.atk,
    def: cfg.def,
    move: cfg.move,
    xp: 0,
    rank: 0,
    morale: INITIAL_MORALE,
    moved: false,
    acted: false,
    atkBuffBonus: 0,
    moveBuffBonus: 0,
    ...overrides,
  };
}

export function makeStructure(
  id: string,
  type: StructureType,
  owner: Faction,
  col: number,
  row: number,
  overrides: Partial<StructureState> = {},
): StructureState {
  const cfg = STRUCTURE_CONFIG[type];
  return {
    id,
    type,
    owner,
    col,
    row,
    hp: cfg.hp,
    maxHp: cfg.hp,
    def: cfg.def,
    turnsRemaining: type === 'stone_wall' ? 3 : null,
    ...overrides,
  };
}

export function makeBlankBattle(width = 8, height = 8, overrides: Partial<BattleState> = {}): BattleState {
  const tiles: TileState[][] = [];
  for (let row = 0; row < height; row++) {
    const r: TileState[] = [];
    for (let col = 0; col < width; col++) {
      r.push(makeTile(col, row, 'plains', 'neutral'));
    }
    tiles.push(r);
  }
  tiles[0][0] = makeTile(0, 0, 'citadel', 'player');
  tiles[height - 1][width - 1] = makeTile(width - 1, height - 1, 'citadel', 'enemy');

  return {
    id: 'test-battle',
    mode: 'skirmish',
    missionIndex: null,
    title: 'Test Battle',
    briefing: 'Test',
    parTurns: 10,
    difficulty: 'medium',
    width,
    height,
    turn: 1,
    currentFaction: 'player',
    winner: null,
    winReason: null,
    gold: { player: 600, enemy: 600 },
    mana: { player: 100, enemy: 100 },
    rage: { player: 0, enemy: 0 },
    spellUsedThisTurn: { player: false, enemy: false },
    commanderLevel: { player: 1, enemy: 1 },
    armory: { player: emptyArmory(), enemy: emptyArmory() },
    unlocks: {
      units: ['commander', 'swordsman', 'spearman', 'archer', 'cavalry', 'mage', 'catapult'],
      structures: ['barricade', 'watchtower', 'field_forge', 'wood_bridge', 'upgrade_village', 'upgrade_barracks'],
      spells: ['fortify_will', 'stone_wall', 'meteor_rain', 'frost_storm', 'revival_horn'],
      aiCanBuild: true,
      aiCanUpgrade: true,
      aiSpells: ['fortify_will', 'stone_wall', 'meteor_rain', 'frost_storm', 'revival_horn'],
      aiStructures: ['barricade', 'watchtower', 'field_forge'],
    },
    tiles,
    structures: [],
    units: [],
    undoSnapshot: null,
    playerLosses: 0,
    enemyLosses: 0,
    playerCommanderXpEarned: 0,
    nextEntityId: 100,
    ...overrides,
  };
}
