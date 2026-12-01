// Utilitaires partagés par les hooks Claude Code de Psalm.
import { readFileSync } from 'node:fs';

export function lireEntree() {
  try {
    return JSON.parse(readFileSync(0, 'utf8') || '{}');
  } catch {
    return {};
  }
}

// Bloque (PreToolUse) avec un motif renvoyé à Claude.
export function refuser(motif) {
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: motif },
  }));
  process.exit(0);
}

// Demande confirmation à la personne (PreToolUse).
export function demander(motif) {
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: motif },
  }));
  process.exit(0);
}

// Renvoie un retour à Claude sans rien annuler (PostToolUse / Stop).
export function signaler(message) {
  process.stderr.write(message + '\n');
  process.exit(2);
}
