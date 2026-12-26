// SPDX-License-Identifier: AGPL-3.0-or-later

import type { TierKey } from "./models.ts";

/**
 * A small per-browser cache of generated answers. It never leaves the
 * browser: nothing is sent to the server.
 */

export type AnswerMode = "short" | "overview";

/** A source the answer cited; stored so a cached overview renders standalone. */
export type CachedSource = {
  title: string;
  url: string;
  content: string;
};

export type CachedAnswer = {
  key: string;
  /** raw model output, rendered again on every show */
  text: string;
  tier: TierKey;
  /** "overview" answers have chapter markdown and their own source list */
  mode?: AnswerMode;
  /** source list of an overview answer, in citation order */
  sources?: CachedSource[];
  /** ms since epoch */
  at: number;
};

const STORAGE_KEY = "aiAnswer.cache";
const MAX_ENTRIES = 20;
const MAX_AGE = 24 * 60 * 60 * 1000;

// two polynomial hashes with different moduli: enough to tell two queries apart
const hash = (input: string): string => {
  let h1 = 7;
  let h2 = 11;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 = (h1 * 131 + code) % 1_000_000_007;
    h2 = (h2 * 137 + code) % 998_244_353;
  }
  return `${h1.toString(36)}${h2.toString(36)}`;
};

/**
 * The answer cites sources by number, so it is only valid for the same query
 * *and* the same list of sources in the same order.  Overview answers are
 * keyed on the query and the page sources only (the fan-out sources are part
 * of the answer and are cached with it).
 */
export const cacheKey = (query: string, urls: string[], mode: AnswerMode = "short"): string =>
  hash(`${mode}\n${query.trim().toLowerCase()}\n${urls.join("\n")}`);

const isSource = (value: unknown): value is CachedSource => {
  if (typeof value !== "object" || value === null) return false;
  const source = value as Record<string, unknown>;
  return typeof source.url === "string" && typeof source.title === "string" && typeof source.content === "string";
};

const isEntry = (value: unknown): value is CachedAnswer => {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Record<string, unknown>;
  const modeOk = entry.mode === undefined || entry.mode === "short" || entry.mode === "overview";
  const sourcesOk = entry.sources === undefined || (Array.isArray(entry.sources) && entry.sources.every(isSource));
  return (
    typeof entry.key === "string" &&
    typeof entry.text === "string" &&
    (entry.tier === "basic" || entry.tier === "full") &&
    typeof entry.at === "number" &&
    modeOk &&
    sourcesOk
  );
};

const read = (): CachedAnswer[] => {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed.filter((entry): entry is CachedAnswer => isEntry(entry) && now - entry.at < MAX_AGE);
  } catch {
    // storage may be blocked or hold garbage
    return [];
  }
};

export const loadAnswer = (key: string): CachedAnswer | undefined => read().find((entry) => entry.key === key);

/** Stores an answer; the oldest ones beyond the limit are dropped. */
export const saveAnswer = (
  key: string,
  text: string,
  tier: TierKey,
  mode: AnswerMode = "short",
  sources?: CachedSource[]
): void => {
  const entry: CachedAnswer = { key: key, text: text, tier: tier, mode: mode, at: Date.now() };
  if (mode === "overview" && sources) entry.sources = sources;
  const entries = [entry, ...read().filter((e) => e.key !== key)];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
  } catch {
    // storage may be blocked or full, the answer just won't be cached
  }
};
