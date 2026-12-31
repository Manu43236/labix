import { PrismaClient, Role, SampleType } from '@prisma/client';
// Default import: works under both CommonJS and the container's ESM ts-node
// (`import * as bcrypt` leaves .hash undefined when run via the ESM loader).
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

// Standard global container library (Super Admin owned, tenantId null). Labs
// enable/disable/override these and may add their own. Seeded idempotently by
// name. Cap colours are plain names — the UI renders a colour chip from them.
const CONTAINERS: Array<{
  name: string;
  category: string;
  sampleType: string;
  capColour: string;
  additive: string | null;
  volume: string | null;
  sterile: boolean;
}> = [
  { name: 'Red Serum Tube', category: 'Vacutainer', sampleType: 'SERUM', capColour: 'Red', additive: 'Clot activator', volume: '5 mL', sterile: false },
  { name: 'Gold SST Tube', category: 'Vacutainer', sampleType: 'SERUM', capColour: 'Gold', additive: 'Clot activator + gel separator', volume: '5 mL', sterile: false },
  { name: 'Purple EDTA Tube', category: 'Vacutainer', sampleType: 'BLOOD', capColour: 'Purple', additive: 'EDTA (K2/K3)', volume: '3 mL', sterile: false },
  { name: 'Grey Fluoride Tube', category: 'Vacutainer', sampleType: 'PLASMA', capColour: 'Grey', additive: 'Sodium fluoride / potassium oxalate', volume: '2 mL', sterile: false },
  { name: 'Light Blue Citrate Tube', category: 'Vacutainer', sampleType: 'PLASMA', capColour: 'Light Blue', additive: 'Sodium citrate (3.2%)', volume: '2.7 mL', sterile: false },
  { name: 'Green Heparin Tube', category: 'Vacutainer', sampleType: 'PLASMA', capColour: 'Green', additive: 'Lithium / sodium heparin', volume: '4 mL', sterile: false },
  { name: 'Urine Sterile Container', category: 'Container', sampleType: 'URINE', capColour: 'Yellow', additive: null, volume: '60 mL', sterile: true },
  { name: 'Urine Non-sterile Container', category: 'Container', sampleType: 'URINE', capColour: 'White', additive: null, volume: '60 mL', sterile: false },
  { name: 'Sputum Container', category: 'Container', sampleType: 'SPUTUM', capColour: 'White', additive: null, volume: '30 mL', sterile: true },
  { name: 'Stool Container', category: 'Container', sampleType: 'STOOL', capColour: 'White', additive: null, volume: '30 mL', sterile: false },
  { name: 'Semen Container', category: 'Container', sampleType: 'SEMEN', capColour: 'White', additive: null, volume: '60 mL', sterile: true },
  { name: 'Swab', category: 'Swab', sampleType: 'SWAB', capColour: 'White', additive: 'Transport medium', volume: null, sterile: true },
  { name: 'Blood Culture Bottle', category: 'Culture', sampleType: 'BLOOD', capColour: 'Blue', additive: 'Culture broth', volume: '10 mL', sterile: true },
];

// Which standard container is the default for a seeded library test, by test code.
// Anything not listed falls back to a by-sample-type default below.
const TEST_DEFAULT_CONTAINER: Record<string, string> = {
  CBC: 'Purple EDTA Tube',
  HB: 'Purple EDTA Tube',
  ESR: 'Purple EDTA Tube',
  PLT: 'Purple EDTA Tube',
  FBS: 'Grey Fluoride Tube',
  PPBS: 'Grey Fluoride Tube',
  HBA1C: 'Purple EDTA Tube',
};

// Default container per sample type (fallback when the test code isn't mapped).
const SAMPLE_TYPE_DEFAULT_CONTAINER: Record<string, string> = {
  SERUM: 'Red Serum Tube',
  BLOOD: 'Purple EDTA Tube',
  PLASMA: 'Grey Fluoride Tube',
  URINE: 'Urine Non-sterile Container',
  STOOL: 'Stool Container',
  SEMEN: 'Semen Container',
  SWAB: 'Swab',
  OTHER: 'Red Serum Tube',
};

// A handful of common units so the catalogue unit picker is never empty.
const UNITS = ['g/dL', 'mg/dL', '%', 'mm/hr', '10^3/uL', '10^6/uL', 'fL', 'pg', 'uIU/mL', 'ng/dL', 'ug/dL', 'mg/L', 'IU/L', 'U/L', 'ng/mL', 'pg/mL', 'cells/uL', 'mEq/L'];

// Starter shared master library — labs enable/price these per tenant.
const LIBRARY: Record<string, Array<Partial<{ code: string; name: string; sample: SampleType; unit: string; low: number; high: number; rangeText: string; method: string; price: number }>>> = {
  Hematology: [
    { code: 'CBC', name: 'Complete Blood Count', sample: SampleType.BLOOD, method: 'Automated', price: 30000 },
    { code: 'HB', name: 'Hemoglobin', sample: SampleType.BLOOD, unit: 'g/dL', low: 12, high: 16, price: 10000 },
    { code: 'ESR', name: 'ESR', sample: SampleType.BLOOD, unit: 'mm/hr', low: 0, high: 20, price: 8000 },
    { code: 'PLT', name: 'Platelet Count', sample: SampleType.BLOOD, unit: '10^3/uL', low: 150, high: 450, price: 12000 },
  ],
  Biochemistry: [
    { code: 'FBS', name: 'Fasting Blood Sugar', sample: SampleType.SERUM, unit: 'mg/dL', low: 70, high: 100, price: 9000 },
    { code: 'PPBS', name: 'Post Prandial Blood Sugar', sample: SampleType.SERUM, unit: 'mg/dL', low: 70, high: 140, price: 9000 },
    { code: 'HBA1C', name: 'HbA1c', sample: SampleType.BLOOD, unit: '%', low: 4, high: 5.6, price: 45000 },
    { code: 'LFT', name: 'Liver Function Test', sample: SampleType.SERUM, method: 'Spectrophotometry', price: 60000 },
    { code: 'KFT', name: 'Kidney Function Test', sample: SampleType.SERUM, method: 'Spectrophotometry', price: 60000 },
    { code: 'LIPID', name: 'Lipid Profile', sample: SampleType.SERUM, method: 'Spectrophotometry', price: 55000 },
    { code: 'CREAT', name: 'Serum Creatinine', sample: SampleType.SERUM, unit: 'mg/dL', low: 0.6, high: 1.3, price: 15000 },
  ],
  Thyroid: [
    { code: 'TSH', name: 'TSH', sample: SampleType.SERUM, unit: 'uIU/mL', low: 0.4, high: 4.0, price: 25000 },
    { code: 'T3', name: 'Total T3', sample: SampleType.SERUM, unit: 'ng/dL', low: 80, high: 200, price: 20000 },
    { code: 'T4', name: 'Total T4', sample: SampleType.SERUM, unit: 'ug/dL', low: 5, high: 12, price: 20000 },
  ],
  'Clinical Pathology': [
    { code: 'URINE', name: 'Urine Routine', sample: SampleType.URINE, method: 'Microscopy', price: 10000 },
    { code: 'STOOL', name: 'Stool Routine', sample: SampleType.STOOL, method: 'Microscopy', price: 10000 },
  ],
  Serology: [
    { code: 'WIDAL', name: 'Widal Test', sample: SampleType.SERUM, rangeText: 'Non-reactive', price: 18000 },
    { code: 'CRP', name: 'C-Reactive Protein', sample: SampleType.SERUM, unit: 'mg/L', low: 0, high: 6, price: 30000 },
    { code: 'DENGUE', name: 'Dengue NS1/IgG/IgM', sample: SampleType.SERUM, rangeText: 'Negative', price: 70000 },
  ],
};

// CBC component parameters with units + numeric reference ranges. Seeded onto
// the global CBC master test so result entry shows one row per component and the
// report prints each value with its unit and reference range.
const CBC_PARAMETERS: Array<{ name: string; unit: string; low?: number; high?: number }> = [
  { name: 'Hemoglobin', unit: 'g/dL', low: 12, high: 16 },
  { name: 'Total WBC Count', unit: '10^3/uL', low: 4, high: 11 },
  { name: 'RBC Count', unit: '10^6/uL', low: 4.5, high: 5.9 },
  { name: 'Platelet Count', unit: '10^3/uL', low: 150, high: 450 },
  { name: 'Hematocrit (PCV)', unit: '%', low: 40, high: 50 },
  { name: 'MCV', unit: 'fL', low: 80, high: 100 },
  { name: 'MCH', unit: 'pg', low: 27, high: 33 },
  { name: 'MCHC', unit: 'g/dL', low: 32, high: 36 },
  { name: 'Neutrophils', unit: '%', low: 40, high: 75 },
  { name: 'Lymphocytes', unit: '%', low: 20, high: 45 },
  { name: 'Monocytes', unit: '%', low: 2, high: 10 },
  { name: 'Eosinophils', unit: '%', low: 1, high: 6 },
  { name: 'Basophils', unit: '%', low: 0, high: 1 },
];

async function main() {
  const email = process.env.SUPER_ADMIN_EMAIL ?? 'admin@labix.in';
  const password = process.env.SUPER_ADMIN_PASSWORD ?? 'labix@123';
  // Super Admin signs in via the reserved all-zero lab code + mobile + PIN.
  const mobile = process.env.SUPER_ADMIN_MOBILE;
  const pin = process.env.SUPER_ADMIN_PIN;

  const passwordHash = await bcrypt.hash(password, 10);
  const pinHash = pin ? await bcrypt.hash(pin, 10) : undefined;
  await prisma.user.upsert({
    where: { email },
    update: { passwordHash, active: true, ...(mobile ? { mobile } : {}), ...(pinHash ? { pinHash } : {}) },
    create: {
      name: 'Super Admin',
      role: Role.SUPER_ADMIN,
      email,
      passwordHash,
      ...(mobile ? { mobile } : {}),
      ...(pinHash ? { pinHash } : {}),
    },
  });
  console.log(`✔ Super Admin ready: ${email}${mobile ? ' (platform login configured)' : ''}`);

  for (const [categoryName, tests] of Object.entries(LIBRARY)) {
    const category = (await prisma.testCategory.findFirst({ where: { name: categoryName, tenantId: null } })) ?? (await prisma.testCategory.create({ data: { name: categoryName } }));
    for (const t of tests) {
      const existingTest = await prisma.masterTest.findFirst({ where: { code: t.code!, tenantId: null } }); if (!existingTest) await prisma.masterTest.create({ data: {
          code: t.code!,
          name: t.name!,
          categoryId: category.id,
          sampleType: t.sample ?? SampleType.BLOOD,
          unit: t.unit ?? null,
          refRangeLow: t.low ?? null,
          refRangeHigh: t.high ?? null,
          refRangeText: t.rangeText ?? null,
          method: t.method ?? null,
          basePrice: t.price ?? 0,
        } });
    }
  }
  console.log('✔ Master test library seeded');

  // CBC structured components (idempotent): add the component parameters to the
  // global CBC test if it has none yet. Existing single-value CBC orders are
  // unaffected (results are snapshotted per item at entry time).
  const cbc = await prisma.masterTest.findFirst({ where: { code: 'CBC', tenantId: null } });
  if (cbc) {
    const have = await prisma.testParameter.count({ where: { masterTestId: cbc.id } });
    if (have === 0) {
      for (let i = 0; i < CBC_PARAMETERS.length; i++) {
        const p = CBC_PARAMETERS[i];
        await prisma.testParameter.create({
          data: {
            masterTestId: cbc.id,
            name: p.name,
            unit: p.unit,
            resultType: 'NUMBER',
            refLow: p.low ?? null,
            refHigh: p.high ?? null,
            sortOrder: i,
          },
        });
      }
      console.log(`✔ CBC structured with ${CBC_PARAMETERS.length} components`);
    }
  }

  // Standard container library (global). Idempotent by (tenantId null, name).
  const containerByName = new Map<string, string>();
  for (const c of CONTAINERS) {
    const existing = await prisma.container.findFirst({ where: { name: c.name, tenantId: null } });
    const row = existing ?? (await prisma.container.create({ data: { ...c } }));
    containerByName.set(c.name, row.id);
  }
  console.log('✔ Standard container library seeded');

  // Default container mapping for global library tests (only when none exists).
  const libraryTests = await prisma.masterTest.findMany({ where: { tenantId: null }, select: { id: true, code: true, sampleType: true } });
  for (const t of libraryTests) {
    const already = await prisma.masterTestContainer.count({ where: { masterTestId: t.id } });
    if (already > 0) continue;
    const name = TEST_DEFAULT_CONTAINER[t.code] ?? SAMPLE_TYPE_DEFAULT_CONTAINER[t.sampleType] ?? 'Red Serum Tube';
    const containerId = containerByName.get(name);
    if (!containerId) continue;
    await prisma.masterTestContainer.create({ data: { masterTestId: t.id, containerId, isDefault: true } });
  }
  console.log('✔ Default containers mapped to library tests');

  // Global units master. Also fold in any legacy free-text units already on
  // master tests so the catalogue dropdown can match them (item 3 migration).
  const legacyUnits = (await prisma.masterTest.findMany({ where: { unit: { not: null } }, select: { unit: true }, distinct: ['unit'] }))
    .map((r) => r.unit)
    .filter((u): u is string => !!u && u.trim().length > 0);
  for (const name of Array.from(new Set([...UNITS, ...legacyUnits]))) {
    const existing = await prisma.unit.findFirst({ where: { name, tenantId: null } });
    if (!existing) await prisma.unit.create({ data: { name } });
  }
  console.log('✔ Units master seeded');
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
