// Verifies all four store/AMO zips exist and meet Chrome, Edge, and Firefox manifest constraints.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const pkg = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8'));
const version = pkg.version;
const outDir = join(import.meta.dirname, '..', '.output');

const expected = [
  `messenger-extension-${version}-chrome.zip`,
  `messenger-extension-${version}-edge.zip`,
  `messenger-extension-${version}-firefox.zip`,
  `messenger-extension-${version}-sources.zip`,
];

const errors = [];

for (const name of expected) {
  const full = join(outDir, name);
  if (!existsSync(full)) {
    errors.push(`Missing expected archive: ${name}`);
    continue;
  }
  if (name.endsWith('-sources.zip')) {
    const entries = execFileSync('unzip', ['-Z1', full], { encoding: 'utf8' })
      .split('\n')
      .filter(Boolean);
    for (const bad of entries) {
      if (
        bad.startsWith('coverage/') ||
        bad.startsWith('logs/') ||
        bad === 'stats.html' ||
        bad.startsWith('.env') ||
        bad.startsWith('web-ext.config.')
      ) {
        errors.push(`Sources archive contains excluded/sensitive file: ${bad}`);
      }
    }
    continue;
  }

  const raw = execFileSync('unzip', ['-p', full, 'manifest.json'], { encoding: 'utf8' });
  const manifest = JSON.parse(raw);

  if (manifest.version !== version) {
    errors.push(`${name}: manifest.version (${manifest.version}) !== package.json (${version})`);
  }
  if (!manifest.short_name || manifest.short_name.length > 12) {
    errors.push(`${name}: short_name "${manifest.short_name}" exceeds 12-char Chrome limit`);
  }
  if (!manifest.description || manifest.description.length > 132) {
    errors.push(`${name}: description length (${manifest.description?.length}) exceeds 132-char store limit`);
  }
  const perms = manifest.permissions ?? [];
  if (perms.length !== 1 || perms[0] !== 'storage') {
    errors.push(`${name}: unexpected permissions ${JSON.stringify(perms)}`);
  }
}

if (errors.length) {
  for (const err of errors) console.error(`::error::${err}`);
  process.exit(1);
}
console.log(`Verified all ${expected.length} extension archives for v${version}.`);
