import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, ShieldAlert } from 'lucide-react';
import { toast } from '@/components/ui/toast';
import { apiFetch, clearTokens } from '@/lib/apiClient';
import { CadreConnexion } from '@/components/connexion/CadreConnexion';
import { ChampMotDePasse } from '@/components/connexion/ChampMotDePasse';
import { BOUTON_CONNEXION } from '@/components/connexion/styles';

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Token reset passé en query param ?token=... (format AEFApi)
  const resetToken = new URLSearchParams(window.location.search).get('token') ?? '';
  const tokenValid = !!resetToken;

  // Déconnexion préventive — l'utilisateur peut arriver depuis un email en étant connecté
  useEffect(() => {
    clearTokens();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères');
      return;
    }
    if (password !== confirmPassword) {
      setError('Les deux mots de passe ne correspondent pas');
      return;
    }

    setLoading(true);
    try {
      await apiFetch('/auth/set-password', {
        method: 'POST',
        json: { token: resetToken, password },
      });
      toast.success('Mot de passe mis à jour', 'Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.');
      navigate('/connexion', { replace: true });
    } catch (err) {
      const message = (err as Error | null)?.message ?? 'Une erreur inattendue est survenue.';
      toast.error('Erreur', message);
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <CadreConnexion>
      <h2 className="text-2xl font-semibold text-foreground">Nouveau mot de passe</h2>
      {tokenValid && <p className="mt-1 text-sm text-muted-foreground">Au moins 8 caractères</p>}

      {!tokenValid ? (
        <>
          <div role="alert" className="mt-8 flex items-start gap-2.5 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm">
            <ShieldAlert size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-destructive" aria-hidden />
            <div>
              <p className="font-medium text-destructive">Lien invalide ou expiré</p>
              <p className="mt-0.5 text-muted-foreground">
                Ce lien de réinitialisation n'est plus valide. Contactez un responsable pour en obtenir un nouveau.
              </p>
            </div>
          </div>
          <Link
            to="/connexion"
            className="mt-6 flex h-11 w-full items-center justify-center rounded-md border border-border bg-card text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            Retour à la connexion
          </Link>
        </>
      ) : (
        <form onSubmit={handleSubmit} className="mt-8 space-y-5">
          <div>
            <label htmlFor="reset-mdp" className="mb-1.5 block text-sm font-medium text-foreground">
              Nouveau mot de passe
            </label>
            <ChampMotDePasse
              id="reset-mdp"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
              aria-describedby={error ? 'reset-erreur' : undefined}
            />
          </div>

          <div>
            <label htmlFor="reset-confirmation" className="mb-1.5 block text-sm font-medium text-foreground">
              Confirmer le mot de passe
            </label>
            <ChampMotDePasse
              id="reset-confirmation"
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              required
              autoComplete="new-password"
              aria-describedby={error ? 'reset-erreur' : undefined}
            />
          </div>

          {error && <p id="reset-erreur" role="alert" className="text-sm text-destructive">{error}</p>}

          <button type="submit" disabled={loading} className={BOUTON_CONNEXION}>
            {loading && <Loader2 size={16} className="animate-spin" aria-hidden />}
            {loading ? 'Enregistrement…' : 'Définir le nouveau mot de passe'}
          </button>

          <p className="text-center text-sm">
            <Link to="/connexion" className="rounded-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline">
              Retour à la connexion
            </Link>
          </p>
        </form>
      )}
    </CadreConnexion>
  );
}
