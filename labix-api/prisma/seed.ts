import { PrismaClient, Role, SampleType } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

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
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
