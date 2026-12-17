// Renders the extension icons with Blender in background mode.
//   pnpm icons                      (Blender found on PATH or in the usual install folders)
//   BLENDER=/path/to/blender pnpm icons
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const REPO_ROOT = resolve(import.meta.dirname, '..');

function compareVersionDesc(a, b) {
  const pa = a.split(/[^0-9]+/).filter(Boolean).map(Number);
  const pb = b.split(/[^0-9]+/).filter(Boolean).map(Number);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pb[i] ?? 0) - (pa[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return b.localeCompare(a);
}

function findBlender() {
  if (process.env.BLENDER) return process.env.BLENDER;
  const candidates = [];
  if (process.platform === 'win32') {
    const root = 'C:/Program Files/Blender Foundation';
    if (existsSync(root)) {
      for (const dir of readdirSync(root).sort(compareVersionDesc)) {
        candidates.push(join(root, dir, 'blender.exe'));
      }
    }
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Blender.app/Contents/MacOS/Blender');
  }
  return candidates.find((p) => existsSync(p)) ?? 'blender';
}

const blender = findBlender();
const args = [
  '--background',
  '--factory-startup',
  '--python-exit-code',
  '1',
  '--python',
  join(REPO_ROOT, 'scripts', 'blender', 'icon.py'),
  '--',
  join(REPO_ROOT, 'public', 'icon'),
  '--samples',
  '128',
  '--preview',
  join(REPO_ROOT, 'docs', 'images', 'icon.png'),
];
console.log(`> ${blender} ${args.join(' ')}`);
const result = spawnSync(blender, args, { stdio: 'inherit', cwd: REPO_ROOT });
if (result.error) {
  console.error(`Could not run Blender (${result.error.message}). Set BLENDER to its path.`);
  process.exit(1);
}
process.exit(result.status ?? 1);
