import { findLikelyDuplicate, normalizeName } from './dedup';

const m = (name: string, gender: string, age: number) => ({ name, gender, age });

describe('patient dedup', () => {
  it('normalizes name (trim, lowercase, collapse spaces)', () => {
    expect(normalizeName('  Ramesh   Kumar ')).toBe('ramesh kumar');
  });

  it('flags same normalised name + same gender + age within ±2', () => {
    const members = [m('Sita Devi', 'FEMALE', 40)];
    expect(findLikelyDuplicate(members, m('sita devi', 'FEMALE', 42))).toBeDefined();
    expect(findLikelyDuplicate(members, m('SITA  DEVI', 'FEMALE', 38))).toBeDefined();
  });

  it('does NOT flag a different family member on the same number', () => {
    const members = [m('Ramesh Kumar', 'MALE', 45)];
    // wife — same number, different person
    expect(findLikelyDuplicate(members, m('Sita Devi', 'FEMALE', 40))).toBeUndefined();
    // same name but different gender
    expect(findLikelyDuplicate(members, m('Ramesh Kumar', 'FEMALE', 45))).toBeUndefined();
    // same name/gender but age beyond tolerance (father vs son)
    expect(findLikelyDuplicate(members, m('Ramesh Kumar', 'MALE', 70))).toBeUndefined();
  });

  it('returns undefined for an empty member list', () => {
    expect(findLikelyDuplicate([], m('Anyone', 'MALE', 30))).toBeUndefined();
  });
});
