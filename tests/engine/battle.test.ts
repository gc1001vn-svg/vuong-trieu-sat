import { describe, it, expect } from 'vitest';
import {
  createCampaignBattle,
  createSkirmishBattle,
  endTurn,
  moveUnit,
  recruitUnit,
  resolveBattleOutcome,
  undoLastMove,
  waitUnit,
} from '../../src/engine/battle';
import type { CampaignProgress } from '../../src/engine/types';
import { emptyArmory, makeBlankBattle, makeTile, makeUnit } from './testHelpers';

function baseProgress(overrides: Partial<CampaignProgress> = {}): CampaignProgress {
  return {
    highestUnlockedMission: 0,
    missionStars: {},
    medals: 0,
    commanderLevel: 1,
    commanderXp: 0,
    armory: emptyArmory(),
    royalGuard: [],
    totalWins: 0,
    totalBattles: 0,
    ...overrides,
  };
}

describe('Battle Orchestrator & Progression', () => {
  it('supports move, undoLastMove, and waitUnit transitions', () => {
    const state = makeBlankBattle(8, 8);
    const u = makeUnit('p_sw', 'swordsman', 'player', 1, 1);
    state.units.push(u);

    const moved = moveUnit(state, 'p_sw', { col: 2, row: 1 });
    const afterMove = moved.units.find((x) => x.id === 'p_sw')!;
    expect(afterMove.col).toBe(2);
    expect(afterMove.row).toBe(1);
    expect(afterMove.moved).toBe(true);
    expect(moved.undoSnapshot).not.toBeNull();

    const undone = undoLastMove(moved);
    const afterUndo = undone.units.find((x) => x.id === 'p_sw')!;
    expect(afterUndo.col).toBe(1);
    expect(afterUndo.row).toBe(1);
    expect(afterUndo.moved).toBe(false);
    expect(undone.undoSnapshot).toBeNull();

    const waited = waitUnit(moved, 'p_sw');
    expect(waited.units.find((x) => x.id === 'p_sw')!.acted).toBe(true);
    expect(waited.undoSnapshot).toBeNull();
  });

  it('recruits new units as acted, and gives +40 XP & 85 Morale on war_fortress', () => {
    const state = makeBlankBattle(8, 8);
    state.tiles[2][2] = makeTile(2, 2, 'war_fortress', 'player');
    state.gold.player = 500;

    const next = recruitUnit(state, { col: 2, row: 2 }, 'swordsman');
    expect(next.gold.player).toBe(350);
    const spawned = next.units.find((u) => u.col === 2 && u.row === 2)!;
    expect(spawned).toBeDefined();
    expect(spawned.acted).toBe(true);
    expect(spawned.moved).toBe(true);
    expect(spawned.xp).toBe(40);
    expect(spawned.morale).toBe(85);
  });

  it('scales skirmish AI armory upgrades by difficulty (0% easy, 50% medium, 100% hard)', () => {
    const prog = baseProgress({
      commanderLevel: 5,
      armory: { infantry: 3, cavalry: 2, ranged: 1, economy: 3, magic: 2 },
    });

    const easy = createSkirmishBattle({ size: 8, biome: 'plains', difficulty: 'easy', seed: 10 }, prog);
    expect(easy.armory.enemy).toEqual({ infantry: 0, cavalry: 0, ranged: 0, economy: 0, magic: 0 });

    const med = createSkirmishBattle({ size: 8, biome: 'plains', difficulty: 'medium', seed: 10 }, prog);
    expect(med.armory.enemy).toEqual({ infantry: 1, cavalry: 1, ranged: 0, economy: 1, magic: 1 });

    const hard = createSkirmishBattle({ size: 8, biome: 'plains', difficulty: 'hard', seed: 10 }, prog);
    expect(hard.armory.enemy).toEqual({ infantry: 3, cavalry: 2, ranged: 1, economy: 3, magic: 2 });
  });

  it('transitions turns properly via endTurn and resets expired turn buffs for finishing faction', () => {
    const state = makeBlankBattle(8, 8);
    state.units.push(makeUnit('p1', 'swordsman', 'player', 1, 1, { atkBuffBonus: 0.25, moveBuffBonus: 1 }));
    state.units.push(makeUnit('e1', 'swordsman', 'enemy', 6, 6, { moveBuffBonus: -2 }));

    const t1 = endTurn(state);
    expect(t1.state.currentFaction).toBe('enemy');
    expect(t1.state.turn).toBe(1);
    expect(t1.state.units.find((u) => u.id === 'p1')!.atkBuffBonus).toBe(0);
    // Enemy Frost Storm debuff must remain active during Enemy's turn!
    expect(t1.state.units.find((u) => u.id === 'e1')!.moveBuffBonus).toBe(-2);

    const t2 = endTurn(t1.state);
    expect(t2.state.currentFaction).toBe('player');
    expect(t2.state.turn).toBe(2);
    expect(t2.state.units.find((u) => u.id === 'e1')!.moveBuffBonus).toBe(0);
  });

  it('Review Focus #4: injects Royal Guard on Mission 2+ and protects roster on defeat or old-mission replay', () => {
    const frontierProgress = baseProgress({
      highestUnlockedMission: 2, // Mission 3 is frontier (index 2)
      missionStars: { 0: 3, 1: 2 },
      royalGuard: [
        { type: 'swordsman', xp: 260, rank: 2 },
        { type: 'archer', xp: 140, rank: 1 },
      ],
    });

    // Mission 2+ (index 1 or 2) injects Royal Guards into starting non-commander player slots
    const m2Battle = createCampaignBattle(2, frontierProgress);
    const guards = m2Battle.units.filter((u) => u.faction === 'player' && u.isRoyalGuard);
    expect(guards).toHaveLength(2);
    expect(guards[0].rank).toBe(2);
    expect(guards[0].xp).toBe(260);

    // Defeat on frontier mission: preserves Royal Guard roster, awards 20 medals if turn >= 3
    const lostBattle = structuredClone(m2Battle);
    lostBattle.turn = 4;
    lostBattle.winner = 'enemy';
    const lostResult = resolveBattleOutcome(lostBattle, frontierProgress);
    expect(lostResult.rewardSummary.won).toBe(false);
    expect(lostResult.rewardSummary.medalsEarned).toBe(20);
    expect(lostResult.rewardSummary.royalGuardUpdated).toBe(false);
    expect(lostResult.updatedProgress.royalGuard).toEqual(frontierProgress.royalGuard);

    // Replaying already-cleared earlier mission (index 0): awards 30-60 replay medals, NEVER overwrites Royal Guards!
    const replayM0 = createCampaignBattle(0, frontierProgress);
    replayM0.winner = 'player';
    replayM0.turn = 4;
    replayM0.playerLosses = 0;
    // Even if surviving units in M0 have low XP, Royal Guards stay intact
    const replayResult = resolveBattleOutcome(replayM0, frontierProgress);
    expect(replayResult.rewardSummary.medalsEarned).toBeGreaterThanOrEqual(30);
    expect(replayResult.rewardSummary.medalsEarned).toBeLessThanOrEqual(60);
    expect(replayResult.rewardSummary.royalGuardUpdated).toBe(false);
    expect(replayResult.updatedProgress.royalGuard).toEqual(frontierProgress.royalGuard);
    expect(replayResult.updatedProgress.highestUnlockedMission).toBe(2);

    // Clearing the frontier mission (index 2): updates Royal Guard to top 3 surviving non-Commander units by XP
    const clearM2 = structuredClone(m2Battle);
    clearM2.winner = 'player';
    clearM2.turn = clearM2.parTurns;
    clearM2.playerLosses = 1;
    clearM2.units.push(
      makeUnit('extra_hero', 'cavalry', 'player', 2, 2, { xp: 300, rank: 2 }),
      makeUnit('extra_rookie', 'spearman', 'player', 2, 3, { xp: 50, rank: 0 }),
    );
    const clearResult = resolveBattleOutcome(clearM2, frontierProgress);
    expect(clearResult.rewardSummary.won).toBe(true);
    expect(clearResult.rewardSummary.medalsEarned).toBeGreaterThanOrEqual(50);
    expect(clearResult.rewardSummary.medalsEarned).toBeLessThanOrEqual(110);
    expect(clearResult.rewardSummary.royalGuardUpdated).toBe(true);
    expect(clearResult.updatedProgress.highestUnlockedMission).toBe(3);
    expect(clearResult.updatedProgress.royalGuard).toHaveLength(3);
    expect(clearResult.updatedProgress.royalGuard[0].xp).toBe(300);
    expect(clearResult.updatedProgress.royalGuard[1].xp).toBe(260);
    expect(clearResult.updatedProgress.royalGuard[2].xp).toBe(140);
  });
});
