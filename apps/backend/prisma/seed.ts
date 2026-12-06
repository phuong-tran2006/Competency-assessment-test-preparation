import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import { seedConfig } from './lib/seed-config';
import { seedSystem } from './lib/seed-system';
import { auditAssessment } from './lib/audit-assessment';

async function main() {
  const config = seedConfig('demo');
  if (!process.env.DATABASE_URL) throw new Error('Cần DATABASE_URL cho database demo');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  try {
    const seed = await seedSystem(prisma, config);
    const audit = await auditAssessment(prisma);
    if (audit.issues.length) throw new Error('Seed audit thất bại: ' + audit.issues.join('; '));
    console.log(JSON.stringify({ status: 'PASS', seed, audit }, null, 2));
  } finally { await prisma.$disconnect(); await pool.end(); }
}
main().catch((error: Error) => { console.error(error.message); process.exitCode = 1; });
