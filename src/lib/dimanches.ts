/**
 * Repérer le dimanche courant ou à venir dans une liste de services.
 *
 * Extrait de `components/SundayCarousel.tsx` sans modification (règle
 * react-refresh : un fichier de composant ne doit exporter que des composants).
 */

import type { SundayBasic } from './api';

export function isPastSunday(dateStr: string): boolean {
  return new Date(dateStr + 'T23:59:59') < new Date();
}

export function isTodaySunday(dateStr: string): boolean {
  return new Date(dateStr + 'T00:00:00').toDateString() === new Date().toDateString();
}

export function getNextSundayId(sundays: SundayBasic[]): string | undefined {
  return sundays.find(s => !isPastSunday(s.date))?.id;
}
