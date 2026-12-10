// Generates prisma/seed/questions/mathematics.json.
// House rule (from the project owner): every maths question is ONE calculation with TWO numbers
// and ONE operator (+, −, × or ÷). No mixed operations, brackets, powers, roots, decimals or
// negative answers. Easy and Normal must be quick to do in your head; Hard and Expert just use
// bigger numbers. Every answer is computed here by code, so the arithmetic is verified.
// Run: node scripts/generate-math.mjs
import fs from 'node:fs';
import path from 'node:path';

// Small deterministic RNG so the file is reproducible.
let seed = 20261210;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));

const SYM = { '+': '+', '-': '−', '*': '×', '/': '÷' };
const calc = (a, op, b) => (op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : a / b);

// Number ranges per difficulty and operator. Division is built from a product so it is always exact.
const RANGES = {
  E: { '+': () => [int(2, 30), int(2, 30)], '-': () => { const a = int(10, 50); return [a, int(1, a - 1)]; }, '*': () => [int(2, 9), int(2, 9)], '/': () => { const b = int(2, 9), q = int(2, 9); return [b * q, b]; } },
  N: { '+': () => [int(15, 99), int(15, 99)], '-': () => { const a = int(40, 150); return [a, int(10, a - 5)]; }, '*': () => [int(6, 12), int(6, 12)], '/': () => { const b = int(3, 12), q = int(4, 12); return [b * q, b]; } },
  H: { '+': () => [int(120, 999), int(120, 999)], '-': () => { const a = int(300, 999); return [a, int(100, a - 50)]; }, '*': () => [int(13, 25), int(3, 9)], '/': () => { const b = int(4, 9), q = int(13, 60); return [b * q, b]; } },
  X: { '+': () => [int(1200, 9999), int(1200, 9999)], '-': () => { const a = int(2000, 9999); return [a, int(1000, a - 200)]; }, '*': () => [int(12, 49), int(12, 49)], '/': () => { const b = int(12, 25), q = int(12, 40); return [b * q, b]; } },
};
const TIME = { E: 15, N: 20, H: 30, X: 40 };
const OPS = ['+', '-', '*', '/'];
// Per difficulty and batch: 10 typed-number, 9 multiple choice, 6 true/false = 25 questions.
// Two batches give 50 per level. New batches are appended so existing keys keep their content.
const PLAN = [...Array(10).fill('NUM'), ...Array(9).fill('MC'), ...Array(6).fill('TF')];
const BATCHES = 2;

const seen = new Set();
function pair(d, op) {
  for (;;) {
    const [a, b] = RANGES[d][op]();
    const k = `${a}${op}${b}`;
    if (seen.has(k)) continue;
    seen.add(k);
    return [a, b];
  }
}

function wrongAnswers(a, op, b, v) {
  const near = op === '*' ? [v + a, v - a, v + b, v - b, v + 10, v - 10] : op === '/' ? [v + 1, v - 1, v + 2, v - 2, v * 2] : [v + 10, v - 10, v + 1, v - 1, v + 2, v - 2, ...(v >= 300 ? [v + 100, v - 100] : [])];
  const out = [];
  for (const w of near.sort(() => rnd() - 0.5)) if (w > 0 && w !== v && !out.includes(w)) out.push(w);
  return out.slice(0, 3);
}

const fmt = (x) => x.toLocaleString('en-US');
const out = [];
const counters = { E: 0, N: 0, H: 0, X: 0 };
for (let batch = 0; batch < BATCHES; batch++) for (const d of ['E', 'N', 'H', 'X']) {
  PLAN.forEach((type, i) => {
    const op = OPS[i % 4];
    const [a, b] = pair(d, op);
    const v = calc(a, op, b);
    if (!Number.isInteger(v) || v < 0) throw new Error(`bad ${a}${op}${b}`);
    const expr = `${fmt(a)} ${SYM[op]} ${fmt(b)}`;
    const k = `math-${d.toLowerCase()}${String(++counters[d]).padStart(2, '0')}`;
    const xe = `${expr} = ${fmt(v)}.`;
    const base = { k, d, tl: TIME[d], xe, xm: xe };
    if (type === 'NUM') {
      out.push({ ...base, t: 'NUM', en: `What is ${expr}?`, ms: `Berapakah ${expr}?`, a: v });
    } else if (type === 'MC') {
      const opts = [v, ...wrongAnswers(a, op, b, v)];
      // Rotate so the correct answer lands in a different slot each time.
      const shift = int(0, 3);
      const rotated = opts.map((_, j) => opts[(j + shift) % 4]);
      out.push({ ...base, t: 'MC', en: `What is ${expr}?`, ms: `Berapakah ${expr}?`, o: rotated.map((x) => [fmt(x), fmt(x)]), a: rotated.indexOf(v) });
    } else {
      const truth = i % 2 === 0;
      const shown = truth ? v : wrongAnswers(a, op, b, v)[0];
      out.push({ ...base, t: 'TF', en: `${expr} = ${fmt(shown)}`, ms: `${expr} = ${fmt(shown)}`, a: truth, xe: truth ? xe : `False: ${xe}`, xm: truth ? xe : `Palsu: ${xe}` });
    }
  });
}

const file = { category: 'mathematics', status: 'A', questions: out };
const target = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'prisma', 'seed', 'questions', 'mathematics.json');
fs.writeFileSync(target, JSON.stringify(file, null, 0).replace(/},{/g, '},\n{') + '\n');
console.log(`Wrote ${out.length} maths questions to ${target}`);
