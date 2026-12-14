import type {
  ArmoryBranch,
  CommanderSkillId,
  MoveClass,
  SpellId,
  StructureType,
  TileType,
  UnitType,
} from './types';

export const MAX_MANA = 150;
export const MAX_RAGE = 100;
export const MAX_FIELD_STRUCTURES = 6;
export const INITIAL_MORALE = 70;

export const COMMANDER_XP_THRESHOLDS = [100, 220, 360, 520, 700, 900, 1120, 1360, 1620] as const;

export interface TerrainConfig {
  type: TileType;
  name: string;
  description: string;
  moveCost: Record<MoveClass, number>; // Infinity = impassable
  defBonus: number; // e.g. 0.20 = +20%
  goldIncome: number;
  manaIncome: number;
  healAmount: number;
  capturable: boolean;
  capturePoints: number;
  canRecruit: boolean;
  elevation: number; // visual elevation in px
}

export const TERRAIN_CONFIG: Record<TileType, TerrainConfig> = {
  plains: {
    type: 'plains',
    name: 'Đồng Bằng',
    description: 'Địa hình thoáng, dễ di chuyển và xây công trình.',
    moveCost: { infantry: 1, cavalry: 1, siege: 1 },
    defBonus: 0,
    goldIncome: 0,
    manaIncome: 0,
    healAmount: 0,
    capturable: false,
    capturePoints: 0,
    canRecruit: false,
    elevation: 0,
  },
  road: {
    type: 'road',
    name: 'Đường Đá',
    description: 'Hành quân nhanh, có thể dựng Rào Chông chặn đường.',
    moveCost: { infantry: 1, cavalry: 1, siege: 1 },
    defBonus: 0,
    goldIncome: 0,
    manaIncome: 0,
    healAmount: 0,
    capturable: false,
    capturePoints: 0,
    canRecruit: false,
    elevation: 0,
  },
  forest: {
    type: 'forest',
    name: 'Rừng Rậm',
    description: 'Phòng thủ +20%. Làm chậm Kỵ Binh, chặn Xe Công Thành.',
    moveCost: { infantry: 2, cavalry: 3, siege: Infinity },
    defBonus: 0.2,
    goldIncome: 0,
    manaIncome: 0,
    healAmount: 0,
    capturable: false,
    capturePoints: 0,
    canRecruit: false,
    elevation: 2,
  },
  hill: {
    type: 'hill',
    name: 'Đồi Cao',
    description: 'Phòng thủ +25%. Cung Thủ & Pháp Sư nhận +15% Công.',
    moveCost: { infantry: 2, cavalry: 2, siege: 3 },
    defBonus: 0.25,
    goldIncome: 0,
    manaIncome: 0,
    healAmount: 0,
    capturable: false,
    capturePoints: 0,
    canRecruit: false,
    elevation: 10,
  },
  mountain: {
    type: 'mountain',
    name: 'Núi Đá',
    description: 'Phòng thủ +35%. Chỉ bộ binh, cung thủ & tướng leo qua được.',
    moveCost: { infantry: 3, cavalry: Infinity, siege: Infinity },
    defBonus: 0.35,
    goldIncome: 0,
    manaIncome: 0,
    healAmount: 0,
    capturable: false,
    capturePoints: 0,
    canRecruit: false,
    elevation: 18,
  },
  river: {
    type: 'river',
    name: 'Sông Sâu',
    description: 'Không thể vượt trực tiếp. Công binh có thể bắc Cầu Gỗ qua.',
    moveCost: { infantry: Infinity, cavalry: Infinity, siege: Infinity },
    defBonus: 0,
    goldIncome: 0,
    manaIncome: 0,
    healAmount: 0,
    capturable: false,
    capturePoints: 0,
    canRecruit: false,
    elevation: -4,
  },
  bridge: {
    type: 'bridge',
    name: 'Cầu Đá',
    description: 'Nút cổ chai qua sông. Phòng thủ -10%, dễ dựng Rào Chông.',
    moveCost: { infantry: 1, cavalry: 1, siege: 1 },
    defBonus: -0.1,
    goldIncome: 0,
    manaIncome: 0,
    healAmount: 0,
    capturable: false,
    capturePoints: 0,
    canRecruit: false,
    elevation: 0,
  },
  village: {
    type: 'village',
    name: 'Làng Mạc',
    description: '+100 Vàng/lượt, hồi +2 HP, Thủ +20%. Có thể nâng thành Thị Trấn.',
    moveCost: { infantry: 1, cavalry: 1, siege: 1 },
    defBonus: 0.2,
    goldIncome: 100,
    manaIncome: 0,
    healAmount: 2,
    capturable: true,
    capturePoints: 20,
    canRecruit: false,
    elevation: 2,
  },
  fortified_village: {
    type: 'fortified_village',
    name: 'Thị Trấn Kiên Cố',
    description: '+160 Vàng/lượt, hồi +3 HP, Thủ +35%, khó chiếm (30 CP).',
    moveCost: { infantry: 1, cavalry: 1, siege: 1 },
    defBonus: 0.35,
    goldIncome: 160,
    manaIncome: 0,
    healAmount: 3,
    capturable: true,
    capturePoints: 30,
    canRecruit: false,
    elevation: 4,
  },
  crystal_shrine: {
    type: 'crystal_shrine',
    name: 'Mỏ Ma Tinh',
    description: '+25 Ma Tinh/lượt, Thủ +15%. Nguồn năng lượng tung Phép.',
    moveCost: { infantry: 1, cavalry: 1, siege: 1 },
    defBonus: 0.15,
    goldIncome: 0,
    manaIncome: 25,
    healAmount: 1,
    capturable: true,
    capturePoints: 20,
    canRecruit: false,
    elevation: 4,
  },
  barracks: {
    type: 'barracks',
    name: 'Doanh Trại',
    description: '+100 Vàng/lượt, hồi +2 HP, chiêu mộ quân. Nâng được thành Pháo Đài.',
    moveCost: { infantry: 1, cavalry: 1, siege: 1 },
    defBonus: 0.25,
    goldIncome: 100,
    manaIncome: 0,
    healAmount: 2,
    capturable: true,
    capturePoints: 20,
    canRecruit: true,
    elevation: 4,
  },
  war_fortress: {
    type: 'war_fortress',
    name: 'Pháo Đài Chiến Tranh',
    description: 'Chiêu mộ quân tinh nhuệ (+40 XP, 85 Sĩ Khí), tự bắn 3 DMG tầm 1–2 ô.',
    moveCost: { infantry: 1, cavalry: 1, siege: 1 },
    defBonus: 0.4,
    goldIncome: 100,
    manaIncome: 0,
    healAmount: 3,
    capturable: true,
    capturePoints: 30,
    canRecruit: true,
    elevation: 6,
  },
  citadel: {
    type: 'citadel',
    name: 'Thành Chính',
    description: '+150 Vàng & +10 Ma Tinh/lượt, hồi +3 HP, chiêu mộ quân. Mất là thua!',
    moveCost: { infantry: 1, cavalry: 1, siege: 1 },
    defBonus: 0.35,
    goldIncome: 150,
    manaIncome: 10,
    healAmount: 3,
    capturable: true,
    capturePoints: 30,
    canRecruit: true,
    elevation: 8,
  },
};

export interface UnitConfig {
  type: UnitType;
  name: string;
  shortName: string;
  role: string;
  cost: number;
  hp: number;
  atk: number;
  def: number;
  move: number;
  minRange: number;
  maxRange: number;
  moveClass: MoveClass;
  canCapture: boolean;
  canMoveAndAttack: boolean;
  canCounter: boolean;
  unlockMission: number; // 0-indexed mission
}

export const UNIT_CONFIG: Record<UnitType, UnitConfig> = {
  commander: {
    type: 'commander',
    name: 'Tướng Chỉ Huy',
    shortName: 'Tướng',
    role: 'Hào quang +10% Công kề cạnh, Kỹ năng Nộ, chiếm & xây dựng.',
    cost: 0,
    hp: 12,
    atk: 7,
    def: 4,
    move: 4,
    minRange: 1,
    maxRange: 1,
    moveClass: 'infantry',
    canCapture: true,
    canMoveAndAttack: true,
    canCounter: true,
    unlockMission: 0,
  },
  swordsman: {
    type: 'swordsman',
    name: 'Kiếm Sĩ',
    shortName: 'Kiếm',
    role: 'Tuyến đầu & công binh. Khắc Thương Binh (+35%).',
    cost: 150,
    hp: 10,
    atk: 5,
    def: 3,
    move: 3,
    minRange: 1,
    maxRange: 1,
    moveClass: 'infantry',
    canCapture: true,
    canMoveAndAttack: true,
    canCounter: true,
    unlockMission: 0,
  },
  spearman: {
    type: 'spearman',
    name: 'Thương Binh',
    shortName: 'Thương',
    role: 'Giữ chốt & công binh. Khắc Kỵ Binh (+45%).',
    cost: 200,
    hp: 10,
    atk: 5,
    def: 3,
    move: 3,
    minRange: 1,
    maxRange: 1,
    moveClass: 'infantry',
    canCapture: true,
    canMoveAndAttack: true,
    canCounter: true,
    unlockMission: 1,
  },
  archer: {
    type: 'archer',
    name: 'Cung Thủ',
    shortName: 'Cung',
    role: 'Bắn xa tầm 2–3, mạnh trên Đồi. Không phản đòn tầm 1.',
    cost: 250,
    hp: 10,
    atk: 5,
    def: 1,
    move: 3,
    minRange: 2,
    maxRange: 3,
    moveClass: 'infantry',
    canCapture: false,
    canMoveAndAttack: true,
    canCounter: true,
    unlockMission: 0,
  },
  cavalry: {
    type: 'cavalry',
    name: 'Kỵ Binh',
    shortName: 'Kỵ',
    role: 'Cơ động 5 ô, diệt Cung/Pháp/Công Thành (+30%). Sợ Thương Binh.',
    cost: 350,
    hp: 10,
    atk: 7,
    def: 3,
    move: 5,
    minRange: 1,
    maxRange: 1,
    moveClass: 'cavalry',
    canCapture: false,
    canMoveAndAttack: true,
    canCounter: true,
    unlockMission: 1,
  },
  mage: {
    type: 'mage',
    name: 'Pháp Sư',
    shortName: 'Pháp',
    role: 'Tầm 1–2, xuyên 50% Giáp & Địa hình. Trị Tướng & quân thủ thành.',
    cost: 400,
    hp: 10,
    atk: 7,
    def: 1,
    move: 3,
    minRange: 1,
    maxRange: 2,
    moveClass: 'infantry',
    canCapture: false,
    canMoveAndAttack: true,
    canCounter: true,
    unlockMission: 2,
  },
  catapult: {
    type: 'catapult',
    name: 'Xe Công Thành',
    shortName: 'Pháo',
    role: 'Tầm 2–4, +50% sát thương công trình. Không vừa đi vừa bắn.',
    cost: 500,
    hp: 10,
    atk: 9,
    def: 2,
    move: 2,
    minRange: 2,
    maxRange: 4,
    moveClass: 'siege',
    canCapture: false,
    canMoveAndAttack: false,
    canCounter: false,
    unlockMission: 3,
  },
};

export interface StructureConfig {
  type: StructureType;
  name: string;
  description: string;
  goldCost: number;
  hp: number;
  def: number;
  countsTowardCap: boolean;
  allyPassable: boolean;
  enemyPassable: boolean;
  allowedTiles: TileType[];
}

export const STRUCTURE_CONFIG: Record<StructureType, StructureConfig> = {
  barricade: {
    type: 'barricade',
    name: 'Rào Chông',
    description: 'Chặn địch qua lại. Đồng minh đứng trên nhận +15% Thủ.',
    goldCost: 80,
    hp: 12,
    def: 2,
    countsTowardCap: true,
    allyPassable: true,
    enemyPassable: false,
    allowedTiles: ['plains', 'road', 'bridge'],
  },
  watchtower: {
    type: 'watchtower',
    name: 'Tháp Canh',
    description: 'Tự bắn 3 DMG chuẩn tầm 2–3 ô đầu lượt; phản đòn 2 DMG tầm 2–3.',
    goldCost: 160,
    hp: 14,
    def: 2,
    countsTowardCap: true,
    allyPassable: false,
    enemyPassable: false,
    allowedTiles: ['plains', 'hill'],
  },
  field_forge: {
    type: 'field_forge',
    name: 'Lò Rèn Dã Chiến',
    description: 'Bán kính 2 ô: +15% Công/Thủ. Kề cạnh hồi +1 HP & +10 Sĩ Khí.',
    goldCost: 200,
    hp: 12,
    def: 2,
    countsTowardCap: true,
    allyPassable: false,
    enemyPassable: false,
    allowedTiles: ['plains', 'hill'],
  },
  stone_wall: {
    type: 'stone_wall',
    name: 'Tường Đá Ma Pháp',
    description: 'Chặn mọi đơn vị trong 3 lượt. Không tính vào giới hạn 6 công trình.',
    goldCost: 0,
    hp: 12,
    def: 3,
    countsTowardCap: false,
    allyPassable: false,
    enemyPassable: false,
    allowedTiles: ['plains', 'road', 'forest', 'hill', 'bridge'],
  },
};

export const WOOD_BRIDGE_COST = 120;
export const UPGRADE_VILLAGE_GOLD = 180;
export const UPGRADE_BARRACKS_GOLD = 240;
export const UPGRADE_BARRACKS_MANA = 30;

export interface SpellConfig {
  id: SpellId;
  name: string;
  description: string;
  manaCost: number;
  unlockMission: number;
  needsTargetTile: boolean;
}

export const SPELL_CONFIG: Record<SpellId, SpellConfig> = {
  fortify_will: {
    id: 'fortify_will',
    name: 'Cường Hóa Chiến Ý',
    description: 'Vùng chữ thập 5 ô: đồng minh +25% Công lượt này & +20 Sĩ Khí.',
    manaCost: 40,
    unlockMission: 0,
    needsTargetTile: true,
  },
  stone_wall: {
    id: 'stone_wall',
    name: 'Tường Đá Triệu Hồi',
    description: 'Dựng khối đá 12 HP chắn đường tức thì trong 3 lượt.',
    manaCost: 50,
    unlockMission: 1,
    needsTargetTile: true,
  },
  meteor_rain: {
    id: 'meteor_rain',
    name: 'Mưa Thiên Thạch',
    description: 'Vùng 3×3: 4 DMG chuẩn lên địch & công trình địch (Tướng địch tối thiểu 1 HP).',
    manaCost: 70,
    unlockMission: 3,
    needsTargetTile: true,
  },
  frost_storm: {
    id: 'frost_storm',
    name: 'Bão Tuyết Đóng Băng',
    description: 'Vùng 3×3: địch giảm -2 Bước đi lượt tới & -20 Sĩ Khí.',
    manaCost: 65,
    unlockMission: 5,
    needsTargetTile: true,
  },
  revival_horn: {
    id: 'revival_horn',
    name: 'Kèn Hiệu Hồi Sinh',
    description: 'Vùng 3×3 quanh Tướng: hồi +4 HP & +30 Sĩ Khí cho toàn bộ đồng minh.',
    manaCost: 85,
    unlockMission: 7,
    needsTargetTile: false,
  },
};

export interface CommanderSkillConfig {
  id: CommanderSkillId;
  name: string;
  description: string;
  rageCost: number;
  unlockLevel: number;
  needsTargetTile: boolean;
}

export const COMMANDER_SKILL_CONFIG: Record<CommanderSkillId, CommanderSkillConfig> = {
  charge_order: {
    id: 'charge_order',
    name: 'Hiệu Lệnh Xung Phong',
    description: 'Đồng minh bán kính 2 ô nhận +20% Công & +1 Bước đi lượt này.',
    rageCost: 60,
    unlockLevel: 1,
    needsTargetTile: false,
  },
  rally_ranks: {
    id: 'rally_ranks',
    name: 'Chỉnh Đốn Hàng Ngũ',
    description: 'Hồi +3 HP & +15 Sĩ Khí cho Tướng và đồng minh bán kính 2 ô.',
    rageCost: 70,
    unlockLevel: 3,
    needsTargetTile: false,
  },
  royal_arrow_storm: {
    id: 'royal_arrow_storm',
    name: 'Bão Tên Hoàng Gia',
    description: '3 DMG chuẩn lên địch vùng 3×3 trong tầm 5 ô (Tướng địch giữ tối thiểu 1 HP).',
    rageCost: 90,
    unlockLevel: 6,
    needsTargetTile: true,
  },
};

export interface ArmoryBranchConfig {
  id: ArmoryBranch;
  name: string;
  icon: string;
  costs: [number, number, number];
  tiers: [string, string, string];
}

export const ARMORY_CONFIG: Record<ArmoryBranch, ArmoryBranchConfig> = {
  infantry: {
    id: 'infantry',
    name: 'Bộ Binh & Công Binh',
    icon: '🛡️',
    costs: [30, 70, 130],
    tiers: [
      '+1 HP tối đa cho Kiếm Sĩ & Thương Binh',
      '+2 tốc độ Chiếm & giảm 20% giá xây Rào/Tháp/Lò',
      '+10% Thủ khi đứng trên Rừng, Làng & Rào Chông',
    ],
  },
  cavalry: {
    id: 'cavalry',
    name: 'Kỵ Binh Thiết Giáp',
    icon: '🐎',
    costs: [30, 70, 130],
    tiers: [
      '+1 Công cho Kỵ Binh',
      'Giảm chi phí đi qua Rừng từ 3 xuống 2',
      '+1 HP tối đa & gây -10 Sĩ Khí địch khi tấn công',
    ],
  },
  ranged: {
    id: 'ranged',
    name: 'Xạ Thủ & Công Thành',
    icon: '🏹',
    costs: [30, 70, 130],
    tiers: [
      '+1 Công cho Cung Thủ & Pháp Sư',
      'Bonus đứng trên Đồi tăng từ +15% lên +25%',
      '+1 HP tối đa cho Cung/Pháp/Pháo & +20% phá công trình',
    ],
  },
  economy: {
    id: 'economy',
    name: 'Kinh Tế & Pháo Đài',
    icon: '🏰',
    costs: [30, 70, 130],
    tiers: [
      '+100 Vàng khởi đầu mỗi trận',
      '+20 Vàng/lượt từ mỗi Làng & Thị Trấn',
      'Giảm 15% giá chiêu mộ & +4 HP cho Tháp Canh/Lò Rèn',
    ],
  },
  magic: {
    id: 'magic',
    name: 'Học Viện Ma Pháp & Sĩ Khí',
    icon: '💎',
    costs: [30, 70, 130],
    tiers: [
      '+15 Ma Tinh khởi đầu & +5 Ma Tinh/lượt từ Mỏ',
      'Quân khởi đầu 80 Sĩ Khí & giảm 10 Ma Tinh mọi Phép',
      '+25% tốc độ tích Nộ & Hào quang Tướng tăng lên +15% Công',
    ],
  },
};

export function getMatchupMultiplier(attacker: UnitType, defender: UnitType): number {
  if (attacker === 'swordsman' && defender === 'spearman') return 1.35;
  if (attacker === 'spearman' && defender === 'swordsman') return 0.8;
  if (attacker === 'spearman' && defender === 'cavalry') return 1.45;
  if (attacker === 'cavalry' && defender === 'spearman') return 0.7;
  if (attacker === 'cavalry' && defender === 'swordsman') return 1.2;
  if (attacker === 'cavalry' && (defender === 'archer' || defender === 'mage' || defender === 'catapult')) {
    return 1.3;
  }
  if (attacker === 'archer' && (defender === 'swordsman' || defender === 'spearman' || defender === 'mage')) {
    return 1.15;
  }
  return 1.0;
}

export function getCommanderBonusStats(level: number): { bonusAtk: number; bonusHp: number } {
  const clamped = Math.max(1, Math.min(10, level));
  return {
    bonusAtk: Math.floor(clamped / 2), // +1 at lv 2,4,6,8,10
    bonusHp: Math.floor((clamped - 1) / 2), // +1 at lv 3,5,7,9
  };
}
