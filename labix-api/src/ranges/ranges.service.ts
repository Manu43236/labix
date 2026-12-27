import { BadRequestException, Injectable } from '@nestjs/common';
import { Gender, PregnancyCondition, ReferenceRange } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ReferenceRangeInput, SetRangesDto } from './dto';

// Patient demographics used to pick the applicable range.
export interface Demographics {
  gender?: Gender | null;
  age?: number | null;
  pregnant?: boolean | null;
}

// A resolved, applied reference range (numbers for flagging + a display string).
export interface AppliedRange {
  refLow: number | null;
  refHigh: number | null;
  criticalLow: number | null;
  criticalHigh: number | null;
  refText: string | null;
  display: string | null; // e.g. "12 - 16", "< 6", "Negative"
}

// Legacy fallback carried on the parameter/master test when no range rows exist.
export interface LegacyRange {
  refLow?: number | null;
  refHigh?: number | null;
  refText?: string | null;
}

@Injectable()
export class RangesService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  // ---- Resolution + flagging (used by result entry, verification, report) ----

  // Does a row apply to this patient? ANY pregnancy always applies; PREGNANT /
  // NOT_PREGNANT only when the patient's status is recorded and matches.
  private matches(r: ReferenceRange, d: Demographics): boolean {
    if (r.gender && d.gender && r.gender !== d.gender) return false;
    if (r.gender && !d.gender) return false;
    const age = d.age ?? null;
    if (r.ageMin != null && (age == null || age < r.ageMin)) return false;
    if (r.ageMax != null && (age == null || age > r.ageMax)) return false;
    if (r.pregnancy === PregnancyCondition.PREGNANT && d.pregnant !== true) return false;
    if (r.pregnancy === PregnancyCondition.NOT_PREGNANT && d.pregnant !== false) return false;
    return true;
  }

  // More-specific rows win: gender + age-window + pregnancy each add weight. The
  // all-any row (no gender, open age, ANY) scores 0 and acts as the fallback.
  private specificity(r: ReferenceRange): number {
    let s = 0;
    if (r.gender) s += 4;
    if (r.ageMin != null || r.ageMax != null) s += 2;
    if (r.pregnancy !== PregnancyCondition.ANY) s += 1;
    return s;
  }

  private display(refLow: number | null, refHigh: number | null, refText: string | null): string | null {
    if (refText) return refText;
    if (refLow != null && refHigh != null) return `${refLow} - ${refHigh}`;
    if (refLow != null) return `> ${refLow}`;
    if (refHigh != null) return `< ${refHigh}`;
    return null;
  }

  private toApplied(r: ReferenceRange): AppliedRange {
    return {
      refLow: r.refLow,
      refHigh: r.refHigh,
      criticalLow: r.criticalLow,
      criticalHigh: r.criticalHigh,
      refText: r.refText,
      display: this.display(r.refLow, r.refHigh, r.refText),
    };
  }

  private legacyApplied(legacy?: LegacyRange): AppliedRange {
    const refLow = legacy?.refLow ?? null;
    const refHigh = legacy?.refHigh ?? null;
    const refText = legacy?.refText ?? null;
    return { refLow, refHigh, criticalLow: null, criticalHigh: null, refText, display: this.display(refLow, refHigh, refText) };
  }

  // Pick the best range for a patient from a candidate list; fall back to legacy
  // numeric range when no rows exist (back-compat with pre-range tests).
  pick(rows: ReferenceRange[], d: Demographics, legacy?: LegacyRange): AppliedRange {
    const applicable = rows.filter((r) => this.matches(r, d));
    if (applicable.length === 0) {
      // No demographic match; if any rows exist at all use the most general one.
      if (rows.length) {
        const general = [...rows].sort((a, b) => this.specificity(a) - this.specificity(b) || a.sortOrder - b.sortOrder)[0];
        return this.toApplied(general);
      }
      return this.legacyApplied(legacy);
    }
    const best = applicable.sort((a, b) => this.specificity(b) - this.specificity(a) || a.sortOrder - b.sortOrder)[0];
    return this.toApplied(best);
  }

  // H/L/N + critical HH/LL for a value against an applied range. Non-numeric
  // values (or no numeric bounds) return null — never a false flag.
  flagFor(value: string | null | undefined, range: AppliedRange): string | null {
    if (value == null) return null;
    const n = Number(String(value).trim());
    if (!Number.isFinite(n) || String(value).trim() === '') return null;
    if (range.criticalLow != null && n < range.criticalLow) return 'LL';
    if (range.criticalHigh != null && n > range.criticalHigh) return 'HH';
    if (range.refLow != null && n < range.refLow) return 'L';
    if (range.refHigh != null && n > range.refHigh) return 'H';
    if (range.refLow == null && range.refHigh == null) return null; // nothing to compare
    return 'N';
  }

  isAbnormal(flag: string | null): boolean {
    return flag === 'H' || flag === 'L' || flag === 'HH' || flag === 'LL';
  }

  isCritical(flag: string | null): boolean {
    return flag === 'HH' || flag === 'LL';
  }

  // Resolve + flag in one call for a parameter (uses its range rows + legacy).
  async applyForParameter(parameterId: string, value: string | null, d: Demographics, legacy?: LegacyRange) {
    const rows = await this.prisma.referenceRange.findMany({ where: { parameterId }, orderBy: { sortOrder: 'asc' } });
    const range = this.pick(rows, d, legacy);
    return { range, flag: this.flagFor(value, range) };
  }

  // Resolve + flag for a single-value master test.
  async applyForMasterTest(masterTestId: string, value: string | null, d: Demographics, legacy?: LegacyRange) {
    const rows = await this.prisma.referenceRange.findMany({ where: { masterTestId }, orderBy: { sortOrder: 'asc' } });
    const range = this.pick(rows, d, legacy);
    return { range, flag: this.flagFor(value, range) };
  }

  // ---- CRUD ----

  list(parameterId?: string, masterTestId?: string) {
    if (!parameterId && !masterTestId) throw new BadRequestException('parameterId or masterTestId required');
    return this.prisma.referenceRange.findMany({
      where: parameterId ? { parameterId } : { masterTestId },
      orderBy: { sortOrder: 'asc' },
    });
  }

  private validate(rows: ReferenceRangeInput[]): void {
    rows.forEach((r, i) => {
      const where = `Row ${i + 1}`;
      if (r.refLow != null && r.refHigh != null && r.refLow >= r.refHigh) throw new BadRequestException(`${where}: reference low must be less than high`);
      if (r.ageMin != null && r.ageMax != null && r.ageMin > r.ageMax) throw new BadRequestException(`${where}: age-from must not exceed age-to`);
      // Critical bounds must sit outside the reference range where both set.
      if (r.criticalLow != null && r.refLow != null && r.criticalLow > r.refLow) throw new BadRequestException(`${where}: critical low must be below reference low`);
      if (r.criticalHigh != null && r.refHigh != null && r.criticalHigh < r.refHigh) throw new BadRequestException(`${where}: critical high must be above reference high`);
      if (r.criticalLow != null && r.criticalHigh != null && r.criticalLow >= r.criticalHigh) throw new BadRequestException(`${where}: critical low must be less than critical high`);
    });
  }

  // Replace all ranges for one target atomically.
  async replace(dto: SetRangesDto, actorId: string, tenantId: string | null) {
    if (!dto.parameterId && !dto.masterTestId) throw new BadRequestException('parameterId or masterTestId required');
    this.validate(dto.ranges);
    const target = dto.parameterId ? { parameterId: dto.parameterId } : { masterTestId: dto.masterTestId! };
    await this.prisma.$transaction(async (tx) => {
      await tx.referenceRange.deleteMany({ where: target });
      if (dto.ranges.length) {
        await tx.referenceRange.createMany({
          data: dto.ranges.map((r, i) => ({
            ...target,
            gender: r.gender ?? null,
            ageMin: r.ageMin ?? null,
            ageMax: r.ageMax ?? null,
            pregnancy: r.pregnancy ?? PregnancyCondition.ANY,
            refLow: r.refLow ?? null,
            refHigh: r.refHigh ?? null,
            criticalLow: r.criticalLow ?? null,
            criticalHigh: r.criticalHigh ?? null,
            refText: r.refText?.trim() || null,
            sortOrder: i,
          })),
        });
      }
    });
    await this.audit.log({ userId: actorId, tenantId, action: 'REFRANGE_SET', entity: dto.parameterId ? 'TestParameter' : 'MasterTest', entityId: dto.parameterId ?? dto.masterTestId, meta: { count: dto.ranges.length } });
    return this.list(dto.parameterId, dto.masterTestId);
  }
}
