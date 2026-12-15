import { ARMORY_CONFIG } from '../engine/constants';
import type {
  ArmoryBranch,
  ArmoryState,
  BattleState,
  CampaignProgress,
  SaveData,
  UserSettings,
} from '../engine/types';

export const STORAGE_KEY = 'vts_save_v1';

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

function isArmoryValid(armory: unknown): armory is ArmoryState {
  if (!isObject(armory)) return false;
  const keys: ArmoryBranch[] = ['infantry', 'cavalry', 'ranged', 'economy', 'magic'];
  return keys.every(
    (k) => typeof armory[k] === 'number' && Number.isInteger(armory[k]) && (armory[k] as number) >= 0 && (armory[k] as number) <= 3,
  );
}

function isBattleValid(battle: unknown): battle is BattleState {
  if (!isObject(battle)) return false;
  return (
    typeof battle.id === 'string' &&
    typeof battle.width === 'number' &&
    typeof battle.height === 'number' &&
    typeof battle.turn === 'number' &&
    (battle.currentFaction === 'player' || battle.currentFaction === 'enemy') &&
    Array.isArray(battle.tiles) &&
    Array.isArray(battle.units) &&
    Array.isArray(battle.structures) &&
    isObject(battle.gold) &&
    isObject(battle.mana)
  );
}

export function validateSaveData(raw: unknown): SaveData | null {
  if (!isObject(raw)) return null;
  if (raw.schemaVersion !== 1) return null;

  const p = raw.progress;
  if (!isObject(p)) return null;
  if (
    typeof p.highestUnlockedMission !== 'number' ||
    typeof p.medals !== 'number' ||
    typeof p.commanderLevel !== 'number' ||
    typeof p.commanderXp !== 'number' ||
    !isObject(p.missionStars) ||
    !isArmoryValid(p.armory) ||
    !Array.isArray(p.royalGuard)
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
      highestUnlockedMission: Math.max(0, Math.min(9, p.highestUnlockedMission)),
      missionStars: p.missionStars as Record<number, number>,
      medals: Math.max(0, p.medals),
      commanderLevel: Math.max(1, Math.min(10, p.commanderLevel)),
      commanderXp: Math.max(0, p.commanderXp),
      armory: p.armory,
      royalGuard: p.royalGuard as CampaignProgress['royalGuard'],
      totalWins: typeof p.totalWins === 'number' ? p.totalWins : 0,
      totalBattles: typeof p.totalBattles === 'number' ? p.totalBattles : 0,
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
