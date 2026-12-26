# Yandex Fusion in YASE: Implementation Plan

Date: 2026-12-26
Source: `yandex-fusion-research.md` (feasibility study)

## 0. Ground Rules & Scope

**The goal is YASE's own Fusion-style format, not Yandex Fusion itself.** We do not integrate with, proxy, or imitate Yandex's endpoints; we reproduce the *format* natively in YASE: chaptered overview + interactive parametric blocks + web results still present. Yandex's product is only the inspiration and the reference for what the format looks like.

- **No Yandex Fusion scraping.** Scraping `ya.ru` Fusion is blocked (invite-only, Yandex ID cookies, SmartCaptcha, JS hydration) and violates YASE's stateless privacy model.
- **No third-party AI calls from the client.** Browser-private inference stays the rule; anything that sends queries to a cloud API is opt-in and documented as such. Tier 3 (`yandex_gen_api`, BYOK) is a separate optional path, not a requirement for owning the format.
- **Fusion is built from YASE's own data and models**: internal JSON endpoint (`/search?format=json`), existing server answers, and the browser WebGPU model in `AiAnswer.ts`.
- **Only the `simple` theme exists** (`client/simple`). All UI work goes through Vite + LESS.
- **Generated assets are committed.** After any `client/simple/src/**` change run `./manage themes.all` and commit the rebuilt `searx/static/themes/simple/**` (51 files tracked, see recent "Theme: rebuild static assets" commits).
- **Tiers are independent.** Tier 1 ships standalone; Tier 2 is gated on the `plans/ai-answer-eval.md` results (full tier passes, basic fails — see below); Tier 3 is optional/private-instance.

## 1. Tier 1 — Interactive Parametric Blocks in `#answers`

Goal: turn the static answers from `Calculator.ts`, `unit_converter.py` and `time_zone.py` into interactive cards (neobrutalist/frosted styling from `definitions.less`), with zero AI and zero new network calls.

### 1.1 Existing wiring (must reuse)

| Layer | File | Role |
|---|---|---|
| Client plugin base | `client/simple/src/js/Plugin.ts` | `run()` → `post()` lifecycle, auto-invoked |
| Client plugin router | `client/simple/src/js/router.ts` | loads plugins by `settings.plugins.includes("<id>")` |
| Answer mount | `client/simple/src/js/util/appendAnswerElement.ts` | appends to `#answers` (creates it if missing) |
| Calculator | `client/simple/src/js/plugin/Calculator.ts` | parses `#q` via `mathjs`, renders plain string |
| Server unit converter | `searx/plugins/unit_converter.py` | `Answer(answer=...)` legacy template string |
| Server timezone | `searx/plugins/time_zone.py` | `Answer(answer=...)` via `GeoLocation` + `DateTime` |
| Server templates | `searx/templates/simple/answer/*.html` + `elements/answers.html` | renders `answer.template or "answer/legacy.html"` |
| Styles | `client/simple/src/less/ai-answer.less`, `yase-neobrutal.less` (`#answers`), `definitions.less` tokens | |

### 1.2 Decisions

- **Interactive widgets are client-side.** The server must not need a browser to render them, and JSON responses must stay stable. Server keeps producing plain/typed answers; the client upgrades them in place.
- **No market-rate fetching in the browser.** `searx/data/currencies.json` only contains ISO-4217 names and symbols (no rates; rates come from `currency_convert.py` engine, disabled by default in `settings.yml`). Currency conversion in the widget therefore uses: (a) an explicit rate input by the user, or (b) no live rates — do not invent an unofficial rate API call. Live rates may later be supplied by an optional server answer that embeds the rate.
- **Reuse existing parsing/formatting.** Do not duplicate the regex in `unit_converter.py`: introduce a shared Python helper (parse + convert, returns numeric value) used by both the plugin and a new structured `Answer` field. Client does presentation only, or receives already-computed alternatives.

### 1.3 Tasks

**T1.1 — Shared units data endpoint (or embedded structured answer)**

- Keep `searx/plugins/unit_converter.py` behavior; add a pure function `convert(value, symbol, target)` (move logic out of `_parse_text_and_convert`), unit-testable.
- Extend the emitted answer with structured data so the client doesn't re-implement Wikidata parsing. Two options (pick one during implementation; recommend A):
  - **A. New typed answer** `InteractiveUnitAnswer(BaseAnswer)` in `searx/result_types/answer.py` with `template = "answer/units.html"`, fields: `value: float`, `from_symbol: str`, `to_symbol: str`, `result: float`, `alternatives: list[{symbol, value}]` (top-converting units in the same `si_name` family). Rendered server-side for no-JS, JS attaches interactivity. `as_dict()` works automatically (msgspec).
  - **B. Client-side dataset**: expose `searx/data/wikidata_units.json` filtered by family via a small JSON route or `client_settings`. Heavier payload (216 KB source), duplicates conversion logic.
- Add `answer/units.html` template (similar to `answer/weather.html`) with `<input type="number">` for value and two `<select>` for from/to; no-JS fallback shows the static conversion.
- Register in `docs/dev/result_types/answer.rst` automodule (no doc entry needed if it lives in `answer.py` and is included by `__all__`? update `__all__` and docs).

**T1.2 — Server-side timezone upgrade**

- In `searx/plugins/time_zone.py`, add structured fields (offset/IANA tz name and current datetime) to a dedicated `TimeZoneAnswer` type with `template = "answer/time_zone.html"`; JS turns it into a slider over: `now`, hours `+/-12`, or a small list of zones. Keep the existing text answer for non-JS.

**T1.3 — Client widget modules**

- Add `client/simple/src/js/plugin/widgets/` with small, framework-free functions:
  - `liveConvert.ts`: two-way editable inputs; reads data attributes from the server-rendered card; recalcs instantly using server-provided conversion factors (no network).
  - `timeZone.ts`: clock + slider with `Intl.DateTimeFormat` per selected IANA zone.
  - `financial.ts`: compound interest/loan sliders (principal, rate, years) — deterministic formula; triggered by a keyword intent in `Calculator.ts` (e.g. "savings", "проценты") or a small button "Открыть виджет" inside the calculator answer.
  - `bmi.ts` / `calories.ts`: simple formula cards (same pattern).
- Client entry points: extend `Calculator.ts` `post()` (currently sends a plain string to `appendAnswerElement`) to detect intent and mount a widget DOM instead of a span.
- Eligibility keywords must be localized-aware but simple: check `#q` value; optional keyword list in a new `client/simple/src/js/plugin/widgets/intents.ts` (pure, unit-testable via `node --test`? — repo has no JS test runner; see §4 Verification).

**T1.4 — Styling**

- New `client/simple/src/less/widgets.less` imported in `client/simple/src/less/style.less`; tokens from `definitions.less` and the existing `#answers` block from `yase-neobrutal.less` / frosted styles for wallpaper. Keep contrast both themes; no new global CSS variables without need.
- Ensure `#answers .widget` inherits the mint fill and uses `--nb-track` for hairlines (pattern already used by `#answers .ai-answer`).

**T1.5 — Docs & translations**

- Update `docs/dev/plugins/unit_converter.rst` / `time_zone.rst` (if behavior changes) and add a note to `docs/dev/plugins/calculator.rst`.
- Any new UI strings go through `get_translations()` in `searx/webapp.py` (`'widget_*': gettext(...)`) and are used via `settings.translations?.[...]` in TS — do not edit `.po` files.
- New `searx/plugins/*` messages are extracted by babel cfg `searxng_msg` for `searxng.msg` files; follow existing patterns.

**T1.6 — Tests**

- Python: `tests/unit/test_plugin_unit_converter.py` (new) using `do_post_search` from `tests/unit/test_plugins.py`; assert structured fields for "10 km to mi", locale decimal comma, ambiguous symbols, no answer when nonsense.
- Python: timezone answer fields test (mock `GeoLocation.by_query`).
- Python: `test_webutils.py` JSON serialization still contains expected `answers` dicts.
- Theme: `./manage themes.lint`; manual check in browser (no JS test runner in repo).

### 1.4 Files touched (expected)

- `searx/plugins/unit_converter.py`, `searx/plugins/time_zone.py`
- `searx/result_types/answer.py` (new `Answer` subclass(es) + `__all__`), `searx/result_types/__init__.py` (`ResultList.types` entries if exposed via `EngineResults.types`)
- `searx/templates/simple/answer/units.html`, `answer/time_zone.html` (new)
- `searx/webapp.py` (`get_translations()` additions)
- `client/simple/src/js/plugin/Calculator.ts`, `client/simple/src/js/plugin/widgets/*.ts`
- `client/simple/src/less/widgets.less`, `style.less`
- `client/simple/src/js/router.ts` (only if a new plugin id is added)
- `searx/static/themes/simple/**` (rebuilt)

## 2. Tier 2 — Multi-Chapter "Overview" in `AiAnswer.ts` (browser-private)

Goal: optional "Detailed overview" mode on the `full` tier (`gemma-4-E2B-it-ONNX`, WebGPU) that fans out sub-queries to the same YASE instance and renders chapters with citations/media. Keep `basic`/phones on the current 2–4 sentence mode (the `basic` tier is to be replaced after the eval, see gate below).

### 2.1 Current constraints (from code)

- `AiAnswer.ts`: `MAX_SOURCES = 6`, `MAX_SNIPPET = 400`, single prompt `SYSTEM_PROMPT`, `MAX_NEW_TOKENS = 300` in `worker.ts`, deterministic (`do_sample: false`, `no_repeat_ngram_size: 8`).
- `ai-answer/models.ts`: `TIERS.basic` (Gemma 3 1B, q4, ~1 GB) and `full` (Gemma 4 E2B, q4f16, ~3.2 GB); `full` only when `deviceMemory >= 8`, `shader-f16`, `maxBufferSize >= 2 GiB`.
- `ai-answer/worker.ts`: single `generate` message; `WorkerRequest`/`WorkerResponse` types are the seam to extend (e.g. `type: "subqueries"`).
- Cache: `ai-answer/cache.ts` keys on query + ordered source URLs; a chaptered answer needs cache format carrying per-chapter sources (bump key/version).
- JSON backend: `/search?format=json` returns `{query, results, answers, corrections, infoboxes, suggestions, unresponsive_engines}` (`searx/webutils.py:get_json_response`). **JSON format must be enabled** in instance settings (`search.formats`, default is `[html]`; the public YASE instance has it enabled). The client must detect absence (HTTP 403) and fall back to the current single-pass answer.

### 2.2 Risks / feasibility notes

- **Limiter**: on a public instance with limiter enabled, JSON (`format != html`) requests are rate-limited tighter (`API_MAX = 4` per hour in `searx/botdetection/ip_limit.py`) and `http_accept` requires `text/html` in `Accept` on `/search`; this makes client-side sub-query fan-out fragile on hardened instances. Since YASE public instance has limiter disabled (`/config` shows `limiter.enabled=false`), ship with a soft cap (2–3 sub-queries) and graceful 403/429 fallback.
- **`Sec-Fetch`**: same-origin `fetch()` sends `Sec-Fetch-Mode: cors`, allowed by `http_sec_fetch.py`; `Accept` header default `*/*` fails `http_accept` only when limiter active → pass `Accept: text/html, application/json` or use the current POST form pattern? (Verify in implementation.)
- **Small model reliability**: 2B model generating structured chapter headings **and** 2–3 JSON sub-queries is the main quality risk. Therefore:
  1. generate sub-queries as a strict JSON list with a short prompt, validate JSON in main thread; on invalid — skip fan-out and use current single-pass answer;
  2. chapters rendered from Markdown subset (`## Heading`, paragraphs, `[n]` citations) with text-node-only rendering (existing `render()` never inserts HTML — keep that);
  3. cap total context to avoid prefill blowup on 2 GiB GPUs (see `maxSources`/`maxSnippet` in `models.ts`).
- **Evaluation gate (2026-12-26, filled in `plans/ai-answer-eval.md`)**: `full` (Gemma 4 E2B, q4f16) passes — avg grounded 1.8, cites 1.7, honest 1.7, language 2.0, speed 2.0, no garbage; generation 1.5–3.9 s on Apple M4 (load 220 s), so Tier 2 can start on `full`. `basic` (Gemma 3 1B, q4) fails every gate (grounded 0.5, honest 0.3, language 1.0; gibberish on query 2; invented facts on 1, 5, 10): replace it (candidate Qwen3-1.7B ONNX, same protocol) before shipping; do not ship `full` as the only tier. `full` failure modes Tier 2/R1 must handle: LaTeX math and stray `》` in output (strip or render without HTML), failure to refuse on junk top sources (queries 3, 10 — allow an explicit "sources insufficient" chapter), date/number hallucination (query 9 — quote dates verbatim).
- **Retrieval note**: queries 2, 3, 7, 8 top-6 sources are dictionary/question-word pages ("что", "как", "почему"); that is retrieval, not model, and explains most weak answers — the overview fan-out should prefer add-query variants over repeating the same bad top results.

### 2.3 Tasks

**T2.1 — Prompt/task protocol in worker**

- Extend `WorkerRequest`: `{type: "subqueries", tier, query}` → returns JSON `["sub-query 1", ...]`; `{type: "generate", tier, messages, maxNewTokens?}`.
- Add `chapterPrompt` (built in `AiAnswer.ts` next to `SYSTEM_PROMPT`): instruct `## Chapter` headings, inline `[n]`, no outside knowledge, language rule from existing `CYRILLIC` check.
- Raise `max_new_tokens` for overview mode (e.g. 900) in `worker.ts`, keep 300 for compact.

**T2.2 — Client orchestration (`overview.ts` module in `ai-answer/`)**

- `collectSources()` generalization: `collectFromJson(payload)` mapping `results` to `Source` (title/url/content, dedupe by URL, keep first N per chapter).
- `fetchSubQueries(subqueries)`: `POST /search`? `/search` is GET+POST; use `GET /search?q=...&format=json&language=<page lang>&safesearch=<current>` (mirror values from `#language` and `#safesearch` selects, or pass `preferences`-less defaults). Respect abort/timeout, max 3 queries.
- Merge results: group by sub-query; global numbered source list for citations; keep original top sources as chapter 0 ("Обзор").
- "Detailed overview" toggle in setup controls (only shown when `support.full` and `tier === "full"`); phones never show it.
- Cache integration: store `{text, sourcesOrderedUrls, chunks?}` versioned; `schemaVersion` field to avoid mixing old/new cache entries (update `isEntry` in `cache.ts`).

**T2.3 — Rendering chapters**

- Add a small Markdown-subset renderer in `AiAnswer.ts` (headings `##`, paragraphs, lists, **bold**; citations reuse existing `CITATION_SPLIT` logic). All generated via `document.createElement`/text nodes — never `innerHTML`.
- Chapter navigation (sticky mini-TOC) in `.ai-answer` card; keep `#urls` untouched beneath (web results stay primary — unlike Yandex's "Web" tab, YASE must not hide them).
- Media strip: optional 4–8 image/video cards from `categories=images,videos` JSON results; use `thumbnail_src` + source link. **Image URL proxying**: client has no `image_proxify()`; use `image_proxy` URL only if exposed via `client_settings`/`data-*` attribute — otherwise link to source page, don't load third-party images (privacy stance).
- Reuse CSS: extend `client/simple/src/less/ai-answer.less` + `yase-neobrutal.less`; chapter styles on the mint card.

**T2.4 — Failure handling**

- Sub-query JSON invalid → current single-pass answer.
- 403 on `/search?format=json` (JSON disabled) → current mode, one-line hint in footer.
- 429/limiter → current mode.
- Cache shows chaptered/cached state with tier badge as today.

**T2.5 — Tests/benchmarks**

- Manual benchmark add-on to `plans/ai-answer-eval.md` table (queries like "как выбрать породу собаки", "как стать пилотом", "достопримечательности России в стиле Ghibli") measuring: valid JSON rate, groundedness per chapter, total time.
- No JS test runner in repo (no vitest/jest; `client/simple/package.json` scripts: build/lint/tsc only) → validation via `npm run lint` (biome + tsc) and manual checks + robot test optionally for DOM presence with a fake plugin? Robot tests are Selenium (`tests/robot/test_webapp.py`); skip WebGPU robot tests (no GPU in CI).

### 2.4 Files touched (expected)

- `client/simple/src/js/plugin/AiAnswer.ts`
- `client/simple/src/js/plugin/ai-answer/worker.ts`, `models.ts`, `cache.ts`, new `overview.ts`, `prompt.ts`
- `client/simple/src/less/ai-answer.less`, `yase-neobrutal.less`
- `searx/webapp.py` (`get_translations()` new keys `ai_answer_overview_*`)
- `searx/static/themes/simple/**` (rebuilt)
- `plans/ai-answer-eval.md` (append overview benchmarks section)

## 3. Tier 3 — Optional Cloud Backend (`yandex_gen_api`) & BYOK

Only for self-hosted private instances; off by default; clearly opt-in.

### 3.1 `yandex_gen_api` (server-side, opt-in)

**API facts** (verified against Yandex AI Studio / reference client `akinfold/hermes-yandex-search-api`):

- Endpoint: `POST https://searchapi.api.cloud.yandex.net/v2/gen/search`
- Auth: `Authorization: Api-Key <api_key>`, body includes `folderId` (mandatory; absence → error). Same `api_key`/`yandex_folder_id` concept as `searx/engines/yandex_api.py` (note: `settings.yml` comment currently says `folder_id: ""` while engine attribute is `yandex_folder_id` — fix the comment while touching it).
- Request body: `{messages: [{role: "ROLE_USER", content: "..."}], folderId, searchType?, fixMisspell?, site?/host?/url?}` (no `queryText` field here).
- Response body: `{message: {content}, sources: [{url, title, usedText, used}], searchQueries: [{text} or str], fixedMisspellQuery, isAnswerRejected, isBulletAnswer}`; sometimes wrapped in a 1-element list.
- Quota/pricing: ~1k gen requests/hour default; paid.

**Design recommendation: implement as an engine, not a plugin.**

- `searx/engines/yandex_gen.py` (module, categories `[general, web]`, `inactive: true`, `about.require_api_key = True`, `results = "JSON"`) — follows `searx/engines/yandex_api.py` conventions; loaded via `engines:` in `settings.yml`; reuses `searx.network.post`, `SearxEngineAPIException`. Engine returns `res.types.Answer(...)` — but the default `Answer` template is `legacy.html` (plain text). To show grounded answer + source list, add a typed answer `GenAnswer` with `template = "answer/gen_answer.html"` rendering `answer.text` + clickable `sources` (reuse styles from `answer/translations.html` / `.answer-url`).
- Put shared auth/header helpers (`yandex_api_headers`, `yandex_body_base`) in `searx/enginelib/`? There is `searx/enginelib/__init__.py` and `traits.py` — add a small `yandex_cloud.py` helper there (or keep module-level duplication minimal; prefer shared helper since `yandex_api.py` already builds the auth header). Update `yandex_api.py` to use it.
- Registration: add `- name: yandex gen api / engine: yandex_gen / inactive: true` block next to `yandex api` in `searx/settings.yml` (lines ~2603). Document in `docs/dev/engines/online/yandex_gen.rst` + `docs/dev/engines/online/index`/toctree (check `docs/dev/engines/index.rst`).
- Privacy: queries leave the instance to Yandex Cloud; document plainly; default `inactive: true`; instance admin enables only knowingly. Do **not** enable in default `settings.yml` active engines.
- Tests: unit test request-body builder + response parser with fixture JSON (mirroring `tests/unit/engines/test_json_engine.py` style, mocking `resp.json()`), including list-wrapped response, `isAnswerRejected`, missing sources.

### 3.2 Browser-local BYOK (client-side)

- Scope: allow user-configured OpenAI-compatible endpoint (Ollama/vLLM/personal key) in `localStorage`, never sent to YASE server.
- Entry point: new `client/simple/src/js/plugin/ai-answer/providers.ts` + UI in `AiAnswer.ts` setup (hidden behind a "Configure API…" collapsed `<details>`). Calls `fetch(endpoint, {headers: {Authorization: Bearer ...}, body})` directly from browser — depends on target allowing CORS; document that.
- Security: key in `localStorage` only (warn in UI); no logging; sent only to user-provided origin; validate URL is `http(s)`; never auto-send results.
- Streaming: SSE parsing (OpenAI `stream: true`) into the same text buffer/pump; reuse `AiAnswer.render`/`renderSources`.
- Also allow the BYOK provider to orchestrate the same sub-query fan-out as Tier 2 (chapters/tables) — stage after Tier 2.
- Do not ship any default provider/endpoint. Do not ship cloud keys.

### 3.3 Sequencing for Tier 3

1. Fix `folder_id` comment mismatch + extract shared auth helper (tiny PR).
2. `yandex_gen` engine + `GenAnswer` type + template + tests + docs (separate PR).
3. BYOK client provider (separate PR) after Tier 2 protocol is stable; gate entirely behind user action.

## 4. Verification & Rollout Checklist

- Python: `./manage test.unit` (venv: `./manage pyenv.install` if `local/py3` missing), `./manage test.pylint`, `./manage test.black`, `./manage test.pyright_modified`, `./manage test.yamllint` (settings edits), `./manage test.rst` (docs edits).
- Frontend: in `client/simple`: `npm run lint` (biome + `tsc --noEmit`), then `./manage themes.lint` and `./manage themes.all`; commit rebuilt `searx/static/themes/simple/**`.
- No local venv/node_modules currently in worktree (`local/py3` and `client/simple/node_modules` absent) — run `./manage pyenv.install` and `npm install` locally before checks; do not commit them.
- Manual smoke (dev: `make run`, then open `http://127.0.0.1:8888`):
  - T1: queries `10 km to mi`, `100 usd to eur`, `time Berlin`, `(3+5)/2`; widget inputs update live; no-JS fallback (`curl` HTML) shows static values.
  - T2: `full` tier only; "Detailed overview" toggle; verify JSON disabled fallback (temporarily remove `json` from `search.formats`).
  - T3: `yandex_gen` remains inactive unless configured; unit tests with fixtures.
- Commit style: short imperative English subject per existing history (e.g. "AI answer: ...", "Theme: rebuild static assets"); AI_POLICY disclosure note in PR description.

## 5. Suggested Order & Sized Milestones

| # | Milestone | Output | Depends |
|---|---|---|---|
| 0 | Shared unit conversion refactor + structured `units`/`time_zone` answers | server answers + templates + tests | — |
| 1 | Client interactive widgets (units, timezone, financial, BMI) + LESS + rebuilt theme | Tier 1 ready | 0 |
| 2 | Chaptered overview: worker sub-query protocol + `overview.ts` + renderer + cache bump | Tier 2 (behind `full`-only toggle) | `plans/ai-answer-eval.md`: `full` passes |
| 3 | `yandex_gen` engine + `GenAnswer` + settings/docs/tests | Tier 3 A | — (parallel) |
| 4 | BYOK OpenAI-compatible client provider | Tier 3 B | 2 |

## 6. Open Questions (decide before coding)

1. Tier 1: typed answers (A) vs client dataset (B) for units — recommend A.
2. Tier 2: sub-query count cap (recommend 3) and whether to include `images` category fetch (privacy/perf tradeoff; recommend separate opt-in or skip).
3. Tier 2: image thumbnails — use `image_proxy` (needs `client_settings` addition) or only link to sources (recommend link-only initially).
4. Tier 3: engine vs plugin for gen search — recommend engine.
5. Tier 3: `yandex_folder_id` vs `folder_id` naming in settings docs — pick one and align `settings.yml` comment with `yandex_api.py`.
