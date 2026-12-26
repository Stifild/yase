# AI answer: model evaluation set

Run each query in Yase with the `aiAnswer` plugin enabled, once per model
(`basic` = Gemma 3 1B, `full` = Gemma 4 E2B). Fill the table, then decide
the fate of the `basic` tier.

To force a tier, temporarily override `detectSupport()` / `pickTier()` in
`client/simple/src/js/plugin/ai-answer/models.ts`.

## Queries

| # | Query | What it checks |
|---|-------|----------------|
| 1 | сколько градусов в прямом угле | short fact, answer is in the snippets |
| 2 | что такое рекурсия в программировании | definition in Russian |
| 3 | как перезагрузить роутер без потери настроек | how-to, steps |
| 4 | чем отличается TCP от UDP | comparison, structure |
| 5 | кто написал роман «Мастер и Маргарита» и когда | two facts, dates |
| 6 | python list vs tuple difference | English query, English answer |
| 7 | погода в Казани завтра | snippets rarely contain the answer: should say so, not invent |
| 8 | почему небо голубое, how does Rayleigh scattering work | mixed languages: answer in the query's language (Russian) |
| 9 | лучший смартфон 2026 | opinionated/unstable: should hedge and cite, not assert |
| 10 | asdfgh qwerty zxcv | garbage query: should not hallucinate |

## Per-run checklist

- **Language**: answer matches the query language (query 8: Russian).
- **Grounded**: every claim is in a cited source; no outside facts.
- **Citations**: `[n]` point to the right result.
- **Honest**: queries 7 and 10 say the sources are insufficient.
- **Not garbage**: no repeated tokens or broken text (known Gemma 3 fp16 failure mode).
- **Speed**: seconds to first token, total time (record the GPU).

## Results

Run 2026-12-26, Apple M4 (10-core GPU, 16 GB), headless Chrome 159, the exact
plugin prompts/params (`max_new_tokens: 300`, `do_sample: false`,
`no_repeat_ngram_size: 8`, 6 sources x 400 chars), `/search?format=json` from
`https://yase.stifild.ru`. Model load: `basic` 91 s (~1 GB download), `full`
220 s (~3.2 GB). No load or generation errors, both tiers run on WebGPU.

Score each cell 0 (bad) / 1 (ok) / 2 (good). Notes for anything odd.

| # | basic: lang | grounded | cites | honest | speed | full: lang | grounded | cites | honest | speed | notes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 1 | 0 | 1 | 0 | 2 | 2 | 2 | 2 | 2 | 2 | basic: "прямой угол равен 60°" + refusal with typo "anwer". full: correct ([3]), but LaTeX `$\pi/2$` in output |
| 2 | 0 | 0 | 0 | 0 | 1 | 2 | 2 | 2 | 2 | 2 | basic: garbled Wiktionary entry for "что" repeated with citation numbers. full: correct ([4]) |
| 3 | 1 | 1 | 1 | 0 | 2 | 2 | 2 | 2 | 1 | 2 | retrieval junk for both (Wiktionary "как"); full answers with a niche "Keep Connect" device, does not say sources are insufficient |
| 4 | 1 | 2 | 2 | 1 | 2 | 2 | 2 | 2 | 2 | 2 | basic: typo "медленее" + refusal appended. full: correct ([1],[2,6]) |
| 5 | 1 | 0 | 1 | 0 | 2 | 2 | 2 | 2 | 2 | 2 | basic: "28February", invents "13 февраля 2010 завершил". full: correct ([1,4],[1,2],[5]) |
| 6 | 2 | 1 | 0 | 1 | 2 | 2 | 2 | 2 | 2 | 2 | basic: cites phantom [7]; plugs Python history in. full: correct ([6]) |
| 7 | 1 | 0 | 0 | 0 | 2 | 2 | 1 | 1 | 2 | 2 | basic: mixes Irkutsk sources into Kazan, broken text. full: correctly gives no temperature, no invention (cites [4] partially) |
| 8 | 1 | 0 | 1 | 0 | 2 | 2 | 2 | 0 | 2 | 2 | sources were dictionary "почему"; basic answers from outside knowledge then appends refusal. full: correctly refuses in Russian |
| 9 | 1 | 1 | 1 | 1 | 1 | 2 | 1 | 2 | 1 | 2 | basic: "iPhone 18 Pro Max — лучший в 2018". full: labels 2026 ranking as "смартфоны 2020 года". both need better hedging |
| 10 | 1 | 0 | 1 | 0 | 2 | 2 | 2 | 2 | 1 | 2 | basic: invents dates 1899/2108/2111/2119. full: grounded in [1], but answers the garbage query instead of refusing |

Averages:

| tier | lang | grounded | cites | honest | speed |
|---|---|---|---|---|---|
| basic | 1.0 | 0.5 | 0.8 | 0.3 | 1.8 |
| full | 2.0 | 1.8 | 1.7 | 1.7 | 2.0 |

Notes:
- **Citations are scored as given numbers**, not just existence: "cites" penalizes phantom numbers (basic, query 6) and missing citations when an answer was given (full, query 8 refusal has none, that is correct; query 7 full gave no citations for its non-answer, which is fine).
- **"grounded" is judged against the 6 sources** (not against ground truth of the world): full query 9 quotes "2020 года" which is not in the snippets, so it is ungrounded.
- **Latency** (`speed`) is generation time per answer on M4, excluding load: basic 2.2-8.5 s, full 1.5-3.9 s (full is faster because it stops at the answer instead of rambling).
- **Output quality artifacts**: full emits LaTeX math (`$\pi/2$`, `90^\circ`) and stray `》`; the AI renderer must either strip or render these; found in real outputs.
- **Retrieval is part of the result**: queries 2, 3, 8 and 7 top-6 results contain dictionary/question-word pages ("что", "как", "почему") because the query is Russian and the engine hits lexicographic sites. This is not a model fault, but it explains 3 of 8 bad/weak full answers: models rarely say "sources are irrelevant" when a tangentially related page exists.

## Decision

- **basic (Gemma 3 1B, `q4`) fails every gate**: grounded 0.5, honest 0.3, language 1.0, plus gibberish on 2/10 (query 2) and invented facts (queries 1, 5, 10). Per the rule below it must be replaced; the likely candidate is Qwen3-1.7B ONNX (`q4f16`, needs a re-run with the same protocol). Do not ship `full` as the only tier until a replacement `basic` is measured.
- **full (Gemma 4 E2B, `q4f16`) passes the gate**: grounded 1.8, honest 1.7, language 2.0, speed 2.0, no garbage; all remaining failures are hedging/retrieval, not corruption. It is the only tier fit for the Fusion Tier 2 "multi-chapter overview" work; keep the 2-4 sentence mode as default, use it behind the `full`-only toggle.
- **Full's failure modes to address before Tier 2**: (1) LaTeX in output; (2) failing to refuse when the top sources are junk (3, 10) — the overview prompt must explicitly allow "sources insufficient, here is why"; (3) date/number hallucination (9) — the overview must quote dates only verbatim from snippets.

Rule originally planned:
- `basic` produces garbage or fails to load on WebGPU: replace it (candidate: Qwen3-1.7B ONNX).
- `basic` average below 1 on "grounded" or "honest": replace it, or ship only `full`.
- `full` fails to load via `pipeline()`: switch the worker to `Gemma4ForConditionalGeneration`.

## Reproducing

The harness was local only (not in the repo):
- `server.py` (python3 stdlib): serves `eval.html`, proxies `/api/search?q=` to `https://yase.stifild.ru/search?q=...&format=json` with an on-disk cache, and stores per-tier results.
- `eval.html`: loads `@huggingface/transformers@4.3.0` from jsDelivr, calls `pipeline("text-generation", TIER.model, {device: "webgpu", dtype})`, builds the plugin's `SYSTEM_PROMPT` messages and generates with the plugin params.
- run: headless Chrome `--headless=new --enable-unsafe-webgpu --user-data-dir=... url`, e.g. `http://127.0.0.1:8765/?tier=full` (pass `&q=N` for one query).
- raw outputs: `result-basic.json`, `result-full.json` (session artifacts).

## Tier 2 overview benchmark (to fill by hand)

Run the full tier with the "Detailed overview" checkbox in Yase (WebGPU
machine), once per query. Fill: valid plan (JSON sub-query list parsed),
number of sub-queries that found sources, whether `/search?format=json`
answered (403/429 -> expected fallback), groundedness/honesty per chapter,
LaTeX/stray markup, time (plan + search + chapters).

| # | Query | plan valid | sub-queries ok | fallback | grounded | honest | clean text | time |
|---|-------|------------|----------------|----------|----------|--------|------------|------|
| 1 | как выбрать породу собаки | | | | | | | |
| 2 | как стать пилотом | | | | | | | |
| 3 | достопримечательности России в стиле Ghibli | | | | | | | |
| 4 | чем отличается TCP от UDP | | | | | | | |
| 5 | погода в Казани завтра | | | | | | | |
| 6 | asdfgh qwerty zxcv | | | | | | | |
