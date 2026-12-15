import type { Difficulty, SkirmishBiome, SkirmishConfig } from '../../engine/types';

export function renderSkirmishScreen(
  onStartSkirmish: (cfg: SkirmishConfig) => void,
  onBack: () => void,
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'screen';

  let size: 8 | 10 | 12 = 10;
  let biome: SkirmishBiome = 'mixed';
  let difficulty: Difficulty = 'medium';
  let seed = Math.floor(1000 + Math.random() * 8999);

  const render = () => {
    wrap.innerHTML = `
      <div class="top-nav">
        <button type="button" class="btn-bronze" data-act="back" style="min-height:40px;padding:6px 12px;">← Về</button>
        <h2>🗺️ Đánh Tự Do (Skirmish)</h2>
        <span class="badge-pill">180° Đối Xứng</span>
      </div>
      <div class="scroll-body">
        <div class="panel-card">
          <div class="option-item-title">1. Kích thước Sa bàn</div>
          <div class="grid-3" style="margin-top:8px;">
            <button type="button" class="seg-btn ${size === 8 ? 'active' : ''}" data-size="8">8×8 Nhanh</button>
            <button type="button" class="seg-btn ${size === 10 ? 'active' : ''}" data-size="10">10×10 Chuẩn</button>
            <button type="button" class="seg-btn ${size === 12 ? 'active' : ''}" data-size="12">12×12 Đại Chiến</button>
          </div>
        </div>

        <div class="panel-card">
          <div class="option-item-title">2. Địa hình Chiến trường</div>
          <div class="grid-2" style="margin-top:8px;">
            <button type="button" class="seg-btn ${biome === 'plains' ? 'active' : ''}" data-biome="plains">🌾 Thảo Nguyên</button>
            <button type="button" class="seg-btn ${biome === 'mountain' ? 'active' : ''}" data-biome="mountain">⛰️ Đèo Núi</button>
            <button type="button" class="seg-btn ${biome === 'river' ? 'active' : ''}" data-biome="river">🌊 Sông Cầu</button>
            <button type="button" class="seg-btn ${biome === 'mixed' ? 'active' : ''}" data-biome="mixed">⚔️ Hỗn Hợp</button>
          </div>
        </div>

        <div class="panel-card">
          <div class="option-item-title">3. Độ khó AI & Thưởng Huy Hiệu</div>
          <div class="grid-3" style="margin-top:8px;">
            <button type="button" class="seg-btn ${difficulty === 'easy' ? 'active' : ''}" data-diff="easy">Dễ (+35 🎖️)</button>
            <button type="button" class="seg-btn ${difficulty === 'medium' ? 'active' : ''}" data-diff="medium">Vừa (+55 🎖️)</button>
            <button type="button" class="seg-btn ${difficulty === 'hard' ? 'active' : ''}" data-diff="hard">Khó (+80 🎖️)</button>
          </div>
          <div class="dock-sub" style="margin-top:8px;">
            ${
              difficulty === 'easy'
                ? 'AI dùng 0% cấp nâng cấp Xưởng Rèn của bạn.'
                : difficulty === 'medium'
                  ? 'AI sao chép 50% cấp nâng cấp Xưởng Rèn của bạn.'
                  : 'AI sở hữu 100% cấp nâng cấp Xưởng Rèn tương đương bạn!'
            }
          </div>
        </div>

        <div class="panel-card">
          <div class="dock-row">
            <div>
              <div class="option-item-title">4. Mã Bản Đồ (Seed)</div>
              <div class="dock-sub">Dùng lại cùng mã để đấu lại đúng địa hình đó.</div>
            </div>
            <button type="button" class="btn-bronze" data-act="rand" style="min-height:40px;">🎲 Ngẫu Nhiên</button>
          </div>
          <input id="skirmish-seed-input" type="number" value="${seed}" style="margin-top:8px;width:100%;padding:10px;border-radius:10px;border:1px solid #c99d49;background:#0e131e;color:#fff;font-size:15px;font-weight:700;" />
        </div>

        <button type="button" class="btn-gold menu-btn-big" style="justify-content:center;" data-act="launch">
          ⚔️ Khởi Chiến Ngay
        </button>
      </div>
    `;

    wrap.querySelector('[data-act="back"]')?.addEventListener('click', onBack);
    wrap.querySelectorAll('[data-size]').forEach((btn) =>
      btn.addEventListener('click', () => {
        size = Number((btn as HTMLElement).dataset.size) as 8 | 10 | 12;
        render();
      }),
    );
    wrap.querySelectorAll('[data-biome]').forEach((btn) =>
      btn.addEventListener('click', () => {
        biome = (btn as HTMLElement).dataset.biome as SkirmishBiome;
        render();
      }),
    );
    wrap.querySelectorAll('[data-diff]').forEach((btn) =>
      btn.addEventListener('click', () => {
        difficulty = (btn as HTMLElement).dataset.diff as Difficulty;
        render();
      }),
    );
    wrap.querySelector('[data-act="rand"]')?.addEventListener('click', () => {
      seed = Math.floor(1000 + Math.random() * 89999);
      render();
    });
    const seedInput = wrap.querySelector('#skirmish-seed-input') as HTMLInputElement;
    seedInput?.addEventListener('change', () => {
      seed = Math.max(1, parseInt(seedInput.value, 10) || 1001);
    });
    wrap.querySelector('[data-act="launch"]')?.addEventListener('click', () => {
      const parsedSeed = Math.max(1, parseInt(seedInput.value, 10) || seed);
      onStartSkirmish({ size, biome, difficulty, seed: parsedSeed });
    });
  };

  render();
  return wrap;
}
