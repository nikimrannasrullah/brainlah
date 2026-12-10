// Idempotent database initialisation: built-in categories, the first admin account,
// and the built-in question bank. Existing rows (including admin edits) are never overwritten
// unless SEED_OVERWRITE=true.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { hashPassword } from '../auth/passwords';
import { config } from '../config';
import { inputToData } from '../questions/adminService';
import { canonicalizeQuestion, questionInputSchema, validateQuestion } from '../questions/validation';
import { createLogger } from '../services/logger';
import { BUILT_IN_CATEGORIES } from './categories';
import { prisma } from './prisma';
import { seedToInput, type SeedFile } from './seedFormat';

const log = createLogger('seed');

export function seedDir(): string {
  const candidates = [
    process.env.SEED_DIR,
    path.resolve(process.cwd(), 'prisma/seed/questions'),
    path.resolve(__dirname, '../../../../prisma/seed/questions'),
    path.resolve(__dirname, '../../../../../prisma/seed/questions'),
  ].filter(Boolean) as string[];
  return candidates.find((p) => fs.existsSync(p)) ?? candidates[1];
}

export function loadSeedFiles(dir = seedDir()): SeedFile[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => {
      const data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as SeedFile;
      return data;
    });
}

export async function seedCategories() {
  for (let i = 0; i < BUILT_IN_CATEGORIES.length; i++) {
    const c = BUILT_IN_CATEGORIES[i];
    const existing = await prisma.category.findUnique({ where: { slug: c.slug } });
    if (!existing) await prisma.category.create({ data: { ...c, sortOrder: i * 10 } });
  }
}

export async function seedAdmin() {
  const count = await prisma.admin.count();
  if (count > 0) return;
  let password = config.adminPassword;
  let generated = false;
  if (!password) {
    password = crypto.randomBytes(9).toString('base64url');
    generated = true;
  }
  await prisma.admin.create({ data: { username: config.adminUsername, passwordHash: await hashPassword(password) } });
  if (generated) {
    log.warn('════════════════════════════════════════════════════════');
    log.warn(`Created admin account "${config.adminUsername}" with generated password: ${password}`);
    log.warn('Log in at /admin and change it, or set ADMIN_PASSWORD before first start.');
    log.warn('════════════════════════════════════════════════════════');
  } else {
    log.info(`Created admin account "${config.adminUsername}" from ADMIN_PASSWORD.`);
  }
}

export interface SeedReport {
  files: number;
  total: number;
  created: number;
  updated: number;
  invalid: Array<{ key: string; errors: string[] }>;
}

export async function seedQuestions(overwrite = process.env.SEED_OVERWRITE === 'true'): Promise<SeedReport> {
  const files = loadSeedFiles();
  const cats = await prisma.category.findMany();
  const bySlug = new Map(cats.map((c) => [c.slug, c.id]));
  const existing = new Set(
    (await prisma.question.findMany({ where: { seedKey: { not: null } }, select: { seedKey: true } })).map((q) => q.seedKey!),
  );
  const report: SeedReport = { files: files.length, total: 0, created: 0, updated: 0, invalid: [] };
  const toCreate: ReturnType<typeof inputToData>[] = [];
  const keys: string[] = [];

  for (const file of files) {
    const categoryId = bySlug.get(file.category);
    if (!categoryId) {
      log.warn(`Seed file references unknown category "${file.category}"`);
      continue;
    }
    for (const sq of file.questions) {
      report.total++;
      let input;
      try {
        input = canonicalizeQuestion(questionInputSchema.parse(seedToInput(sq, categoryId, file.status)));
      } catch (err) {
        report.invalid.push({ key: sq.k, errors: [String(err)] });
        continue;
      }
      const v = validateQuestion(input);
      if (v.errors.length) {
        report.invalid.push({ key: sq.k, errors: v.errors });
        continue;
      }
      const data = inputToData(input);
      if (existing.has(sq.k)) {
        if (overwrite) {
          await prisma.question.update({ where: { seedKey: sq.k }, data });
          report.updated++;
        }
        continue;
      }
      toCreate.push(data);
      keys.push(sq.k);
    }
  }
  // Batch inserts keep first start fast.
  for (let i = 0; i < toCreate.length; i += 200) {
    await prisma.question.createMany({ data: toCreate.slice(i, i + 200).map((d, j) => ({ ...d, seedKey: keys[i + j] })) });
  }
  report.created = toCreate.length;
  return report;
}

export async function runSeed() {
  await seedCategories();
  await seedAdmin();
  const report = await seedQuestions();
  if (report.created || report.updated)
    log.info(`Question bank: ${report.created} added, ${report.updated} updated (${report.total} built-in).`);
  for (const bad of report.invalid) log.warn(`Skipped invalid built-in question ${bad.key}: ${bad.errors.join(' ')}`);
  return report;
}
