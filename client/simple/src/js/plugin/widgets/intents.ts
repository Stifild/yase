// SPDX-License-Identifier: AGPL-3.0-or-later

export type WidgetIntent = "bmi" | "calories" | "loan" | "savings";

// `\b` is ASCII-only and fails around Cyrillic letters, so use lookarounds
// against letters of any script instead.
const WORD = "(?<![\\p{L}])";
const END = "(?![\\p{L}])";

const HAS_DIGIT = /\d/;

const INTENTS: { intent: WidgetIntent; pattern: RegExp }[] = [
  { intent: "bmi", pattern: new RegExp(`${WORD}(?:bmi|имт|индекс\\s+массы\\s+тела)${END}`, "iu") },
  { intent: "calories", pattern: new RegExp(`${WORD}(?:calories?|калори[йя]|ккал|дефицит\\s+калорий)${END}`, "iu") },
  { intent: "loan", pattern: new RegExp(`${WORD}(?:loan|credit|mortgage|кредит|ипотек|рассрочк[аи])${END}`, "iu") },
  {
    intent: "savings",
    pattern: new RegExp(`${WORD}(?:savings?|deposit|invest|вклад|накоплен|сложн\\p{L}*\\s+процент)${END}`, "iu")
  }
];

/** Recognize a query that should open an interactive widget instead of a
 * plain calculator result.  The list is deliberately short and deterministic:
 * a false positive would hide the arithmetic answer, so the patterns require
 * the full word. */
export const detectWidgetIntent = (query: string): WidgetIntent | undefined => {
  const lowered = query.trim().toLowerCase();
  // a bare word ("проценты", "кредит") is an informational query: only open a
  // widget when the query carries a number to calculate with
  if (!(lowered && HAS_DIGIT.test(lowered))) return undefined;
  for (const { intent, pattern } of INTENTS) {
    if (pattern.test(lowered)) return intent;
  }
  return undefined;
};
