import { getRecruitCost } from '../../engine/battle';
import { UNIT_CONFIG } from '../../engine/constants';
import type { BattleState, Coord, UnitType } from '../../engine/types';
import { getUnitSpriteKey, SPRITE_MANIFEST } from '../../render/spriteAtlas';

export function renderRecruitDrawer(
  state: BattleState,
  coord: Coord,
  onRecruit: (unitType: UnitType) => void,
  onClose: () => void,
): HTMLElement {
  const faction = state.currentFaction;
  const gold = state.gold[faction];
  const armory = state.armory[faction];
  const tile = state.tiles[coord.row][coord.col];
  const isFortress = tile.type === 'war_fortress';

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';

  const sheet = document.createElement('div');
  sheet.className = 'drawer-sheet';

  sheet.innerHTML = `
    <div class="drawer-head">
      <h3>🛡️ Chiêu Mộ Quân Đội</h3>
      <span class="badge-pill">💰 ${gold} Vàng</span>
    </div>
    <div class="dock-sub">${isFortress ? '🔥 Pháo Đài Chiến Tranh: quân mới nhận sẵn +40 XP & 85 Sĩ Khí!' : 'Quân mới xuất trận ở trạng thái Đã hành động trong lượt này.'}</div>
  `;

  const purchasable = state.unlocks.units.filter((u) => u !== 'commander');
  for (const unitType of purchasable) {
    const cfg = UNIT_CONFIG[unitType];
    const cost = getRecruitCost(unitType, armory);
    const canAfford = gold >= cost;
    const imgUrl = SPRITE_MANIFEST[getUnitSpriteKey(faction, unitType)];

    const row = document.createElement('div');
    row.className = 'option-item';
    row.innerHTML = `
      <img src="${imgUrl}" alt="${cfg.name}" style="width:46px;height:46px;object-fit:contain;flex-shrink:0;" />
      <div class="option-item-meta">
        <div class="option-item-title">${cfg.name} <span class="badge-pill">💰 ${cost}</span></div>
        <div class="option-item-desc">HP ${cfg.hp} · Công ${cfg.atk} · Giáp ${cfg.def} · Đi ${cfg.move} · Tầm ${cfg.minRange === cfg.maxRange ? cfg.minRange : `${cfg.minRange}-${cfg.maxRange}`}</div>
        <div class="option-item-desc">${cfg.role}</div>
      </div>
    `;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = canAfford ? 'btn-gold' : 'btn-bronze';
    btn.disabled = !canAfford;
    btn.textContent = 'Tuyển';
    btn.addEventListener('click', () => onRecruit(unitType));
    row.appendChild(btn);
    sheet.appendChild(row);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn-bronze';
  closeBtn.textContent = 'Đóng';
  closeBtn.addEventListener('click', onClose);
  sheet.appendChild(closeBtn);

  backdrop.appendChild(sheet);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) onClose();
  });
  return backdrop;
}
