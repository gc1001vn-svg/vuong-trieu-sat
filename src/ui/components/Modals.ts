import { COMMANDER_SKILL_CONFIG, UNIT_CONFIG } from '../../engine/constants';
import type {
  BattleRewardSummary,
  BattleState,
  CommanderSkillId,
  SaveData,
  UserSettings,
} from '../../engine/types';
import { exportSaveCode, importSaveCode } from '../../storage/saveManager';
import { escapeHtml } from '../escapeHtml';

export function renderQuickRefModal(onClose: () => void): HTMLElement {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop center';
  backdrop.innerHTML = `
    <div class="drawer-sheet">
      <div class="drawer-head">
        <h3>📖 Cẩm Nang Sa Bàn</h3>
        <button type="button" class="btn-bronze" data-act="close" style="padding:4px 12px;">Đóng</button>
      </div>
      <div class="panel-card">
        <div class="option-item-title">⚔️ Tam Giác Khắc Chế</div>
        <div class="dock-sub" style="margin-top:6px;">
          • <strong>Kiếm Sĩ</strong> khắc Thương Binh (<strong>×1.35</strong>)<br/>
          • <strong>Thương Binh</strong> khắc Kỵ Binh (<strong>×1.45</strong>)<br/>
          • <strong>Kỵ Binh</strong> khắc Cung/Pháp/Pháo (<strong>×1.30</strong>) & Kiếm (×1.20)<br/>
          • <strong>Cung Thủ</strong> bắn xa tầm 2–3 (<strong>×1.15</strong> vs Bộ/Pháp Sư); nhận bonus khi đứng <strong>Đồi</strong>.<br/>
          • <strong>Pháp Sư</strong> xuyên <strong>50% Giáp & Địa hình</strong> — khắc tinh Tướng & quân thủ thành.<br/>
          • <strong>Xe Công Thành</strong> tầm 2–4, <strong>×1.50</strong> phá công trình (không vừa đi vừa bắn).
        </div>
      </div>
      <div class="panel-card">
        <div class="option-item-title">⚡ Đòn Chí Mạng, Đánh Bồi &amp; Đẩy Lùi (V2)</div>
        <div class="dock-sub" style="margin-top:6px;">
          • <strong>Chí Mạng ×1.35:</strong> Thương (kề Thương), Kỵ (chạy ≥3 ô), Cung (đứng yên), Kiếm (kề Tướng/thành), Pháp (đứng Đồi/Rừng/Đền), Pháo (bắn xa 4 ô).<br/>
          • <strong>Đánh Bồi (Pincer):</strong> Đánh cận chiến khi có đồng minh đứng đối diện phía sau địch để bồi thêm 35% Công.<br/>
          • <strong>Đẩy Lùi (Knockback):</strong> Kỵ xung kích, Pháo &amp; Tướng chí mạng hất địch lùi 1 ô — va tường/quân khác/sông/lửa gây thêm +2~3 ST!
        </div>
      </div>
      <div class="panel-card">
        <div class="option-item-title">🔥 Sĩ Khí, Công Trình &amp; Ô Hiệu Ứng</div>
        <div class="dock-sub" style="margin-top:6px;">
          • <strong>Hào Khí Cao (≥85):</strong> +15% Công, +10% Thủ · <strong>Hoảng Loạn (&lt;40):</strong> -20% Công, -15% Thủ.<br/>
          • <strong>Mưa Thiên Thạch</strong> để lại ô Lửa (-2 HP/lượt); <strong>Bão Băng</strong> giảm -10% Thủ.<br/>
          • Sát thương gián tiếp giữ Tướng tối thiểu <strong>1 HP</strong> — phải kết liễu trực tiếp!
        </div>
      </div>
    </div>
  `;
  backdrop.querySelector('[data-act="close"]')?.addEventListener('click', onClose);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) onClose();
  });
  return backdrop;
}

export function renderSettingsModal(
  saveData: SaveData,
  onUpdateSettings: (next: UserSettings) => void,
  onImportData: (next: SaveData) => void,
  onResetAll: () => void,
  onClose: () => void,
): HTMLElement {
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop center';

  let settings = { ...saveData.settings };
  const sheet = document.createElement('div');
  sheet.className = 'drawer-sheet';

  const draw = () => {
    sheet.innerHTML = `
      <div class="drawer-head">
        <h3>⚙️ Cài Đặt & Sao Lưu</h3>
        <button type="button" class="btn-bronze" data-act="close" style="padding:4px 12px;">Đóng</button>
      </div>
      <div class="option-item">
        <div class="option-item-meta">
          <div class="option-item-title">🔊 Âm thanh hiệu ứng</div>
          <div class="option-item-desc">Âm thanh kiếm, cung, phép thuật & kèn lệnh.</div>
        </div>
        <button type="button" class="btn-bronze" data-act="sound">${settings.soundEnabled ? 'Đang Bật' : 'Đang Tắt'}</button>
      </div>
      <div class="option-item">
        <div class="option-item-meta">
          <div class="option-item-title">📳 Giảm rung màn hình</div>
          <div class="option-item-desc">Tắt rung lắc khi đánh mạnh (phù hợp đi xe).</div>
        </div>
        <button type="button" class="btn-bronze" data-act="shake">${settings.reduceShake ? 'Đang Bật' : 'Đang Tắt'}</button>
      </div>
      <div class="option-item">
        <div class="option-item-meta">
          <div class="option-item-title">⚡ Tốc độ lượt AI</div>
          <div class="option-item-desc">Nhịp diễn hoạt quân Đế Chế Sắt.</div>
        </div>
        <button type="button" class="btn-bronze" data-act="speed">${settings.aiSpeed}×</button>
      </div>
      <div class="panel-card">
        <div class="option-item-title">💾 Sao Lưu & Khôi Phục (Offline Base64)</div>
        <div class="dock-sub" style="margin:4px 0 8px;">Sao chép mã dưới đây để lưu dự phòng hoặc chuyển sang máy khác.</div>
        <textarea class="save-code-box" id="vts-save-code" placeholder="Dán mã sao lưu Base64 vào đây..."></textarea>
        <div id="vts-backup-msg" class="dock-sub" style="margin-top:4px;min-height:16px;"></div>
        <div class="grid-2" style="margin-top:8px;">
          <button type="button" class="btn-bronze" data-act="export">📤 Xuất Mã</button>
          <button type="button" class="btn-gold" data-act="import">📥 Nhập Mã</button>
        </div>
      </div>
      <button type="button" class="btn-danger" data-act="reset">🗑️ Xóa Toàn Bộ Tiến Trình</button>
    `;

    sheet.querySelector('[data-act="close"]')?.addEventListener('click', onClose);
    sheet.querySelector('[data-act="sound"]')?.addEventListener('click', () => {
      settings = { ...settings, soundEnabled: !settings.soundEnabled };
      onUpdateSettings(settings);
      draw();
    });
    sheet.querySelector('[data-act="shake"]')?.addEventListener('click', () => {
      settings = { ...settings, reduceShake: !settings.reduceShake };
      onUpdateSettings(settings);
      draw();
    });
    sheet.querySelector('[data-act="speed"]')?.addEventListener('click', () => {
      settings = { ...settings, aiSpeed: settings.aiSpeed === 1 ? 2 : 1 };
      onUpdateSettings(settings);
      draw();
    });

    const box = sheet.querySelector('#vts-save-code') as HTMLTextAreaElement;
    const msg = sheet.querySelector('#vts-backup-msg') as HTMLElement;

    sheet.querySelector('[data-act="export"]')?.addEventListener('click', async () => {
      const code = exportSaveCode({ ...saveData, settings });
      box.value = code;
      try {
        await navigator.clipboard?.writeText(code);
        msg.innerHTML = '<span class="tag-good">Đã xuất và chép mã vào bộ nhớ tạm!</span>';
      } catch {
        msg.innerHTML = '<span class="tag-good">Đã tạo mã sao lưu ở ô trên — hãy sao chép thủ công.</span>';
      }
    });

    sheet.querySelector('[data-act="import"]')?.addEventListener('click', () => {
      const res = importSaveCode(box.value);
      if (!res.ok) {
        msg.innerHTML = `<span class="tag-bad">${escapeHtml(res.error)}</span>`;
        return;
      }
      onImportData(res.data);
      msg.innerHTML = '<span class="tag-good">Khôi phục dữ liệu thành công!</span>';
    });

    let confirmReset = false;
    const resetBtn = sheet.querySelector('[data-act="reset"]') as HTMLButtonElement;
    resetBtn?.addEventListener('click', () => {
      if (!confirmReset) {
        confirmReset = true;
        resetBtn.textContent = '⚠️ Bấm Lại Để Xác Nhận Xóa';
        return;
      }
      onResetAll();
      onClose();
    });
  };

  draw();
  backdrop.appendChild(sheet);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) onClose();
  });
  return backdrop;
}

export function renderCommanderSkillModal(
  state: BattleState,
  onSelectSkill: (skillId: CommanderSkillId) => void,
  onClose: () => void,
): HTMLElement {
  const faction = state.currentFaction;
  const rage = state.rage[faction];
  const level = state.commanderLevel[faction];

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  const sheet = document.createElement('div');
  sheet.className = 'drawer-sheet';

  sheet.innerHTML = `
    <div class="drawer-head">
      <h3>🔥 Kỹ Năng Tướng Chỉ Huy</h3>
      <span class="badge-pill" style="color:#fed7aa;border-color:#f97316;">🔥 Nộ ${rage}/100 · Cấp ${level}</span>
    </div>
  `;

  (Object.keys(COMMANDER_SKILL_CONFIG) as CommanderSkillId[]).forEach((skillId) => {
    const cfg = COMMANDER_SKILL_CONFIG[skillId];
    const unlocked = level >= cfg.unlockLevel;
    const canCast = unlocked && rage >= cfg.rageCost;
    const row = document.createElement('div');
    row.className = 'option-item';
    row.innerHTML = `
      <div class="option-item-meta">
        <div class="option-item-title">${cfg.name} <span class="badge-pill">🔥 ${cfg.rageCost}</span></div>
        <div class="option-item-desc">${cfg.description}</div>
        ${!unlocked ? `<div class="dock-sub tag-bad">Mở khóa ở Tướng Cấp ${cfg.unlockLevel}</div>` : ''}
      </div>
    `;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = canCast ? 'btn-gold' : 'btn-bronze';
    btn.disabled = !canCast;
    btn.textContent = cfg.needsTargetTile ? 'Chọn Ô' : 'Kích Hoạt';
    btn.addEventListener('click', () => onSelectSkill(skillId));
    row.appendChild(btn);
    sheet.appendChild(row);
  });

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

export function renderOutcomeModal(
  state: BattleState,
  summary: BattleRewardSummary,
  saveData: SaveData,
  onNextMission: (() => void) | null,
  onRematch: () => void,
  onGoArmory: () => void,
  onMainMenu: () => void,
): HTMLElement {
  const starsText = summary.won ? '★'.repeat(summary.starsEarned) + '☆'.repeat(3 - summary.starsEarned) : '☆☆☆';
  const guardHtml =
    saveData.progress.royalGuard.length > 0
      ? saveData.progress.royalGuard
          .map(
            (g) =>
              `<span class="badge-pill">✦ ${UNIT_CONFIG[g.type].shortName} ${g.rank === 2 ? '★★' : g.rank === 1 ? '★' : ''} (${g.xp}XP)</span>`,
          )
          .join(' ')
      : '<span class="dock-sub">Chưa có Cận Vệ tinh nhuệ.</span>';

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop center';
  backdrop.innerHTML = `
    <div class="drawer-sheet" style="text-align:center;">
      <div style="font-size:24px;font-weight:900;color:${summary.won ? '#facc15' : '#f87171'};">
        ${summary.won ? '🏆 CHIẾN THẮNG VANG DỘI!' : '🛡️ THẤT BẠI TẠM THỜI'}
      </div>
      <div style="font-size:22px;color:#fde047;letter-spacing:4px;">${starsText}</div>
      <div class="dock-sub">${escapeHtml(state.title)} · ${
        state.winReason === 'survived_turns'
          ? `Tử thủ thành công sau ${state.turn} lượt`
          : state.winReason === 'objective_completed'
            ? `Hoàn thành mục tiêu sau ${state.turn} lượt`
            : state.winReason === 'citadel_captured'
              ? `Chiếm thành chính sau ${state.turn} lượt`
              : state.winReason === 'commander_defeated'
                ? `Hạ gục Tướng chỉ huy sau ${state.turn} lượt`
                : `Hoàn thành sau ${state.turn} lượt`
      }</div>

      <div class="panel-card" style="text-align:left;display:flex;flex-direction:column;gap:6px;">
        <div class="dock-row"><span>🎖️ Huy Hiệu nhận được</span><strong style="color:#fde047;">+${summary.medalsEarned}</strong></div>
        <div class="dock-row"><span>👑 XP Tướng Chỉ Huy</span><strong style="color:#93c5fd;">+${summary.commanderXpEarned} XP ${summary.commanderLeveledUp ? `→ Lên Cấp ${summary.newCommanderLevel}!` : `(Cấp ${summary.newCommanderLevel})`}</strong></div>
        ${summary.won ? `<div class="dock-sub">${summary.fastClearBonus ? '✓ Thắng nhanh trong lượt mục tiêu (+Sao)' : '• Quá lượt mục tiêu'} · ${summary.lowLossBonus ? '✓ Tổn thất thấp ≤2 quân (+Sao)' : '• Tổn thất >2 quân'}</div>` : `<div class="dock-sub">Dù thua sau lượt 3 vẫn nhận Huy Hiệu để rèn quân tái đấu!</div>`}
        <div style="margin-top:4px;">
          <div class="dock-sub" style="margin-bottom:4px;">Đội Cận Vệ kế thừa (${summary.royalGuardUpdated ? 'Vừa cập nhật!' : 'Được bảo toàn'}):</div>
          <div style="display:flex;flex-wrap:wrap;gap:4px;">${guardHtml}</div>
        </div>
      </div>

      <div class="menu-actions">
        ${onNextMission ? `<button type="button" class="btn-gold" data-act="next">⚔️ Sang Màn Kế Tiếp</button>` : ''}
        <div class="grid-2">
          <button type="button" class="btn-bronze" data-act="armory">⚒️ Xưởng Rèn</button>
          <button type="button" class="btn-bronze" data-act="rematch">🔄 Đánh Lại</button>
        </div>
        <button type="button" class="btn-bronze" data-act="menu">🏠 Về Trang Chính</button>
      </div>
    </div>
  `;

  backdrop.querySelector('[data-act="next"]')?.addEventListener('click', () => onNextMission?.());
  backdrop.querySelector('[data-act="armory"]')?.addEventListener('click', onGoArmory);
  backdrop.querySelector('[data-act="rematch"]')?.addEventListener('click', onRematch);
  backdrop.querySelector('[data-act="menu"]')?.addEventListener('click', onMainMenu);
  return backdrop;
}
