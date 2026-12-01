// PreToolUse Bash : refuse un `git commit` dont les lignes indexées contiennent
// un secret apparent (inspiré du pre-commit d'ECC ; CONTRIBUTING.md, règle 3).
import { execFileSync } from 'node:child_process';
import { lireEntree, refuser } from './lib.mjs';

const entree = lireEntree();
const commande = entree.tool_input?.command ?? '';
if (!/\bgit\b[^|;&]*\bcommit\b/.test(commande)) process.exit(0);

let diff = '';
try {
  diff = execFileSync('git', ['diff', '--cached', '-U0', '--no-color'], { cwd: entree.cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
} catch {
  process.exit(0);
}
if (/\s-a\b|--all\b|-[a-zA-Z]*a[a-zA-Z]*m\b/.test(commande)) {
  try { diff += execFileSync('git', ['diff', '-U0', '--no-color'], { cwd: entree.cwd, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }); } catch { /* ignoré */ }
}

const MOTIFS = [
  ['clé d\'API Google', /AIza[0-9A-Za-z_-]{35}/],
  ['clé AWS', /AKIA[0-9A-Z]{16}/],
  ['jeton GitHub', /gh[pousr]_[0-9A-Za-z]{36,}/],
  ['clé API (sk-…)', /\bsk-[A-Za-z0-9_-]{20,}/],
  ['jeton Slack', /xox[baprs]-[0-9A-Za-z-]{10,}/],
  ['clé privée', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];
const trouves = [];
let fichier = '';
for (const ligne of diff.split('\n')) {
  if (ligne.startsWith('+++ ')) fichier = ligne.slice(6);
  else if (ligne.startsWith('+')) {
    for (const [nom, re] of MOTIFS) if (re.test(ligne)) trouves.push(`${nom} dans ${fichier}`);
  }
}
if (/^\+\+\+ b\/\.env$/m.test(diff)) trouves.push('fichier .env indexé');
if (trouves.length) {
  refuser(`Commit refusé, secret apparent : ${[...new Set(trouves)].join(', ')}. Retire-le de l'index ; aucun secret dans le dépôt (CONTRIBUTING.md).`);
}
