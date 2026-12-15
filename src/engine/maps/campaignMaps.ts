import { INITIAL_MORALE, STRUCTURE_CONFIG, TERRAIN_CONFIG, UNIT_CONFIG } from '../constants';
import type {
  ArmoryState,
  Difficulty,
  Faction,
  MissionObjective,
  MissionUnlockConfig,
  Owner,
  ReinforcementWave,
  StructureState,
  StructureType,
  SupplyChest,
  TileState,
  TileType,
  UnitState,
  UnitType,
} from '../types';

export interface UnitPlacement {
  type: UnitType;
  faction: Faction;
  col: number;
  row: number;
  hp?: number;
  xp?: number;
  rank?: 0 | 1 | 2;
}

export interface StructurePlacement {
  type: StructureType;
  owner: Faction;
  col: number;
  row: number;
}

export interface CampaignMissionDef {
  index: number;
  title: string;
  briefing: string;
  width: number;
  height: number;
  parTurns: number;
  difficulty: Difficulty;
  startingGold: { player: number; enemy: number };
  startingMana: { player: number; enemy: number };
  enemyCommanderLevel: number;
  enemyArmory: ArmoryState;
  unlocks: MissionUnlockConfig;
  tiles: TileState[][];
  structures: StructurePlacement[];
  units: UnitPlacement[];
  objective?: MissionObjective;
  supplyChests?: SupplyChest[];
  reinforcements?: ReinforcementWave[];
}

export function getMissionUnlocks(missionIndex: number): MissionUnlockConfig {
  const units: UnitType[] = ['commander', 'swordsman', 'archer'];
  if (missionIndex >= 1) units.push('spearman', 'cavalry');
  if (missionIndex >= 2) units.push('mage');
  if (missionIndex >= 3) units.push('catapult');

  const structures: MissionUnlockConfig['structures'] = ['barricade'];
  if (missionIndex >= 1) structures.push('watchtower');
  if (missionIndex >= 2) structures.push('field_forge');
  if (missionIndex >= 3) structures.push('upgrade_village');
  if (missionIndex >= 4) structures.push('upgrade_barracks');
  if (missionIndex >= 5) structures.push('wood_bridge');

  const spells: MissionUnlockConfig['spells'] = ['fortify_will'];
  if (missionIndex >= 1) spells.push('stone_wall');
  if (missionIndex >= 3) spells.push('meteor_rain');
  if (missionIndex >= 5) spells.push('frost_storm');
  if (missionIndex >= 7) spells.push('revival_horn');

  const aiStructures: MissionUnlockConfig['aiStructures'] = ['barricade'];
  if (missionIndex >= 1) aiStructures.push('watchtower');
  if (missionIndex >= 2) aiStructures.push('field_forge');

  const aiSpells: MissionUnlockConfig['aiSpells'] = ['fortify_will'];
  if (missionIndex >= 1) aiSpells.push('stone_wall');
  if (missionIndex >= 3) aiSpells.push('meteor_rain');
  if (missionIndex >= 5) aiSpells.push('frost_storm');
  if (missionIndex >= 7) aiSpells.push('revival_horn');

  return {
    units,
    structures,
    spells,
    aiCanBuild: true,
    aiCanUpgrade: missionIndex >= 3,
    aiSpells,
    aiStructures,
  };
}

function makeTileFromChar(ch: string, col: number, row: number): TileState {
  let type: TileType = 'plains';
  let owner: Owner = 'neutral';

  switch (ch) {
    case '.':
      type = 'plains';
      break;
    case '=':
      type = 'road';
      break;
    case 'f':
      type = 'forest';
      break;
    case 'h':
      type = 'hill';
      break;
    case 'm':
      type = 'mountain';
      break;
    case '~':
      type = 'river';
      break;
    case 'b':
      type = 'bridge';
      break;
    case 'v':
      type = 'village';
      owner = 'neutral';
      break;
    case 'V':
      type = 'village';
      owner = 'player';
      break;
    case 'w':
      type = 'village';
      owner = 'enemy';
      break;
    case 'F':
      type = 'fortified_village';
      owner = 'enemy';
      break;
    case 'P':
      type = 'fortified_village';
      owner = 'player';
      break;
    case 'c':
      type = 'crystal_shrine';
      owner = 'neutral';
      break;
    case 'k':
      type = 'barracks';
      owner = 'neutral';
      break;
    case 'K':
      type = 'barracks';
      owner = 'player';
      break;
    case 'E':
      type = 'barracks';
      owner = 'enemy';
      break;
    case 'W':
      type = 'war_fortress';
      owner = 'enemy';
      break;
    case '1':
      type = 'citadel';
      owner = 'player';
      break;
    case '2':
      type = 'citadel';
      owner = 'enemy';
      break;
    default:
      throw new Error(`Unknown map tile char: "${ch}" at (${col},${row})`);
  }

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

function parseAsciiGrid(rows: string[]): TileState[][] {
  const height = rows.length;
  const width = rows[0].length;
  const grid: TileState[][] = [];
  for (let r = 0; r < height; r++) {
    if (rows[r].length !== width) {
      throw new Error(`Row ${r} width ${rows[r].length} != ${width}`);
    }
    const rowTiles: TileState[] = [];
    for (let c = 0; c < width; c++) {
      rowTiles.push(makeTileFromChar(rows[r][c], c, r));
    }
    grid.push(rowTiles);
  }
  return grid;
}

export const CAMPAIGN_MISSIONS: CampaignMissionDef[] = [
  // Mission 1 (8x8): Biên Ải Bình Minh
  {
    index: 0,
    title: 'Màn 1: Biên Ải Bình Minh',
    briefing: 'Chiếm Làng và Mỏ Ma Tinh lấy tài nguyên, dựng Rào Chông chặn bước Đế Chế Sắt.\nDùng phép Cường Hóa Chiến Ý để đè bẹp tuyến đầu địch.',
    width: 8,
    height: 8,
    parTurns: 10,
    difficulty: 'easy',
    startingGold: { player: 350, enemy: 300 },
    startingMana: { player: 45, enemy: 30 },
    enemyCommanderLevel: 1,
    enemyArmory: { infantry: 0, cavalry: 0, ranged: 0, economy: 0, magic: 0 },
    unlocks: getMissionUnlocks(0),
    tiles: parseAsciiGrid([
      'mm..wE2m',
      'm.f..==.',
      '.h.v.=.w',
      '..f.c.f.',
      '.f.c.h..',
      'v.=.v.h.',
      '.==..f.m',
      '1KV..fmm',
    ]),
    structures: [],
    units: [
      { type: 'commander', faction: 'player', col: 1, row: 6 },
      { type: 'swordsman', faction: 'player', col: 2, row: 6 },
      { type: 'swordsman', faction: 'player', col: 1, row: 5 },
      { type: 'archer', faction: 'player', col: 0, row: 6 },
      { type: 'commander', faction: 'enemy', col: 6, row: 1 },
      { type: 'swordsman', faction: 'enemy', col: 5, row: 1 },
      { type: 'swordsman', faction: 'enemy', col: 6, row: 2 },
      { type: 'archer', faction: 'enemy', col: 7, row: 1 },
    ],
  },

  // Mission 2 (9x9): Cầu Đá Sông Bạc
  {
    index: 1,
    title: 'Màn 2: Cầu Đá Sông Bạc',
    briefing: 'Sông Bạc chia đôi chiến trường qua hai cây Cầu Đá hẹp.\nMở khóa Thương Binh, Kỵ Binh cùng Tháp Canh và Tường Đá để giữ chốt.',
    width: 9,
    height: 9,
    parTurns: 12,
    difficulty: 'easy',
    startingGold: { player: 450, enemy: 400 },
    startingMana: { player: 55, enemy: 45 },
    enemyCommanderLevel: 2,
    enemyArmory: { infantry: 0, cavalry: 0, ranged: 0, economy: 0, magic: 0 },
    unlocks: getMissionUnlocks(1),
    tiles: parseAsciiGrid([
      'm..hwE2.m',
      '.f.==.=.w',
      '..k.=.v..',
      '~~b~~~b~~',
      '.h.c.c.h.',
      '~~b~~~b~~',
      '..v.=.k..',
      'V.=.==.f.',
      'm.1KV..hm',
    ]),
    structures: [],
    units: [
      { type: 'commander', faction: 'player', col: 2, row: 7 },
      { type: 'swordsman', faction: 'player', col: 3, row: 7 },
      { type: 'spearman', faction: 'player', col: 2, row: 6 },
      { type: 'archer', faction: 'player', col: 1, row: 7 },
      { type: 'cavalry', faction: 'player', col: 4, row: 7 },
      { type: 'commander', faction: 'enemy', col: 6, row: 1 },
      { type: 'swordsman', faction: 'enemy', col: 5, row: 1 },
      { type: 'spearman', faction: 'enemy', col: 6, row: 2 },
      { type: 'archer', faction: 'enemy', col: 7, row: 1 },
      { type: 'cavalry', faction: 'enemy', col: 4, row: 1 },
    ],
  },

  // Mission 3 (10x9): Rừng Sương Mù
  {
    index: 2,
    title: 'Màn 3: Rừng Sương Mù',
    briefing: 'Rừng rậm che khuất kỵ binh và giảm sát thương. Mở khóa Pháp Sư xuyên giáp.\nDựng Lò Rèn Dã Chiến để giữ Sĩ Khí cao giữa rừng sâu.',
    width: 10,
    height: 9,
    parTurns: 13,
    difficulty: 'medium',
    startingGold: { player: 500, enemy: 480 },
    startingMana: { player: 60, enemy: 55 },
    enemyCommanderLevel: 3,
    enemyArmory: { infantry: 1, cavalry: 0, ranged: 0, economy: 0, magic: 0 },
    unlocks: getMissionUnlocks(2),
    tiles: parseAsciiGrid([
      'mf..wE2.fm',
      '.f.f==.w..',
      '..vf.c..h.',
      '.fh.ff.kf.',
      '.=.c..c.=.',
      '.fk.ff.hf.',
      '.h..c.fv..',
      '..V.==f.f.',
      'mf.1KV..fm',
    ]),
    structures: [],
    units: [
      { type: 'commander', faction: 'player', col: 3, row: 7 },
      { type: 'swordsman', faction: 'player', col: 4, row: 7 },
      { type: 'spearman', faction: 'player', col: 2, row: 7 },
      { type: 'mage', faction: 'player', col: 5, row: 7 },
      { type: 'archer', faction: 'player', col: 2, row: 8 },
      { type: 'commander', faction: 'enemy', col: 6, row: 1 },
      { type: 'swordsman', faction: 'enemy', col: 5, row: 1 },
      { type: 'spearman', faction: 'enemy', col: 7, row: 1 },
      { type: 'mage', faction: 'enemy', col: 4, row: 1 },
      { type: 'cavalry', faction: 'enemy', col: 6, row: 2 },
    ],
  },

  // Mission 4 (10x10): Hẻm Núi Pháo Đài
  {
    index: 3,
    title: 'Màn 4: Hẻm Núi Pháo Đài',
    briefing: 'Địch cố thủ sau Tháp Canh và Rào Chông trong hẻm núi đá.\nMở khóa Xe Công Thành phá công trình và phép Mưa Thiên Thạch.',
    width: 10,
    height: 10,
    parTurns: 14,
    difficulty: 'medium',
    startingGold: { player: 550, enemy: 550 },
    startingMana: { player: 75, enemy: 65 },
    enemyCommanderLevel: 3,
    enemyArmory: { infantry: 1, cavalry: 0, ranged: 1, economy: 0, magic: 0 },
    unlocks: getMissionUnlocks(3),
    tiles: parseAsciiGrid([
      'mmm.w.E2mm',
      'm.h..==w.m',
      '.v.f.=.h..',
      'm.m.c.=.m.',
      '.h.k..k.h.',
      '.m.=.c.m.m',
      '..h.=.f.v.',
      'm.V==..h.m',
      'mm1K.V..mm',
      'mmmm..mmmm',
    ]),
    structures: [
      { type: 'watchtower', owner: 'enemy', col: 4, row: 2 },
      { type: 'barricade', owner: 'enemy', col: 6, row: 3 },
    ],
    units: [
      { type: 'commander', faction: 'player', col: 3, row: 7 },
      { type: 'swordsman', faction: 'player', col: 4, row: 7 },
      { type: 'spearman', faction: 'player', col: 2, row: 7 },
      { type: 'catapult', faction: 'player', col: 2, row: 8 },
      { type: 'archer', faction: 'player', col: 4, row: 8 },
      { type: 'commander', faction: 'enemy', col: 6, row: 1 },
      { type: 'swordsman', faction: 'enemy', col: 5, row: 1 },
      { type: 'spearman', faction: 'enemy', col: 7, row: 2 },
      { type: 'archer', faction: 'enemy', col: 6, row: 2 },
      { type: 'mage', faction: 'enemy', col: 4, row: 1 },
    ],
  },

  // Mission 5 (10x10): Thung Lũng Ma Tinh
  {
    index: 4,
    title: 'Màn 5: Thung Lũng Ma Tinh',
    briefing: 'Ba Mỏ Ma Tinh chạy dọc trung tâm quyết định cục diện Ma Pháp.\nNâng Doanh Trại thành Pháo Đài Chiến Tranh để xuất quân tinh nhuệ.',
    width: 10,
    height: 10,
    parTurns: 14,
    difficulty: 'medium',
    startingGold: { player: 600, enemy: 600 },
    startingMana: { player: 65, enemy: 65 },
    enemyCommanderLevel: 4,
    enemyArmory: { infantry: 1, cavalry: 1, ranged: 1, economy: 1, magic: 1 },
    unlocks: getMissionUnlocks(4),
    tiles: parseAsciiGrid([
      'm..w.E.2.m',
      '.h.==.=.w.',
      '..k.f.c.h.',
      '.f.c..v.f.',
      '.v..hh..v.',
      '.f.v..c.f.',
      '.h.c.f.k..',
      '.V.=.==.h.',
      'm.1.K.V..m',
      'mm..ff..mm',
    ]),
    structures: [{ type: 'field_forge', owner: 'enemy', col: 5, row: 2 }],
    units: [
      { type: 'commander', faction: 'player', col: 2, row: 7 },
      { type: 'swordsman', faction: 'player', col: 3, row: 7 },
      { type: 'cavalry', faction: 'player', col: 5, row: 7 },
      { type: 'mage', faction: 'player', col: 3, row: 8 },
      { type: 'archer', faction: 'player', col: 1, row: 7 },
      { type: 'commander', faction: 'enemy', col: 7, row: 1 },
      { type: 'swordsman', faction: 'enemy', col: 6, row: 1 },
      { type: 'cavalry', faction: 'enemy', col: 4, row: 1 },
      { type: 'mage', faction: 'enemy', col: 7, row: 2 },
      { type: 'spearman', faction: 'enemy', col: 5, row: 1 },
    ],
  },

  // Mission 6 (11x10): Đèo Tuyết Đỏ
  {
    index: 5,
    title: 'Màn 6: Đèo Tuyết Đỏ',
    briefing: 'Kỵ Binh Đế Chế Sắt tràn xuống từ đèo núi phía bắc.\nTung Bão Tuyết Đóng Băng làm chậm bước tiến địch và lập hàng Thương Binh + Cầu Gỗ.',
    width: 11,
    height: 10,
    parTurns: 15,
    difficulty: 'medium',
    startingGold: { player: 650, enemy: 650 },
    startingMana: { player: 80, enemy: 75 },
    enemyCommanderLevel: 5,
    enemyArmory: { infantry: 1, cavalry: 2, ranged: 1, economy: 1, magic: 1 },
    unlocks: getMissionUnlocks(5),
    tiles: parseAsciiGrid([
      'mm..wE2..mm',
      'm.h.==.=.w.',
      '..v..c..h..',
      '.m.h.=.k.m.',
      '~~b~~~~~b~~',
      '.m.k.=.h.m.',
      '..h..c..v..',
      '.V.=.==.h.m',
      'mm..1KV..mm',
      'mmmm...mmmm',
    ]),
    structures: [{ type: 'watchtower', owner: 'enemy', col: 7, row: 2 }],
    units: [
      { type: 'commander', faction: 'player', col: 4, row: 7 },
      { type: 'spearman', faction: 'player', col: 3, row: 7 },
      { type: 'spearman', faction: 'player', col: 5, row: 7 },
      { type: 'archer', faction: 'player', col: 3, row: 8 },
      { type: 'mage', faction: 'player', col: 6, row: 7 },
      { type: 'cavalry', faction: 'player', col: 2, row: 7 },
      { type: 'commander', faction: 'enemy', col: 6, row: 1 },
      { type: 'cavalry', faction: 'enemy', col: 5, row: 1 },
      { type: 'cavalry', faction: 'enemy', col: 7, row: 1 },
      { type: 'swordsman', faction: 'enemy', col: 4, row: 2 },
      { type: 'archer', faction: 'enemy', col: 8, row: 2 },
      { type: 'catapult', faction: 'enemy', col: 6, row: 0 },
    ],
  },

  // Mission 7 (11x11): Bến Cảng Chia Cắt
  {
    index: 6,
    title: 'Màn 7: Bến Cảng Chia Cắt',
    briefing: 'Hai nhánh sông chia cắt các bãi cù lao giàu tài nguyên.\nBắc Cầu Gỗ vượt sông đánh úp sườn địch hoặc khóa chặt cầu chính.',
    width: 11,
    height: 11,
    parTurns: 16,
    difficulty: 'medium',
    startingGold: { player: 700, enemy: 700 },
    startingMana: { player: 80, enemy: 80 },
    enemyCommanderLevel: 5,
    enemyArmory: { infantry: 2, cavalry: 1, ranged: 2, economy: 1, magic: 1 },
    unlocks: getMissionUnlocks(6),
    tiles: parseAsciiGrid([
      'm..w.E.2..m',
      '.f.==.==w..',
      '~~~b~~~~~~~',
      '.h.=.v.c.h.',
      '.k.f.=.f.k.',
      '~~~~b~b~~~~',
      '.v.c.=.h.v.',
      '..f..=.f...',
      '~~~~~~~b~~~',
      '.V==.==.K.m',
      'm..1.K.V..m',
    ]),
    structures: [
      { type: 'barricade', owner: 'enemy', col: 4, row: 4 },
      { type: 'watchtower', owner: 'enemy', col: 6, row: 3 },
    ],
    units: [
      { type: 'commander', faction: 'player', col: 4, row: 9 },
      { type: 'swordsman', faction: 'player', col: 3, row: 9 },
      { type: 'spearman', faction: 'player', col: 5, row: 9 },
      { type: 'cavalry', faction: 'player', col: 7, row: 9 },
      { type: 'mage', faction: 'player', col: 2, row: 9 },
      { type: 'catapult', faction: 'player', col: 6, row: 9 },
      { type: 'commander', faction: 'enemy', col: 6, row: 1 },
      { type: 'swordsman', faction: 'enemy', col: 5, row: 1 },
      { type: 'spearman', faction: 'enemy', col: 7, row: 1 },
      { type: 'cavalry', faction: 'enemy', col: 3, row: 1 },
      { type: 'mage', faction: 'enemy', col: 8, row: 1 },
      { type: 'archer', faction: 'enemy', col: 4, row: 1 },
    ],
  },

  // Mission 8 (11x11): Vòng Vây Hắc Tháp
  {
    index: 7,
    title: 'Màn 8: Vòng Vây Hắc Tháp',
    briefing: 'Đế Chế Sắt dựng hệ thống Hắc Tháp và Pháo Đài phòng thủ dày đặc.\nMở khóa Kèn Hiệu Hồi Sinh — giữ đội hình quanh Tướng và công phá từng bước.',
    width: 11,
    height: 11,
    parTurns: 16,
    difficulty: 'hard',
    startingGold: { player: 750, enemy: 750 },
    startingMana: { player: 90, enemy: 90 },
    enemyCommanderLevel: 6,
    enemyArmory: { infantry: 2, cavalry: 2, ranged: 2, economy: 2, magic: 2 },
    unlocks: getMissionUnlocks(7),
    tiles: parseAsciiGrid([
      'mm.F.W.2.mm',
      '.h.==.==w..',
      '.f.c.h.f.w.',
      '..k.=.=.k..',
      '.h..c.c..h.',
      'm.f.===.f.m',
      '.h..v.v..h.',
      '..k.=.=.k..',
      '.V.f.h.c.f.',
      '..V==.==.h.',
      'mm.1.K.P.mm',
    ]),
    structures: [
      { type: 'watchtower', owner: 'enemy', col: 4, row: 2 },
      { type: 'watchtower', owner: 'enemy', col: 6, row: 2 },
      { type: 'field_forge', owner: 'enemy', col: 5, row: 3 },
      { type: 'barricade', owner: 'enemy', col: 5, row: 4 },
    ],
    units: [
      { type: 'commander', faction: 'player', col: 4, row: 9 },
      { type: 'swordsman', faction: 'player', col: 3, row: 9 },
      { type: 'spearman', faction: 'player', col: 5, row: 9 },
      { type: 'archer', faction: 'player', col: 2, row: 9 },
      { type: 'cavalry', faction: 'player', col: 6, row: 9 },
      { type: 'mage', faction: 'player', col: 4, row: 8 },
      { type: 'catapult', faction: 'player', col: 3, row: 10 },
      { type: 'commander', faction: 'enemy', col: 6, row: 1 },
      { type: 'swordsman', faction: 'enemy', col: 5, row: 1 },
      { type: 'spearman', faction: 'enemy', col: 7, row: 1 },
      { type: 'cavalry', faction: 'enemy', col: 4, row: 1 },
      { type: 'mage', faction: 'enemy', col: 8, row: 2 },
      { type: 'catapult', faction: 'enemy', col: 5, row: 0 },
    ],
  },

  // Mission 9 (12x11): Cửa Ngõ Kinh Đô
  {
    index: 8,
    title: 'Màn 9: Cửa Ngõ Kinh Đô',
    briefing: 'Phòng tuyến cuối cùng trước Kinh Đô Sắt với Thị Trấn Kiên Cố và Pháo Đài.\nPhối hợp Xe Công Thành, Pháp Sư và Mưa Thiên Thạch để mở đường.',
    width: 12,
    height: 11,
    parTurns: 18,
    difficulty: 'hard',
    startingGold: { player: 800, enemy: 850 },
    startingMana: { player: 95, enemy: 100 },
    enemyCommanderLevel: 7,
    enemyArmory: { infantry: 2, cavalry: 2, ranged: 3, economy: 2, magic: 2 },
    unlocks: getMissionUnlocks(8),
    tiles: parseAsciiGrid([
      'mm..F.W.2.mm',
      '.h.==.==w..m',
      '..f.=.h.c.w.',
      '~~b~~~b~~~b~',
      '.h.k.c.k.h..',
      '.m.f.==.f.m.',
      '..h.v..v.h..',
      '~b~~~b~~~b~~',
      '.V.c.h.=.f..',
      'm..V==.==.h.',
      'mm.1.K.P..mm',
    ]),
    structures: [
      { type: 'watchtower', owner: 'enemy', col: 6, row: 2 },
      { type: 'watchtower', owner: 'enemy', col: 9, row: 2 },
      { type: 'field_forge', owner: 'enemy', col: 5, row: 2 },
      { type: 'barricade', owner: 'enemy', col: 2, row: 3 },
      { type: 'barricade', owner: 'enemy', col: 6, row: 3 },
    ],
    units: [
      { type: 'commander', faction: 'player', col: 4, row: 9 },
      { type: 'swordsman', faction: 'player', col: 3, row: 9 },
      { type: 'spearman', faction: 'player', col: 5, row: 9 },
      { type: 'cavalry', faction: 'player', col: 6, row: 9 },
      { type: 'mage', faction: 'player', col: 7, row: 9 },
      { type: 'archer', faction: 'player', col: 3, row: 8 },
      { type: 'catapult', faction: 'player', col: 5, row: 8 },
      { type: 'commander', faction: 'enemy', col: 7, row: 1 },
      { type: 'swordsman', faction: 'enemy', col: 6, row: 1 },
      { type: 'spearman', faction: 'enemy', col: 8, row: 1 },
      { type: 'cavalry', faction: 'enemy', col: 4, row: 1 },
      { type: 'mage', faction: 'enemy', col: 9, row: 1 },
      { type: 'archer', faction: 'enemy', col: 7, row: 2 },
      { type: 'catapult', faction: 'enemy', col: 6, row: 0 },
    ],
  },

  // Mission 10 (12x12): Ngai Vàng Sắt
  {
    index: 9,
    title: 'Màn 10: Ngai Vàng Sắt',
    briefing: 'Hoàng Đế Sắt đích thân xuất trận với toàn bộ tinh binh và Ma Pháp tối thượng.\nHạ gục Hoàng Đế hoặc chiếm Ngai Vàng để chấm dứt cuộc chiến!',
    width: 12,
    height: 12,
    parTurns: 20,
    difficulty: 'hard',
    startingGold: { player: 900, enemy: 1000 },
    startingMana: { player: 100, enemy: 110 },
    enemyCommanderLevel: 8,
    enemyArmory: { infantry: 3, cavalry: 3, ranged: 3, economy: 3, magic: 3 },
    unlocks: getMissionUnlocks(9),
    tiles: parseAsciiGrid([
      'mm..F.W.2.mm',
      '.h.==.==.w.m',
      '..k.=.h.c.F.',
      '.f.h.c.f..h.',
      '~~b~~~b~~b~~',
      '.h.v.===.k..',
      '..k.===.v.h.',
      '~~b~~b~~~b~~',
      '.h..f.c.h.f.',
      '.P.c.h.=.k..',
      'm.V.==.==.h.',
      'mm.1.K.P..mm',
    ]),
    structures: [
      { type: 'watchtower', owner: 'enemy', col: 5, row: 2 },
      { type: 'watchtower', owner: 'enemy', col: 9, row: 3 },
      { type: 'field_forge', owner: 'enemy', col: 7, row: 2 },
      { type: 'barricade', owner: 'enemy', col: 6, row: 4 },
      { type: 'barricade', owner: 'enemy', col: 9, row: 4 },
    ],
    units: [
      { type: 'commander', faction: 'player', col: 4, row: 10 },
      { type: 'swordsman', faction: 'player', col: 3, row: 10 },
      { type: 'spearman', faction: 'player', col: 5, row: 10 },
      { type: 'cavalry', faction: 'player', col: 6, row: 10 },
      { type: 'mage', faction: 'player', col: 7, row: 10 },
      { type: 'archer', faction: 'player', col: 2, row: 10 },
      { type: 'catapult', faction: 'player', col: 5, row: 11 },
      { type: 'commander', faction: 'enemy', col: 7, row: 1, rank: 2, xp: 260 },
      { type: 'swordsman', faction: 'enemy', col: 6, row: 1, rank: 1, xp: 120 },
      { type: 'spearman', faction: 'enemy', col: 8, row: 1, rank: 1, xp: 120 },
      { type: 'cavalry', faction: 'enemy', col: 4, row: 1, rank: 1, xp: 120 },
      { type: 'mage', faction: 'enemy', col: 9, row: 1, rank: 1, xp: 120 },
      { type: 'archer', faction: 'enemy', col: 3, row: 1 },
      { type: 'catapult', faction: 'enemy', col: 6, row: 0 },
    ],
  },
];

function findFreeChestTile(m: CampaignMissionDef, preferCol: number, preferRow: number): { col: number; row: number } {
  let best: { col: number; row: number; dist: number } | null = null;
  for (let r = 0; r < m.height; r++) {
    for (let c = 0; c < m.width; c++) {
      const t = m.tiles[r][c];
      if (t.type !== 'plains' && t.type !== 'road' && t.type !== 'forest' && t.type !== 'hill') continue;
      if (m.structures.some((s) => s.col === c && s.row === r)) continue;
      if (m.units.some((u) => u.col === c && u.row === r)) continue;
      const dist = Math.abs(c - preferCol) + Math.abs(r - preferRow);
      if (!best || dist < best.dist) best = { col: c, row: r, dist };
    }
  }
  return best ? { col: best.col, row: best.row } : { col: preferCol, row: preferRow };
}

function findEnemyCitadelOrBarracks(m: CampaignMissionDef): { col: number; row: number } {
  for (let r = 0; r < m.height; r++) {
    for (let c = 0; c < m.width; c++) {
      const t = m.tiles[r][c];
      if (t.owner === 'enemy' && (t.type === 'citadel' || t.type === 'barracks')) {
        return { col: c, row: r };
      }
    }
  }
  return { col: m.width - 2, row: 1 };
}

for (const m of CAMPAIGN_MISSIONS) {
  const midC = Math.floor(m.width / 2);
  const midR = Math.floor(m.height / 2);
  const shrines: Array<{ col: number; row: number }> = [];
  let hasEnemyFort = m.structures.some((s) => s.owner === 'enemy' && s.type === 'watchtower');
  for (let r = 0; r < m.height; r++) {
    for (let c = 0; c < m.width; c++) {
      if (m.tiles[r][c].type === 'crystal_shrine') shrines.push({ col: c, row: r });
      if (m.tiles[r][c].owner === 'enemy' && m.tiles[r][c].type === 'war_fortress') hasEnemyFort = true;
    }
  }
  const enemySpawn = findEnemyCitadelOrBarracks(m);
  const c1 = findFreeChestTile(m, midC, midR);
  const c2 = findFreeChestTile(m, Math.max(1, midC - 2), Math.min(m.height - 2, midR + 1));

  if (m.index === 0) {
    m.objective = { type: 'conquer', label: 'Chiếm Thành Địch hoặc hạ Tướng Địch' };
    m.supplyChests = [{ id: 'chest_m1_1', col: c1.col, row: c1.row, rewardType: 'gold', amount: 150 }];
  } else if (m.index === 1) {
    m.objective = { type: 'survive', label: 'Cố thủ 6 lượt (hoặc diệt Tướng địch)', surviveTurns: 6 };
    m.supplyChests = [{ id: 'chest_m2_1', col: c1.col, row: c1.row, rewardType: 'mana', amount: 25 }];
    m.reinforcements = [
      { id: 'wave_m2_1', turn: 3, faction: 'enemy', units: [{ type: 'swordsman', ...enemySpawn }, { type: 'spearman', ...enemySpawn }] },
      { id: 'wave_m2_2', turn: 5, faction: 'enemy', units: [{ type: 'cavalry', ...enemySpawn }, { type: 'archer', ...enemySpawn }] },
    ];
  } else if (m.index === 2) {
    const pts = shrines.slice(0, 2);
    m.objective = { type: 'hold_points', label: `Giữ ${pts.length} Đền Ma Tinh trong 2 lượt`, targetPoints: pts, holdTurnsRequired: 2, holdCounter: 0 };
    m.supplyChests = [{ id: 'chest_m3_1', col: c1.col, row: c1.row, rewardType: 'rally', amount: 3 }];
    m.reinforcements = [
      { id: 'wave_m3_1', turn: 4, faction: 'enemy', units: [{ type: 'mage', ...enemySpawn }, { type: 'swordsman', ...enemySpawn }] },
    ];
  } else if (m.index === 3) {
    m.objective = hasEnemyFort
      ? { type: 'destroy_forts', label: 'Phá Tháp Canh Hẻm Núi (hoặc diệt Tướng)' }
      : { type: 'conquer', label: 'Đột phá Thành Địch hoặc hạ Tướng Địch' };
    m.supplyChests = [{ id: 'chest_m4_1', col: c1.col, row: c1.row, rewardType: 'gold', amount: 200 }];
    m.reinforcements = [
      { id: 'wave_m4_1', turn: 4, faction: 'enemy', units: [{ type: 'cavalry', ...enemySpawn }, { type: 'spearman', ...enemySpawn }] },
    ];
  } else if (m.index === 4) {
    const pts = shrines.slice(0, 2);
    m.objective = { type: 'hold_points', label: `Chiếm giữ ${pts.length} Đền Ma Tinh (2 lượt)`, targetPoints: pts, holdTurnsRequired: 2, holdCounter: 0 };
    m.supplyChests = [{ id: 'chest_m5_1', col: c1.col, row: c1.row, rewardType: 'mana', amount: 30 }];
    m.reinforcements = [
      { id: 'wave_m5_1', turn: 4, faction: 'enemy', units: [{ type: 'catapult', ...enemySpawn }, { type: 'spearman', ...enemySpawn }] },
    ];
  } else if (m.index === 5) {
    m.objective = { type: 'survive', label: 'Phòng thủ 7 lượt trước đợt công thành', surviveTurns: 7 };
    m.supplyChests = [{ id: 'chest_m6_1', col: c1.col, row: c1.row, rewardType: 'rally', amount: 4 }];
    m.reinforcements = [
      { id: 'wave_m6_1', turn: 3, faction: 'enemy', units: [{ type: 'catapult', ...enemySpawn }, { type: 'swordsman', ...enemySpawn }] },
      { id: 'wave_m6_2', turn: 5, faction: 'enemy', units: [{ type: 'mage', ...enemySpawn }, { type: 'cavalry', ...enemySpawn }] },
    ];
  } else if (m.index === 6) {
    const pts = shrines.slice(0, 2);
    m.objective = { type: 'hold_points', label: `Chiếm giữ ${pts.length} Đền Ma Tinh (2 lượt)`, targetPoints: pts, holdTurnsRequired: 2, holdCounter: 0 };
    m.supplyChests = [{ id: 'chest_m7_1', col: c1.col, row: c1.row, rewardType: 'gold', amount: 200 }];
    m.reinforcements = [
      { id: 'wave_m7_1', turn: 4, faction: 'enemy', units: [{ type: 'cavalry', ...enemySpawn, rank: 1 }, { type: 'mage', ...enemySpawn }] },
    ];
  } else if (m.index === 7) {
    m.objective = hasEnemyFort
      ? { type: 'destroy_forts', label: 'Đánh sập Hắc Tháp & Pháo Đài địch' }
      : { type: 'conquer', label: 'Công phá Thành Địch hoặc diệt Tướng' };
    m.supplyChests = [
      { id: 'chest_m8_1', col: c1.col, row: c1.row, rewardType: 'gold', amount: 200 },
      { id: 'chest_m8_2', col: c2.col, row: c2.row, rewardType: 'mana', amount: 30 },
    ];
    m.reinforcements = [
      { id: 'wave_m8_1', turn: 4, faction: 'enemy', units: [{ type: 'cavalry', ...enemySpawn, rank: 1 }, { type: 'catapult', ...enemySpawn }] },
    ];
  } else if (m.index === 8) {
    m.objective = { type: 'conquer', label: 'Chọc thủng Cửa Ngõ — Chiếm Thành Địch' };
    m.supplyChests = [{ id: 'chest_m9_1', col: c1.col, row: c1.row, rewardType: 'rally', amount: 4 }];
    m.reinforcements = [
      { id: 'wave_m9_1', turn: 5, faction: 'enemy', units: [{ type: 'mage', ...enemySpawn, rank: 1 }, { type: 'spearman', ...enemySpawn, rank: 1 }] },
    ];
  } else {
    m.objective = { type: 'conquer', label: 'Tổng công thành — Chiếm Đế Đô Sắt' };
    m.supplyChests = [
      { id: 'chest_m10_1', col: c1.col, row: c1.row, rewardType: 'gold', amount: 250 },
      { id: 'chest_m10_2', col: c2.col, row: c2.row, rewardType: 'mana', amount: 35 },
    ];
    m.reinforcements = [
      { id: 'wave_m10_1', turn: 4, faction: 'enemy', units: [{ type: 'cavalry', ...enemySpawn, rank: 1 }, { type: 'mage', ...enemySpawn, rank: 1 }] },
      { id: 'wave_m10_2', turn: 7, faction: 'enemy', units: [{ type: 'catapult', ...enemySpawn, rank: 1 }, { type: 'spearman', ...enemySpawn, rank: 2 }] },
    ];
  }
}

export function buildStructureFromPlacement(id: string, p: StructurePlacement, armory: ArmoryState): StructureState {
  const cfg = STRUCTURE_CONFIG[p.type];
  const bonusHp = armory.economy >= 3 && (p.type === 'watchtower' || p.type === 'field_forge') ? 4 : 0;
  return {
    id,
    type: p.type,
    owner: p.owner,
    col: p.col,
    row: p.row,
    hp: cfg.hp + bonusHp,
    maxHp: cfg.hp + bonusHp,
    def: cfg.def,
    turnsRemaining: p.type === 'stone_wall' ? 3 : null,
  };
}

export function createInitialUnitFromTemplate(
  id: string,
  p: UnitPlacement,
  armory: ArmoryState,
  commanderLevel: number,
  extra?: Partial<UnitState>,
): UnitState {
  const cfg = UNIT_CONFIG[p.type];
  let maxHp = cfg.hp;
  let atk = cfg.atk;

  if (p.type === 'commander') {
    atk += Math.floor(Math.max(1, commanderLevel) / 2);
    maxHp += Math.floor((Math.max(1, commanderLevel) - 1) / 2);
  }
  if (armory.infantry >= 1 && (p.type === 'swordsman' || p.type === 'spearman')) maxHp += 1;
  if (armory.cavalry >= 1 && p.type === 'cavalry') atk += 1;
  if (armory.cavalry >= 3 && p.type === 'cavalry') maxHp += 1;
  if (armory.ranged >= 1 && (p.type === 'archer' || p.type === 'mage')) atk += 1;
  if (armory.ranged >= 3 && (p.type === 'archer' || p.type === 'mage' || p.type === 'catapult')) maxHp += 1;

  const baseMorale = armory.magic >= 2 ? 80 : INITIAL_MORALE;
  return {
    id,
    type: p.type,
    faction: p.faction,
    col: p.col,
    row: p.row,
    hp: p.hp ?? maxHp,
    maxHp,
    atk,
    def: cfg.def,
    move: cfg.move,
    xp: p.xp ?? 0,
    rank: p.rank ?? 0,
    morale: baseMorale,
    moved: false,
    acted: false,
    atkBuffBonus: 0,
    moveBuffBonus: 0,
    ...extra,
  };
}
