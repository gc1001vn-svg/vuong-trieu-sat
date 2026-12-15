import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';

const SINGLE_DIR = join(process.cwd(), 'dist-single');
const INPUT_HTML = join(SINGLE_DIR, 'index.html');
const OUTPUT_HTML = join(SINGLE_DIR, 'vuong-trieu-sat-offline.html');

const MIME_MAP = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
};

function collectAssetFiles(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      collectAssetFiles(full, out);
    } else {
      const ext = extname(entry).toLowerCase();
      if (MIME_MAP[ext]) {
        const rel = relative(SINGLE_DIR, full).split('\\').join('/');
        out.push({ rel, full, mime: MIME_MAP[ext] });
      }
    }
  }
  return out;
}

let html = readFileSync(INPUT_HTML, 'utf-8');
const assets = collectAssetFiles(SINGLE_DIR);

// Mark document as singlefile so SW registration stays cleanly disabled
html = html.replace('<html ', '<html data-singlefile="1" ');

// Remove external manifest link in standalone HTML
html = html.replace(/<link[^>]*rel="manifest"[^>]*>/gi, '');

for (const asset of assets) {
  const b64 = readFileSync(asset.full).toString('base64');
  const dataUri = `data:${asset.mime};base64,${b64}`;
  const needle = `./${asset.rel}`;
  html = html.split(needle).join(dataUri);
}

writeFileSync(OUTPUT_HTML, html, 'utf-8');
const kb = Math.round(statSync(OUTPUT_HTML).size / 1024);
console.log(`[build-singlefile] Wrote ${OUTPUT_HTML} (${kb} KB, ${assets.length} inline assets)`);
