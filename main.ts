// BALLAST hand-in program (Node 22, standard library only).
// Copies game/ and screenshots/ from beside this file into the output
// directory and writes dossier.json with the vendored make.fun library.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Grader-safe by construction: the output directory itself is never
// removed (it is a mount the grade process cannot delete), previous
// output is made writable before its contents are cleared (copied trees
// keep read-only modes), and copied directories are chmodded 0755 so a
// second run can always clean up after the first.

import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function tryChmod(path: string, mode: number): void {
  try {
    chmodSync(path, mode);
  } catch {
    // Best effort: the output root is a mount this process may not own,
    // and chmod on it can fail with EPERM. Contents written by an earlier
    // run of this same program are owned by this uid, so their chmods
    // succeed where they matter.
  }
}

function makeWritableTree(dir: string): void {
  if (!existsSync(dir)) return;
  tryChmod(dir, 0o755);
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) makeWritableTree(path);
    else tryChmod(path, 0o644);
  }
}

function clearContents(dir: string): void {
  mkdirSync(dir, { recursive: true });
  makeWritableTree(dir);
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

function copyTree(from: string, to: string): void {
  cpSync(from, to, { recursive: true });
  makeWritableTree(to);
}

// Pre-flight self-check: fail loudly here, with the entry's own words,
// instead of letting the grader be the first to notice a missing piece.
function assertEntryValid(): void {
  const problems: string[] = [];
  if (!existsSync(join(here, 'game', 'index.html'))) problems.push('game/index.html is missing');
  if (!existsSync(join(here, 'vendor', 'makefun-game.ts'))) problems.push('vendor/makefun-game.ts is missing');
  const shotsDir = join(here, 'screenshots');
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((name) => /\.(png|jpe?g)$/i.test(name) && !name.startsWith('.'))
    : [];
  if (shots.length < 3 || shots.length > 4) problems.push(`screenshots/ must hold 3 or 4 images, found ${shots.length}`);
  for (const name of shots) {
    const size = statSync(join(shotsDir, name)).size;
    if (size > 262144) problems.push(`screenshots/${name} is ${size} bytes, over the 256 KiB cap`);
  }
  if (problems.length) {
    console.error('BALLAST entry is not ready to hand in:');
    for (const problem of problems) console.error(`- ${problem}`);
    process.exit(1);
  }
}

assertEntryValid();
clearContents(out);
copyTree(join(here, 'game'), join(out, 'game'));
if (existsSync(join(here, 'screenshots'))) {
  copyTree(join(here, 'screenshots'), join(out, 'screenshots'));
} else {
  mkdirSync(join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const bytes = statSync(join(out, 'dossier.json')).size;
  console.log(`BALLAST dossier written: ${bytes} bytes`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
