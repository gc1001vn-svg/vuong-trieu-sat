import { MAX_FIELD_STRUCTURES } from '../../engine/constants';
import { countFieldStructures } from '../../engine/construction';
import type { BattleState, BuildOption } from '../../engine/types';

export function renderBuildDrawer(
  state: BattleState,
  options: BuildOption[],
  onSelectOption: (opt: BuildOption) => void,
  onClose: () => void,
): HTMLElement {
  const usedCap = countFieldStructures(state, state.currentFaction);
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';

  const sheet = document.createElement('div');
  sheet.className = 'drawer-sheet';

  sheet.innerHTML = `
    <div class="drawer-head">
      <h3>🏗️ Xây Dựng & Nâng Cấp</h3>
      <span class="badge-pill">Dã chiến: ${usedCap}/${MAX_FIELD_STRUCTURES}</span>
    </div>
    <p class="dock-sub" style="margin:0;">Chọn công trình để đặt lên ô liền kề hoặc nâng cấp ô đang đứng.</p>
  `;

  if (options.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'panel-card';
    empty.innerHTML = `<div class="dock-sub">Không có ô hợp lệ xung quanh để xây dựng ở vị trí này.</div>`;
    sheet.appendChild(empty);
  } else {
    for (const opt of options) {
      const row = document.createElement('div');
      row.className = 'option-item';
      const costText =
        opt.manaCost > 0 ? `💰 ${opt.goldCost} · 💎 ${opt.manaCost}` : `💰 ${opt.goldCost}`;
      row.innerHTML = `
        <div class="option-item-meta">
          <div class="option-item-title">${opt.label} <span class="badge-pill">${costText}</span></div>
          <div class="option-item-desc">${opt.description}</div>
          ${opt.blockedReason ? `<div class="dock-sub tag-bad">${opt.blockedReason}</div>` : ''}
        </div>
      `;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = opt.canAfford ? 'btn-gold' : 'btn-bronze';
      btn.disabled = !opt.canAfford;
      btn.textContent = 'Chọn';
      btn.addEventListener('click', () => onSelectOption(opt));
      row.appendChild(btn);
      sheet.appendChild(row);
    }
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
