// SPDX-License-Identifier: AGPL-3.0-or-later

import type { Source } from "./source.ts";

export type ChatMessage = { role: "system" | "user"; content: string };

const CYRILLIC = /\p{Script=Cyrillic}/u;

/** Small models follow the sources' language; decide it here instead. */
export const languageOf = (query: string): string =>
  CYRILLIC.test(query) ? "Russian" : "the same language as the query";

export const SYSTEM_PROMPT =
  "You answer search queries using ONLY the numbered sources provided by the user. " +
  "Write a short, factual answer (2-4 sentences) in the language requested at the end of the user message. " +
  "Cite a source right after the claim it supports, as [1] or [2]; use only numbers that exist. " +
  "Never list, quote or repeat the sources or their titles, and do not add a closing summary. " +
  "Do not use outside knowledge. " +
  "If the sources do not clearly answer the query, reply only with: " +
  '"The sources do not contain a clear answer." (translated into the requested language).';

export const CHAPTER_PROMPT =
  "You write a detailed overview of a search query using ONLY the numbered sources provided by the user. " +
  "Organize the answer into 2 to 4 chapters. Start each chapter with a Markdown heading on its own line " +
  '("## Chapter title"). Under a heading write one to three short paragraphs. ' +
  "Cite a source right after every claim as [1] or [2]; use only numbers that exist. " +
  "Never list, quote or repeat the sources or their titles. Do not use outside knowledge. " +
  "If the sources do not cover part of the question, say so in one short sentence instead of guessing. " +
  "Copy dates, numbers and names exactly as they appear in the sources. " +
  "Do not use LaTeX, math notation, tables or HTML. Use plain text and simple lists only. " +
  "Answer in the language requested at the end of the user message.";

export const SUBQUERY_PROMPT =
  "You plan web searches. The user gives one question. " +
  "Write up to 3 short search queries that cover different aspects of it " +
  "(for example: definition, examples, requirements, comparison, how-to). " +
  "Reply with a JSON array of strings only, for example: " +
  '["query one", "query two"]. No explanation, no Markdown. ' +
  "Write the queries in the same language as the question.";

export const MAX_SUBQUERIES = 3;
const MAX_SUBQUERY_LENGTH = 120;

/** Short answer messages: the page's top results. */
export const buildShortMessages = (
  query: string,
  allSources: Source[],
  maxSources?: number,
  maxSnippet?: number
): ChatMessage[] => {
  const sources = allSources
    .slice(0, maxSources ?? allSources.length)
    .map((s) => ({ ...s, content: s.content.slice(0, maxSnippet ?? s.content.length) }));
  // titles are left out on purpose: small models copy them into the answer
  const list = sources.map((s, i) => `[${i + 1}] ${s.content}`).join("\n\n");
  const language = languageOf(query);

  return [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: `Query: ${query}\n\nSources:\n${list}\n\nAnswer in ${language}.` }
  ];
};

/** Overview messages: the merged sources of the page and the sub-query fan-out. */
export const buildChapterMessages = (query: string, sources: Source[]): ChatMessage[] => {
  const list = sources.map((s, i) => `[${i + 1}] ${s.content}`).join("\n\n");
  const language = languageOf(query);

  return [
    { role: "system", content: CHAPTER_PROMPT },
    { role: "user", content: `Query: ${query}\n\nSources:\n${list}\n\nAnswer in ${language}.` }
  ];
};

export const buildSubQueryMessages = (query: string): ChatMessage[] => [
  { role: "user", content: `${SUBQUERY_PROMPT}\n\nQuestion: ${query}` }
];

const FENCE = /^```(?:json)?\s*|\s*```$/gi;

/**
 * Parse the model's sub-query reply.  Anything that is not a JSON array of
 * strings yields an empty list so the caller falls back to the short answer.
 */
export const parseSubQueries = (raw: string, original: string): string[] => {
  const text = raw.replace(FENCE, "").trim();
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start < 0 || end <= start) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const seen = new Set<string>([original.trim().toLowerCase()]);
  const result: string[] = [];
  for (const item of parsed) {
    if (typeof item !== "string") continue;
    const query = item.replace(/\s+/g, " ").trim();
    const key = query.toLowerCase();
    if (!query || query.length > MAX_SUBQUERY_LENGTH || seen.has(key)) continue;
    seen.add(key);
    result.push(query);
    if (result.length >= MAX_SUBQUERIES) break;
  }
  return result;
};

const LATEX_COMMANDS: [RegExp, string][] = [
  [/\\times\b/g, "×"],
  [/\\cdot\b/g, "·"],
  [/\\div\b/g, "÷"],
  [/\\pm\b/g, "±"],
  [/\\approx\b/g, "≈"],
  [/\\le\b|\\leq\b/g, "≤"],
  [/\\ge\b|\\geq\b/g, "≥"],
  [/\\pi\b/g, "π"],
  [/\\alpha\b/g, "α"],
  [/\\beta\b/g, "β"],
  [/\\gamma\b/g, "γ"],
  [/\\theta\b/g, "θ"],
  [/\\sqrt\{([^}]*)\}/g, "√($1)"],
  [/\\frac\{([^}]*)\}\{([^}]*)\}/g, "$1/$2"],
  [/\\text\{([^}]*)\}/g, "$1"],
  [/\\left|\\right/g, ""],
  [/\^\\circ\b/g, "°"],
  [/\^\{?\\circ\}?/g, "°"],
  [/\^\{\\circ\}/g, "°"]
];

/**
 * The full model sometimes emits LaTeX (`$\pi/2$`, `90^\circ`) and stray
 * typographic brackets.  Convert the common forms to plain text so the
 * renderer never shows raw markup.
 */
export const cleanModelText = (text: string): string => {
  let result = text.replace(/\\\[|\\\]|\\\(|\\\)/g, "");
  for (const [pattern, replacement] of LATEX_COMMANDS) {
    result = result.replace(pattern, replacement);
  }
  // inline math delimiters: keep the content, drop the dollars
  result = result.replace(/\$([^$\n]+)\$/g, "$1");
  return result.replace(/《/g, "").replace(/》/g, "");
};
