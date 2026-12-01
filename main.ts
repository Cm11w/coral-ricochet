// Coral Ricochet hand-in program (Node 22, standard library only).
//
// The game itself lives in game/ as plain static files a desktop browser
// loads offline. This program copies game/ and screenshots/ beside this
// file into the output directory and writes dossier.json there with the
// vendored make.fun library, which is the summary the judge reads.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for the output folder:
//   MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Both grader runs must write the same bytes: the copy is verbatim and
// buildDossier is deterministic, so two runs agree byte for byte.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps, mirrored so a local run refuses exactly what the
// grader would refuse: at most 4 screenshots of 256 KiB, at most 993
// entries and 48 MiB under game/, paths under 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

function countTree(dir: string): { entries: number; bytes: number } {
  let entries = 0;
  let bytes = 0;
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop() as string;
    for (const name of readdirSync(current)) {
      const path = join(current, name);
      const stats = statSync(path);
      entries += 1;
      if (stats.isDirectory()) stack.push(path);
      else bytes += stats.size;
    }
  }
  return { entries, bytes };
}

function describeRefusal(err: DossierError): string {
  const lines = [`main.ts: no dossier.json written: ${err.message}`];
  try {
    const game = countTree(join(out, 'game'));
    lines.push(`  game/ holds ${game.entries} entries and ${game.bytes} bytes (caps: 993 entries, 50331648 bytes)`);
    const shotsDir = join(out, 'screenshots');
    if (existsSync(shotsDir)) {
      for (const name of readdirSync(shotsDir).sort()) {
        const bytes = statSync(join(shotsDir, name)).size;
        lines.push(`  screenshots/${name}: ${bytes} bytes (cap: 262144)`);
      }
    } else {
      lines.push('  screenshots/ is missing');
    }
  } catch {
    // The counts are a courtesy; buildDossier's own message above is the
    // authoritative refusal.
  }
  return lines.join('\n');
}

// Guard: without game/index.html there is no game to hand in, and the
// dossier refusal for that is cryptic. Name the missing piece plainly and
// stop before copying anything.
if (!existsSync(join(here, 'game', 'index.html'))) {
  console.error('main.ts: game/index.html is missing beside main.ts; nothing handed in.');
  process.exit(1);
}

copyTree(join(here, 'game'), join(out, 'game'));
if (existsSync(join(here, 'screenshots'))) {
  copyTree(join(here, 'screenshots'), join(out, 'screenshots'));
} else {
  mkdirSync(join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const game = countTree(join(out, 'game'));
  const shots = existsSync(join(out, 'screenshots')) ? readdirSync(join(out, 'screenshots')).length : 0;
  console.log(`dossier.json written (${dossier.length} bytes); game/ ${game.entries} entries, ${game.bytes} bytes; ${shots} screenshots`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(describeRefusal(err));
  process.exitCode = 1;
}
