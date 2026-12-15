import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const DIST_DIR = join(process.cwd(), 'dist');
const SW_PATH = join(DIST_DIR, 'sw.js');

function collectFiles(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      collectFiles(full, out);
    } else {
      const rel = relative(DIST_DIR, full).split('\\').join('/');
      if (rel === 'sw.js') continue;
      out.push(rel);
    }
  }
  return out;
}

const files = collectFiles(DIST_DIR).sort();
const urls = ['./', ...files.map((f) => `./${f}`)];

const hash = createHash('sha256');
for (const f of files) {
  hash.update(f);
  hash.update(readFileSync(join(DIST_DIR, f)));
}
const version = hash.digest('hex').slice(0, 12);

let swSource = readFileSync(SW_PATH, 'utf-8');
swSource = swSource
  .replace('vts-__CACHE_VERSION__', `vts-${version}`)
  .replace(
    /\/\*__PRECACHE_MANIFEST__\*\/[\s\S]*?;/,
    `${JSON.stringify(urls, null, 2)};`,
  );

writeFileSync(SW_PATH, swSource, 'utf-8');
console.log(`[generate-sw-precache] Precached ${urls.length} entries (version ${version})`);
