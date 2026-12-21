// Offline quality check for the built-in question bank: validation, duplicate keys,
// duplicate questions, translation completeness and a summary per category.
// Usage: npm run questions:check
import { existsSync } from 'node:fs';
import path from 'node:path';
import { canonicalizeQuestion, questionInputSchema, validateQuestion } from '../questions/validation';
import { loadSeedFiles } from './seed';
import { seedToInput } from './seedFormat';

const files = loadSeedFiles();
const keys = new Map<string, string>();
const texts = new Map<string, string>();
let problems = 0;
const rows: Array<Record<string, string | number>> = [];
const totals = { total: 0, MC: 0, TF: 0, TX: 0, NUM: 0, approved: 0, review: 0 };

for (const f of files) {
  const counts = { MC: 0, TF: 0, TX: 0, NUM: 0, E: 0, N: 0, H: 0, X: 0, approved: 0 };
  for (const q of f.questions) {
    totals.total++;
    if (keys.has(q.k)) {
      console.log(`DUPLICATE KEY ${q.k} (${f.category}, also in ${keys.get(q.k)})`);
      problems++;
    }
    keys.set(q.k, f.category);
    // Picture questions (e.g. flags) share their wording, so the image is part of what makes them unique.
    const norm = `${q.en.toLowerCase().replace(/\s+/g, ' ').trim()}|${q.img ?? ''}`;
    if (q.img?.startsWith('/') && !existsSync(path.join(process.cwd(), 'frontend/public', q.img))) {
      console.log(`MISSING IMAGE ${q.k}: frontend/public${q.img}`);
      problems++;
    }
    if (texts.has(norm)) {
      console.log(`DUPLICATE QUESTION ${q.k} = ${texts.get(norm)}: ${q.en}`);
      problems++;
    }
    texts.set(norm, q.k);
    try {
      const input = canonicalizeQuestion(questionInputSchema.parse(seedToInput(q, 1, f.status)));
      const v = validateQuestion(input);
      if (v.errors.length) {
        console.log(`INVALID ${q.k}: ${v.errors.join(' ')}`);
        problems++;
      }
      if (!v.msComplete) {
        console.log(`NO MALAY ${q.k}: ${v.warnings.join(' ')}`);
        problems++;
      }
      if (input.verificationStatus === 'APPROVED') {
        counts.approved++;
        totals.approved++;
      } else totals.review++;
    } catch (err) {
      console.log(`SCHEMA ${q.k}: ${String(err).slice(0, 300)}`);
      problems++;
    }
    counts[q.t]++;
    totals[q.t]++;
    counts[q.d]++;
  }
  rows.push({ category: f.category, total: f.questions.length, ...counts });
}
console.table(rows);
console.log(totals);
console.log(problems ? `${problems} problem(s) found` : 'All built-in questions are valid.');
process.exitCode = problems ? 1 : 0;
