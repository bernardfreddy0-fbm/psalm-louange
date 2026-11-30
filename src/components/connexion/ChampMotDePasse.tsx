import { useState, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { CHAMP_CONNEXION } from './styles';

/**
 * Champ mot de passe avec bouton « afficher ». Le bouton reste atteignable au
 * clavier et dit ce qu'il fait. L'ancienne version de la réinitialisation le
 * sortait de l'ordre de tabulation (`tabIndex={-1}`) et ne lui donnait aucun nom.
 */
export function ChampMotDePasse(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'>) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={visible ? 'text' : 'password'} className={`${CHAMP_CONNEXION} pr-11`} />
      <button
        type="button"
        onClick={() => setVisible(v => !v)}
        aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        aria-pressed={visible}
        className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        {visible ? <EyeOff size={16} strokeWidth={1.75} aria-hidden /> : <Eye size={16} strokeWidth={1.75} aria-hidden />}
      </button>
    </div>
  );
}
