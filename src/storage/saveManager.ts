import { ARMORY_CONFIG, STRUCTURE_CONFIG, TERRAIN_CONFIG, UNIT_CONFIG } from '../engine/constants';
import type {
  ArmoryBranch,
  ArmoryState,
  BattleState,
  CampaignProgress,
  SaveData,
  UserSettings,
} from '../engine/types';

export const STORAGE_KEY = 'vts_save_v1';

const VALID_UNIT_TYPES = new Set(Object.keys(UNIT_CONFIG));
const VALID_GUARD_TYPES = new Set(Object.keys(UNIT_CONFIG).filter((t) => t !== 'commander'));
const VALID_TILE_TYPES = new Set(Object.keys(TERRAIN_CONFIG));
const VALID_STRUCTURE_TYPES = new Set(Object.keys(STRUCTURE_CONFIG));

function createDefaultArmory(): ArmoryState {
  return {
    infantry: 0,
    cavalry: 0,
    ranged: 0,
    economy: 0,
    magic: 0,
  };
}

export function createDefaultProgress(): CampaignProgress {
  return {
    highestUnlockedMission: 0,
    missionStars: {},
    medals: 0,
    commanderLevel: 1,
    commanderXp: 0,
    armory: createDefaultArmory(),
    royalGuard: [],
    totalWins: 0,
    totalBattles: 0,
  };
}

export function createDefaultSettings(): UserSettings {
  return {
    soundEnabled: true,
    reduceShake: false,
    aiSpeed: 1,
  };
}

export function createDefaultSaveData(): SaveData {
  return {
    schemaVersion: 1,
    progress: createDefaultProgress(),
    settings: createDefaultSettings(),
    activeBattle: null,
  };
}

function resolveStorage(storage?: Storage): Storage | null {
  if (storage) return storage;
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function isObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function isFiniteNonNeg(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0;
}

function isArmoryValid(armory: unknown): armory is ArmoryState {
  if (!isObject(armory)) return false;
  const keys: ArmoryBranch[] = ['infantry', 'cavalry', 'ranged', 'economy', 'magic'];
  return keys.every(
    (k) =>
      typeof armory[k] === 'number' &&
      Number.isInteger(armory[k]) &&
      (armory[k] as number) >= 0 &&
      (armory[k] as number) <= 3,
  );
}

function isFactionRecordFinite(rec: unknown): boolean {
  return isObject(rec) && isFiniteNonNeg(rec.player) && isFiniteNonNeg(rec.enemy);
}

function isMissionStarsValid(stars: unknown): stars is Record<number, number> {
  if (!isObject(stars)) return false;
  return Object.entries(stars).every(([k, v]) => {
    const idx = Number(k);
    return (
      Number.isInteger(idx) &&
      idx >= 0 &&
      idx <= 9 &&
      typeof v === 'number' &&
      Number.isInteger(v) &&
      v >= 0 &&
      v <= 3
    );
  });
}

function isRoyalGuardValid(guard: unknown): guard is CampaignProgress['royalGuard'] {
  if (!Array.isArray(guard) || guard.length > 3) return false;
  return guard.every(
    (g) =>
      isObject(g) &&
      typeof g.type === 'string' &&
      VALID_GUARD_TYPES.has(g.type) &&
      isFiniteNonNeg(g.xp) &&
      (g.rank === 0 || g.rank === 1 || g.rank === 2),
  );
}

function isBattleValid(battle: unknown): battle is BattleState {
  if (!isObject(battle)) return false;
  if (
    typeof battle.id !== 'string' ||
    typeof battle.title !== 'string' ||
    typeof battle.briefing !== 'string' ||
    !Number.isInteger(battle.width) ||
    !Number.isInteger(battle.height) ||
    (battle.width as number) < 4 ||
    (battle.width as number) > 20 ||
    (battle.height as number) < 4 ||
    (battle.height as number) > 20 ||
    !isFiniteNonNeg(battle.turn) ||
    (battle.currentFaction !== 'player' && battle.currentFaction !== 'enemy')
  ) {
    return false;
  }

  if (
    !isFactionRecordFinite(battle.gold) ||
    !isFactionRecordFinite(battle.mana) ||
    !isFactionRecordFinite(battle.rage) ||
    !isFactionRecordFinite(battle.commanderLevel) ||
    !isObject(battle.spellUsedThisTurn) ||
    typeof battle.spellUsedThisTurn.player !== 'boolean' ||
    typeof battle.spellUsedThisTurn.enemy !== 'boolean' ||
    !isObject(battle.armory) ||
    !isArmoryValid(battle.armory.player) ||
    !isArmoryValid(battle.armory.enemy) ||
    !isObject(battle.unlocks) ||
    !Array.isArray(battle.unlocks.units) ||
    !Array.isArray(battle.unlocks.spells) ||
    !Array.isArray(battle.unlocks.structures)
  ) {
    return false;
  }

  const w = battle.width as number;
  const h = battle.height as number;
  if (!Array.isArray(battle.tiles) || battle.tiles.length !== h) return false;
  for (const row of battle.tiles) {
    if (!Array.isArray(row) || row.length !== w) return false;
    for (const tile of row) {
      if (
        !isObject(tile) ||
        typeof tile.type !== 'string' ||
        !VALID_TILE_TYPES.has(tile.type) ||
        (tile.owner !== 'player' && tile.owner !== 'enemy' && tile.owner !== 'neutral') ||
        !isFiniteNonNeg(tile.capturePoints) ||
        !isFiniteNonNeg(tile.maxCapturePoints)
      ) {
        return false;
      }
    }
  }

  if (!Array.isArray(battle.structures)) return false;
  for (const s of battle.structures) {
    if (
      !isObject(s) ||
      typeof s.id !== 'string' ||
      typeof s.type !== 'string' ||
      !VALID_STRUCTURE_TYPES.has(s.type) ||
      (s.owner !== 'player' && s.owner !== 'enemy') ||
      !Number.isInteger(s.col) ||
      !Number.isInteger(s.row) ||
      (s.col as number) < 0 ||
      (s.col as number) >= w ||
      (s.row as number) < 0 ||
      (s.row as number) >= h ||
      !isFiniteNonNeg(s.hp) ||
      !isFiniteNonNeg(s.maxHp) ||
      (s.maxHp as number) <= 0 ||
      !isFiniteNonNeg(s.def) ||
      (s.turnsRemaining !== null && s.turnsRemaining !== undefined && !isFiniteNonNeg(s.turnsRemaining))
    ) {
      return false;
    }
  }

  if (!Array.isArray(battle.units)) return false;
  for (const u of battle.units) {
    if (
      !isObject(u) ||
      typeof u.id !== 'string' ||
      typeof u.type !== 'string' ||
      !VALID_UNIT_TYPES.has(u.type) ||
      (u.faction !== 'player' && u.faction !== 'enemy') ||
      !Number.isInteger(u.col) ||
      !Number.isInteger(u.row) ||
      (u.col as number) < 0 ||
      (u.col as number) >= w ||
      (u.row as number) < 0 ||
      (u.row as number) >= h ||
      !isFiniteNonNeg(u.hp) ||
      !isFiniteNonNeg(u.maxHp) ||
      (u.maxHp as number) <= 0 ||
      !isFiniteNonNeg(u.atk) ||
      !isFiniteNonNeg(u.def) ||
      !isFiniteNonNeg(u.move) ||
      !isFiniteNonNeg(u.xp) ||
      (u.rank !== 0 && u.rank !== 1 && u.rank !== 2) ||
      !isFiniteNonNeg(u.morale) ||
      (u.morale as number) > 100 ||
      typeof u.moved !== 'boolean' ||
      typeof u.acted !== 'boolean' ||
      typeof u.atkBuffBonus !== 'number' ||
      !Number.isFinite(u.atkBuffBonus) ||
      typeof u.moveBuffBonus !== 'number' ||
      !Number.isFinite(u.moveBuffBonus)
    ) {
      return false;
    }
  }

  return true;
}

export function validateSaveData(raw: unknown): SaveData | null {
  if (!isObject(raw)) return null;
  if (raw.schemaVersion !== 1) return null;

  const p = raw.progress;
  if (!isObject(p)) return null;
  if (
    !Number.isInteger(p.highestUnlockedMission) ||
    !isFiniteNonNeg(p.medals) ||
    !Number.isInteger(p.commanderLevel) ||
    !isFiniteNonNeg(p.commanderXp) ||
    !isMissionStarsValid(p.missionStars) ||
    !isArmoryValid(p.armory) ||
    !isRoyalGuardValid(p.royalGuard)
  ) {
    return null;
  }

  const s = raw.settings;
  if (!isObject(s)) return null;
  if (
    typeof s.soundEnabled !== 'boolean' ||
    typeof s.reduceShake !== 'boolean' ||
    (s.aiSpeed !== 1 && s.aiSpeed !== 2)
  ) {
    return null;
  }

  let activeBattle: BattleState | null = null;
  if (raw.activeBattle !== null && raw.activeBattle !== undefined) {
    if (!isBattleValid(raw.activeBattle)) return null;
    activeBattle = raw.activeBattle;
  }

  return {
    schemaVersion: 1,
    progress: {
      highestUnlockedMission: Math.max(0, Math.min(9, p.highestUnlockedMission as number)),
      missionStars: p.missionStars as Record<number, number>,
      medals: Math.max(0, p.medals as number),
      commanderLevel: Math.max(1, Math.min(10, p.commanderLevel as number)),
      commanderXp: Math.max(0, p.commanderXp as number),
      armory: p.armory,
      royalGuard: p.royalGuard,
      totalWins: isFiniteNonNeg(p.totalWins) ? p.totalWins : 0,
      totalBattles: isFiniteNonNeg(p.totalBattles) ? p.totalBattles : 0,
    },
    settings: {
      soundEnabled: s.soundEnabled,
      reduceShake: s.reduceShake,
      aiSpeed: s.aiSpeed,
    },
    activeBattle,
  };
}

export function loadSaveData(storage?: Storage): SaveData {
  const store = resolveStorage(storage);
  if (!store) return createDefaultSaveData();
  try {
    const rawStr = store.getItem(STORAGE_KEY);
    if (!rawStr) return createDefaultSaveData();
    const parsed = JSON.parse(rawStr);
    return validateSaveData(parsed) ?? createDefaultSaveData();
  } catch {
    return createDefaultSaveData();
  }
}

export function persistSaveData(data: SaveData, storage?: Storage): void {
  const store = resolveStorage(storage);
  if (!store) return;
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Quota guard: fail silently rather than crashing gameplay
  }
}

export function saveActiveBattle(battle: BattleState | null, storage?: Storage): SaveData {
  const cur = loadSaveData(storage);
  const next: SaveData = {
    ...cur,
    activeBattle: battle ? structuredClone(battle) : null,
  };
  persistSaveData(next, storage);
  return next;
}

export function purchaseArmoryUpgrade(
  data: SaveData,
  branch: ArmoryBranch,
): { ok: boolean; data: SaveData; reason?: string } {
  const currentTier = data.progress.armory[branch];
  if (currentTier >= 3) {
    return { ok: false, data, reason: 'Nhánh này đã đạt cấp tối đa.' };
  }
  const cost = ARMORY_CONFIG[branch].costs[currentTier];
  if (data.progress.medals < cost) {
    return { ok: false, data, reason: `Cần ${cost} Huy Hiệu.` };
  }

  const next: SaveData = structuredClone(data);
  next.progress.medals -= cost;
  next.progress.armory[branch] = currentTier + 1;
  return { ok: true, data: next };
}

function utf8ToBase64(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUtf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export function exportSaveCode(data: SaveData): string {
  return utf8ToBase64(JSON.stringify(data));
}

export function importSaveCode(
  code: string,
): { ok: true; data: SaveData } | { ok: false; error: string } {
  const trimmed = code.trim();
  if (!trimmed) {
    return { ok: false, error: 'Mã sao lưu trống.' };
  }
  try {
    const jsonStr = base64ToUtf8(trimmed);
    const parsed = JSON.parse(jsonStr);
    const validated = validateSaveData(parsed);
    if (!validated) {
      return { ok: false, error: 'Dữ liệu sao lưu không hợp lệ hoặc sai phiên bản.' };
    }
    return { ok: true, data: validated };
  } catch {
    return { ok: false, error: 'Mã sao lưu bị lỗi hoặc sai định dạng Base64.' };
  }
}
