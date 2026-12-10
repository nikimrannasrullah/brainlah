import { runSeed } from './seed';
import { prisma } from './prisma';

runSeed()
  .then((r) => {
    console.log(`Seed complete: ${r.created} created, ${r.updated} updated, ${r.invalid.length} invalid, ${r.total} total.`);
  })
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
