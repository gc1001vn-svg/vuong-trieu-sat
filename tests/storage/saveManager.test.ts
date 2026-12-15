import { describe, it, expect } from 'vitest';
import {
  STORAGE_KEY,
  createDefaultSaveData,
  exportSaveCode,
  importSaveCode,
  loadSaveData,
  persistSaveData,
  purchaseArmoryUpgrade,
  saveActiveBattle,
} from '../../src/storage/saveManager';
import { makeBlankBattle, makeStructure, makeUnit } from '../engine/testHelpers';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('Offline Save Manager & Base64 Backup', () => {
  it('returns clean defaults when storage is empty or contains corrupted JSON', () => {
    const storage = createMemoryStorage();
    const def = loadSaveData(storage);
    expect(def.schemaVersion).toBe(1);
    expect(def.progress.medals).toBe(0);
    expect(def.progress.commanderLevel).toBe(1);
    expect(def.activeBattle).toBeNull();

    storage.setItem(STORAGE_KEY, '{not-valid-json');
    const recovered = loadSaveData(storage);
    expect(recovered.schemaVersion).toBe(1);
    expect(recovered.activeBattle).toBeNull();
  });

  it('persists and restores full mid-battle state via saveActiveBattle and loadSaveData', () => {
    const storage = createMemoryStorage();
    const battle = makeBlankBattle(10, 10, {
      title: 'Màn 3: Rừng Sương Mù',
      turn: 4,
      gold: { player: 420, enemy: 380 },
      mana: { player: 95, enemy: 40 },
      spellUsedThisTurn: { player: true, enemy: false },
    });
    battle.units.push(makeUnit('p1', 'swordsman', 'player', 2, 3, { hp: 7, xp: 110, rank: 1, morale: 88 }));
    battle.structures.push(makeStructure('s1', 'watchtower', 'player', 4, 4, { hp: 11 }));

    const base = createDefaultSaveData();
    base.progress.medals = 150;
    persistSaveData(base, storage);
    saveActiveBattle(battle, storage);

    const loaded = loadSaveData(storage);
    expect(loaded.progress.medals).toBe(150);
    expect(loaded.activeBattle).not.toBeNull();
    expect(loaded.activeBattle!.turn).toBe(4);
    expect(loaded.activeBattle!.mana.player).toBe(95);
    expect(loaded.activeBattle!.spellUsedThisTurn.player).toBe(true);
    expect(loaded.activeBattle!.units[0].morale).toBe(88);
    expect(loaded.activeBattle!.structures[0].hp).toBe(11);
  });

  it('enforces exact 30/70/130 Medal costs and max tier 3 in Armory upgrades', () => {
    let data = createDefaultSaveData();
    data.progress.medals = 230;

    let res = purchaseArmoryUpgrade(data, 'infantry');
    expect(res.ok).toBe(true);
    expect(res.data.progress.armory.infantry).toBe(1);
    expect(res.data.progress.medals).toBe(200);

    res = purchaseArmoryUpgrade(res.data, 'infantry');
    expect(res.ok).toBe(true);
    expect(res.data.progress.armory.infantry).toBe(2);
    expect(res.data.progress.medals).toBe(130);

    res = purchaseArmoryUpgrade(res.data, 'infantry');
    expect(res.ok).toBe(true);
    expect(res.data.progress.armory.infantry).toBe(3);
    expect(res.data.progress.medals).toBe(0);

    // At tier 3 -> blocked
    const capped = purchaseArmoryUpgrade(res.data, 'infantry');
    expect(capped.ok).toBe(false);
    expect(capped.data.progress.armory.infantry).toBe(3);

    // Insufficient medals -> blocked
    const broke = purchaseArmoryUpgrade(capped.data, 'magic');
    expect(broke.ok).toBe(false);
    expect(broke.data.progress.armory.magic).toBe(0);
  });

  it('Review Focus #5: roundtrips UTF-8 Base64 backup and rejects malformed/tampered codes cleanly', () => {
    const storage = createMemoryStorage();
    const original = createDefaultSaveData();
    original.progress.medals = 99;
    original.progress.highestUnlockedMission = 4;
    original.activeBattle = makeBlankBattle(8, 8, { title: 'Chiến Dịch Tiếng Việt Có Dấu' });
    persistSaveData(original, storage);

    const code = exportSaveCode(original);
    const imported = importSaveCode(code);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.data.progress.medals).toBe(99);
      expect(imported.data.progress.highestUnlockedMission).toBe(4);
      expect(imported.data.activeBattle?.title).toBe('Chiến Dịch Tiếng Việt Có Dấu');
    }

    // Corrupted / invalid Base64
    const badB64 = importSaveCode('%%%NOT_BASE64%%%');
    expect(badB64.ok).toBe(false);

    // Wrong schemaVersion
    const wrongVerObj = { ...original, schemaVersion: 99 };
    const wrongVerCode = Buffer.from(JSON.stringify(wrongVerObj), 'utf-8').toString('base64');
    expect(importSaveCode(wrongVerCode).ok).toBe(false);

    // Missing required progress fields
    const missingFieldsCode = Buffer.from(
      JSON.stringify({ schemaVersion: 1, settings: original.settings }),
      'utf-8',
    ).toString('base64');
    expect(importSaveCode(missingFieldsCode).ok).toBe(false);

    // Invalid royalGuard unit type or NaN medals
    const badGuard = structuredClone(original);
    (badGuard.progress.royalGuard as unknown[]).push({ type: 'dragon', xp: 99, rank: 1 });
    expect(
      importSaveCode(Buffer.from(JSON.stringify(badGuard), 'utf-8').toString('base64')).ok,
    ).toBe(false);

    // Mismatched tiles dimensions or missing rage/armory in activeBattle
    const badBattle = structuredClone(original);
    badBattle.activeBattle!.tiles = [];
    expect(
      importSaveCode(Buffer.from(JSON.stringify(badBattle), 'utf-8').toString('base64')).ok,
    ).toBe(false);

    // Crafted missionStars XSS payload or non-integer star value
    const badStars = structuredClone(original);
    (badStars.progress.missionStars as Record<string, unknown>)['0'] = '<img src=x onerror=alert(1)>';
    expect(
      importSaveCode(Buffer.from(JSON.stringify(badStars), 'utf-8').toString('base64')).ok,
    ).toBe(false);

    // Malformed structure entry in activeBattle
    const badStruct = structuredClone(original);
    (badStruct.activeBattle!.structures as unknown[]).push({ type: 'invalid_tower', owner: 'player', col: 1, row: 1, hp: 5, maxHp: 5 });
    expect(
      importSaveCode(Buffer.from(JSON.stringify(badStruct), 'utf-8').toString('base64')).ok,
    ).toBe(false);

    // Out-of-bounds unit or NaN unit stats in activeBattle
    const badUnitBounds = structuredClone(original);
    badUnitBounds.activeBattle!.units.push(makeUnit('oob', 'swordsman', 'player', 99, 1));
    expect(
      importSaveCode(Buffer.from(JSON.stringify(badUnitBounds), 'utf-8').toString('base64')).ok,
    ).toBe(false);

    const badUnitStat = structuredClone(original);
    const badU = makeUnit('nanu', 'swordsman', 'player', 1, 1);
    (badU as unknown as Record<string, unknown>).atk = '<b>5</b>';
    badUnitStat.activeBattle!.units.push(badU);
    expect(
      importSaveCode(Buffer.from(JSON.stringify(badUnitStat), 'utf-8').toString('base64')).ok,
    ).toBe(false);

    // Ensure storage was never mutated by failed imports
    expect(loadSaveData(storage).progress.medals).toBe(99);
  });
});
