// SPDX-License-Identifier: AGPL-3.0-or-later

import { settings } from "../../toolkit.ts";
import type { Source } from "./source.ts";

// "[1]" and also groups such as "[1, 2]" or "[1; 3]"
const CITATION_SPLIT = /(\[\d+(?:\s*[,;]\s*\d+)*\])/;
const CITATION = /^\[(\d+(?:\s*[,;]\s*\d+)*)\]$/;
const NOT_DIGITS = /\D+/;
const CITATION_GLOBAL = /\[(\d+(?:\s*[,;]\s*\d+)*)\]/g;
const WWW_PREFIX = /^www\./;

// a citation still being streamed, e.g. "[1" or "[1, "
export const OPEN_CITATION = /\[[\d\s,;]*$/;

// small models sometimes append a refusal after a perfectly good answer
const TRAILING_REFUSAL = /\s*The sources do not contain a clear[^.]*\.?\s*$/i;
const MIN_ANSWER = 80;

const CITES = /\[\d+(?:\s*[,;]\s*\d+)*\]/g;
const BOLD_SPLIT = /(\*\*[^*]+\*\*)/;
const BOLD = /^\*\*([^*]+)\*\*$/;
const HEADING_LINE = /^(#{2,3})\s+(.+)$/;
const HEADING_TRAIL = /#+\s*$/;
const BULLET_LINE = /^[-*•]\s+(.+)$/;

/** Text with `[n]` turned into links to the matching source; never HTML. */
export const inlineNodes = (text: string, sources: Source[]): Node[] => {
  const nodes: Node[] = [];

  for (const part of text.split(CITATION_SPLIT)) {
    const match = CITATION.exec(part);
    if (!match?.[1]) {
      nodes.push(document.createTextNode(part));
      continue;
    }

    // one link per number; numbers of nonexistent sources are made up by the
    // model and dropped
    const links: HTMLAnchorElement[] = [];
    for (const number of match[1].split(NOT_DIGITS)) {
      const source = sources[Number(number) - 1];
      if (!source) continue;

      const a = document.createElement("a");
      a.href = source.url;
      a.title = source.title;
      a.rel = "noopener noreferrer";
      a.className = "ai-answer-cite";
      a.textContent = `[${number}]`;
      links.push(a);
    }

    links.forEach((link, i) => {
      if (i > 0) nodes.push(document.createTextNode(", "));
      nodes.push(link);
    });
  }

  return nodes;
};

const withBold = (text: string, sources: Source[]): Node[] => {
  const nodes: Node[] = [];
  for (const chunk of text.split(BOLD_SPLIT)) {
    const match = BOLD.exec(chunk);
    if (match?.[1]) {
      const strong = document.createElement("strong");
      strong.append(...inlineNodes(match[1], sources));
      nodes.push(strong);
    } else if (chunk) {
      nodes.push(...inlineNodes(chunk, sources));
    }
  }
  return nodes;
};

/** Plain answer (short mode): text nodes only, a trailing refusal trimmed. */
export const renderShort = (target: HTMLElement, text: string, sources: Source[]): void => {
  target.classList.remove("ai-answer-chapters");
  const trimmed = text.replace(TRAILING_REFUSAL, "");
  // a refusal on its own is the answer; only strip it after real content
  const shown = trimmed.length >= MIN_ANSWER ? trimmed : text;
  target.replaceChildren(...inlineNodes(shown, sources));
};

type Block =
  | { kind: "heading"; text: string; level: 2 | 3 }
  | { kind: "list"; items: string[] }
  | { kind: "paragraph"; text: string };

/** Split model output into the Markdown subset the overview renders. */
export const parseBlocks = (text: string): Block[] => {
  const blocks: Block[] = [];
  let paragraph: string[] = [];
  let list: string[] = [];

  const flushParagraph = (): void => {
    if (paragraph.length === 0) return;
    blocks.push({ kind: "paragraph", text: paragraph.join(" ").replace(/\s+/g, " ").trim() });
    paragraph = [];
  };
  const flushList = (): void => {
    if (list.length === 0) return;
    blocks.push({ kind: "list", items: list });
    list = [];
  };

  for (const raw of text.replace(OPEN_CITATION, "").split("\n")) {
    const line = raw.trim();

    const heading = HEADING_LINE.exec(line);
    if (heading) {
      flushParagraph();
      flushList();
      const level = heading[1]?.length === 3 ? 3 : 2;
      blocks.push({ kind: "heading", text: (heading[2] ?? "").replace(HEADING_TRAIL, "").trim(), level: level });
      continue;
    }

    const bullet = BULLET_LINE.exec(line);
    if (bullet?.[1]) {
      flushParagraph();
      list.push(bullet[1].trim());
      continue;
    }

    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    flushList();
    paragraph.push(line);
  }

  flushParagraph();
  flushList();
  return blocks;
};

/** Chaptered overview from model output: `## Heading`, paragraphs, lists, bold. */
export const renderChapters = (target: HTMLElement, text: string, sources: Source[]): void => {
  target.classList.add("ai-answer-chapters");
  const nodes: HTMLElement[] = [];

  for (const block of parseBlocks(text)) {
    if (block.kind === "heading") {
      const heading = document.createElement(block.level === 2 ? "h2" : "h3");
      heading.className = "ai-answer-chapter-title";
      heading.append(...inlineNodes(block.text, sources));
      nodes.push(heading);
    } else if (block.kind === "list") {
      const ul = document.createElement("ul");
      ul.className = "ai-answer-chapter-list";
      for (const item of block.items) {
        const li = document.createElement("li");
        li.append(...withBold(item, sources));
        ul.append(li);
      }
      nodes.push(ul);
    } else {
      const p = document.createElement("p");
      p.className = "ai-answer-chapter-text";
      p.append(...withBold(block.text, sources));
      nodes.push(p);
    }
  }

  target.replaceChildren(...nodes);
};

/** Headings of a rendered overview for a compact table of contents. */
export const chapterHeadings = (text: string): string[] =>
  parseBlocks(text)
    .filter((block): block is Extract<Block, { kind: "heading" }> => block.kind === "heading" && block.level === 2)
    .map((block) => block.text.replace(CITES, "").trim());

/** Lists the sources the answer actually cites, in order of first mention. */
export const renderSources = (target: HTMLElement, text: string, sources: Source[]): void => {
  const cited = new Set<number>();
  for (const match of text.matchAll(CITATION_GLOBAL)) {
    for (const number of (match[1] ?? "").split(NOT_DIGITS)) {
      if (sources[Number(number) - 1]) cited.add(Number(number));
    }
  }
  if (cited.size === 0) return;

  const list = document.createElement("ul");
  list.className = "ai-answer-sources";
  list.setAttribute("aria-label", settings.translations?.ai_answer_sources ?? "Sources");

  for (const number of cited) {
    const source = sources[number - 1];
    if (!source) continue;

    let host = source.url;
    try {
      host = new URL(source.url).hostname.replace(WWW_PREFIX, "");
    } catch {
      // keep the raw URL
    }

    const a = document.createElement("a");
    a.href = source.url;
    a.title = source.title;
    a.rel = "noopener noreferrer";
    a.textContent = `[${number}] ${host}`;

    const li = document.createElement("li");
    li.append(a);
    list.append(li);
  }

  target.append(list);
};
