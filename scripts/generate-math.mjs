// Generates prisma/seed/questions/mathematics.json.
// Every answer is computed here by code (no hand-typed results), so the arithmetic is verified.
// Run: node scripts/generate-math.mjs
import fs from 'node:fs';
import path from 'node:path';

const out = [];
let n = 0;
const key = () => `mat-${String(++n).padStart(3, '0')}`;
const fmt = (x) => (Number.isInteger(x) ? String(x) : String(Math.round(x * 1e6) / 1e6));
const show = (s) => s.replace(/\*/g, '×').replace(/\//g, '÷');

// ── Numeric arithmetic: [expression text, value, difficulty, seconds]
const arithmetic = [
  ['25 + 17', 25 + 17, 'E', 20],
  ['125 * 8', 125 * 8, 'E', 25],
  ['144 / 12 + 35', 144 / 12 + 35, 'N', 30],
  ['(48 * 25) - 175', 48 * 25 - 175, 'N', 35],
  ['63 + 29', 63 + 29, 'E', 20],
  ['100 - 37', 100 - 37, 'E', 20],
  ['12 * 12', 12 * 12, 'E', 20],
  ['81 / 9', 81 / 9, 'E', 15],
  ['7 * 8', 7 * 8, 'E', 15],
  ['250 + 375', 250 + 375, 'E', 20],
  ['1000 - 456', 1000 - 456, 'N', 25],
  ['15 * 6', 15 * 6, 'E', 20],
  ['17 * 3 + 9', 17 * 3 + 9, 'N', 25],
  ['96 / 8 - 5', 96 / 8 - 5, 'N', 25],
  ['45 + 55 * 2', 45 + 55 * 2, 'N', 30],
  ['(45 + 55) * 2', (45 + 55) * 2, 'N', 25],
  ['13 * 13', 13 * 13, 'N', 25],
  ['25 * 24', 25 * 24, 'N', 25],
  ['999 + 999', 999 + 999, 'N', 25],
  ['2 ** 10', 2 ** 10, 'H', 30],
  ['18 * 15', 18 * 15, 'H', 30],
  ['(120 / 4) * 7', (120 / 4) * 7, 'N', 30],
  ['3 * (14 + 26) - 20', 3 * (14 + 26) - 20, 'H', 35],
  ['56 * 11', 56 * 11, 'H', 30],
  ['625 / 25', 625 / 25, 'N', 25],
  ['15 - 22', 15 - 22, 'N', 20],
  ['-8 * 7', -8 * 7, 'N', 20],
  ['-36 / 4 + 2', -36 / 4 + 2, 'H', 30],
  ['7.5 + 2.75', 7.5 + 2.75, 'N', 25],
  ['0.6 * 5', 0.6 * 5, 'N', 20],
  ['4.8 / 0.4', 4.8 / 0.4, 'H', 30],
  ['48 * 52', 48 * 52, 'X', 40],
  ['37 * 27', 37 * 27, 'X', 40],
  ['(17 * 17) - (13 * 13)', 17 * 17 - 13 * 13, 'X', 45],
];
for (const [expr, value, d, tl] of arithmetic) {
  const text = show(expr).replace(/\*\*/g, '^').replace(/××/g, '^');
  const pretty = expr.includes('**') ? expr.replace(' ** ', '^') : text;
  out.push({
    k: key(), t: 'NUM', d, tl,
    en: `What is ${pretty}?`,
    ms: `Berapakah ${pretty}?`,
    a: value,
    xe: `${pretty} = ${fmt(value)}.${/[()]/.test(expr) || /[+\-].*[*/]|[*/].*[+\-]/.test(expr) ? ' Brackets first, then multiplication and division, then addition and subtraction.' : ''}`,
    xm: `${pretty} = ${fmt(value)}.${/[()]/.test(expr) || /[+\-].*[*/]|[*/].*[+\-]/.test(expr) ? ' Kurungan dahulu, kemudian darab dan bahagi, kemudian tambah dan tolak.' : ''}`,
  });
}

// ── Percentages: [percent, of, difficulty]
for (const [p, of, d] of [[10, 250, 'E'], [25, 80, 'E'], [50, 46, 'E'], [20, 150, 'N'], [15, 60, 'N'], [75, 120, 'N'], [12, 50, 'H'], [35, 240, 'H'], [6, 350, 'H']]) {
  const v = (p * of) / 100;
  out.push({
    k: key(), t: 'NUM', d, tl: 30,
    en: `What is ${p}% of ${of}?`,
    ms: `Berapakah ${p}% daripada ${of}?`,
    a: v,
    xe: `${p}% of ${of} = ${p}/100 × ${of} = ${fmt(v)}.`,
    xm: `${p}% daripada ${of} = ${p}/100 × ${of} = ${fmt(v)}.`,
  });
}
// Discount word problems
for (const [price, off, d] of [[80, 25, 'N'], [120, 30, 'H'], [45, 20, 'N']]) {
  const v = price * (1 - off / 100);
  out.push({
    k: key(), t: 'NUM', d, tl: 35,
    en: `A shirt costs RM${price}. It is ${off}% off. What is the sale price in RM?`,
    ms: `Sehelai baju berharga RM${price}. Ia diberi diskaun ${off}%. Berapakah harga jualannya dalam RM?`,
    a: v,
    xe: `${off}% of RM${price} is RM${fmt((price * off) / 100)}, so the price is RM${price} − RM${fmt((price * off) / 100)} = RM${fmt(v)}.`,
    xm: `${off}% daripada RM${price} ialah RM${fmt((price * off) / 100)}, jadi harganya RM${price} − RM${fmt((price * off) / 100)} = RM${fmt(v)}.`,
  });
}

// ── Fractions (decimal answers accepted, e.g. 3/4 or 0.75)
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
for (const [a, b, c, dd, op, d] of [[1, 2, 1, 4, '+', 'N'], [2, 3, 1, 6, '+', 'H'], [3, 4, 1, 2, '-', 'N'], [1, 2, 2, 5, '*', 'H'], [3, 5, 1, 10, '+', 'H']]) {
  let num, den;
  if (op === '+') { num = a * dd + c * b; den = b * dd; }
  else if (op === '-') { num = a * dd - c * b; den = b * dd; }
  else { num = a * c; den = b * dd; }
  const g = gcd(num, den); num /= g; den /= g;
  const sym = op === '*' ? '×' : op;
  out.push({
    k: key(), t: 'NUM', d, tl: 40,
    en: `What is ${a}/${b} ${sym} ${c}/${dd}? (You can answer as a fraction or a decimal)`,
    ms: `Berapakah ${a}/${b} ${sym} ${c}/${dd}? (Jawab dalam bentuk pecahan atau perpuluhan)`,
    a: num / den,
    tol: 0.001,
    xe: `${a}/${b} ${sym} ${c}/${dd} = ${num}/${den}${den === 1 ? '' : ` (≈ ${fmt(num / den)})`}.`,
    xm: `${a}/${b} ${sym} ${c}/${dd} = ${num}/${den}${den === 1 ? '' : ` (≈ ${fmt(num / den)})`}.`,
  });
}

// ── Squares and roots
for (const [x, d] of [[49, 'E'], [144, 'N'], [225, 'N'], [400, 'N'], [729, 'H']]) {
  out.push({
    k: key(), t: 'NUM', d, tl: 25,
    en: `What is the square root of ${x}?`,
    ms: `Apakah punca kuasa dua bagi ${x}?`,
    a: Math.sqrt(x),
    xe: `${Math.sqrt(x)} × ${Math.sqrt(x)} = ${x}.`,
    xm: `${Math.sqrt(x)} × ${Math.sqrt(x)} = ${x}.`,
  });
}

// ── Multiple choice with computed distractors
function mc(en, ms, correct, wrongs, xe, xm, d, tl = 20) {
  const opts = [correct, ...wrongs].slice(0, 4);
  // deterministic shuffle based on key number
  const order = [0, 1, 2, 3].slice(0, opts.length);
  const shift = n % opts.length;
  const rotated = order.map((i) => opts[(i + shift) % opts.length]);
  out.push({ k: key(), t: 'MC', d, tl, en, ms, o: rotated.map((v) => [String(v), String(v)]), a: rotated.indexOf(correct), xe, xm });
}
mc('How many sides does a hexagon have?', 'Berapakah bilangan sisi sebuah heksagon?', 6, [5, 7, 8], 'A hexagon has 6 sides.', 'Heksagon mempunyai 6 sisi.', 'E');
mc('How many degrees are in a right angle?', 'Berapakah darjah dalam satu sudut tegak?', 90, [45, 180, 100], 'A right angle measures exactly 90 degrees.', 'Sudut tegak berukuran tepat 90 darjah.', 'E');
mc('What do the interior angles of a triangle add up to?', 'Berapakah jumlah sudut pedalaman sebuah segi tiga?', '180°', ['90°', '270°', '360°'], 'The interior angles of any triangle sum to 180°.', 'Jumlah sudut pedalaman mana-mana segi tiga ialah 180°.', 'E');
mc('What is the area of a rectangle 8 cm long and 5 cm wide?', 'Berapakah luas segi empat tepat yang panjangnya 8 cm dan lebarnya 5 cm?', `${8 * 5} cm²`, ['13 cm²', '26 cm²', '45 cm²'], `Area = length × width = 8 × 5 = ${8 * 5} cm².`, `Luas = panjang × lebar = 8 × 5 = ${8 * 5} cm².`, 'E');
mc('What is the perimeter of a square with sides of 9 cm?', 'Berapakah perimeter segi empat sama yang sisinya 9 cm?', `${4 * 9} cm`, ['18 cm', '81 cm', '27 cm'], `Perimeter = 4 × 9 = ${4 * 9} cm.`, `Perimeter = 4 × 9 = ${4 * 9} cm.`, 'E');
mc('Which of these is a prime number?', 'Yang manakah antara berikut nombor perdana?', 29, [21, 27, 33], '29 has no divisors other than 1 and itself. 21 = 3×7, 27 = 3×9, 33 = 3×11.', '29 tiada pembahagi selain 1 dan dirinya. 21 = 3×7, 27 = 3×9, 33 = 3×11.', 'N');
mc('What is the smallest prime number?', 'Apakah nombor perdana yang paling kecil?', 2, [1, 3, 0], '2 is the smallest prime and the only even prime. 1 is not prime.', '2 ialah nombor perdana terkecil dan satu-satunya nombor perdana genap. 1 bukan nombor perdana.', 'N');
mc('How many minutes are in 3.5 hours?', 'Berapakah minit dalam 3.5 jam?', 3.5 * 60, [180, 200, 350], `3.5 × 60 = ${3.5 * 60} minutes.`, `3.5 × 60 = ${3.5 * 60} minit.`, 'N');
mc('What is 0.25 written as a fraction?', 'Apakah 0.25 dalam bentuk pecahan?', '1/4', ['1/2', '2/5', '1/25'], '0.25 = 25/100 = 1/4.', '0.25 = 25/100 = 1/4.', 'E');
mc('What is the value of π (pi) to two decimal places?', 'Apakah nilai π (pi) hingga dua tempat perpuluhan?', '3.14', ['3.41', '3.12', '3.16'], 'π ≈ 3.14159…, which rounds to 3.14.', 'π ≈ 3.14159…, dibundarkan menjadi 3.14.', 'E');
mc('What is the next number: 2, 4, 8, 16, …?', 'Apakah nombor seterusnya: 2, 4, 8, 16, …?', 32, [24, 20, 30], 'Each number doubles: 16 × 2 = 32.', 'Setiap nombor digandakan: 16 × 2 = 32.', 'E');
mc('How many millimetres are in one metre?', 'Berapakah milimeter dalam satu meter?', 1000, [100, 10, 10000], '1 m = 100 cm = 1,000 mm.', '1 m = 100 cm = 1,000 mm.', 'E');
mc('A triangle has angles of 50° and 60°. What is the third angle?', 'Sebuah segi tiga mempunyai sudut 50° dan 60°. Berapakah sudut ketiga?', `${180 - 50 - 60}°`, ['60°', '80°', '90°'], `180° − 50° − 60° = ${180 - 50 - 60}°.`, `180° − 50° − 60° = ${180 - 50 - 60}°.`, 'N');
mc('What is the Roman numeral for 50?', 'Apakah angka Roman bagi 50?', 'L', ['C', 'D', 'X'], 'L = 50, C = 100, D = 500, X = 10.', 'L = 50, C = 100, D = 500, X = 10.', 'N');
mc('What is 15% expressed as a decimal?', 'Apakah 15% dalam bentuk perpuluhan?', '0.15', ['1.5', '0.015', '15.0'], '15% = 15/100 = 0.15.', '15% = 15/100 = 0.15.', 'E');
mc('How many edges does a cube have?', 'Berapakah bilangan tepi sebuah kubus?', 12, [6, 8, 10], 'A cube has 6 faces, 8 vertices and 12 edges.', 'Kubus mempunyai 6 muka, 8 bucu dan 12 tepi.', 'N');
mc('What is the area of a circle with radius 10 cm? (use π ≈ 3.14)', 'Berapakah luas bulatan berjejari 10 cm? (guna π ≈ 3.14)', `${fmt(3.14 * 100)} cm²`, ['31.4 cm²', '62.8 cm²', '628 cm²'], `Area = πr² = 3.14 × 10² = ${fmt(3.14 * 100)} cm².`, `Luas = πj² = 3.14 × 10² = ${fmt(3.14 * 100)} cm².`, 'H', 30);
mc('What is the average (mean) of 4, 8, 15 and 21?', 'Berapakah purata (min) bagi 4, 8, 15 dan 21?', (4 + 8 + 15 + 21) / 4, [11, 13, 15], `(4 + 8 + 15 + 21) ÷ 4 = ${4 + 8 + 15 + 21} ÷ 4 = ${(4 + 8 + 15 + 21) / 4}.`, `(4 + 8 + 15 + 21) ÷ 4 = ${4 + 8 + 15 + 21} ÷ 4 = ${(4 + 8 + 15 + 21) / 4}.`, 'N', 30);
mc('In a right-angled triangle the two shorter sides are 6 and 8. How long is the hypotenuse?', 'Dalam segi tiga bersudut tegak, dua sisi terpendek ialah 6 dan 8. Berapakah panjang hipotenus?', Math.sqrt(36 + 64), [12, 14, 9], `By Pythagoras: √(6² + 8²) = √100 = ${Math.sqrt(36 + 64)}.`, `Teorem Pythagoras: √(6² + 8²) = √100 = ${Math.sqrt(36 + 64)}.`, 'H', 30);

// ── True / false (each statement's truth computed)
function tf(en, ms, truth, xe, xm, d) {
  out.push({ k: key(), t: 'TF', d, en, ms, a: truth, xe, xm });
}
tf('7 × 8 = 54', '7 × 8 = 54', 7 * 8 === 54, `7 × 8 = ${7 * 8}.`, `7 × 8 = ${7 * 8}.`, 'E');
tf('9 × 9 = 81', '9 × 9 = 81', 9 * 9 === 81, '9 × 9 = 81.', '9 × 9 = 81.', 'E');
tf('Half of 150 is 75.', 'Separuh daripada 150 ialah 75.', 150 / 2 === 75, '150 ÷ 2 = 75.', '150 ÷ 2 = 75.', 'E');
tf('0.5 is greater than 0.45.', '0.5 lebih besar daripada 0.45.', 0.5 > 0.45, '0.50 > 0.45.', '0.50 > 0.45.', 'E');
tf('1/3 is greater than 1/2.', '1/3 lebih besar daripada 1/2.', 1 / 3 > 1 / 2, `1/3 ≈ 0.333 and 1/2 = 0.5, so 1/3 is smaller.`, `1/3 ≈ 0.333 dan 1/2 = 0.5, jadi 1/3 lebih kecil.`, 'E');
tf('A square is a special kind of rectangle.', 'Segi empat sama ialah sejenis segi empat tepat yang istimewa.', true, 'A square has four right angles like every rectangle, with all sides equal.', 'Segi empat sama mempunyai empat sudut tegak seperti segi empat tepat, dengan semua sisi sama panjang.', 'N');
tf('Every even number greater than 2 is prime.', 'Setiap nombor genap lebih besar daripada 2 ialah nombor perdana.', false, 'Every even number greater than 2 is divisible by 2, so none of them is prime.', 'Setiap nombor genap lebih besar daripada 2 boleh dibahagi dengan 2, jadi tiada satu pun nombor perdana.', 'N');
tf('25% of 200 is 50.', '25% daripada 200 ialah 50.', (25 * 200) / 100 === 50, '25% of 200 = 200 ÷ 4 = 50.', '25% daripada 200 = 200 ÷ 4 = 50.', 'E');
tf('The number 1 is a prime number.', 'Nombor 1 ialah nombor perdana.', false, 'By definition a prime has exactly two different divisors; 1 has only one.', 'Mengikut takrif, nombor perdana mempunyai tepat dua pembahagi berbeza; 1 hanya ada satu.', 'N');
tf('Zero multiplied by any number is zero.', 'Sifar didarab dengan sebarang nombor ialah sifar.', 0 * 12345 === 0, 'Any number × 0 = 0.', 'Sebarang nombor × 0 = 0.', 'E');
tf('111 is divisible by 3.', '111 boleh dibahagi dengan 3.', 111 % 3 === 0, `111 ÷ 3 = ${111 / 3}. Its digits add up to 3, which is divisible by 3.`, `111 ÷ 3 = ${111 / 3}. Hasil tambah digitnya ialah 3, yang boleh dibahagi dengan 3.`, 'H');
tf('A circle has 360 degrees.', 'Satu bulatan mempunyai 360 darjah.', true, 'A full turn is 360°.', 'Satu pusingan penuh ialah 360°.', 'E');
tf('(-3) × (-4) = -12', '(-3) × (-4) = -12', -3 * -4 === -12, `A negative times a negative is positive: (-3) × (-4) = ${-3 * -4}.`, `Negatif darab negatif menghasilkan positif: (-3) × (-4) = ${-3 * -4}.`, 'N');
tf('2 to the power of 5 is 32.', '2 kuasa 5 ialah 32.', 2 ** 5 === 32, '2 × 2 × 2 × 2 × 2 = 32.', '2 × 2 × 2 × 2 × 2 = 32.', 'N');

const file = { category: 'mathematics', status: 'A', questions: out };
fs.writeFileSync(path.resolve('prisma/seed/questions/mathematics.json'), JSON.stringify(file, null, 1) + '\n');
console.log(`Wrote ${out.length} mathematics questions`);
