// Entry point for the make.fun harness: copies game/ and screenshots/ into
// the output directory and writes dossier.json describing the entry.
// Run with: node main.ts   (MAKEFUN_OUTPUT_DIR overrides the output path)
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outDir, { recursive: true });
cpSync(join(root, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(root, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(root, {
  text_max_bytes: 4 * 1024 * 1024,
  screenshots: { max: 8, max_bytes: 256 * 1024 },
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`Saltbanner entry written to ${outDir} (dossier ${dossier.length} bytes)`);
