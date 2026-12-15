import { describe, it, expect } from 'vitest';
import { computeDangerZone, computeEnemyIntents } from '../../src/engine/ai';
import { createCampaignBattle, endTurn, moveUnit, undoLastMove } from '../../src/engine/battle';
import { executeAttack, previewCombat } from '../../src/engine/combat';
import { CAMPAIGN_MISSIONS } from '../../src/engine/maps/campaignMaps';
import { countEnemyForts } from '../../src/engine/morale';
import { castSpell } from '../../src/engine/spells';
import { createDefaultSaveData } from '../../src/storage/saveManager';
import { makeBlankBattle, makeStructure, makeTile, makeUnit } from './testHelpers';

describe('Tactics V2 Mechanics (Crits, Pincer, Knockback, Hazards, Chests, Objectives)', () => {
  it('triggers deterministic Phalanx Crit for Spearman and Charge Crit + Knockback for Cavalry', () => {
    const state = makeBlankBattle(8, 8);
    const spear1 = makeUnit('s1', 'spearman', 'player', 2, 2);
    const spear2 = makeUnit('s2', 'spearman', 'player', 2, 3);
    const enemy = makeUnit('e1', 'swordsman', 'enemy', 3, 2, { hp: 10 });
    state.units.push(spear1, spear2, enemy);

    const spearCritPreview = previewCombat(state, 's1', { col: 3, row: 2 });
    expect(spearCritPreview.isCrit).toBe(true);
    expect(spearCritPreview.critReason).toContain('Trận Pháp Giáo');

    // Cavalry moves 4 tiles then charges an enemy -> Crit + Knockback 1 tile to (6,4)
    const cav = makeUnit('c1', 'cavalry', 'player', 0, 4);
    const target = makeUnit('e2', 'commander', 'enemy', 5, 4, { hp: 20 });
    state.units.push(cav, target);
    const moved = moveUnit(state, 'c1', { col: 4, row: 4 });
    const cavPreview = previewCombat(moved, 'c1', { col: 5, row: 4 });
    expect(cavPreview.isCrit).toBe(true);
    expect(cavPreview.knockback?.outcome).toBe('pushed');
    expect(cavPreview.knockback?.to).toEqual({ col: 6, row: 4 });

    const res = executeAttack(moved, 'c1', { col: 5, row: 4 });
    const pushedTarget = res.state.units.find((u) => u.id === 'e2')!;
    expect(pushedTarget.col).toBe(6);
    expect(pushedTarget.row).toBe(4);
  });

  it('triggers Pincer Follow-Up when an ally stands on the opposite side of target', () => {
    const state = makeBlankBattle(8, 8);
    const attacker = makeUnit('p1', 'swordsman', 'player', 2, 2);
    const defender = makeUnit('e1', 'swordsman', 'enemy', 3, 2, { hp: 10 });
    const ally = makeUnit('p2', 'archer', 'player', 4, 2);
    state.units.push(attacker, defender, ally);

    const preview = previewCombat(state, 'p1', { col: 3, row: 2 });
    expect(preview.pincerAllyId).toBe('p2');
    expect(preview.pincerDamage).toBeGreaterThan(0);

    const res = executeAttack(state, 'p1', { col: 3, row: 2 });
    const updatedAlly = res.state.units.find((u) => u.id === 'p2')!;
    expect(updatedAlly.xp).toBe(10);
  });

  it('applies Knockback wall/unit/opposing-barricade slam collision damage', () => {
    const state = makeBlankBattle(8, 8);
    state.tiles[4][6] = makeTile(6, 4, 'mountain', 'neutral');
    const cat = makeUnit('cat1', 'catapult', 'player', 1, 4);
    const target = makeUnit('e1', 'commander', 'enemy', 5, 4, { hp: 14 });
    state.units.push(cat, target);

    const preview = previewCombat(state, 'cat1', { col: 5, row: 4 });
    expect(preview.isCrit).toBe(true);
    expect(preview.knockback?.outcome).toBe('wall_slam');
    expect(preview.knockback?.bonusDamage).toBe(2);

    // Pushing an enemy into a player-owned barricade must trigger wall_slam (not overlap)
    const state2 = makeBlankBattle(8, 8);
    state2.structures.push(makeStructure('b1', 'barricade', 'player', 6, 4));
    const cat2 = makeUnit('cat2', 'catapult', 'player', 1, 4);
    const e2 = makeUnit('e2', 'commander', 'enemy', 5, 4, { hp: 14 });
    state2.units.push(cat2, e2);
    const prev2 = previewCombat(state2, 'cat2', { col: 5, row: 4 });
    expect(prev2.knockback?.outcome).toBe('wall_slam');
    expect(prev2.knockback?.bonusDamage).toBe(2);
  });

  it('creates Fire and Ice hazards from spells that burn at turn start and expire cleanly', () => {
    const state = makeBlankBattle(8, 8);
    state.mana.player = 100;
    const victim = makeUnit('e1', 'swordsman', 'enemy', 4, 4, { hp: 10 });
    state.units.push(victim);

    const cast = castSpell(state, 'meteor_rain', { col: 4, row: 4 });
    expect(cast.state.tiles[4][4].hazard).toBe('fire');
    expect(cast.state.tiles[4][4].hazardTurns).toBe(2);

    // End player turn -> enemy turn start triggers fire burn (-2 DMG)
    const enemyTurn = endTurn(cast.state);
    expect(enemyTurn.events.some((e) => e.type === 'hazard_burn' && e.damage === 2)).toBe(true);
    const burned = enemyTurn.state.units.find((u) => u.id === 'e1')!;
    expect(burned.hp).toBe(4); // 10 - 4 meteor - 2 fire burn = 4

    // Ice storm reduces defender terrain DEF by 10%
    const iceState = makeBlankBattle(8, 8);
    iceState.mana.player = 100;
    iceState.tiles[3][3] = makeTile(3, 3, 'forest', 'neutral'); // +20% def
    const iceCast = castSpell(iceState, 'frost_storm', { col: 3, row: 3 });
    expect(iceCast.state.tiles[3][3].hazard).toBe('ice');
    iceCast.state.units.push(
      makeUnit('p1', 'swordsman', 'player', 2, 3),
      makeUnit('e2', 'swordsman', 'enemy', 3, 3),
    );
    const previewOnIce = previewCombat(iceCast.state, 'p1', { col: 3, row: 3 });
    expect(previewOnIce.terrainDefPct).toBe(10); // 20% forest - 10% ice
  });

  it('collects Supply Chests on moveUnit and computes Enemy Intent + Danger Zone cleanly', () => {
    const state = makeBlankBattle(8, 8);
    state.supplyChests = [{ id: 'ch1', col: 3, row: 2, rewardType: 'gold', amount: 150 }];
    const p1 = makeUnit('p1', 'swordsman', 'player', 1, 2);
    const e1 = makeUnit('e1', 'swordsman', 'enemy', 5, 2);
    // Enemy archer with stale moved=true from prior turn must STILL count stationary Sniper Crit when stationary
    const eArcher = makeUnit('ea', 'archer', 'enemy', 6, 2, { moved: true });
    // Enemy cavalry with stale lastMoveDist=4 from prior turn must NOT gain Charge Crit from standing still
    const eCav = makeUnit('ec', 'cavalry', 'enemy', 4, 3, { moved: true, lastMoveDist: 4 });
    state.units.push(p1, e1, eArcher, eCav);

    const moved = moveUnit(state, 'p1', { col: 3, row: 2 });
    expect(moved.gold.player).toBe(state.gold.player + 150);
    expect(moved.supplyChests).toHaveLength(0);
    expect(moved.undoSnapshot).toBeNull();

    const archerOffTurn = previewCombat(moved, 'ea', { col: 3, row: 2 }, { col: 6, row: 2 });
    expect(archerOffTurn.isCrit).toBe(true);

    const cavOffTurn = previewCombat(moved, 'ec', { col: 3, row: 2 }, { col: 4, row: 3 });
    expect(cavOffTurn.isCrit).toBe(false);

    const danger = computeDangerZone(moved, 'enemy');
    expect(danger.has('3,2')).toBe(true);

    const intents = computeEnemyIntents(moved);
    expect(intents.length).toBeGreaterThan(0);
    expect(intents[0].target).toEqual({ col: 3, row: 2 });
  });

  it('resets lastMoveDist on undoLastMove and avoids obstacle/impassable tiles for reinforcements', () => {
    const state = makeBlankBattle(8, 8);
    const cav = makeUnit('c1', 'cavalry', 'player', 0, 2);
    const target = makeUnit('e1', 'commander', 'enemy', 1, 2, { hp: 20 });
    state.units.push(cav, target);
    const moved = moveUnit(state, 'c1', { col: 3, row: 3 });
    expect(moved.units.find((u) => u.id === 'c1')?.lastMoveDist).toBe(4);
    const undone = undoLastMove(moved);
    expect(undone.units.find((u) => u.id === 'c1')?.lastMoveDist).toBe(0);
    expect(previewCombat(undone, 'c1', { col: 1, row: 2 }).isCrit).toBe(false);

    // Reinforcement spawn for catapult avoids watchtower & forest
    const rState = makeBlankBattle(8, 8);
    rState.currentFaction = 'enemy';
    rState.turn = 1;
    rState.structures.push(makeStructure('wt', 'watchtower', 'enemy', 4, 4));
    rState.tiles[3][4] = makeTile(4, 3, 'forest', 'neutral'); // Catapult cannot enter forest
    rState.reinforcements = [
      { id: 'w1', turn: 2, faction: 'player', units: [{ type: 'catapult', col: 4, row: 4 }] },
    ];
    const next = endTurn(rState); // turns to player at turn 2
    const spawned = next.state.units.find((u) => u.type === 'catapult');
    expect(spawned).toBeDefined();
    expect(`${spawned!.col},${spawned!.row}`).not.toBe('4,4');
    expect(`${spawned!.col},${spawned!.row}`).not.toBe('4,3');
  });

  it('supports diverse V2 Campaign objectives (survive, hold_points, destroy_forts) including Meteor kill', () => {
    const save = createDefaultSaveData();
    expect(CAMPAIGN_MISSIONS[1].objective?.type).toBe('survive');
    expect(CAMPAIGN_MISSIONS[2].objective?.type).toBe('hold_points');
    expect(CAMPAIGN_MISSIONS[3].objective?.type).toBe('destroy_forts');
    expect(CAMPAIGN_MISSIONS[7].objective?.type).toBe('destroy_forts');

    // Destroy forts win check via countEnemyForts + meteor_rain
    const fortBattle = createCampaignBattle(3, save.progress);
    const enemyTowers = fortBattle.structures.filter((s) => s.owner === 'enemy' && s.type === 'watchtower');
    expect(enemyTowers.length).toBeGreaterThan(0);
    expect(countEnemyForts(fortBattle)).toBeGreaterThan(0);

    // Leave 1 low-HP watchtower and finish it with meteor_rain
    const lastTower = enemyTowers[0];
    fortBattle.structures = [{ ...lastTower, hp: 3 }];
    for (let r = 0; r < fortBattle.height; r++) {
      for (let c = 0; c < fortBattle.width; c++) {
        if (fortBattle.tiles[r][c].type === 'war_fortress') {
          fortBattle.tiles[r][c].owner = 'player';
        }
      }
    }
    fortBattle.mana.player = 100;
    const castWin = castSpell(fortBattle, 'meteor_rain', { col: lastTower.col, row: lastTower.row });
    expect(countEnemyForts(castWin.state)).toBe(0);
    expect(castWin.state.winner).toBe('player');
    expect(castWin.state.winReason).toBe('objective_completed');

    // Survive win check via turn advance
    const survBattle = createCampaignBattle(1, save.progress);
    survBattle.turn = 7;
    survBattle.currentFaction = 'enemy';
    const nextRound = endTurn(survBattle); // switches back to player at turn 8 (> 6)
    expect(nextRound.state.winner).toBe('player');
    expect(nextRound.state.winReason).toBe('survived_turns');
  });
});
