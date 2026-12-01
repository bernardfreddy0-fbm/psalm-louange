// PreToolUse Edit|Write|MultiEdit : empêche de « corriger » le lint en changeant
// la configuration au lieu du code (inspiré de config-protection d'ECC).
import { readFileSync, existsSync } from 'node:fs';
import { basename, relative } from 'node:path';
import { lireEntree, refuser, demander } from './lib.mjs';

const entree = lireEntree();
const outil = entree.tool_input ?? {};
const chemin = outil.file_path ?? '';
if (!chemin) process.exit(0);
const rel = relative(entree.cwd ?? process.cwd(), chemin).replaceAll('\\', '/');

// Plafond de lint de la CI : il ne peut que baisser (CONTRIBUTING.md, règle 2).
if (rel === '.github/workflows/ci.yml' && existsSync(chemin)) {
  const plafond = (t) => Number(/PLAFOND=(\d+)/.exec(t ?? '')?.[1] ?? NaN);
  const actuel = plafond(readFileSync(chemin, 'utf8'));
  const textes = [outil.content, outil.new_string, ...(outil.edits ?? []).map((e) => e.new_string)];
  const nouveau = Math.max(...textes.map(plafond).filter((n) => !Number.isNaN(n)));
  if (Number.isFinite(nouveau) && nouveau > actuel) {
    refuser(`Le plafond de lint ne peut que baisser (actuel ${actuel}, proposé ${nouveau}). Corrige le code plutôt que de relever PLAFOND.`);
  }
  process.exit(0);
}

const PROTEGES = new Set(['eslint.config.js', 'tsconfig.json', 'tsconfig.app.json', 'tsconfig.node.json', 'vitest.config.ts', 'playwright.config.ts']);
if (PROTEGES.has(rel) || (basename(rel).startsWith('.eslintrc') && !rel.includes('/'))) {
  demander(`${rel} est une configuration de qualité. La modifier pour faire passer lint, types ou tests est interdit : corrige plutôt le code. Confirme si le changement est voulu.`);
}
