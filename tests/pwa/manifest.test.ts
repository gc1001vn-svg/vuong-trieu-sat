import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { MODEL_MANIFEST, TEXTURE_MANIFEST } from '../../src/render/assetManifest';

const PUBLIC_DIR = join(process.cwd(), 'public');

describe('PWA Manifest & Offline Readiness', () => {
  it('validates manifest.webmanifest fields, relative paths, and icon files', () => {
    const manifestPath = join(PUBLIC_DIR, 'manifest.webmanifest');
    expect(existsSync(manifestPath)).toBe(true);

    const raw = readFileSync(manifestPath, 'utf-8');
    const manifest = JSON.parse(raw);

    expect(manifest.name).toContain('Vương Triều Sắt');
    expect(manifest.short_name).toBe('Vương Triều Sắt');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    expect(manifest.orientation).toBe('portrait');
    expect(manifest.lang).toBe('vi');

    expect(Array.isArray(manifest.icons)).toBe(true);
    const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');

    for (const icon of manifest.icons as Array<{ src: string }>) {
      const cleanSrc = icon.src.replace(/^\.\//, '');
      expect(existsSync(join(PUBLIC_DIR, cleanSrc)), `Missing icon: ${cleanSrc}`).toBe(true);
    }
  });

  it('verifies all 3D diorama GLB models and PBR textures exist in public/', () => {
    const models = Object.entries(MODEL_MANIFEST);
    const textures = Object.entries(TEXTURE_MANIFEST);
    expect(models.length).toBe(19);
    expect(textures.length).toBe(8);

    for (const [key, relUrl] of [...models, ...textures]) {
      const cleanPath = relUrl.replace(/^\.\//, '');
      expect(existsSync(join(PUBLIC_DIR, cleanPath)), `Missing 3D asset ${key}: ${cleanPath}`).toBe(
        true,
      );
    }
  });
});
