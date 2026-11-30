import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { getMyPlanning, getEvents, getSongs, getFullPlanning, type Sunday } from '@/lib/api';
import {
  CalendarDays, CalendarCheck, Calendar, Music, Check, Clock, ArrowRight, ChevronRight,
} from 'lucide-react';
import { getRoleLabel } from '@/lib/utils';
import { cleDate } from '@/lib/calendrierDates';
import { feuilleDeService } from '@/lib/feuilleDeService';

/**
 * Tableau de bord — redessiné en novembre 2026 (unslop, mode « Operate »).
 *
 * Une seule pièce forte : la feuille de service du prochain dimanche, sur le
 * bleu nuit du thème, avec la date en grand et l'équipe poste par poste. Tout le
 * reste est sobre : neutres du thème, un accent, des listes lisibles au clavier.
 *
 * Retiré parce que décoratif ou trompeur : le dégradé violet « par rôle », la
 * jauge « Progression de l'année » (le pourcentage de l'année écoulée, sans
 * rapport avec le planning), les anneaux de progression des statistiques, dont
 * la valeur était inventée (`dimanches × 4`), le compteur animé, la bande de
 * dates qui répétait la liste « Mes prochains services ».
 */

// ── Dates ─────────────────────────────────────────────────────────────────────

const depuisCle = (d: string) => new Date(d + 'T00:00:00');

function joursAvant(d: string) {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((depuisCle(d).getTime() - t.getTime()) / 86400000);
}

function echeance(d: string) {
  const j = joursAvant(d);
  return j === 0 ? "Aujourd'hui" : j === 1 ? 'Demain' : `Dans ${j} jours`;
}

const jourSemaine = (d: string) => depuisCle(d).toLocaleDateString('fr-FR', { weekday: 'short' }).replace('.', '');
const jourDuMois = (d: string) => depuisCle(d).getDate();
const mois = (d: string) => depuisCle(d).toLocaleDateString('fr-FR', { month: 'long' });
const moisCourt = (d: string) => depuisCle(d).toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '');

function nomDuService(s: Sunday | null) {
  if (!s) return 'Culte du dimanche';
  if (s.is_jeunesse) return 'Culte jeunesse';
  return s.label || s.event_title || 'Culte du dimanche';
}

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`;

// ── Feuille de service (la pièce forte) ───────────────────────────────────────

function FeuilleDuDimanche({
  service, monPoste, maReponse, chargement,
}: {
  service: Sunday | null;
  monPoste: string | null;
  maReponse: string | null | undefined;
  chargement: boolean;
}) {
  if (!service) {
    if (chargement) return <div className="h-72 rounded-xl border border-border bg-card animate-pulse" aria-hidden />;
    return (
      <section aria-label="Prochain service" className="rounded-xl border border-border bg-card px-6 py-12 text-center">
        <CalendarDays size={24} strokeWidth={1.5} className="mx-auto mb-3 text-muted-foreground" aria-hidden />
        <p className="text-sm text-muted-foreground">Aucun dimanche planifié pour le moment</p>
      </section>
    );
  }

  const feuille = feuilleDeService(service);
  const heure = service.start_time ? service.start_time.slice(0, 5).replace(':', ' h ') : null;

  return (
    <section
      aria-labelledby="prochain-service-titre"
      className="grid overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
    >
      {/* Le dimanche : surface de marque, la date en grand. */}
      <div className="flex flex-col gap-6 bg-sidebar p-6 text-white sm:p-8">
        <p className="text-sm text-white/70">
          {monPoste ? 'Votre prochain service' : 'Prochain culte'} · {echeance(service.date)}
        </p>

        <div>
          <p className="text-sm capitalize text-white/70">{depuisCle(service.date).toLocaleDateString('fr-FR', { weekday: 'long' })}</p>
          <h2 id="prochain-service-titre" className="titre-serif flex items-baseline gap-3 leading-none">
            <span className="text-7xl font-semibold tabular-nums text-(color:--connexion-accent)">{jourDuMois(service.date)}</span>
            <span className="text-3xl font-semibold">{mois(service.date)}</span>
          </h2>
          <p className="mt-3 text-base text-white">
            {nomDuService(service)}{heure && <span className="text-white/70"> · {heure}</span>}
          </p>
        </div>

        <div className="mt-auto space-y-4">
          {monPoste ? (
            <p className="text-sm text-white/85">
              Votre poste : <span className="font-medium text-white">{monPoste}</span>
              <span className="mx-2 text-white/40" aria-hidden>·</span>
              {maReponse === '1' ? (
                <span className="inline-flex items-center gap-1.5"><Check size={14} strokeWidth={2} aria-hidden />Présence confirmée</span>
              ) : maReponse === '0' ? (
                <span>Vous avez indiqué ne plus pouvoir</span>
              ) : (
                <span className="inline-flex items-center gap-1.5"><Clock size={14} strokeWidth={1.75} aria-hidden />À confirmer</span>
              )}
            </p>
          ) : (
            <p className="text-sm text-white/85">Vous n'êtes pas programmé ce dimanche</p>
          )}
          <Link
            to={monPoste ? '/mon-planning' : '/planning-gestion'}
            className="inline-flex h-10 items-center gap-2 rounded-md bg-white px-4 text-sm font-medium text-sidebar transition-colors hover:bg-white/90"
          >
            {monPoste ? 'Ouvrir mon planning' : 'Gérer le planning'}
            <ArrowRight size={16} strokeWidth={1.75} aria-hidden />
          </Link>
        </div>
      </div>

      {/* L'équipe, poste par poste — ce qu'on lirait sur la feuille au pupitre. */}
      <div className="p-6 sm:p-8">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h3 className="text-sm font-medium text-foreground">Équipe</h3>
          {feuille.effectif > 0 && (
            <p className="text-xs text-muted-foreground tabular-nums">
              {pluriel(feuille.effectif, 'personne')}
              {feuille.suivis > 0 && <> · {feuille.confirmes} sur {feuille.suivis} {feuille.confirmes > 1 ? 'confirmées' : 'confirmée'}</>}
            </p>
          )}
        </div>

        {feuille.lignes.length === 0 ? (
          <p className="text-sm text-muted-foreground">L'équipe de ce dimanche n'est pas encore constituée</p>
        ) : (
          <dl className="divide-y divide-border">
            {feuille.lignes.map(l => (
              <div key={l.posteKey} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 py-2.5 first:pt-0 last:pb-0">
                <dt className="text-sm text-muted-foreground">{l.poste}</dt>
                <dd className="flex flex-wrap gap-x-4 gap-y-1">
                  {l.personnes.map(p => (
                    <span key={p.userId} className="inline-flex items-center gap-1.5 text-sm text-foreground">
                      {p.nom}
                      {l.posteKey !== 'dirigeant' && (p.confirme ? (
                        <Check size={14} strokeWidth={2} className="text-emerald-600 dark:text-emerald-400" aria-label="confirmé" />
                      ) : (
                        <Clock size={13} strokeWidth={1.75} className="text-muted-foreground" aria-label="en attente" />
                      ))}
                    </span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}

// ── En-tête de carte commun ───────────────────────────────────────────────────

function EnTeteCarte({ titre, id, lien, libelleLien = 'Voir tout', compte }: {
  titre: string; id: string; lien?: string; libelleLien?: string; compte?: string;
}) {
  return (
    <div className="flex h-14 items-center justify-between gap-4 border-b border-border px-5">
      <h2 id={id} className="text-sm font-medium text-foreground">
        {titre}
        {compte && <span className="ml-2 font-normal text-muted-foreground tabular-nums">{compte}</span>}
      </h2>
      {lien && (
        <Link to={lien} className="inline-flex items-center gap-0.5 rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground">
          {libelleLien}<ChevronRight size={16} strokeWidth={1.75} aria-hidden />
        </Link>
      )}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const { user } = useAuth();

  const { data: planning = [], isLoading: lPlan } = useQuery({ queryKey: ['my-planning'],   queryFn: getMyPlanning });
  const { data: events   = [], isLoading: lEvt  } = useQuery({ queryKey: ['events'],         queryFn: getEvents });
  const { data: songs    = [], isLoading: lSong } = useQuery({ queryKey: ['songs'],          queryFn: getSongs });
  const { data: fullPlan = [], isLoading: lFull } = useQuery({ queryKey: ['full-planning'], queryFn: getFullPlanning, staleTime: 300_000 });

  const loading = lPlan || lEvt || lSong;
  // `cleDate` et non `toISOString()` : après minuit, l'heure UTC est encore la
  // veille, et un service déjà passé remontait dans « à venir ».
  const todayStr = cleDate(new Date());

  const upcoming = useMemo(
    () => planning.filter(a => a.date >= todayStr).sort((a, b) => a.date.localeCompare(b.date)),
    [planning, todayStr],
  );

  const nextAssign   = upcoming[0] ?? null;
  const pendingCount = upcoming.filter(a => a.confirmed !== '1').length;

  // Prochain dimanche : le mien si je suis programmé, sinon celui de l'équipe.
  const nextSunday: Sunday | null = useMemo(() => {
    const sundays = fullPlan as Sunday[];
    if (nextAssign) return sundays.find(s => s.date === nextAssign.date) ?? null;
    return sundays.filter(s => s.date >= todayStr).sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;
  }, [fullPlan, nextAssign, todayStr]);

  // ── Chiffres de l'équipe (dimanches à venir) ────────────────────────────────
  const equipe = useMemo(() => {
    const aVenir = (fullPlan as Sunday[]).filter(s => s.date >= todayStr);
    let affectations = 0;
    let confirmees = 0;
    let sansDirigeant = 0;
    const membres = new Set<string>();
    for (const s of aVenir) {
      if (!s.dir_first) sansDirigeant++;
      const personnes = Object.values(s.assignments ?? {}).flat();
      affectations += personnes.length;
      confirmees += personnes.filter(p => p.confirmed === '1').length;
      personnes.forEach(p => membres.add(p.user_id));
    }
    return {
      dimanches: aVenir.length,
      tauxConfirmation: affectations > 0 ? Math.round((confirmees / affectations) * 100) : 0,
      affectations, confirmees, sansDirigeant, membres: membres.size,
    };
  }, [fullPlan, todayStr]);

  if (!user) return null;

  const upcomingEvents = events
    .filter(e => e.date >= todayStr)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 4);

  // Seule l'initiale prend une capitale : en français, le mois reste en minuscules.
  const jour = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const aujourdhui = jour.charAt(0).toUpperCase() + jour.slice(1);

  const chiffres = [
    { label: 'Dimanches planifiés', valeur: `${equipe.dimanches}`, contexte: 'à venir' },
    { label: 'Confirmations', valeur: `${equipe.tauxConfirmation} %`, contexte: `${equipe.confirmees} sur ${equipe.affectations} affectations` },
    {
      label: 'Sans dirigeant', valeur: `${equipe.sansDirigeant}`,
      contexte: equipe.sansDirigeant > 0 ? `${equipe.sansDirigeant > 1 ? 'dimanches' : 'dimanche'} à pourvoir` : 'tous les dimanches sont pourvus',
      alerte: equipe.sansDirigeant > 0,
    },
    { label: 'Membres programmés', valeur: `${equipe.membres}`, contexte: 'sur les dimanches à venir' },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-8">

      {/* ── En-tête : le jour, la personne, l'action qui attend ─────────────── */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold leading-tight text-foreground">{aujourdhui}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {user.first_name} {user.last_name} · {getRoleLabel(user.role)}
          </p>
        </div>
        {pendingCount > 0 && (
          <Link
            to="/mon-planning"
            className="inline-flex h-10 items-center gap-2 rounded-md border border-border bg-card px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Clock size={16} strokeWidth={1.75} className="text-amber-600 dark:text-amber-400" aria-hidden />
            {pluriel(pendingCount, 'service')} à confirmer
            <ArrowRight size={16} strokeWidth={1.75} className="text-muted-foreground" aria-hidden />
          </Link>
        )}
      </header>

      {/* ── La pièce forte ─────────────────────────────────────────────────── */}
      <FeuilleDuDimanche
        service={nextSunday}
        monPoste={nextAssign && nextSunday && nextAssign.date === nextSunday.date ? nextAssign.role : null}
        maReponse={nextAssign?.confirmed}
        chargement={lPlan || lFull}
      />

      {/* ── Chiffres de l'équipe ───────────────────────────────────────────── */}
      <section aria-labelledby="chiffres-titre">
        <div className="mb-3 flex items-baseline justify-between gap-4">
          <h2 id="chiffres-titre" className="text-sm font-medium text-foreground">Planning de l'équipe</h2>
          <Link to="/planning-gestion" className="inline-flex items-center gap-0.5 rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground">
            Gérer le planning<ChevronRight size={16} strokeWidth={1.75} aria-hidden />
          </Link>
        </div>
        <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-4">
          {chiffres.map((c, i) => (
            <div
              key={c.label}
              className={`p-5 ${i % 2 === 1 ? 'border-l border-border' : ''} ${i >= 2 ? 'border-t border-border lg:border-t-0' : ''} ${i === 2 ? 'lg:border-l' : ''}`}
            >
              <p className="text-sm text-muted-foreground">{c.label}</p>
              <p className="mt-2 text-3xl font-medium leading-none tabular-nums text-foreground">
                {lFull ? <span className="text-muted-foreground">—</span> : c.valeur}
              </p>
              <p className={`mt-2 text-xs ${c.alerte ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground'}`}>{c.contexte}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-5">

        {/* ── Mes prochains services ───────────────────────────────────────── */}
        <section aria-labelledby="mes-services-titre" className="overflow-hidden rounded-xl border border-border bg-card lg:col-span-3">
          <EnTeteCarte titre="Mes prochains services" id="mes-services-titre" lien="/mon-planning" />
          {upcoming.length === 0 && !loading ? (
            <p className="px-5 py-12 text-center text-sm text-muted-foreground">Aucun service à venir</p>
          ) : (
            <ul className="divide-y divide-border">
              {upcoming.slice(0, 7).map(a => {
                const confirme = a.confirmed === '1';
                const decline = a.confirmed === '0';
                return (
                  <li key={`${a.sunday_id}-${a.role}`}>
                    <Link to="/mon-planning" className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-muted/50">
                      <div className="w-10 shrink-0 text-center leading-tight">
                        <p className="text-xs text-muted-foreground">{jourSemaine(a.date)}</p>
                        <p className="text-lg font-medium tabular-nums text-foreground">{jourDuMois(a.date)}</p>
                        <p className="text-xs text-muted-foreground">{moisCourt(a.date)}</p>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">{a.role}</p>
                        <p className="text-xs text-muted-foreground">{echeance(a.date)}</p>
                      </div>
                      <span className={`inline-flex shrink-0 items-center gap-1.5 text-xs ${
                        confirme ? 'text-emerald-700 dark:text-emerald-400'
                          : decline ? 'text-destructive'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}>
                        {confirme ? <Check size={14} strokeWidth={2} aria-hidden /> : <Clock size={14} strokeWidth={1.75} aria-hidden />}
                        {confirme ? 'Confirmé' : decline ? 'Ne peut plus' : 'En attente'}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="flex flex-col gap-6 lg:col-span-2">

          {/* ── Événements ─────────────────────────────────────────────────── */}
          <section aria-labelledby="evenements-titre" className="overflow-hidden rounded-xl border border-border bg-card">
            <EnTeteCarte titre="Événements" id="evenements-titre" lien="/evenements" />
            {upcomingEvents.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Aucun événement à venir</p>
            ) : (
              <ul className="divide-y divide-border">
                {upcomingEvents.map(ev => (
                  <li key={ev.id}>
                    <Link to="/evenements" className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-muted/50">
                      <span className="w-10 shrink-0 text-center text-sm leading-tight">
                        <span className="block font-medium tabular-nums text-foreground">{jourDuMois(ev.date)}</span>
                        <span className="block text-xs text-muted-foreground">{moisCourt(ev.date)}</span>
                      </span>
                      <span className="flex-1 truncate text-sm text-foreground">{ev.title}</span>
                      <ChevronRight size={16} strokeWidth={1.75} className="shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* ── Accès rapide ───────────────────────────────────────────────── */}
          <nav aria-labelledby="acces-rapide-titre" className="overflow-hidden rounded-xl border border-border bg-card">
            <EnTeteCarte titre="Accès rapide" id="acces-rapide-titre" />
            <ul className="divide-y divide-border">
              {([
                { label: 'Mon planning', icon: CalendarDays, to: '/mon-planning' },
                { label: 'Mes absences', icon: CalendarCheck, to: '/mon-planning' },
                { label: 'Bibliothèque de chants', icon: Music, to: '/chants' },
                { label: 'Événements', icon: Calendar, to: '/evenements' },
              ] as const).map(item => (
                <li key={item.label}>
                  <Link to={item.to} className="flex h-11 items-center gap-3 px-5 text-sm text-foreground transition-colors hover:bg-muted/50">
                    <item.icon size={16} strokeWidth={1.75} className="text-muted-foreground" aria-hidden />
                    <span className="flex-1">{item.label}</span>
                    <ChevronRight size={16} strokeWidth={1.75} className="text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>

      {/* ── Bibliothèque : la tonalité, signature de Psalm ─────────────────── */}
      {songs.length > 0 && (
        <section aria-labelledby="bibliotheque-titre" className="overflow-hidden rounded-xl border border-border bg-card">
          <EnTeteCarte titre="Bibliothèque" id="bibliotheque-titre" lien="/chants" compte={pluriel(songs.length, 'chant')} />
          {/* `-mt-px` : la bordure haute de la première rangée se pose sur celle de l'en-tête. */}
          <ul className="-mt-px grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
            {songs.slice(0, 8).map(song => (
              <li key={song.id} className="border-t border-border sm:border-r sm:[&:nth-child(2n)]:border-r-0 lg:[&:nth-child(2n)]:border-r lg:[&:nth-child(4n)]:border-r-0">
                <Link to="/chants" className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/50">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">{song.title}</p>
                    <p className="truncate text-xs text-muted-foreground">{song.author || 'Auteur inconnu'}</p>
                  </div>
                  {song.key && <span className="tonalite" title="Tonalité">{song.key}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
