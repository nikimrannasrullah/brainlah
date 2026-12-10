// Server-side answer validation for every question type.
import { TEXT_ANSWER_MAX_LENGTH, type Language } from '../../../shared/constants';
import { numbersMatch, parseNumericAnswer } from '../../../shared/numeric';
import { normalizeText, textMatches } from './normalize';
import type { AnswerCheckResult, GameQuestion } from './types';

export function checkAnswer(q: GameQuestion, raw: unknown, lang: Language): AnswerCheckResult {
  if (typeof raw !== 'string') return invalid('Answer must be text');
  const answer = raw.trim();
  if (!answer) return invalid('Answer is empty');
  if (answer.length > TEXT_ANSWER_MAX_LENGTH) return invalid('Answer is too long');

  switch (q.type) {
    case 'MULTIPLE_CHOICE': {
      const opt = q.options.find((o) => o.id === answer);
      if (!opt) return invalid('Unknown option');
      return { valid: true, correct: opt.id === q.correctAnswer, display: optionText(opt, lang) };
    }
    case 'TRUE_FALSE': {
      if (answer !== 'true' && answer !== 'false') return invalid('Answer must be true or false');
      return { valid: true, correct: answer === q.correctAnswer, display: answer };
    }
    case 'NUMERIC_INPUT': {
      const parsed = parseNumericAnswer(answer);
      if (!parsed) return invalid('Not a valid number');
      const expected = Number(q.correctAnswer);
      return {
        valid: true,
        correct: Number.isFinite(expected) && numbersMatch(parsed.value, expected, q.tolerance),
        display: answer,
      };
    }
    case 'TEXT_INPUT': {
      if (!normalizeText(answer)) return invalid('Answer is empty');
      // Accept answers in either language: a player in a Bahasa Melayu game may type the English name and vice versa.
      const accepted = [q.correctAnswer, ...q.accepted.en, ...q.accepted.ms];
      return { valid: true, correct: textMatches(answer, accepted), display: answer };
    }
    default:
      return invalid('Unsupported question type');
  }
}

function invalid(error: string): AnswerCheckResult {
  return { valid: false, correct: false, display: '', error };
}

export function optionText(opt: { en: string; ms: string }, lang: Language): string {
  return lang === 'ms' && opt.ms ? opt.ms : opt.en;
}

/** The correct answer as text in the given language (only used at reveal time). */
export function correctAnswerText(q: GameQuestion, lang: Language): string {
  switch (q.type) {
    case 'MULTIPLE_CHOICE': {
      const opt = q.options.find((o) => o.id === q.correctAnswer);
      return opt ? optionText(opt, lang) : q.correctAnswer;
    }
    case 'TRUE_FALSE':
      return q.correctAnswer; // translated on the client (TRUE/BETUL)
    case 'NUMERIC_INPUT':
      return q.tolerance > 0 ? `${q.correctAnswer} (±${q.tolerance})` : q.correctAnswer;
    case 'TEXT_INPUT': {
      const list = lang === 'ms' ? q.accepted.ms : q.accepted.en;
      return list[0] || q.correctAnswer;
    }
  }
}
