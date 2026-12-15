export type Faction = 'player' | 'enemy';
export type Owner = Faction | 'neutral';

export type TileType =
  | 'plains'
  | 'road'
  | 'forest'
  | 'hill'
  | 'mountain'
  | 'river'
  | 'bridge'
  | 'village'
  | 'fortified_village'
  | 'crystal_shrine'
  | 'barracks'
  | 'war_fortress'
  | 'citadel';

export type StructureType = 'barricade' | 'watchtower' | 'field_forge' | 'stone_wall';

export type UnitType =
  | 'commander'
  | 'swordsman'
  | 'spearman'
  | 'archer'
  | 'cavalry'
  | 'mage'
  | 'catapult';

export type MoveClass = 'infantry' | 'cavalry' | 'siege';

export type SpellId =
  | 'fortify_will'
  | 'stone_wall'
  | 'meteor_rain'
  | 'frost_storm'
  | 'revival_horn';

export type CommanderSkillId = 'charge_order' | 'rally_ranks' | 'royal_arrow_storm';

export type Difficulty = 'easy' | 'medium' | 'hard';
export type SkirmishBiome = 'plains' | 'mountain' | 'river' | 'mixed';

export type ArmoryBranch = 'infantry' | 'cavalry' | 'ranged' | 'economy' | 'magic';

export interface ArmoryState {
  infantry: number; // 0..3
  cavalry: number;  // 0..3
  ranged: number;   // 0..3
  economy: number;  // 0..3
  magic: number;    // 0..3
}

export interface Coord {
  col: number;
  row: number;
}

export type TileHazard = 'fire' | 'ice';

export interface TileState {
  col: number;
  row: number;
  type: TileType;
  owner: Owner;
  capturePoints: number;
  maxCapturePoints: number;
  capturingUnitId: string | null;
  hazard?: TileHazard | null;
  hazardTurns?: number;
}

export interface StructureState {
  id: string;
  type: StructureType;
  owner: Faction;
  col: number;
  row: number;
  hp: number;
  maxHp: number;
  def: number;
  turnsRemaining: number | null; // 3 turns for stone_wall, null = permanent
}

export interface UnitState {
  id: string;
  type: UnitType;
  faction: Faction;
  col: number;
  row: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  move: number;
  xp: number;
  rank: 0 | 1 | 2; // 0 = Tân binh, 1 = ★, 2 = ★★
  morale: number;  // 0..100
  moved: boolean;
  acted: boolean;
  // Temporary per-turn buffs/debuffs
  atkBuffBonus: number;   // e.g. +0.25 from spell, +0.20 from Charge Order
  moveBuffBonus: number;  // e.g. +1 from Charge Order, -2 from Frost Storm
  lastMoveDist?: number;  // distance moved this turn (for Cavalry charge crit)
  isRoyalGuard?: boolean;
}

export interface UndoMoveSnapshot {
  unitId: string;
  fromCol: number;
  fromRow: number;
  prevCapturePoints: number;
  prevCapturingUnitId: string | null;
}

export interface MissionUnlockConfig {
  units: UnitType[];
  structures: Array<Exclude<StructureType, 'stone_wall'> | 'wood_bridge' | 'upgrade_village' | 'upgrade_barracks'>;
  spells: SpellId[];
  aiCanBuild: boolean;
  aiCanUpgrade: boolean;
  aiSpells: SpellId[];
  aiStructures: Array<Exclude<StructureType, 'stone_wall'>>;
}

export type MissionObjectiveType = 'conquer' | 'survive' | 'hold_points' | 'destroy_forts';

export interface MissionObjective {
  type: MissionObjectiveType;
  label: string;
  surviveTurns?: number;
  targetPoints?: Coord[];
  holdTurnsRequired?: number;
  holdCounter?: number;
}

export interface SupplyChest {
  id: string;
  col: number;
  row: number;
  rewardType: 'gold' | 'mana' | 'rally';
  amount: number;
}

export interface ReinforcementWave {
  id: string;
  turn: number;
  faction: Faction;
  units: Array<{ type: UnitType; col: number; row: number; rank?: 0 | 1 | 2 }>;
  spawned?: boolean;
}

export interface BattleState {
  id: string;
  mode: 'campaign' | 'skirmish';
  missionIndex: number | null; // 0..9 for campaign, null for skirmish
  title: string;
  briefing: string;
  parTurns: number;
  difficulty: Difficulty;
  width: number;
  height: number;
  turn: number;
  currentFaction: Faction;
  winner: Faction | null;
  winReason: 'citadel_captured' | 'commander_defeated' | 'objective_completed' | 'survived_turns' | null;
  gold: Record<Faction, number>;
  mana: Record<Faction, number>;
  rage: Record<Faction, number>;
  spellUsedThisTurn: Record<Faction, boolean>;
  commanderLevel: Record<Faction, number>;
  armory: Record<Faction, ArmoryState>;
  unlocks: MissionUnlockConfig;
  tiles: TileState[][]; // [row][col]
  structures: StructureState[];
  units: UnitState[];
  undoSnapshot: UndoMoveSnapshot | null;
  playerLosses: number;
  enemyLosses: number;
  playerCommanderXpEarned: number;
  nextEntityId: number;
  skirmishConfig?: SkirmishConfig;
  objective?: MissionObjective;
  supplyChests?: SupplyChest[];
  reinforcements?: ReinforcementWave[];
}

export interface SkirmishConfig {
  size: 8 | 10 | 12;
  biome: SkirmishBiome;
  difficulty: Difficulty;
  seed: number;
}

export interface VeteranRecord {
  type: Exclude<UnitType, 'commander'>;
  xp: number;
  rank: 0 | 1 | 2;
}

export interface UserSettings {
  soundEnabled: boolean;
  reduceShake: boolean;
  aiSpeed: 1 | 2;
}

export interface CampaignProgress {
  highestUnlockedMission: number; // 0..9
  missionStars: Record<number, number>; // missionIndex -> 1..3 stars
  medals: number;
  commanderLevel: number; // 1..10
  commanderXp: number;
  armory: ArmoryState;
  royalGuard: VeteranRecord[]; // up to 3
  totalWins: number;
  totalBattles: number;
}

export interface SaveData {
  schemaVersion: 1;
  progress: CampaignProgress;
  settings: UserSettings;
  activeBattle: BattleState | null;
}

export interface KnockbackPreview {
  from: Coord;
  to: Coord;
  outcome: 'pushed' | 'wall_slam' | 'unit_slam' | 'hazard_slam';
  bonusDamage: number;
  collidedUnitId?: string;
}

export interface CombatPreview {
  attackerId: string;
  targetType: 'unit' | 'structure';
  targetUnitId: string | null;
  targetStructureId: string | null;
  attackerDamage: number;
  counterDamage: number;
  attackerHpBefore: number;
  attackerHpAfter: number;
  targetHpBefore: number;
  targetHpAfter: number;
  matchupLabel: 'advantage' | 'disadvantage' | 'neutral';
  matchupMult: number;
  attackerXpGain: number;
  defenderXpGain: number;
  canCounter: boolean;
  terrainDefPct: number;
  attackerMoraleTier: 'high' | 'normal' | 'panic';
  defenderMoraleTier: 'high' | 'normal' | 'panic';
  isCrit?: boolean;
  critReason?: string | null;
  pincerAllyId?: string | null;
  pincerDamage?: number;
  knockback?: KnockbackPreview | null;
}

export type TurnStartEvent =
  | { type: 'income'; faction: Faction; gold: number; mana: number }
  | { type: 'heal'; unitId: string; col: number; row: number; amount: number }
  | { type: 'morale'; unitId: string; col: number; row: number; delta: number; reason: string }
  | { type: 'tower_fire'; fromCol: number; fromRow: number; toCol: number; toRow: number; targetUnitId: string; damage: number; killed: boolean }
  | { type: 'structure_expired'; col: number; row: number; structureType: StructureType }
  | { type: 'hazard_burn'; unitId: string; col: number; row: number; damage: number; killed: boolean }
  | { type: 'reinforcement'; faction: Faction; col: number; row: number; unitType: UnitType }
  | { type: 'chest_collected'; faction: Faction; col: number; row: number; rewardType: 'gold' | 'mana' | 'rally'; amount: number }
  | { type: 'objective_progress'; message: string };

export interface EnemyIntent {
  unitId: string;
  from: Coord;
  dest: Coord;
  target: Coord;
  predictedDamage: number;
}

export type BuildActionKind =
  | 'barricade'
  | 'watchtower'
  | 'field_forge'
  | 'wood_bridge'
  | 'upgrade_village'
  | 'upgrade_barracks';

export interface BuildOption {
  kind: BuildActionKind;
  label: string;
  description: string;
  goldCost: number;
  manaCost: number;
  targets: Coord[];
  canAfford: boolean;
  blockedReason?: string;
}

export interface BuildAction {
  kind: BuildActionKind;
  target: Coord;
}

export type AiAction =
  | { kind: 'spell'; spellId: SpellId; target: Coord }
  | { kind: 'commander_skill'; skillId: CommanderSkillId; target?: Coord }
  | { kind: 'recruit'; coord: Coord; unitType: UnitType }
  | { kind: 'move_attack'; unitId: string; dest: Coord; target: Coord }
  | { kind: 'move_capture'; unitId: string; dest: Coord }
  | { kind: 'move_build'; unitId: string; dest: Coord; build: BuildAction }
  | { kind: 'move_wait'; unitId: string; dest: Coord };

export interface BattleRewardSummary {
  won: boolean;
  medalsEarned: number;
  starsEarned: number;
  commanderXpEarned: number;
  commanderLeveledUp: boolean;
  newCommanderLevel: number;
  fastClearBonus: boolean;
  lowLossBonus: boolean;
  royalGuardUpdated: boolean;
}
