import type { SaveData } from '../../engine/types';
import { escapeHtml } from '../escapeHtml';

export interface MainMenuHandlers {
  onContinueBattle: () => void;
  onCampaign: () => void;
  onSkirmish: () => void;
  onArmory: () => void;
  onQuickRef: () => void;
  onSettings: () => void;
}

export function renderMainMenu(saveData: SaveData, handlers: MainMenuHandlers): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'screen';

  const active = saveData.activeBattle;
  const totalStars = Object.values(saveData.progress.missionStars).reduce((a, b) => a + b, 0);

  wrap.innerHTML = `
    <div class="scroll-body">
      <div class="menu-hero">
        <img src="./assets/hero_banner.webp" alt="Vương Triều Sắt" />
        <div class="menu-hero-overlay">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
            <span class="badge-pill">✈️ Chơi 100% Offline</span>
            <span class="badge-pill">🎖️ ${saveData.progress.medals} · ★ ${totalStars}/30</span>
          </div>
          <h1>Vương Triều Sắt</h1>
          <p>Sa Bàn Chiến Thuật Tượng 3D · Vàng, Ma Tinh, Xây Dựng & Sĩ Khí</p>
        </div>
      </div>

      ${
        active
          ? `<button type="button" class="btn-gold menu-btn-big" data-act="continue">
              <span>⚔️ Tiếp Tục Trận Đang Đánh</span>
              <span class="badge-pill">Lượt ${active.turn}</span>
            </button>
            <div class="dock-sub" style="padding:0 4px;margin-top:-6px;">Đang lưu: ${escapeHtml(active.title)}</div>`
          : ''
      }

      <div class="menu-actions">
        <button type="button" class="btn-bronze menu-btn-big" data-act="campaign">
          <span>📜 Chiến Dịch (10 Màn)</span>
          <span class="badge-pill">Mở ${saveData.progress.highestUnlockedMission + 1}/10</span>
        </button>

        <button type="button" class="btn-bronze menu-btn-big" data-act="skirmish">
          <span>🗺️ Đánh Tự Do (Skirmish)</span>
          <span class="badge-pill">Đối xứng</span>
        </button>

        <button type="button" class="btn-bronze menu-btn-big" data-act="armory">
          <span>⚒️ Xưởng Rèn & Tướng</span>
          <span class="badge-pill">Cấp ${saveData.progress.commanderLevel} · 🎖️ ${saveData.progress.medals}</span>
        </button>
      </div>

      <div class="grid-2">
        <button type="button" class="btn-bronze" data-act="guide">📖 Cẩm Nang</button>
        <button type="button" class="btn-bronze" data-act="settings">⚙️ Cài Đặt</button>
      </div>

      <div class="panel-card">
        <div class="option-item-title">💡 Mẹo cài chơi Offline trên iPhone</div>
        <div class="dock-sub" style="margin-top:4px;">
          Mở trên <strong>Safari</strong> → chạm nút <strong>Chia sẻ (Share)</strong> → chọn <strong>Thêm vào Màn hình chính (Add to Home Screen)</strong>. Mọi dữ liệu tự động lưu sau mỗi thao tác.
        </div>
      </div>
    </div>
  `;

  wrap.querySelector('[data-act="continue"]')?.addEventListener('click', handlers.onContinueBattle);
  wrap.querySelector('[data-act="campaign"]')?.addEventListener('click', handlers.onCampaign);
  wrap.querySelector('[data-act="skirmish"]')?.addEventListener('click', handlers.onSkirmish);
  wrap.querySelector('[data-act="armory"]')?.addEventListener('click', handlers.onArmory);
  wrap.querySelector('[data-act="guide"]')?.addEventListener('click', handlers.onQuickRef);
  wrap.querySelector('[data-act="settings"]')?.addEventListener('click', handlers.onSettings);

  return wrap;
}
