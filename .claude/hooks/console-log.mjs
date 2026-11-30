// PostToolUse Edit|Write|MultiEdit : signale les console.log et debugger
// laissés dans le code applicatif (inspiré de check-console-log d'ECC).
import { readFileSync } from 'node:fs';
import { relative } from 'node:path';
import { lireEntree, signaler } from './lib.mjs';

const entree = lireEntree();
const chemin = entree.tool_input?.file_path ?? '';
const rel = relative(entree.cwd ?? process.cwd(), chemin).replaceAll('\\', '/');
if (!/^src\/.*\.(ts|tsx)$/.test(rel) || rel.startsWith('src/__tests__/')) process.exit(0);

let texte = '';
try { texte = readFileSync(chemin, 'utf8'); } catch { process.exit(0); }
const lignes = texte.split('\n')
  .map((l, i) => [i + 1, l])
  .filter(([, l]) => /\bconsole\.log\(|^\s*debugger;?\s*$/.test(l) && !/^\s*\/\//.test(l));
if (lignes.length) {
  signaler(`${rel} contient ${lignes.map(([n]) => `l.${n}`).join(', ')} : console.log/debugger à retirer avant de finir (utilise src/lib/observabilite.ts si un journal est voulu).`);
}
