// SPDX-License-Identifier: AGPL-3.0-or-later

import { fetchSearchSources, type Source } from "./source.ts";

/** How many sources the merged overview context may contain. */
const OVERVIEW_SOURCES = 12;

/** How many sources one sub-query may contribute. */
const PER_QUERY_SOURCES = 4;

export type FanOutResult = {
  sources: Source[];
  queries: string[];
  /** sub-queries that failed (403/429/network); the overview still uses the rest */
  failed: number;
};

const merge = (page: Source[], groups: Source[][]): Source[] => {
  const merged: Source[] = [];
  const seen = new Set<string>();
  const add = (source: Source): void => {
    if (seen.has(source.url)) return;
    seen.add(source.url);
    merged.push(source);
  };

  // the page's own top results come first and are never trimmed by the
  // per-query cap: the overview is grounded on the same page as the short answer
  for (const source of page) {
    if (merged.length >= OVERVIEW_SOURCES) return merged;
    add(source);
  }

  for (const group of groups) {
    let taken = 0;
    for (const source of group) {
      if (merged.length >= OVERVIEW_SOURCES || taken >= PER_QUERY_SOURCES) break;
      const before = merged.length;
      add(source);
      if (merged.length > before) taken += 1;
    }
    if (merged.length >= OVERVIEW_SOURCES) break;
  }

  return merged;
};

/**
 * Fetch the sub-query results from this instance and merge them with the
 * page's top sources into one numbered list.  A failed sub-query is skipped;
 * if every request fails the result is empty and the caller falls back to the
 * short answer.
 */
export const fanOut = async (
  subQueries: string[],
  pageSources: Source[],
  signal: AbortSignal
): Promise<FanOutResult> => {
  const groups = await Promise.allSettled(
    subQueries.map((query) => fetchSearchSources(query, PER_QUERY_SOURCES, signal))
  );

  const fetched: Source[][] = [];
  const queries: string[] = [];
  let failed = 0;

  groups.forEach((group, i) => {
    if (group.status === "fulfilled") {
      fetched.push(group.value);
      queries.push(subQueries[i] ?? "");
    } else {
      failed += 1;
    }
  });

  return { sources: merge(pageSources, fetched), queries: queries, failed: failed };
};
