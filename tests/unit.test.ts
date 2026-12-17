import { describe, expect, it } from 'vitest';
import { numbersMatch, parseNumericAnswer } from '../shared/numeric';
import { normalizeText, textMatches } from '../backend/src/questions/normalize';
import { calculatePoints, rankPlayers } from '../backend/src/scoring/scoring';
import { checkAnswer } from '../backend/src/questions/answerCheck';
import { canonicalizeQuestion, questionInputSchema, validateQuestion } from '../backend/src/questions/validation';
import { validateNickname, nicknameKey } from '../backend/src/rooms/nickname';
import type { GameQuestion } from '../backend/src/questions/types';
import { withShuffledOptions } from '../backend/src/questions/shuffle';

describe('numeric parsing', () => {
  it.each([
    ['42', 42],
    [' -7 ', -7],
    ['3.14', 3.14],
    ['.5', 0.5],
    ['1,000', 1000],
    ['1,234,567.5', 1234567.5],
    ['3,5', 3.5],
    ['3/4', 0.75],
    ['-1/2', -0.5],
    ['1 1/2', 1.5],
    ['25%', 25],
    ['−12', -12],
  ])('parses %s', (input, expected) => {
    expect(parseNumericAnswer(input)?.value).toBeCloseTo(expected, 10);
  });

  it.each(['', 'abc', '1/0', '2+2', '1e5', 'eval(1)', '--5', '5-', '1..2'])('rejects %s', (input) => {
    expect(parseNumericAnswer(input)).toBeNull();
  });

  it('supports tolerance', () => {
    expect(numbersMatch(3.14, 3.14159, 0.01)).toBe(true);
    expect(numbersMatch(3.1, 3.14159, 0.01)).toBe(false);
    expect(numbersMatch(0.1 + 0.2, 0.3, 0)).toBe(true);
  });

  it('computes spec arithmetic examples', () => {
    expect(25 + 17).toBe(42);
    expect(125 * 8).toBe(1000);
    expect(144 / 12 + 35).toBe(47);
    expect(48 * 25 - 175).toBe(1025);
  });
});

describe('text normalisation', () => {
  it('normalises case, whitespace, accents and punctuation', () => {
    expect(normalizeText('  Tōkyō!! ')).toBe('tokyo');
    expect(normalizeText('The Pacific Ocean')).toBe('pacific ocean');
    expect(textMatches('kuala-lumpur', ['Kuala Lumpur'])).toBe(true);
    expect(textMatches('KualaLumpur', ['Kuala Lumpur'])).toBe(true);
  });
  it('does not fuzzy match', () => {
    expect(textMatches('Tokio', ['Tokyo'])).toBe(false);
    expect(textMatches('Kyoto', ['Tokyo'])).toBe(false);
    expect(textMatches('', ['Tokyo'])).toBe(false);
  });
});

describe('scoring', () => {
  const start = 1_000_000;
  const deadline = start + 20_000;
  it('awards 1000 for instant correct answers', () => expect(calculatePoints(true, start, start, deadline)).toBe(1000));
  it('awards 750 halfway', () => expect(calculatePoints(true, start + 10_000, start, deadline)).toBe(750));
  it('awards 500 at the deadline', () => expect(calculatePoints(true, deadline, start, deadline)).toBe(500));
  it('awards 0 for incorrect', () => expect(calculatePoints(false, start, start, deadline)).toBe(0));
  it('ranks with ties sharing a rank', () => {
    const r = rankPlayers([
      { id: 'a', score: 100, tieBreak: 0, joinedAt: 1 },
      { id: 'b', score: 300, tieBreak: 0, joinedAt: 2 },
      { id: 'c', score: 100, tieBreak: 0, joinedAt: 3 },
    ]);
    expect(r.map((x) => [x.id, x.rank])).toEqual([
      ['b', 1],
      ['a', 2],
      ['c', 2],
    ]);
  });
});

function q(partial: Partial<GameQuestion>): GameQuestion {
  return {
    id: 1,
    categoryId: 1,
    categoryName: { en: 'C', ms: 'C' },
    type: 'MULTIPLE_CHOICE',
    difficulty: 'EASY',
    text: { en: 'Q', ms: 'S' },
    explanation: { en: 'E', ms: 'E' },
    options: [],
    correctAnswer: '',
    accepted: { en: [], ms: [] },
    tolerance: 0,
    timeLimit: 20,
    imageReference: null,
    ...partial,
  };
}

describe('answer checking', () => {
  it('multiple choice', () => {
    const mc = q({ options: [{ id: 'a', en: 'A', ms: 'A' }, { id: 'b', en: 'B', ms: 'B' }], correctAnswer: 'b' });
    expect(checkAnswer(mc, 'b', 'en').correct).toBe(true);
    expect(checkAnswer(mc, 'a', 'en').correct).toBe(false);
    expect(checkAnswer(mc, 'z', 'en').valid).toBe(false);
  });
  it('true/false', () => {
    const tf = q({ type: 'TRUE_FALSE', correctAnswer: 'false' });
    expect(checkAnswer(tf, 'false', 'en').correct).toBe(true);
    expect(checkAnswer(tf, 'yes', 'en').valid).toBe(false);
  });
  it('text input with accepted answers in both languages', () => {
    const tx = q({ type: 'TEXT_INPUT', correctAnswer: 'Japan', accepted: { en: ['Japan', 'Nippon'], ms: ['Jepun'] } });
    expect(checkAnswer(tx, ' japan ', 'en').correct).toBe(true);
    expect(checkAnswer(tx, 'Jepun', 'en').correct).toBe(true);
    expect(checkAnswer(tx, 'Japn', 'en').correct).toBe(false);
  });
  it('numeric with fractions and percentages', () => {
    const num = q({ type: 'NUMERIC_INPUT', correctAnswer: '0.75' });
    expect(checkAnswer(num, '3/4', 'en').correct).toBe(true);
    expect(checkAnswer(num, '0.75', 'en').correct).toBe(true);
    expect(checkAnswer(num, '0.7', 'en').correct).toBe(false);
    expect(checkAnswer(num, 'abc', 'en').valid).toBe(false);
    const pct = q({ type: 'NUMERIC_INPUT', correctAnswer: '25' });
    expect(checkAnswer(pct, '25%', 'en').correct).toBe(true);
    const neg = q({ type: 'NUMERIC_INPUT', correctAnswer: '-8' });
    expect(checkAnswer(neg, '-8', 'en').correct).toBe(true);
  });
});

describe('question validation', () => {
  const base = {
    categoryId: 1,
    difficulty: 'EASY',
    questionTextEn: 'Q?',
    questionTextMs: 'S?',
    explanationEn: 'Because.',
    explanationMs: 'Kerana.',
  };
  it('accepts valid MC with 2, 3 and 4 options', () => {
    for (const n of [2, 3, 4]) {
      const options = ['a', 'b', 'c', 'd'].slice(0, n).map((id) => ({ id, en: `Opt ${id}`, ms: `Pil ${id}` }));
      const input = canonicalizeQuestion(questionInputSchema.parse({ ...base, questionType: 'MULTIPLE_CHOICE', options, correctAnswer: 'a' }));
      expect(validateQuestion(input).errors).toEqual([]);
    }
  });
  it('rejects MC whose answer is not an option', () => {
    const input = questionInputSchema.parse({
      ...base,
      questionType: 'MULTIPLE_CHOICE',
      options: [{ id: 'a', en: 'x', ms: 'x' }, { id: 'b', en: 'y', ms: 'y' }],
      correctAnswer: 'c',
    });
    expect(validateQuestion(input).errors.length).toBeGreaterThan(0);
  });
  it('rejects non-numeric numeric answers', () => {
    const input = questionInputSchema.parse({ ...base, questionType: 'NUMERIC_INPUT', correctAnswer: 'ten' });
    expect(validateQuestion(input).errors.length).toBeGreaterThan(0);
  });
  it('flags missing Malay translation', () => {
    const input = questionInputSchema.parse({ ...base, questionTextMs: null, questionType: 'TRUE_FALSE', correctAnswer: 'true' });
    expect(validateQuestion(input).msComplete).toBe(false);
  });
});

describe('nicknames', () => {
  it('validates', () => {
    expect(validateNickname('  Ali  ').ok).toBe(true);
    expect(validateNickname('A').ok).toBe(false);
    expect(validateNickname('<script>').ok).toBe(false);
    expect(validateNickname('x'.repeat(17)).ok).toBe(false);
    expect(validateNickname('Siti Nur 2').ok).toBe(true);
  });
  it('detects duplicates case-insensitively', () => {
    expect(nicknameKey('Ali')).toBe(nicknameKey('ALI'));
    expect(nicknameKey('Zoë')).toBe(nicknameKey('zoe'));
  });
});

describe('option shuffling', () => {
  const base = {
    id: 1, categoryId: 1, categoryName: { en: 'c', ms: 'c' }, type: 'MULTIPLE_CHOICE', difficulty: 'EASY',
    text: { en: 'q', ms: 'q' }, explanation: { en: '', ms: '' },
    options: ['a', 'b', 'c', 'd'].map((id) => ({ id, en: id, ms: id })),
    correctAnswer: 'a', accepted: { en: [], ms: [] }, tolerance: 0, timeLimit: 20, imageReference: null,
  } as unknown as GameQuestion;

  it('keeps the same options and correct id', () => {
    const s = withShuffledOptions(base);
    expect(s.correctAnswer).toBe('a');
    expect(s.options.map((o) => o.id).sort()).toEqual(['a', 'b', 'c', 'd']);
    expect(base.options.map((o) => o.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('puts the correct answer in every slot over many games', () => {
    const slots = new Set<number>();
    for (let i = 0; i < 200; i++) slots.add(withShuffledOptions(base).options.findIndex((o) => o.id === 'a'));
    expect([...slots].sort()).toEqual([0, 1, 2, 3]);
  });
});
