import { describe, it, expect } from 'vitest';
import { computeOffset } from '../hooks/useNow';

describe('computeOffset', () => {
  it('returns serverNow - clientNow so client can align to server clock', () => {
    expect(computeOffset(1_000_500, 1_000_000)).toBe(500);
    expect(computeOffset(999_000, 1_000_000)).toBe(-1000);
  });
});
