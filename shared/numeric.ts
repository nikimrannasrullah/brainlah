// Safe numeric answer parsing. Never uses eval.
// Accepts: integers, decimals, negatives, thousands separators, fractions (3/4, 1 1/2), percentages (25%).

export interface ParsedNumber {
  value: number;
  isPercent: boolean;
}

const MINUS_CHARS = /[−‒–—﹣－]/g;

export function parseNumericAnswer(raw: string): ParsedNumber | null {
  if (typeof raw !== 'string') return null;
  let s = raw.normalize('NFKC').replace(MINUS_CHARS, '-').trim();
  if (s.length === 0 || s.length > 40) return null;
  s = s.replace(/\s+/g, ' ');

  let isPercent = false;
  if (s.endsWith('%')) {
    isPercent = true;
    s = s.slice(0, -1).trim();
  }

  // Mixed fraction: "-1 1/2"
  let m = /^(-?)(\d+) (\d+)\/(\d+)$/.exec(s);
  if (m) {
    const whole = Number(m[2]);
    const num = Number(m[3]);
    const den = Number(m[4]);
    if (den === 0) return null;
    const v = whole + num / den;
    return finite(m[1] === '-' ? -v : v, isPercent);
  }

  // Simple fraction: "-3/4", "3 / 4"
  m = /^(-?)(\d+(?:\.\d+)?) ?\/ ?(\d+(?:\.\d+)?)$/.exec(s);
  if (m) {
    const num = Number(m[2]);
    const den = Number(m[3]);
    if (den === 0) return null;
    const v = num / den;
    return finite(m[1] === '-' ? -v : v, isPercent);
  }

  s = s.replace(/ /g, '');

  // Thousands separators: 1,000 or 1,234,567.89
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
    return finite(Number(s.replace(/,/g, '')), isPercent);
  }
  // Decimal comma (common in Bahasa Melayu): 3,5
  if (/^-?\d+,\d{1,2}$/.test(s)) {
    return finite(Number(s.replace(',', '.')), isPercent);
  }
  // Plain number: 42, -7, 3.14, .5, -0.25
  if (/^-?(\d+(\.\d+)?|\.\d+)$/.test(s)) {
    return finite(Number(s), isPercent);
  }
  return null;
}

function finite(value: number, isPercent: boolean): ParsedNumber | null {
  return Number.isFinite(value) ? { value, isPercent } : null;
}

/** Compare a parsed number with the expected value using an absolute tolerance. */
export function numbersMatch(actual: number, expected: number, tolerance: number): boolean {
  const tol = Math.max(0, tolerance || 0);
  // Tiny epsilon absorbs floating point noise (e.g. 1/3 typed as 0.333333333).
  const epsilon = Math.max(1e-9, Math.abs(expected) * 1e-9);
  return Math.abs(actual - expected) <= tol + epsilon;
}
