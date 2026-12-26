// SPDX-License-Identifier: AGPL-3.0-or-later

/** A numbered result the answer can cite. */
export type Source = {
  title: string;
  url: string;
  content: string;
};

export const PAGE_SOURCES = 6;
export const PAGE_SNIPPET = 400;

/** Top results of the current page, as the short answer uses them. */
export const collectPageSources = (): Source[] => {
  const articles = document.querySelectorAll<HTMLElement>("#urls article.result");
  const sources: Source[] = [];

  for (const article of articles) {
    const link = article.querySelector<HTMLAnchorElement>("h3 a");
    const content = article.querySelector<HTMLElement>("p.content:not(.empty_element)");
    if (!(link?.href && content?.textContent)) continue;

    sources.push({
      title: link.textContent?.trim() ?? "",
      url: link.href,
      content: content.textContent.trim().slice(0, PAGE_SNIPPET)
    });

    if (sources.length === PAGE_SOURCES) break;
  }

  return sources;
};

const textOf = (value: unknown): string => (typeof value === "string" ? value : "");

/** Map a `/search?format=json` payload to numbered sources, deduplicated by URL. */
export const jsonToSources = (payload: unknown, limit: number, snippet = PAGE_SNIPPET): Source[] => {
  if (typeof payload !== "object" || payload === null) return [];
  const { results } = payload as { results?: unknown };
  if (!Array.isArray(results)) return [];

  const sources: Source[] = [];
  for (const item of results) {
    if (typeof item !== "object" || item === null) continue;
    const result = item as { title?: unknown; url?: unknown; content?: unknown };
    const url = textOf(result.url);
    if (!url || sources.some((s) => s.url === url)) continue;

    sources.push({
      title: textOf(result.title).trim(),
      url: url,
      content: textOf(result.content).trim().slice(0, snippet)
    });

    if (sources.length >= limit) break;
  }

  return sources;
};

type SearchFilters = { language?: string; safesearch?: string };

/** The language and safesearch the user picked in the page filters, if any. */
const currentFilters = (): SearchFilters => {
  const read = (id: string): string | undefined => {
    const select = document.getElementById(id);
    if (!(select instanceof HTMLSelectElement && select.value) || select.value === "all") return undefined;
    return select.value;
  };
  return { language: read("language"), safesearch: read("safesearch") };
};

/**
 * Query this YASE instance's JSON API.  The request stays on the same origin,
 * so the query never leaves the instance.
 *
 * @throws when the instance has JSON disabled (403), the limiter answers (429)
 * or the network fails.
 */
export const fetchSearchSources = async (query: string, limit: number, signal: AbortSignal): Promise<Source[]> => {
  const url = new URL("/search", window.location.origin);
  url.searchParams.set("q", query);
  url.searchParams.set("format", "json");

  const filters = currentFilters();
  if (filters.language) url.searchParams.set("language", filters.language);
  if (filters.safesearch) url.searchParams.set("safesearch", filters.safesearch);

  const response = await fetch(url, {
    signal: signal,
    headers: { Accept: "application/json, text/html" }
  });
  if (!response.ok) throw new Error(`search failed: HTTP ${response.status}`);

  const payload: unknown = await response.json();
  return jsonToSources(payload, limit);
};
