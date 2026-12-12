# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Running the App

No build tools or package managers. Open `index.html` directly in a browser, or serve locally to avoid fetch CORS issues:

```bash
python -m http.server 8080
# then open http://localhost:8080
```

The CNAME file indicates deployment to GitHub Pages as a static site.

## Architecture

The entire application lives in two files:

- **`index.html`** (~11 000 lines) — all HTML structure, CSS, and JavaScript in one file. CSS is in `<style>` blocks in `<head>`; JS is in `<script>` blocks at the bottom of `<body>`.
- **`chart-style.js`** — shared chart library loaded before `index.html`'s inline script. Exposes `drawLineChart()`, `drawBarChart()`, `drawHeatmap()`, and the `CHART` config object.

### Standalone carve-out (`standalone/`) and Tools Lab (`tools-lab.html`)

`standalone/` holds a **second, independent copy** of four tools, each a self-contained folder (own `index.html` / CSS / JS, no shared files) intended for transfer to another org: `fred-econ-data/` (all Macro/FRED series pages + Yield Curve Visualizer), `stress-tester/`, `index-returns/`, `benchmark-builder/`. Data paths are set per tool in a `window.TOOL_CONFIG` block in its `index.html` (defaults point at `../../economic_data.json` / `../../returns_data.json` in this repo). `standalone/README.md` documents config, data pipelines and browser storage.

- These copies do **not** sync with `index.html`. A fix to one of these tools in the dashboard must be repeated in its `standalone/` folder (and vice versa).
- Benchmark Builder → Stress Tester hand-off in the standalone build goes through localStorage key `st_handoff_positions`.
- `tools-lab.html` is the test harness (dashboard only, not part of the carve-out): it loads each standalone tool in an isolated iframe. It's reached from the **TOOLS LAB** header button and requires the same `pm_auth` session flag as the dashboard.

### Page Router

Navigation is a single-page app with no URL changes. Pages are `.section-page` divs that are shown/hidden with `.active`:

```js
showPage('markets')       // generic pages
showFredPage('series', 'FEDFUNDS')  // macro/FRED pages (lazy-initialized)
showFredPage('yc')        // yield curve visualizer
showFredPage('cb')        // central banks
```

Pages: `markets`, `fred-series`, `fred-yc`, `fred-cb`, `factor-explorer`, `monte-carlo`, `return-assumptions`, `correlation`, `stress-test`, `benchmark-returns`, `benchmark-builder`, `13f`, `news`, `endowment-list`, `institution-detail`, `cot`, `changelog`, `data-sources`, `feedback`.

### Nav Structure

The left sidebar has collapsible `.nav-section` groups (Markets, Macro, Tools, News) containing `.nav-item` elements. The search box calls `filterNav()` which shows/hides items and collapses empty groups. Active state is driven by `.active` CSS class on `.nav-item`.

### Data Layer

All data is static JSON, fetched via `fetch('./file.json')`. No API calls at runtime. Data files:

| File | Contents |
|---|---|
| `markets_data.json` | Live quote snapshots — price, prev, change, changePct |
| `markets_{eq,rates,credit,cmd,fx,vol,crypto}.json` | Daily OHLCV/close history by asset class |
| `markets_intraday_*.json` | Intraday tick data, same asset classes |
| `economic_data.json` | FRED macro series — keyed by FRED ID, arrays of `{date, value}` |
| `factors_daily.json` | Factor returns — `{dates:[...], factors:{name:[...]}}` |
| `returns_data.json` | Index benchmark returns |
| `news-data.json` | News articles with sentiment scores |
| `endowments.json`, `financials.json`, `exec_comp.json`, `endowment_history.json` | Endowment/institutional data |
| `13f-data.json` | 13-F holdings data |
| `snapshots/*.json` | Per-institution snapshots (Harvard, Yale, Stanford, etc.) |

### FRED Engine

The FRED/Macro section has its own mini-engine inside `index.html`:

- `FRED_SERIES_META` — unit/format metadata keyed by FRED series ID
- `FRED_DEFINITIONS` — plain-English definition + "why it matters" per series
- `FRED_NAV` — nav tree structure for the Macro sidebar (used to build HTML dynamically)
- `fredCache` — in-memory cache; slices data by the selected time period pill
- `fredRenderChart(seriesId)` — main render function; supports transforms (YoY, MoM, level) and recession band overlays

### Chart Library (`chart-style.js`)

All charts must use this library. Key API:

```js
drawLineChart(container, data, options)
// data: [{date:'YYYY-MM-DD', value: Number}]
// or for multi-series: [{label, color, data:[...]}]
// options: { period, height, showArea, showRecessions, yFormat, tooltipFormat, multiSeries, showLegend }

drawBarChart(container, data, options)
// data: [{label, value}]

drawHeatmap(container, matrix, rowLabels, colLabels, options)
// matrix: 2D array of numbers in [-1, 1]
```

The `CHART` config object holds all style tokens (colors, margins, font sizes) that mirror the CSS `:root` variables. Never hardcode chart colors — use `CHART.color.*` or `CHART.color.lineAlt[]` for multi-series.

### Auth

Session-based only. `sessionStorage.getItem('pm_auth') === '1'` gates access. The login overlay (`#login-overlay`) is shown on load if not authenticated.

## Design Tokens

CSS variables in `:root` define the dark theme. The same palette is mirrored in `CHART` for D3 usage:

- Background layers: `--bg` → `--bg5` (darkest to lightest)
- Accent: `--amber` (#d4a44c), `--amber2` (#f0c060)
- Signal colors: `--green` (up), `--red` (dn), `--blue`, `--purple`, `--teal`
- Typography: `--mono` (IBM Plex Mono), `--sans` (DM Sans)

When adding new UI elements, use existing CSS utility classes (`stat-card`, `data-table`, `pill-group`, `pill`, `icon-btn`, `grid-2`, `grid-3`, `grid-2-1`, `chart-container`) before writing new CSS.
