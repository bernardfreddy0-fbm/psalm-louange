import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getSettingsByCategory } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import {
  CATEGORIE_THEME, CLE_THEME,
  appliquerThemePlateforme, lireValeurTheme, memoriserTheme, themeInitial,
} from '@/lib/themesPlateforme';

/**
 * Tient le thème de la plateforme accordé avec ce que l'administrateur a posé.
 *
 * Ne rend rien : c'est un effet de bord sur `<html>`, monté une fois sous les
 * fournisseurs de l'application.
 *
 * Deux temps, et c'est volontaire :
 *
 *  1. `main.tsx` peint le dernier thème connu AVANT le premier rendu, depuis le
 *     cache local. Sans cela, l'écran s'afficherait aux couleurs par défaut le
 *     temps d'un aller-retour réseau, puis changerait sous les yeux de
 *     l'utilisateur — le clignotement classique.
 *  2. Ce composant relit la valeur du serveur dès qu'une session existe et
 *     corrige si l'administrateur a changé de thème depuis la dernière visite.
 *
 * `enabled: !!user` parce que `GET /config` exige une session : sur la page de
 * connexion et sur le lien public de disponibilité, la requête partirait pour
 * récolter un 401. Ces pages gardent le thème du cache, ce qui est justement la
 * bonne apparence.
 */
export default function ThemePlateformeSync() {
  const { user } = useAuth();

  const { data } = useQuery({
    queryKey: ['config', CATEGORIE_THEME],
    queryFn: () => getSettingsByCategory(CATEGORIE_THEME),
    enabled: !!user,
    staleTime: 300000,
  });

  useEffect(() => {
    if (!data) return;
    const reglage = data.find(s => s.key_name === CLE_THEME);
    // Catégorie absente du magasin (thème jamais posé) : on garde le défaut,
    // déjà appliqué au démarrage — on ne rebascule pas l'église sans ordre.
    if (!reglage) return;
    const cle = lireValeurTheme(reglage.value);
    if (cle === themeInitial()) return;
    appliquerThemePlateforme(cle);
    memoriserTheme(cle);
  }, [data]);

  return null;
}
