import { type Sunday } from '@/lib/api';
import { comparerNomsFr } from '@/lib/triNoms';
import { apiFetch } from '@/lib/apiClient';

// ── WhatsApp share ────────────────────────────────────────────────────────────

export const POLE_EMOJI: Record<string, string> = {
  dirigeant: '🎤', choriste: '🎵', piano: '🎹', batterie: '🥁',
  guitare_elec: '🎸', guitare_acou: '🎸', basse: '🎶',
  sonorisation: '🎛️', projection: '📽️', video: '🎥',
};

export const POLE_LABEL_WA: Record<string, string> = {
  dirigeant: 'Dirigeant', choriste: 'Choristes', piano: 'Piano',
  batterie: 'Batterie', guitare_elec: 'Guitare élec.', guitare_acou: 'Guitare acou.',
  basse: 'Basse', sonorisation: 'Sonorisation', projection: 'Projection', video: 'Vidéo',
};

export function buildWhatsAppMessage(s: Sunday): string {
  const date = new Date(s.date + 'T00:00:00').toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
  const title = s.is_jeunesse ? '🌟 Culte Jeunesse' : '✝️ Culte du Dimanche';

  const lines: string[] = [
    `${title}`,
    `📅 ${date.charAt(0).toUpperCase() + date.slice(1)}`,
    '',
  ];

  if (s.dir_first) {
    lines.push(`🎤 *Dirigeant :* ${s.dir_first} ${s.dir_last}`);
  }

  const poles = Object.entries(s.assignments ?? {}).filter(([, people]) => people.length > 0);
  poles
    .filter(([pole]) => pole !== 'dirigeant')
    .forEach(([pole, people]) => {
      const emoji = POLE_EMOJI[pole] ?? '🎵';
      const label = POLE_LABEL_WA[pole] ?? pole;
      // Même ordre que le kanban et le PDF : c'est la même liste.
      const names = people.map(p => p.first_name).sort(comparerNomsFr).join(', ');
      lines.push(`${emoji} *${label} :* ${names}`);
    });

  lines.push('');
  lines.push(`👉 Retrouve ton équipe sur : https://psalm.a-e-f.fr/communaute`);

  return lines.join('\n');
}

export function shareOnWhatsApp(s: Sunday) {
  const msg = buildWhatsAppMessage(s);
  window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
}

/**
 * Ouvre WhatsApp avec le message de disponibilité + le lien du tableau de
 * groupe, que le dirigeant colle dans SON groupe. Le lien porte un jeton signé
 * généré par le serveur (le secret ne sort jamais) ; on ne compose ici que
 * l'URL, avec l'origine du front.
 *
 * Lève si le serveur répond 503 (CONFIRM_LINK_SECRET non configuré) : l'appelant
 * affiche alors « fonctionnalité non activée ».
 */
export async function partagerDispoSurWhatsApp(s: Sunday): Promise<void> {
  const { token } = await apiFetch<{ token: string }>(`/planning/sunday/${s.id}/dispo-link`);
  const url = `${window.location.origin}/dispo/${token}`;
  const date = new Date(s.date + 'T00:00:00').toLocaleDateString('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long',
  });
  const titre = s.is_jeunesse ? '🌟 Culte Jeunesse' : '✝️ Culte du dimanche';
  const msg = [
    `${titre} — ${date.charAt(0).toUpperCase() + date.slice(1)}`,
    '',
    'Merci de confirmer ta présence en un clic 👇',
    url,
  ].join('\n');
  window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
}

/**
 * Le lien de disponibilité d'un ÉVÉNEMENT entier : un seul lien couvrant toutes
 * les sessions de la conférence, au lieu d'un lien par service (décision 5 du
 * contrat de conception).
 *
 * Même mécanique que `partagerDispoSurWhatsApp` — jeton signé par le serveur,
 * URL composée ici — mais sur `/planning/event/:id/dispo-link`, dont
 * l'expiration court depuis la FIN de l'événement.
 *
 * Renvoie l'URL pour que l'appelant puisse aussi la proposer à la copie : sur
 * un poste de bureau, coller le lien soi-même vaut mieux qu'un détour par
 * WhatsApp Web.
 */
export async function lienDispoEvenement(eventId: string | number): Promise<string> {
  const { token } = await apiFetch<{ token: string }>(`/planning/event/${eventId}/dispo-link`);
  return `${window.location.origin}/dispo/${token}`;
}

/** Message WhatsApp du lien d'événement — le texte que le dirigeant colle dans son groupe. */
export function messageDispoEvenement(titre: string, url: string): string {
  return [
    `📅 ${titre}`,
    '',
    'Merci d\'indiquer ta présence pour chaque session 👇',
    url,
  ].join('\n');
}

/** Ouvre WhatsApp avec le lien unique de l'événement. */
export async function partagerDispoEvenementSurWhatsApp(
  eventId: string | number,
  titre: string,
): Promise<void> {
  const url = await lienDispoEvenement(eventId);
  window.open(`https://wa.me/?text=${encodeURIComponent(messageDispoEvenement(titre, url))}`, '_blank');
}
