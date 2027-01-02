import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const siteV2Root = path.resolve(__dirname, '..');
const repoRoot = path.resolve(siteV2Root, '..');
const bourseDir = path.join(repoRoot, 'Bourse');
const outRoot = path.join(siteV2Root, 'public', 'bourse-data');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyFileIfExists(src, dest) {
  if (!fs.existsSync(src)) {
    console.warn(`[copy-bourse-data] Missing source file (skipped): ${src}`);
    return false;
  }
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
  return true;
}

function copyDirFiles(srcDir, destDir, filterFn = () => true) {
  if (!fs.existsSync(srcDir)) {
    console.warn(`[copy-bourse-data] Missing source dir (skipped): ${srcDir}`);
    return 0;
  }
  ensureDir(destDir);
  let count = 0;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (entry.isFile() && filterFn(entry.name)) {
      fs.copyFileSync(path.join(srcDir, entry.name), path.join(destDir, entry.name));
      count++;
    }
  }
  return count;
}

let copied = 0;

// 1. Bourse/data/** core runtime files
const dataFiles = [
  'dx.json',
  'di.json',
  'portfolios.json',
  'gave-regime.js',
  'mtt.js',
  'revenue_history.json',
];
for (const name of dataFiles) {
  if (copyFileIfExists(path.join(bourseDir, 'data', name), path.join(outRoot, 'data', name))) {
    copied++;
  }
}

// 2. Bourse/data/lookup/*.json
copied += copyDirFiles(
  path.join(bourseDir, 'data', 'lookup'),
  path.join(outRoot, 'data', 'lookup'),
  (name) => name.endsWith('.json')
);

// 3. Auth & encrypted GitHub token scripts
for (const name of ['password.js', 'github-token.js']) {
  if (copyFileIfExists(path.join(bourseDir, 'assets', name), path.join(outRoot, name))) {
    copied++;
  }
}

// 4. Images & icons
copied += copyDirFiles(path.join(bourseDir, 'assets', 'img'), path.join(outRoot, 'img'));
if (copyFileIfExists(path.join(bourseDir, 'favicon.ico'), path.join(outRoot, 'img', 'favicon.ico'))) {
  copied++;
}

// 5. Lookups config
if (
  copyFileIfExists(
    path.join(bourseDir, 'config', 'lookups.json'),
    path.join(outRoot, 'config', 'lookups.json')
  )
) {
  copied++;
}

console.log(`[copy-bourse-data] Copied ${copied} files into ${outRoot}`);
