export type VfxKind =
  | 'slash'
  | 'arrow'
  | 'fireball'
  | 'boulder'
  | 'meteor'
  | 'frost'
  | 'heal'
  | 'build_dust'
  | 'level_up';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  shape: 'circle' | 'spark' | 'crystal';
}

interface FloatingPopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

interface Projectile {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  arcHeight: number;
  color: string;
  kind: 'arrow' | 'fireball' | 'boulder' | 'meteor';
  progress: number;
  duration: number;
  onImpact?: () => void;
}

interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  color: string;
  life: number;
  maxLife: number;
}

export class ParticleSystem {
  private particles: Particle[] = [];
  private popups: FloatingPopup[] = [];
  private projectiles: Projectile[] = [];
  private rings: ShockwaveRing[] = [];
  private trauma = 0;
  private shakeClock = 0;
  private reduceShake = false;

  setReduceShake(reduce: boolean): void {
    this.reduceShake = reduce;
    if (reduce) this.trauma = 0;
  }

  addTrauma(amount: number): void {
    if (this.reduceShake) return;
    this.trauma = Math.min(1.0, this.trauma + amount);
  }

  getShakeOffset(): { x: number; y: number } {
    if (this.reduceShake || this.trauma <= 0.001) return { x: 0, y: 0 };
    const shake = this.trauma * this.trauma;
    return {
      x: 10 * shake * Math.sin(this.shakeClock * 1.7),
      y: 7 * shake * Math.cos(this.shakeClock * 2.3),
    };
  }

  spawnPopup(x: number, y: number, text: string, color: string, scale = 1): void {
    this.popups.push({
      x,
      y,
      vy: -36,
      text,
      color,
      life: 0,
      maxLife: 1.05,
      scale,
    });
  }

  spawnRing(x: number, y: number, maxRadius: number, color: string): void {
    this.rings.push({
      x,
      y,
      radius: 6,
      maxRadius,
      color,
      life: 0,
      maxLife: 0.45,
    });
  }

  spawnProjectile(
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    kind: Projectile['kind'],
    onImpact?: () => void,
  ): void {
    const color =
      kind === 'fireball'
        ? '#f97316'
        : kind === 'meteor'
          ? '#ef4444'
          : kind === 'boulder'
            ? '#cbd5e1'
            : '#fde047';
    this.projectiles.push({
      fromX,
      fromY,
      toX,
      toY,
      arcHeight: kind === 'boulder' || kind === 'meteor' ? 68 : kind === 'arrow' ? 38 : 16,
      color,
      kind,
      progress: 0,
      duration: kind === 'meteor' ? 0.38 : 0.28,
      onImpact,
    });
  }

  triggerBurst(kind: VfxKind, x: number, y: number): void {
    if (kind === 'slash') {
      this.addTrauma(0.35);
      this.spawnRing(x, y, 28, '#fef08a');
      this.emit(x, y, 10, '#facc15', 90, 40, 'spark', 0.35);
      this.emit(x, y, 6, '#f87171', 70, 50, 'circle', 0.3);
    } else if (kind === 'arrow') {
      this.addTrauma(0.2);
      this.emit(x, y, 8, '#fde047', 65, 30, 'spark', 0.3);
    } else if (kind === 'fireball') {
      this.addTrauma(0.45);
      this.spawnRing(x, y, 36, '#38bdf8');
      this.emit(x, y, 16, '#fb923c', 110, 20, 'circle', 0.45);
      this.emit(x, y, 8, '#38bdf8', 95, -20, 'crystal', 0.45);
    } else if (kind === 'boulder') {
      this.addTrauma(0.65);
      this.spawnRing(x, y, 42, '#d6d3d1');
      this.emit(x, y, 18, '#a8a29e', 130, 140, 'circle', 0.55);
    } else if (kind === 'meteor') {
      this.addTrauma(0.85);
      this.spawnRing(x, y, 64, '#f97316');
      this.emit(x, y, 26, '#f97316', 150, 40, 'circle', 0.65);
      this.emit(x, y, 14, '#fef08a', 120, -30, 'spark', 0.5);
    } else if (kind === 'frost') {
      this.addTrauma(0.35);
      this.spawnRing(x, y, 56, '#67e8f9');
      this.emit(x, y, 22, '#67e8f9', 90, -10, 'crystal', 0.7);
      this.emit(x, y, 10, '#e0f2fe', 70, 20, 'circle', 0.6);
    } else if (kind === 'heal') {
      this.spawnRing(x, y, 32, '#4ade80');
      this.emit(x, y, 14, '#4ade80', 45, -70, 'spark', 0.65);
      this.emit(x, y, 8, '#fde047', 35, -80, 'circle', 0.6);
    } else if (kind === 'build_dust') {
      this.addTrauma(0.22);
      this.spawnRing(x, y, 30, '#d6b47c');
      this.emit(x, y, 12, '#d6b47c', 75, 40, 'circle', 0.48);
    } else if (kind === 'level_up') {
      this.addTrauma(0.25);
      this.spawnRing(x, y, 44, '#facc15');
      this.emit(x, y, 20, '#facc15', 70, -90, 'spark', 0.8);
    }
  }

  private emit(
    x: number,
    y: number,
    count: number,
    color: string,
    speed: number,
    gravity: number,
    shape: Particle['shape'],
    maxLife: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const spd = speed * (0.45 + Math.random() * 0.7);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.6 - 18,
        gravity,
        size: 2.5 + Math.random() * 2.8,
        color,
        alpha: 1,
        life: 0,
        maxLife: maxLife * (0.8 + Math.random() * 0.35),
        shape,
      });
    }
  }

  update(dt: number): void {
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - 1.5 * dt);
      this.shakeClock += dt * 36;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha = 1 - p.life / p.maxLife;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life >= r.maxLife) {
        this.rings.splice(i, 1);
        continue;
      }
      const t = r.life / r.maxLife;
      r.radius = 6 + (r.maxRadius - 6) * (1 - Math.pow(1 - t, 3));
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life += dt;
      if (pop.life >= pop.maxLife) {
        this.popups.splice(i, 1);
        continue;
      }
      pop.y += pop.vy * dt;
      pop.vy *= 0.94;
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.progress += dt / pr.duration;
      if (pr.progress >= 1) {
        pr.onImpact?.();
        this.projectiles.splice(i, 1);
      }
    }
  }

  renderWorld(ctx: CanvasRenderingContext2D): void {
    // Shockwave rings (isometric flattened ellipse)
    for (const r of this.rings) {
      const alpha = Math.max(0, 1 - r.life / r.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.radius, r.radius * 0.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Projectiles with ground shadow
    for (const pr of this.projectiles) {
      const t = Math.min(1, pr.progress);
      const gx = pr.fromX + (pr.toX - pr.fromX) * t;
      const gy = pr.fromY + (pr.toY - pr.fromY) * t;
      const arc = Math.sin(t * Math.PI) * pr.arcHeight;
      const py = gy - arc;

      ctx.save();
      // Shadow on ground
      ctx.fillStyle = 'rgba(0,0,0,0.32)';
      ctx.beginPath();
      ctx.ellipse(gx, gy, 7, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Body
      ctx.fillStyle = pr.color;
      if (pr.kind === 'meteor' || pr.kind === 'fireball') {
        ctx.shadowColor = pr.color;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(gx, py, pr.kind === 'meteor' ? 8 : 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (pr.kind === 'boulder') {
        ctx.beginPath();
        ctx.arc(gx, py, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        // Arrow streak
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(gx - 5, py + 2);
        ctx.lineTo(gx + 5, py - 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Particles
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      if (p.shape === 'crystal') {
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - p.size);
        ctx.lineTo(p.x + p.size * 0.7, p.y);
        ctx.lineTo(p.x, p.y + p.size);
        ctx.lineTo(p.x - p.size * 0.7, p.y);
        ctx.closePath();
        ctx.fill();
      } else if (p.shape === 'spark') {
        ctx.fillRect(p.x - p.size * 0.7, p.y - p.size * 0.7, p.size * 1.4, p.size * 1.4);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Floating combat / heal / morale popups
    for (const pop of this.popups) {
      const alpha = pop.life < 0.7 ? 1 : 1 - (pop.life - 0.7) / 0.35;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      const sz = Math.round(14 * pop.scale);
      ctx.font = `800 ${sz}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }
  }
}
