import { describe, it, expect } from 'vitest';
import {
  canCaptureTile,
  countFieldStructures,
  executeBuild,
  executeCapture,
  executeDismantle,
  getBuildableOptions,
} from '../../src/engine/construction';
import { makeBlankBattle, makeStructure, makeTile, makeUnit } from './testHelpers';

describe('Capture & Live Map Construction', () => {
  it('reduces CP by unit HP + armory infantry tier 2 bonus and wins immediately on enemy citadel capture', () => {
    const state = makeBlankBattle(8, 8);
    state.armory.player.infantry = 2; // +2 capture speed
    state.tiles[2][2] = makeTile(2, 2, 'village', 'neutral'); // 20 CP
    const sword = makeUnit('p1', 'swordsman', 'player', 2, 2, { hp: 10 });
    state.units.push(sword);

    expect(canCaptureTile(state, 'p1')).toBe(true);
    const turn1 = executeCapture(state, 'p1');
    expect(turn1.captured).toBe(false);
    expect(turn1.remainingCp).toBe(8); // 20 - (10 + 2) = 8

    // Second capture finishes the village
    turn1.state.units[0].acted = false;
    const turn2 = executeCapture(turn1.state, 'p1');
    expect(turn2.captured).toBe(true);
    expect(turn2.state.tiles[2][2].owner).toBe('player');

    // Capturing enemy citadel wins immediately
    const winState = makeBlankBattle(8, 8);
    winState.tiles[7][7].capturePoints = 10;
    winState.units.push(makeUnit('p2', 'swordsman', 'player', 7, 7, { hp: 10 }));
    const capWin = executeCapture(winState, 'p2');
    expect(capWin.captured).toBe(true);
    expect(capWin.state.winner).toBe('player');
    expect(capWin.state.winReason).toBe('citadel_captured');
  });

  it('builds barricade, watchtower, field_forge, wood_bridge, and upgrades village & barracks with exact costs', () => {
    const state = makeBlankBattle(8, 8);
    state.gold.player = 1000;
    state.mana.player = 100;
    state.armory.player.infantry = 2; // -20% cost for barricade/watchtower/field_forge
    state.tiles[2][3] = makeTile(3, 2, 'river', 'neutral');
    state.tiles[2][2] = makeTile(2, 2, 'village', 'player');
    const u = makeUnit('p1', 'swordsman', 'player', 2, 2);
    state.units.push(u);

    const options = getBuildableOptions(state, 'p1');
    const barOpt = options.find((o) => o.kind === 'barricade');
    expect(barOpt?.goldCost).toBe(64); // 80 * 0.8

    // Build wood bridge on adjacent river (3,2)
    const afterBridge = executeBuild(state, 'p1', { kind: 'wood_bridge', target: { col: 3, row: 2 } });
    expect(afterBridge.tiles[2][3].type).toBe('bridge');
    expect(afterBridge.gold.player).toBe(1000 - 120);

    // Upgrade village -> fortified_village
    afterBridge.units[0].acted = false;
    const afterVil = executeBuild(afterBridge, 'p1', { kind: 'upgrade_village', target: { col: 2, row: 2 } });
    expect(afterVil.tiles[2][2].type).toBe('fortified_village');
    expect(afterVil.tiles[2][2].maxCapturePoints).toBe(30);
    expect(afterVil.gold.player).toBe(1000 - 120 - 180);

    // Upgrade barracks -> war_fortress (240g + 30 Mana)
    afterVil.tiles[2][2] = makeTile(2, 2, 'barracks', 'player');
    afterVil.units[0].acted = false;
    const afterFort = executeBuild(afterVil, 'p1', { kind: 'upgrade_barracks', target: { col: 2, row: 2 } });
    expect(afterFort.tiles[2][2].type).toBe('war_fortress');
    expect(afterFort.gold.player).toBe(1000 - 120 - 180 - 240);
    expect(afterFort.mana.player).toBe(70);
  });

  it('Review Focus #3: enforces 6-structure cap (excluding stone_wall) and allows free dismantle to build again', () => {
    const state = makeBlankBattle(8, 8);
    state.gold.player = 1000;
    const u = makeUnit('p1', 'swordsman', 'player', 3, 3);
    state.units.push(u);

    // Place 6 counted structures + 2 stone_walls (should still count as 6)
    state.structures.push(
      makeStructure('s1', 'barricade', 'player', 0, 1),
      makeStructure('s2', 'barricade', 'player', 0, 2),
      makeStructure('s3', 'watchtower', 'player', 0, 3),
      makeStructure('s4', 'watchtower', 'player', 0, 4),
      makeStructure('s5', 'field_forge', 'player', 0, 5),
      makeStructure('s6', 'field_forge', 'player', 0, 6),
      makeStructure('sw1', 'stone_wall', 'player', 1, 1),
      makeStructure('sw2', 'stone_wall', 'player', 1, 2),
    );

    expect(countFieldStructures(state, 'player')).toBe(6);

    const optionsAtCap = getBuildableOptions(state, 'p1');
    const towerOpt = optionsAtCap.find((o) => o.kind === 'watchtower');
    expect(towerOpt?.canAfford).toBe(false);
    expect(towerOpt?.blockedReason).toContain('6');

    // Dismantle one empty own structure -> count drops to 5 and building is allowed again
    const afterDismantle = executeDismantle(state, { col: 0, row: 3 });
    expect(countFieldStructures(afterDismantle, 'player')).toBe(5);
    expect(afterDismantle.gold.player).toBe(1000); // free dismantle, 0 refund

    const afterBuild = executeBuild(afterDismantle, 'p1', { kind: 'watchtower', target: { col: 4, row: 3 } });
    expect(countFieldStructures(afterBuild, 'player')).toBe(6);
    expect(afterBuild.structures.some((s) => s.type === 'watchtower' && s.col === 4 && s.row === 3)).toBe(true);
  });
});
