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
  retired: number;
  invalid: Array<{ key: string; errors: string[] }>;
}

/** Fields that come from the seed files. Status and the active flag are left to admins. */
const CONTENT_FIELDS = [
  'categoryId', 'questionType', 'difficulty', 'questionTextEn', 'questionTextMs', 'options', 'correctAnswer',
  'acceptedAnswers', 'numericTolerance', 'explanationEn', 'explanationMs', 'timeLimit', 'imageReference', 'sourceReference',
] as const;

export function contentHash(row: Record<string, unknown>): string {
  const picked = CONTENT_FIELDS.map((f) => [f, row[f] ?? null]);
  return crypto.createHash('sha256').update(JSON.stringify(picked)).digest('hex').slice(0, 32);
}

interface RetiredList {
  prefixes?: string[];
  keys?: string[];
}

function loadRetired(): RetiredList {
  const file = path.join(seedDir(), '..', 'retired.json');
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as RetiredList;
  } catch {
    return {};
  }
}

/**
 * Sync the built-in question bank.
 * - New built-ins are added.
 * - A built-in whose file content changed (text, answers, difficulty…) is updated, unless an admin
 *   has edited it since the last seed. Its status and active flag are kept, since those are admin
 *   decisions. SEED_OVERWRITE=true forces every field from the files.
 * - Built-ins listed in prisma/seed/retired.json are deleted.
 */
export async function seedQuestions(overwrite = process.env.SEED_OVERWRITE === 'true'): Promise<SeedReport> {
  const files = loadSeedFiles();
  const cats = await prisma.category.findMany();
  const bySlug = new Map(cats.map((c) => [c.slug, c.id]));
  const rows = await prisma.question.findMany({ where: { seedKey: { not: null } } });
  const existing = new Map(rows.map((r) => [r.seedKey!, r]));
  const report: SeedReport = { files: files.length, total: 0, created: 0, updated: 0, retired: 0, invalid: [] };
  const toCreate: Array<ReturnType<typeof inputToData> & { seedKey: string; seedHash: string }> = [];
  const fileKeys = new Set<string>();

  for (const file of files) {
    const categoryId = bySlug.get(file.category);
    if (!categoryId) {
      log.warn(`Seed file references unknown category "${file.category}"`);
      continue;
    }
    for (const sq of file.questions) {
      report.total++;
      fileKeys.add(sq.k);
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
      const hash = contentHash(data);
      const row = existing.get(sq.k);
      if (!row) {
        toCreate.push({ ...data, seedKey: sq.k, seedHash: hash });
        continue;
      }
      if (row.seedHash === hash) continue;
      // Rows from before seedHash existed count as unedited.
      const untouched = row.seedHash === null || contentHash(row) === row.seedHash;
      if (!untouched && !overwrite) continue;
      const { verificationStatus, verificationNote, isActive, ...content } = data;
      await prisma.question.update({
        where: { id: row.id },
        data: {
          ...content,
          seedHash: hash,
          ...(overwrite ? { verificationStatus, verificationNote, isActive } : {}),
        },
      });
      report.updated++;
    }
  }
  // Batch inserts keep first start fast.
  for (let i = 0; i < toCreate.length; i += 200) {
    await prisma.question.createMany({ data: toCreate.slice(i, i + 200) });
  }
  report.created = toCreate.length;

  const retired = loadRetired();
  const retiredKeys = rows
    .map((r) => r.seedKey!)
    .filter((k) => !fileKeys.has(k) && ((retired.keys ?? []).includes(k) || (retired.prefixes ?? []).some((p) => k.startsWith(p))));
  if (retiredKeys.length) {
    const res = await prisma.question.deleteMany({ where: { seedKey: { in: retiredKeys } } });
    report.retired = res.count;
  }
  return report;
}

export async function runSeed() {
  await seedCategories();
  await seedAdmin();
  const report = await seedQuestions();
  if (report.created || report.updated || report.retired)
    log.info(`Question bank: ${report.created} added, ${report.updated} updated, ${report.retired} retired (${report.total} built-in).`);
  for (const bad of report.invalid) log.warn(`Skipped invalid built-in question ${bad.key}: ${bad.errors.join(' ')}`);
  return report;
}
