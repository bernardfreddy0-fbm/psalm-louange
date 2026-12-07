import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { isPastSunday, isTodaySunday, getNextSundayId } from '../lib/dimanches';
import type { SundayBasic } from '../lib/api';

/**
 * Verrouille le repérage du dimanche courant : un dimanche n'est « passé »
 * qu'après 23 h 59 min 59 s de sa journée, et le prochain est le premier non passé.
 * L'horloge est figée (dimanche 2026-11-29, midi).
 */
const dim = (id: string, date: string) => ({ id, date }) as unknown as SundayBasic;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-29T12:00:00'));
});
afterEach(() => vi.useRealTimers());

describe('isPastSunday', () => {
  it('un dimanche d’hier est passé', () => {
    expect(isPastSunday('2026-11-22')).toBe(true);
  });

  it('aujourd’hui n’est pas encore passé', () => {
    expect(isPastSunday('2026-11-29')).toBe(false);
  });

  it('un dimanche futur n’est pas passé', () => {
    expect(isPastSunday('2026-12-06')).toBe(false);
  });
});

describe('isTodaySunday', () => {
  it('reconnaît la date du jour, et seulement elle', () => {
    expect(isTodaySunday('2026-11-29')).toBe(true);
    expect(isTodaySunday('2026-11-28')).toBe(false);
    expect(isTodaySunday('2026-11-30')).toBe(false);
  });
});

describe('getNextSundayId', () => {
  it('prend le dimanche du jour tant que la journée n’est pas finie', () => {
    const l = [dim('a', '2026-11-22'), dim('b', '2026-11-29'), dim('c', '2026-12-06')];
    expect(getNextSundayId(l)).toBe('b');
  });

  it('saute les dimanches passés', () => {
    expect(getNextSundayId([dim('a', '2026-11-15'), dim('c', '2026-12-06')])).toBe('c');
  });

  it('renvoie undefined quand tout est passé ou que la liste est vide', () => {
    expect(getNextSundayId([dim('a', '2026-11-15')])).toBeUndefined();
    expect(getNextSundayId([])).toBeUndefined();
  });
});
