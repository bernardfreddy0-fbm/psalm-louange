import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { BASE } from '@/lib/apiClient';

/**
 * Tableau de disponibilité PUBLIC — la page que le dirigeant colle dans son
 * groupe WhatsApp (`/dispo/:token`).
 *
 * Volontairement HORS de RequireAuth : personne ne se connecte, chacun ouvre le
 * lien et coche. La preuve est le jeton signé dans l'URL (voir aef-api
 * routes/dispo.ts), pas une session — donc on appelle l'API en `fetch` brut,
 * sans cookie ni en-tête d'auth.
 *
 * Deux formes de réponse pour `GET /dispo/:token` :
 *   • un jeton de service renvoie directement le tableau (`Tableau`) ;
 *   • un jeton d'événement renvoie `{ type: 'evenement', titre, sessions }` —
 *     un lien pour toute la conférence, une section par session, la même
 *     mécanique de coche pour chacune (chaque case vise un service précis).
 */

const POLE_EMOJI: Record<string, string> = {
  dirigeant: '🎤', choriste: '🎵', piano: '🎹', batterie: '🥁',
  guitare_elec: '🎸', guitare_acou: '🎸', basse: '🎶',
  sonorisation: '🎛️', projection: '📽️', video: '🎥',
};
const POLE_LABEL: Record<string, string> = {
  dirigeant: 'Dirigeant', choriste: 'Choristes', piano: 'Piano',
  batterie: 'Batterie', guitare_elec: 'Guitare élec.', guitare_acou: 'Guitare acou.',
  basse: 'Basse', sonorisation: 'Sonorisation', projection: 'Projection', video: 'Vidéo',
};
const ORDRE_POLES = [
  'dirigeant', 'choriste', 'piano', 'batterie', 'guitare_elec', 'guitare_acou',
  'basse', 'sonorisation', 'projection', 'video',
];

interface Personne {
  id: number; role: 'assignment' | 'dirigeant'; pole: string;
  prenom: string; nom: string; confirmed: string | null;
}
interface Tableau {
  // `id`/`label`/`start_time` : présents pour une session d'événement (voir
  // aef-api/src/routes/dispo.ts `chargerTableau`), absents et inutiles pour
  // un jeton de service classique — la page ordinaire les ignore.
  id?: number;
  label?: string | null;
  start_time?: string | null;
  date: string; is_jeunesse: boolean; personnes: Personne[];
  resume: { total: number; confirmes: number; refuses: number; en_attente: number };
}
interface ReponseEvenement { type: 'evenement'; titre: string; sessions: Tableau[]; }
type Reponse = Tableau | ReponseEvenement;

function estEvenement(r: Reponse): r is ReponseEvenement {
  return (r as ReponseEvenement).type === 'evenement';
}

function formatDate(d: string): string {
  const s = new Date(`${d}T00:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function recompter(personnes: Personne[]): Tableau['resume'] {
  const total = personnes.length;
  const confirmes = personnes.filter(p => p.confirmed === '1').length;
  const refuses = personnes.filter(p => p.confirmed === '0').length;
  return { total, confirmes, refuses, en_attente: total - confirmes - refuses };
}

export default function DispoPage() {
  const { token } = useParams<{ token: string }>();
  const [reponse, setReponse] = useState<Reponse | null>(null);
  const [etat, setEtat] = useState<'chargement' | 'ok' | 'invalide'>('chargement');
  const [enCours, setEnCours] = useState<string | null>(null);
  /**
   * Dernier échec de coche, affiché tel quel.
   *
   * Sans lui, un POST refusé — 400 « Session manquante », 404 « Session hors de
   * cet événement », 429 de la limite de débit, ou simplement le réseau coupé —
   * ne laissait aucune trace : la case ne bougeait pas, l'utilisateur croyait
   * avoir coché (revue finale). On n'affiche que le message du serveur, qui ne
   * porte jamais de donnée personnelle : la page est publique et sans session.
   */
  const [erreur, setErreur] = useState<string | null>(null);

  const charger = useCallback(async () => {
    try {
      const r = await fetch(`${BASE}/dispo/${token}`);
      if (!r.ok) { setEtat('invalide'); return; }
      setReponse(await r.json());
      setEtat('ok');
    } catch { setEtat('invalide'); }
  }, [token]);

  useEffect(() => { charger(); }, [charger]);

  // `sundayId` n'est fourni que pour une case posée dans une session
  // d'événement — le jeton, lui, ne pointe que l'événement, donc chaque case
  // précise sa session au serveur (voir SchemaCocheDispo côté aef-api).
  async function cocher(sundayId: number | undefined, p: Personne, confirmed: boolean) {
    const clef = `${sundayId ?? '_'}-${p.role}-${p.id}`;
    setEnCours(clef);
    setErreur(null);
    try {
      const body: Record<string, unknown> = { assignment_id: p.id, confirmed };
      if (sundayId !== undefined) body.sunday_id = sundayId;
      const r = await fetch(`${BASE}/dispo/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!r.ok) {
        let message = 'Ta réponse n\'a pas pu être enregistrée. Réessaie dans un instant.';
        try {
          const corps = await r.json();
          if (typeof corps?.error === 'string' && corps.error) message = corps.error;
        } catch { /* réponse sans corps JSON : on garde le message générique */ }
        setErreur(message);
        return;
      }
      // Mise à jour optimiste locale + rafraîchit le résumé au prochain chargement.
      setReponse(prev => {
        if (!prev) return prev;
        const majTableau = (t: Tableau): Tableau => {
          const personnes = t.personnes.map(x => x === p ? { ...x, confirmed: confirmed ? '1' : '0' } : x);
          return { ...t, personnes, resume: recompter(personnes) };
        };
        if (estEvenement(prev)) {
          return {
            ...prev,
            sessions: prev.sessions.map(t => t.id === sundayId ? majTableau(t) : t),
          };
        }
        return majTableau(prev);
      });
    } catch {
      // Réseau coupé : même exigence, l'utilisateur doit savoir que rien n'a été
      // enregistré plutôt que de croire sa case cochée.
      setErreur('Connexion perdue — ta réponse n\'a pas été enregistrée.');
    } finally { setEnCours(null); }
  }

  if (etat === 'chargement') {
    return <Centre><p className="text-slate-400">Chargement…</p></Centre>;
  }
  if (etat === 'invalide' || !reponse) {
    return (
      <Centre>
        <p className="text-2xl font-bold text-slate-100">Lien indisponible</p>
        <p className="text-slate-400 mt-2 text-center">
          Ce lien de disponibilité est invalide ou a expiré.<br />
          Demande le lien à jour au dirigeant du culte.
        </p>
      </Centre>
    );
  }

  if (estEvenement(reponse)) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 px-4 py-6">
        <div className="max-w-md mx-auto">
          <header className="text-center mb-6">
            <p className="text-xs uppercase tracking-widest text-primary">📅 Événement</p>
            <h1 className="text-xl font-bold mt-1">{reponse.titre}</h1>
            <p className="text-sm text-slate-400 mt-1">Indique ta présence pour chaque session 🙏</p>
          </header>

          <BandeauErreur message={erreur} onFermer={() => setErreur(null)} />

          {reponse.sessions.map((session, i) => (
            <section
              key={session.id ?? i}
              className="mb-8 pb-6 border-b border-slate-800 last:border-0 last:pb-0"
            >
              <SessionEnTete tableau={session} />
              <ResumeSession tableau={session} />
              <GroupesPoles
                tableau={session}
                enCours={enCours}
                clef={p => `${session.id ?? '_'}-${p.role}-${p.id}`}
                onCocher={(p, confirmed) => cocher(session.id, p, confirmed)}
              />
            </section>
          ))}

          <p className="text-center text-xs text-slate-600 mt-6">
            Église AEF · tu peux changer ta réponse à tout moment
          </p>
        </div>
      </div>
    );
  }

  const tableau = reponse;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 px-4 py-6">
      <div className="max-w-md mx-auto">
        <header className="text-center mb-5">
          <p className="text-xs uppercase tracking-widest text-primary">
            {tableau.is_jeunesse ? '🌟 Culte Jeunesse' : '✝️ Culte du dimanche'}
          </p>
          <h1 className="text-xl font-bold mt-1">{formatDate(tableau.date)}</h1>
          <p className="text-sm text-slate-400 mt-1">Indique si tu seras là 🙏</p>
        </header>

        <BandeauErreur message={erreur} onFermer={() => setErreur(null)} />

        <ResumeSession tableau={tableau} />

        <GroupesPoles
          tableau={tableau}
          enCours={enCours}
          clef={p => `_-${p.role}-${p.id}`}
          onCocher={(p, confirmed) => cocher(undefined, p, confirmed)}
        />

        <p className="text-center text-xs text-slate-600 mt-6">
          Église AEF · tu peux changer ta réponse à tout moment
        </p>
      </div>
    </div>
  );
}

/**
 * Message d'échec d'une coche. `role="alert"` : un lecteur d'écran l'annonce
 * sans que l'utilisateur ait à le chercher — il vient de cliquer ailleurs.
 */
function BandeauErreur({ message, onFermer }: { message: string | null; onFermer: () => void }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-red-600/40 bg-red-950/40 px-4 py-3 text-sm text-red-200"
    >
      <span>⚠️ {message}</span>
      <button onClick={onFermer} aria-label="Masquer le message d'erreur" className="text-red-300/70 hover:text-red-200 shrink-0">
        ✕
      </button>
    </div>
  );
}

/** En-tête d'une session dans la vue événement : jour, heure, nom. */
function SessionEnTete({ tableau }: { tableau: Tableau }) {
  return (
    <div className="mb-3">
      <h2 className="text-base font-bold">
        {formatDate(tableau.date)}
        {tableau.start_time ? ` · ${tableau.start_time}` : ''}
      </h2>
      {tableau.label && <p className="text-sm text-slate-400 mt-0.5">{tableau.label}</p>}
    </div>
  );
}

/** Résumé d'ensemble — la demande : savoir si TOUTE l'équipe a confirmé. */
function ResumeSession({ tableau }: { tableau: Tableau }) {
  const { total, confirmes } = tableau.resume;
  const tout = confirmes === total && total > 0;
  return (
    <div className={`rounded-xl px-4 py-3 mb-5 text-center font-semibold ${
      tout ? 'bg-green-600/20 text-green-300 border border-green-600/40'
           : 'bg-slate-900 text-slate-300 border border-slate-800'}`}>
      {tout ? '✅ Toute l’équipe a confirmé' : `${confirmes} / ${total} confirmés`}
    </div>
  );
}

/** Liste des personnes groupées par pôle, avec les deux boutons de coche. */
function GroupesPoles({ tableau, enCours, clef, onCocher }: {
  tableau: Tableau;
  enCours: string | null;
  clef: (p: Personne) => string;
  onCocher: (p: Personne, confirmed: boolean) => void;
}) {
  const parPole = ORDRE_POLES
    .map(pole => ({ pole, gens: tableau.personnes.filter(p => p.pole === pole) }))
    .filter(g => g.gens.length > 0);

  return (
    <>
      {parPole.map(({ pole, gens }) => (
        <section key={pole} className="mb-5">
          <h2 className="text-[11px] uppercase tracking-widest text-slate-500 mb-2">
            {POLE_EMOJI[pole] ?? '🎵'} {POLE_LABEL[pole] ?? pole}
          </h2>
          <ul className="space-y-2">
            {gens.map(p => {
              const c = clef(p);
              return (
                <li key={`${p.role}-${p.id}`}
                    className="flex items-center justify-between gap-2 bg-slate-900 rounded-lg px-3 py-2">
                  <span className="truncate">{p.prenom} {p.nom}</span>
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      onClick={() => onCocher(p, true)}
                      disabled={enCours === c}
                      className={`text-xs px-3 py-1.5 rounded-full font-semibold transition ${
                        p.confirmed === '1' ? 'bg-green-600 text-white'
                                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>
                      ✅ Présent
                    </button>
                    <button
                      onClick={() => onCocher(p, false)}
                      disabled={enCours === c}
                      className={`text-xs px-3 py-1.5 rounded-full font-semibold transition ${
                        p.confirmed === '0' ? 'bg-amber-600 text-white'
                                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>
                      ❌ Absent
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}

function Centre({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center px-6">
      {children}
    </div>
  );
}
