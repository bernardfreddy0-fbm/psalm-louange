import { useEffect, useState } from 'react';
import { Check, Loader2, Save } from 'lucide-react';
import { getSettingsByCategory, saveSettingsBulk } from '@/lib/api';
import { toast } from '@/components/ui/toast';
import {
  CATEGORIE_THEME, CLE_THEME, THEMES_PLATEFORME, THEME_DEFAUT,
  appliquerThemePlateforme, lireValeurTheme, memoriserTheme,
} from '@/lib/themesPlateforme';

/**
 * Choix du thème de la plateforme — une identité visuelle pour toute l'église.
 *
 * La route `/configuration` est déjà gardée par `config_edit` (voir `App.tsx`) :
 * il n'y a pas de seconde vérification ici, elle ne ferait que dupliquer une
 * règle qui vit au bon endroit.
 *
 * L'aperçu s'applique EN DIRECT à l'écran courant dès qu'on clique une carte,
 * avant l'enregistrement : choisir une apparence sans la voir n'a pas de sens.
 * Quitter la page sans enregistrer laisse donc l'écran sur le thème essayé — le
 * prochain chargement reprendra celui du serveur. On le dit plutôt que de le
 * laisser surprendre.
 */
export default function ConfigApparence() {
  const [enregistre, setEnregistre] = useState<string>(THEME_DEFAUT);
  const [choisi, setChoisi] = useState<string>(THEME_DEFAUT);
  const [chargement, setChargement] = useState(true);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    getSettingsByCategory(CATEGORIE_THEME)
      .then(reglages => {
        const cle = lireValeurTheme((reglages || []).find(s => s.key_name === CLE_THEME)?.value);
        setEnregistre(cle);
        setChoisi(cle);
      })
      .catch(() => { /* magasin injoignable → on reste sur le défaut */ })
      .finally(() => setChargement(false));
  }, []);

  function essayer(cle: string) {
    setChoisi(cle);
    appliquerThemePlateforme(cle);
  }

  async function enregistrer() {
    setEnvoi(true);
    try {
      await saveSettingsBulk([{ category: CATEGORIE_THEME, key: CLE_THEME, value: choisi }]);
      memoriserTheme(choisi);
      setEnregistre(choisi);
      toast.success('Thème appliqué', 'Toute l\'église verra cette apparence à sa prochaine visite.');
    } catch (e) {
      // L'aperçu reste en place : l'administrateur voit ce qu'il a essayé, et
      // peut réessayer d'enregistrer sans refaire son choix.
      toast.error('Erreur de sauvegarde', (e as Error).message);
    } finally {
      setEnvoi(false);
    }
  }

  if (chargement) return <p className="text-sm text-muted-foreground">Chargement...</p>;

  const modifie = choisi !== enregistre;

  return (
    <div className="space-y-6">
      <div className="bg-card border border-border rounded-lg p-6">
        <h2 className="text-sm font-semibold text-foreground">Thème de la plateforme</h2>
        <p className="text-xs text-muted-foreground mt-1.5 max-w-2xl">
          Cette apparence s'applique à <strong>tous les membres</strong>. Le mode clair / sombre
          et la couleur de la barre latérale restent, eux, le choix de chacun depuis son profil.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
          {THEMES_PLATEFORME.map(t => {
            const actif = choisi === t.cle;
            return (
              <button
                key={t.cle}
                type="button"
                onClick={() => essayer(t.cle)}
                aria-pressed={actif}
                className={`text-left rounded-lg border p-4 transition-colors ${
                  actif
                    ? 'border-primary ring-2 ring-primary/30 bg-primary/5'
                    : 'border-border hover:border-primary/40 hover:bg-muted/40'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className="flex gap-1 shrink-0" aria-hidden="true">
                    {t.apercu.map(c => (
                      <span
                        key={c}
                        className="w-4 h-4 rounded-full border border-black/10"
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </span>
                  <span className="text-sm font-semibold text-foreground flex-1">{t.nom}</span>
                  {actif && <Check className="w-4 h-4 text-primary shrink-0" />}
                  {t.cle === enregistre && (
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground shrink-0">
                      En place
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-2">{t.description}</p>
                <p className="text-[11px] text-muted-foreground/80 mt-1.5">{t.typographie}</p>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 mt-5 pt-4 border-t border-border">
          <button
            onClick={enregistrer}
            disabled={envoi || !modifie}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50 transition-opacity"
          >
            {envoi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Appliquer à toute l'église
          </button>
          {modifie && (
            <span className="text-xs text-muted-foreground">
              Aperçu en cours — non enregistré. Quittez sans appliquer et le thème reprendra au prochain chargement.
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
