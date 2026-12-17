// Renders the extension icons with Blender in background mode.
//   pnpm icons                      (Blender found on PATH or in the usual install folders)
//   BLENDER=/path/to/blender pnpm icons
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

function findBlender() {
  if (process.env.BLENDER) return process.env.BLENDER;
  const candidates = [];
  if (process.platform === 'win32') {
    const root = 'C:/Program Files/Blender Foundation';
    if (existsSync(root)) {
      for (const dir of readdirSync(root).sort().reverse()) candidates.push(join(root, dir, 'blender.exe'));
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
  '--python',
  'scripts/blender/icon.py',
  '--',
  'public/icon',
  '--samples',
  '128',
  '--preview',
  'docs/images/icon.png',
];
console.log(`> ${blender} ${args.join(' ')}`);
const result = spawnSync(blender, args, { stdio: 'inherit' });
if (result.error) {
  console.error(`Could not run Blender (${result.error.message}). Set BLENDER to its path.`);
  process.exit(1);
}
process.exit(result.status ?? 1);
