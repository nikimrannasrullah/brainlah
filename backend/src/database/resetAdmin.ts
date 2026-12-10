// Usage: node dist/server/backend/src/database/resetAdmin.js <username> <new-password>
// Creates the admin account if it does not exist.
import { hashPassword, passwordProblem } from '../auth/passwords';
import { prisma } from './prisma';

async function main() {
  const [username, password] = process.argv.slice(2);
  if (!username || !password) {
    console.error('Usage: resetAdmin <username> <new-password>');
    process.exit(1);
  }
  const problem = passwordProblem(password);
  if (problem) {
    console.error(problem);
    process.exit(1);
  }
  const passwordHash = await hashPassword(password);
  await prisma.admin.upsert({ where: { username }, update: { passwordHash }, create: { username, passwordHash } });
  console.log(`Password for admin "${username}" has been set.`);
}

main().finally(() => prisma.$disconnect());
