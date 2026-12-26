import type { Patient } from '../domain/types';

// Mirror of the API's soft dedup (patients/dedup.ts): same normalised name +
// same gender + age within ±2 looks like the same person on a shared number.
export const normalizeName = (name: string): string => name.trim().toLowerCase().replace(/\s+/g, ' ');

export function findLikelyDuplicate(
  members: Patient[],
  candidate: { name: string; gender: string; age: number },
): Patient | undefined {
  const name = normalizeName(candidate.name);
  return members.find(
    (m) => normalizeName(m.name) === name && m.gender === candidate.gender && Math.abs(m.age - candidate.age) <= 2,
  );
}
