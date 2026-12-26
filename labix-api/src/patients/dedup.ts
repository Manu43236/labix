// Soft duplicate detection for patients sharing a mobile number. A likely
// duplicate is the same normalised name + same gender + age within ±2 years.
// This never hard-blocks; the caller offers "use existing" vs "create anyway".

export const AGE_TOLERANCE = 2;

export interface DedupCandidate {
  name: string;
  gender: string;
  age: number;
}

export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

// Returns the first existing member that looks like the same person, or undefined.
export function findLikelyDuplicate<T extends DedupCandidate>(
  members: T[],
  candidate: DedupCandidate,
): T | undefined {
  const name = normalizeName(candidate.name);
  return members.find(
    (m) =>
      normalizeName(m.name) === name &&
      m.gender === candidate.gender &&
      Math.abs(m.age - candidate.age) <= AGE_TOLERANCE,
  );
}
