import './styles/main.css';
import { SfxPlayer } from './audio/sfx';
import { createCampaignBattle, createSkirmishBattle } from './engine/battle';
import type { BattleState, SaveData, SkirmishConfig } from './engine/types';
import { SpriteAtlas } from './render/spriteAtlas';
import {
  createDefaultSaveData,
  loadSaveData,
  persistSaveData,
  purchaseArmoryUpgrade,
  saveActiveBattle,
} from './storage/saveManager';
import { renderQuickRefModal, renderSettingsModal } from './ui/components/Modals';
import { renderArmoryScreen } from './ui/screens/ArmoryScreen';
import { mountBattleScreen, type BattleScreenController } from './ui/screens/BattleScreen';
import { renderCampaignScreen } from './ui/screens/CampaignScreen';
import { renderMainMenu } from './ui/screens/MainMenu';
import { renderSkirmishScreen } from './ui/screens/SkirmishScreen';

const appRoot = document.getElementById('app')!;
const atlas = new SpriteAtlas();
const sfx = new SfxPlayer();

let saveData: SaveData = loadSaveData();
sfx.setEnabled(saveData.settings.soundEnabled);

let activeBattleController: BattleScreenController | null = null;
let lastLaunch:
  | { kind: 'campaign'; missionIndex: number }
  | { kind: 'skirmish'; config: SkirmishConfig }
  | null = null;

function clearCurrentView(): void {
  if (activeBattleController) {
    activeBattleController.destroy();
    activeBattleController = null;
  }
  appRoot.innerHTML = '';
}

function showMainMenu(): void {
  clearCurrentView();
  saveData = loadSaveData();
  const menu = renderMainMenu(saveData, {
    onContinueBattle: () => {
      if (saveData.activeBattle) {
        startBattle(saveData.activeBattle);
      }
    },
    onCampaign: showCampaign,
    onSkirmish: showSkirmish,
    onArmory: showArmory,
    onQuickRef: () => {
      const m = renderQuickRefModal(() => m.remove());
      appRoot.appendChild(m);
    },
    onSettings: () => {
      const m = renderSettingsModal(
        saveData,
        (nextSettings) => {
          saveData = { ...saveData, settings: nextSettings };
          sfx.setEnabled(nextSettings.soundEnabled);
          persistSaveData(saveData);
        },
        (imported) => {
          saveData = imported;
          sfx.setEnabled(imported.settings.soundEnabled);
          persistSaveData(saveData);
          m.remove();
          showMainMenu();
        },
        () => {
          saveData = createDefaultSaveData();
          persistSaveData(saveData);
          showMainMenu();
        },
        () => m.remove(),
      );
      appRoot.appendChild(m);
    },
  });
  appRoot.appendChild(menu);
}

function showCampaign(): void {
  clearCurrentView();
  const scr = renderCampaignScreen(
    saveData.progress,
    (missionIndex) => {
      lastLaunch = { kind: 'campaign', missionIndex };
      const battle = createCampaignBattle(missionIndex, saveData.progress);
      saveData = saveActiveBattle(battle);
      startBattle(battle);
    },
    showMainMenu,
  );
  appRoot.appendChild(scr);
}

function showSkirmish(): void {
  clearCurrentView();
  const scr = renderSkirmishScreen((config) => {
    lastLaunch = { kind: 'skirmish', config };
    const battle = createSkirmishBattle(config, saveData.progress);
    saveData = saveActiveBattle(battle);
    startBattle(battle);
  }, showMainMenu);
  appRoot.appendChild(scr);
}

function showArmory(): void {
  clearCurrentView();
  const scr = renderArmoryScreen(
    saveData,
    (branch) => {
      const res = purchaseArmoryUpgrade(saveData, branch);
      if (res.ok) {
        sfx.play('capture');
        saveData = res.data;
        persistSaveData(saveData);
        showArmory();
      }
    },
    showMainMenu,
  );
  appRoot.appendChild(scr);
}

function rematchCurrent(): void {
  if (lastLaunch?.kind === 'campaign') {
    const b = createCampaignBattle(lastLaunch.missionIndex, saveData.progress);
    saveData = saveActiveBattle(b);
    startBattle(b);
  } else if (lastLaunch?.kind === 'skirmish') {
    const b = createSkirmishBattle(lastLaunch.config, saveData.progress);
    saveData = saveActiveBattle(b);
    startBattle(b);
  } else if (saveData.activeBattle?.mode === 'campaign' && saveData.activeBattle.missionIndex !== null) {
    const b = createCampaignBattle(saveData.activeBattle.missionIndex, saveData.progress);
    saveData = saveActiveBattle(b);
    startBattle(b);
  } else if (saveData.activeBattle?.skirmishConfig) {
    const b = createSkirmishBattle(saveData.activeBattle.skirmishConfig, saveData.progress);
    saveData = saveActiveBattle(b);
    startBattle(b);
  } else {
    showCampaign();
  }
}

function startBattle(battle: BattleState): void {
  clearCurrentView();
  if (battle.mode === 'campaign' && battle.missionIndex !== null) {
    lastLaunch = { kind: 'campaign', missionIndex: battle.missionIndex };
  } else if (battle.skirmishConfig) {
    lastLaunch = { kind: 'skirmish', config: battle.skirmishConfig };
  }

  activeBattleController = mountBattleScreen({
    initialBattle: battle,
    getSaveData: () => saveData,
    onSaveBattle: (b) => {
      saveData = saveActiveBattle(b);
    },
    onOutcomeResolved: (updated) => {
      saveData = updated;
      persistSaveData(saveData);
    },
    onUpdateSettings: (settings) => {
      saveData = { ...saveData, settings };
      persistSaveData(saveData);
    },
    onImportSave: (imported) => {
      saveData = imported;
      persistSaveData(saveData);
      if (imported.activeBattle) {
        startBattle(imported.activeBattle);
      } else {
        showMainMenu();
      }
    },
    onResetSave: () => {
      saveData = createDefaultSaveData();
      persistSaveData(saveData);
      showMainMenu();
    },
    onExitToMenu: showMainMenu,
    onStartNextMission: (missionIndex) => {
      lastLaunch = { kind: 'campaign', missionIndex };
      const nextB = createCampaignBattle(missionIndex, saveData.progress);
      saveData = saveActiveBattle(nextB);
      startBattle(nextB);
    },
    onRematch: rematchCurrent,
    onGoArmory: showArmory,
    atlas,
    sfx,
  });

  appRoot.appendChild(activeBattleController.element);
}

// Preload 3D miniature sprites and render UI immediately
void atlas.loadAll();
showMainMenu();

if (
  'serviceWorker' in navigator &&
  !document.documentElement.dataset.singlefile &&
  (location.protocol === 'https:' ||
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1')
) {
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    location.reload();
  });
  window.addEventListener('load', () => {
    void navigator.serviceWorker
      .register('./sw.js', { scope: './', updateViaCache: 'none' })
      .then((reg) => void reg.update())
      .catch(() => {});
  });
}
