import type { PatientRelation } from '../domain/types';

// Relationship of a patient to the mobile-number holder (shared household numbers).
export const RELATION_OPTIONS: { value: PatientRelation; label: string }[] = [
  { value: 'SELF', label: 'Self' },
  { value: 'WIFE', label: 'Wife' },
  { value: 'HUSBAND', label: 'Husband' },
  { value: 'SON', label: 'Son' },
  { value: 'DAUGHTER', label: 'Daughter' },
  { value: 'FATHER', label: 'Father' },
  { value: 'MOTHER', label: 'Mother' },
  { value: 'OTHER', label: 'Other' },
];

export const relationLabel = (r?: PatientRelation | null): string =>
  RELATION_OPTIONS.find((o) => o.value === r)?.label ?? 'Self';
