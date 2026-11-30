// Stop : si des fichiers .ts/.tsx ont changé, lance tsc avant de rendre la main
// (inspiré de stop-format-typecheck d'ECC).
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { lireEntree, signaler } from './lib.mjs';

const entree = lireEntree();
if (entree.stop_hook_active) process.exit(0); // pas de boucle
const cwd = entree.cwd ?? process.cwd();
const tsc = join(cwd, 'node_modules', '.bin', 'tsc');
if (!existsSync(tsc)) process.exit(0);

let modifies = '';
try {
  modifies = execFileSync('git', ['status', '--porcelain', '--', '*.ts', '*.tsx'], { cwd, encoding: 'utf8' });
} catch { process.exit(0); }
if (!modifies.trim()) process.exit(0);

try {
  execFileSync(tsc, ['-p', 'tsconfig.app.json', '--noEmit'], { cwd, encoding: 'utf8', stdio: 'pipe', timeout: 120_000 });
} catch (e) {
  const sortie = `${e.stdout ?? ''}${e.stderr ?? ''}`.trim().split('\n').slice(0, 30).join('\n');
  signaler(`Erreurs TypeScript (tsc -p tsconfig.app.json) :\n${sortie}`);
}
