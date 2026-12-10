// Text answer normalisation. Deliberately conservative: no fuzzy matching,
// only case, whitespace, accents, punctuation and a leading English article.

const PUNCTUATION = /[\p{P}\p{S}]/gu;
const LEADING_ARTICLE = /^(the|a|an) /;

export function normalizeText(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // strip accents (é -> e)
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/'/g, '') // "Kid's" -> "kids"
    .replace(/&/g, ' and ')
    .replace(PUNCTUATION, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(LEADING_ARTICLE, '');
}

/** Same as normalizeText but ignores spaces entirely ("Kuala Lumpur" == "kualalumpur"). */
export function compactText(input: string): string {
  return normalizeText(input).replace(/ /g, '');
}

export function textMatches(answer: string, accepted: string[]): boolean {
  const a = compactText(answer);
  if (!a) return false;
  return accepted.some((acc) => compactText(acc) === a);
}
