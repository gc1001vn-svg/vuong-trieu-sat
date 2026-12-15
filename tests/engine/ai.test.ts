import { describe, it, expect } from 'vitest';
import { createCampaignBattle, createSkirmishBattle, endTurn } from '../../src/engine/battle';
import { executeAiAction, planNextAiAction, runFullAiTurn } from '../../src/engine/ai';
import { emptyArmory, makeBlankBattle, makeStructure, makeTile, makeUnit } from './testHelpers';
import type { CampaignProgress } from '../../src/engine/types';

function defaultProgress(): CampaignProgress {
  return {
    highestUnlockedMission: 5,
    missionStars: {},
    medals: 0,
    commanderLevel: 3,
    commanderXp: 300,
    armory: emptyArmory(),
    royalGuard: [],
    totalWins: 0,
    totalBattles: 0,
  };
}

describe('Layer-3 Tactical Utility AI', () => {
  it('casts meteor_rain when >= 2 player targets cluster in 3x3 and Mana >= 70', () => {
    const state = makeBlankBattle(8, 8, { currentFaction: 'enemy' });
    state.mana.enemy = 85;
    state.units.push(
      makeUnit('e_cmd', 'commander', 'enemy', 7, 7),
      makeUnit('p_sw1', 'swordsman', 'player', 3, 3),
      makeUnit('p_ar1', 'archer', 'player', 4, 3),
    );
    state.structures.push(makeStructure('p_bar', 'barricade', 'player', 3, 4));

    const action = planNextAiAction(state);
    expect(action).not.toBeNull();
    if (!action) throw new Error('expected spell action');
    expect(action.kind).toBe('spell');
    if (action.kind === 'spell') {
      expect(action.spellId).toBe('meteor_rain');
      expect(Math.abs(action.target.col - 3)).toBeLessThanOrEqual(1);
      expect(Math.abs(action.target.row - 3)).toBeLessThanOrEqual(1);
    }
  });

  it('recruits Spearman preferentially to counter heavy player Cavalry army', () => {
    const state = makeBlankBattle(8, 8, { currentFaction: 'enemy' });
    state.mana.enemy = 0;
    state.gold.enemy = 400;
    state.tiles[6][6] = makeTile(6, 6, 'barracks', 'enemy');
    state.units.push(
      makeUnit('e_cmd', 'commander', 'enemy', 7, 6, { moved: true, acted: true }),
      makeUnit('p_cmd', 'commander', 'player', 0, 1),
      makeUnit('p_cav1', 'cavalry', 'player', 1, 1),
      makeUnit('p_cav2', 'cavalry', 'player', 2, 1),
      makeUnit('p_cav3', 'cavalry', 'player', 1, 2),
    );

    const action = planNextAiAction(state);
    expect(action).not.toBeNull();
    if (!action) throw new Error('expected recruit action');
    expect(action.kind).toBe('recruit');
    if (action.kind === 'recruit') {
      expect(action.unitType).toBe('spearman');
    }
  });

  it('prioritizes capturing adjacent undefended Crystal Shrine / Citadel and retreats low-HP Commander', () => {
    // 1. Capture undefended shrine
    const capState = makeBlankBattle(8, 8, { currentFaction: 'enemy' });
    capState.mana.enemy = 0;
    capState.gold.enemy = 0;
    capState.tiles[5][5] = makeTile(5, 5, 'crystal_shrine', 'neutral');
    capState.units.push(
      makeUnit('e_cmd', 'commander', 'enemy', 7, 6, { acted: true, moved: true }),
      makeUnit('e_sw', 'swordsman', 'enemy', 4, 5),
      makeUnit('p_cmd', 'commander', 'player', 0, 0),
    );

    const capAction = planNextAiAction(capState);
    expect(capAction).not.toBeNull();
    if (!capAction) throw new Error('expected capture action');
    expect(capAction.kind).toBe('move_capture');
    if (capAction.kind === 'move_capture') {
      expect(capAction.dest).toEqual({ col: 5, row: 5 });
    }

    // 2. Low-HP Commander retreats toward owned Citadel instead of charging into enemies
    const retState = makeBlankBattle(8, 8, { currentFaction: 'enemy' });
    retState.mana.enemy = 0;
    retState.gold.enemy = 0;
    retState.units.push(
      makeUnit('e_cmd', 'commander', 'enemy', 4, 4, { hp: 4, maxHp: 12 }),
      makeUnit('p_sw1', 'swordsman', 'player', 3, 4),
      makeUnit('p_sw2', 'swordsman', 'player', 4, 3),
    );

    const retAction = planNextAiAction(retState);
    expect(retAction).not.toBeNull();
    // Should retreat closer to Citadel (7, 7), away from threats at (3,4)/(4,3)
    const after = executeAiAction(retState, retAction!).state;
    const movedCmd = after.units.find((u) => u.id === 'e_cmd')!;
    const distBefore = Math.abs(4 - 7) + Math.abs(4 - 7);
    const distAfter = Math.abs(movedCmd.col - 7) + Math.abs(movedCmd.row - 7);
    expect(distAfter).toBeLessThan(distBefore);
  });

  it('builds barricade/watchtower when gold allows and structures are unlocked', () => {
    const state = makeBlankBattle(8, 8, { currentFaction: 'enemy' });
    state.mana.enemy = 0;
    state.gold.enemy = 300;
    state.units.push(
      makeUnit('e_cmd', 'commander', 'enemy', 7, 6, { acted: true, moved: true }),
      makeUnit('e_sw', 'swordsman', 'enemy', 5, 5),
      makeUnit('p_cmd', 'commander', 'player', 2, 2),
      makeUnit('p_sw', 'swordsman', 'player', 2, 3),
    );

    const { actions } = runFullAiTurn(state);
    const built = actions.some((a) => a.kind === 'move_build');
    expect(built).toBe(true);
  });

  it('completes 20-turn AI-vs-AI simulations on Mission 5 and Hard 10x10 Skirmish cleanly within <180ms/turn', () => {
    const prog = defaultProgress();
    const scenarios = [
      createCampaignBattle(4, prog), // Mission 5 (index 4)
      createSkirmishBattle({ size: 10, biome: 'mixed', difficulty: 'hard', seed: 42 }, prog),
    ];

    for (const initial of scenarios) {
      let state = initial;
      const turnTimes: number[] = [];

      for (let halfTurn = 0; halfTurn < 40 && !state.winner; halfTurn++) {
        const t0 = performance.now();
        const res = runFullAiTurn(state);
        turnTimes.push(performance.now() - t0);
        state = res.state;
        if (!state.winner) {
          state = endTurn(state).state;
        }
      }

      const avgMs = turnTimes.reduce((s, v) => s + v, 0) / turnTimes.length;
      expect(avgMs).toBeLessThan(180);
      expect(state.units.length).toBeGreaterThanOrEqual(1);
    }
  });
});
