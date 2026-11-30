import { useMemo, type ReactNode } from 'react';
import { Church } from 'lucide-react';
import { versetDuJour } from '@/lib/versetDuJour';

/**
 * Cadre des pages hors session : connexion et réinitialisation du mot de passe.
 *
 * Deux moitiés. À gauche, la surface de marque du thème (`--connexion-fond-1`),
 * avec le nom de l'église et le verset du jour en grand, dans la serif du thème :
 * c'est la pièce forte de la page, et rien d'autre ne l'accompagne (plus de
 * bulles floues ni de dégradé). À droite, le formulaire sur les neutres du
 * thème, clair ou sombre selon le réglage du membre. Sur mobile, la marque passe
 * au-dessus, plus compacte.
 *
 * Le formulaire suit les jetons du thème. Avant, il était codé en dur en blanc
 * alors que les champs suivaient le mode sombre : en sombre, des champs noirs
 * dans une carte blanche.
 */
export function CadreConnexion({ children }: { children: ReactNode }) {
  const verset = useMemo(() => versetDuJour(), []);

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-2">
      <aside className="flex flex-col gap-10 bg-(--connexion-fond-1,hsl(222_47%_12%)) px-6 py-8 text-white sm:px-10 lg:min-h-screen lg:px-16 lg:py-14">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-white/15 bg-white/5">
            <Church size={20} strokeWidth={1.75} className="text-(color:--connexion-accent)" aria-hidden />
          </div>
          <div className="leading-tight">
            <h1 className="titre-serif text-xl font-semibold text-white">Église AEF</h1>
            <p className="text-sm text-white/65">Espace louange</p>
          </div>
        </div>

        <figure className="max-w-lg lg:my-auto">
          <p className="mb-4 text-sm text-white/65">Verset du jour</p>
          <blockquote className="titre-serif text-2xl font-semibold leading-snug text-white sm:text-3xl lg:text-4xl lg:leading-tight">
            {/* Apostrophe typographique : la liste est saisie avec l'apostrophe droite. */}
            {verset.texte.replace(/'/g, '\u2019')}
          </blockquote>
          <figcaption className="mt-4 text-sm text-(color:--connexion-accent)">{verset.ref}</figcaption>
        </figure>
      </aside>

      <main className="flex items-center justify-center px-4 py-10 sm:px-6 lg:py-14">
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
