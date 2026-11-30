import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { ShieldAlert, AlertTriangle, Loader2 } from 'lucide-react';
import { CadreConnexion } from '@/components/connexion/CadreConnexion';
import { ChampMotDePasse } from '@/components/connexion/ChampMotDePasse';
import { BOUTON_CONNEXION, CHAMP_CONNEXION } from '@/components/connexion/styles';

// ── Rate limiting — protège contre le bruteforce ──────────────────────────────

const RL_KEY = 'psalm_login_rl';
const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60 * 1000; // 5 minutes

interface RLState { count: number; lockUntil?: number; }

function getRLState(): RLState {
  try {
    const raw = sessionStorage.getItem(RL_KEY);
    if (!raw) return { count: 0 };
    const s: RLState = JSON.parse(raw);
    if (s.lockUntil && Date.now() > s.lockUntil) { sessionStorage.removeItem(RL_KEY); return { count: 0 }; }
    return s;
  } catch { return { count: 0 }; }
}
function recordFailure(): RLState {
  const s = getRLState();
  const count = (s.count || 0) + 1;
  const next: RLState = { count, lockUntil: count >= MAX_ATTEMPTS ? Date.now() + LOCKOUT_MS : undefined };
  try { sessionStorage.setItem(RL_KEY, JSON.stringify(next)); } catch { /**/ }
  return next;
}
function resetRL() { try { sessionStorage.removeItem(RL_KEY); } catch { /**/ } }
function lockoutSeconds() { const s = getRLState(); return s.lockUntil ? Math.max(0, Math.ceil((s.lockUntil - Date.now()) / 1000)) : 0; }

// ── LoginPage ─────────────────────────────────────────────────────────────────

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [lockedOut, setLockedOut] = useState(() => !!(getRLState().lockUntil));
  const [secsLeft, setSecsLeft] = useState(lockoutSeconds);
  const [remaining, setRemaining] = useState(() => Math.max(0, MAX_ATTEMPTS - getRLState().count));

  useEffect(() => {
    if (user) navigate('/', { replace: true });
  }, [user, navigate]);

  // Décompte lockout
  useEffect(() => {
    if (!lockedOut) return;
    const t = setInterval(() => {
      const s = lockoutSeconds();
      setSecsLeft(s);
      if (s <= 0) { setLockedOut(false); setRemaining(MAX_ATTEMPTS); setError(''); }
    }, 1000);
    return () => clearInterval(t);
  }, [lockedOut]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockedOut) return;
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      resetRL();
      navigate('/', { replace: true });
    } catch {
      const s = recordFailure();
      setRemaining(Math.max(0, MAX_ATTEMPTS - s.count));
      if (s.lockUntil) { setLockedOut(true); setSecsLeft(lockoutSeconds()); }
      else setError('Email ou mot de passe incorrect');
    } finally {
      setLoading(false);
    }
  };

  return (
    <CadreConnexion>
      <h2 className="text-2xl font-semibold text-foreground">Connexion</h2>
      <p className="mt-1 text-sm text-muted-foreground">Avec l'adresse email de votre compte</p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-5" aria-label="Connexion">
        {error && (
          <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
            {error}
          </p>
        )}

        <div>
          <label htmlFor="connexion-email" className="mb-1.5 block text-sm font-medium text-foreground">
            Adresse email
          </label>
          <input
            id="connexion-email"
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
            autoComplete="email"
            className={CHAMP_CONNEXION}
            placeholder="vous@example.com"
          />
        </div>

        <div>
          <label htmlFor="connexion-mdp" className="mb-1.5 block text-sm font-medium text-foreground">
            Mot de passe
          </label>
          <ChampMotDePasse
            id="connexion-mdp"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
            autoComplete="current-password"
          />
        </div>

        {/* ── Retour sur le blocage anti-bruteforce ── */}
        {lockedOut && (
          <div role="alert" className="flex items-start gap-2.5 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm">
            <ShieldAlert size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-destructive" aria-hidden />
            <div>
              <p className="font-medium text-destructive">Accès temporairement bloqué</p>
              <p className="mt-0.5 text-muted-foreground">
                Réessayez dans{' '}
                <span className="font-medium tabular-nums text-foreground">
                  {Math.floor(secsLeft / 60)}:{String(secsLeft % 60).padStart(2, '0')}
                </span>
              </p>
            </div>
          </div>
        )}
        {!lockedOut && remaining <= 2 && remaining > 0 && (
          <p className="flex items-center gap-2 text-sm text-amber-700 dark:text-amber-400">
            <AlertTriangle size={16} strokeWidth={1.75} className="shrink-0" aria-hidden />
            {remaining === 1
              ? 'Dernière tentative avant un blocage temporaire'
              : `Plus que ${remaining} tentatives avant un blocage temporaire`}
          </p>
        )}

        <button type="submit" disabled={loading || lockedOut} className={BOUTON_CONNEXION}>
          {loading && <Loader2 size={16} className="animate-spin" aria-hidden />}
          {loading ? 'Connexion en cours…' : lockedOut ? 'Accès bloqué' : 'Se connecter'}
        </button>
      </form>

      <p className="mt-8 text-sm text-muted-foreground">
        Pour obtenir un accès ou un nouveau mot de passe, contactez un responsable de l'équipe.
      </p>
    </CadreConnexion>
  );
}
