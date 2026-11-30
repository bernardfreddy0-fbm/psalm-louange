import { describe, it, expect } from 'vitest';

function isSecondSunday(dateStr: string): boolean {
  const day = new Date(dateStr).getDate();
  return day >= 8 && day <= 14;
}

function isYouthDirector(fullName: string, youthSet: Set<string>): boolean {
  return youthSet.has(fullName);
}

describe('isSecondSunday', () => {
  it('returns true for day 8', () => {
    expect(isSecondSunday('2026-03-08')).toBe(true);
  });
  it('returns true for day 14', () => {
    expect(isSecondSunday('2026-03-14')).toBe(true);
  });
  it('returns false for day 7', () => {
    expect(isSecondSunday('2026-03-07')).toBe(false);
  });
  it('returns false for day 15', () => {
    expect(isSecondSunday('2026-03-15')).toBe(false);
  });
  it('returns true for 2026-04-13 (2ème dimanche d\'avril)', () => {
    expect(isSecondSunday('2026-04-13')).toBe(true);
  });
});

describe('isYouthDirector', () => {
  const youthSet = new Set(['Laura Alcime', 'Eilyne Massillon']);
  it('returns true for youth director', () => {
    expect(isYouthDirector('Laura Alcime', youthSet)).toBe(true);
  });
  it('returns false for non-youth director', () => {
    expect(isYouthDirector('Jean Dupont', youthSet)).toBe(false);
  });
});
