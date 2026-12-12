# Standalone Tools

Four browser-based analytics tools, each packaged as its own self-contained folder:

| Folder | Tool | Data it reads |
|---|---|---|
| [`fred-econ-data/`](fred-econ-data/) | **FRED Econ Data** — charts for 67 FRED macro series (rates, central bank, inflation, labor, growth, housing, credit, trade, energy, sentiment) plus a Yield Curve Visualizer | `economic_data.json` |
| [`stress-tester/`](stress-tester/) | **Stress Tester** — replays a weighted portfolio of indices through historical crises (GFC, COVID, 2022 rate shock, …) or a custom date range: max drawdown, P&L, recovery to high-water mark | `returns_data.json` |
| [`index-returns/`](index-returns/) | **Index Returns** — trailing (1M → 30Y, ITD), calendar-year and custom-period returns for monthly index series; CSV export | `returns_data.json` |
| [`benchmark-builder/`](benchmark-builder/) | **Benchmark Builder** — blends indices into custom benchmarks (with dated period breaks / reconstitutions) and shows their trailing and calendar returns; can send a blend to the Stress Tester | `returns_data.json` |

Each folder contains only plain HTML, CSS and JavaScript. Nothing needs to be built or installed, and no folder depends on another, so any one of them can be copied out on its own. The only external dependency is [d3 v7](https://d3js.org/) and the Google Fonts stylesheet, both loaded from public CDNs.

## Running

The tools fetch their data with `fetch()`, so open them through a web server rather than as `file://` pages:

```bash
python -m http.server 8080      # from the folder that contains the tool folders
# then open http://localhost:8080/fred-econ-data/
```

Any static host works the same way (GitHub Pages, an internal web server, S3, etc.).

## Configuration

Every tool's `index.html` has one config block near the top, and it is the only thing to change when moving a tool:

```html
<script>
  window.TOOL_CONFIG = {
    returnsUrl: '../../returns_data.json',   // path or URL to the data file
  };
</script>
```

| Tool | Keys |
|---|---|
| FRED Econ Data | `dataUrl`, the FRED data file |
| Stress Tester | `returnsUrl`, the monthly index returns file |
| Index Returns | `returnsUrl` |
| Benchmark Builder | `returnsUrl`; `stressTesterUrl`, where "→ Stress Tester" sends the blend (set to `null` if the Stress Tester isn't deployed alongside) |

The defaults (`../../…`) point at the data files in the repository these tools were carved out of. In a new home you'll typically put the data next to the tool, e.g. `dataUrl: 'data/economic_data.json'`.

## Data

**FRED (`economic_data.json`).** Produced by [`fred-econ-data/pipeline/fred_fetch.py`](fred-econ-data/pipeline/fred_fetch.py), which pulls observations from the FRED API incrementally. It needs a free FRED API key in the `FRED_API_KEY` environment variable. [`update_fred_data.example.yml`](fred-econ-data/pipeline/update_fred_data.example.yml) is a ready-to-adapt GitHub Actions workflow that runs it every weekday. Format: `{ "series": { "DGS10": [{ "date": "YYYY-MM-DD", "value": 4.21 }, …], … } }`.

**Monthly index returns (`returns_data.json`).** Produced by [`index-returns/pipeline/convert_returns.py`](index-returns/pipeline/convert_returns.py) from a `Returns.csv` export: a `Name` column of month-end dates, newest first, and one column of percentage returns per index. Format: `{ "as_of": "YYYY-MM-DD", "benchmarks": [{ "name": …, "group": …, "data": [{ "d": "YYYY-MM-DD", "r": -1.0 }, …] }] }`, with data newest-first and `r` in percent. The Stress Tester and Benchmark Builder read the same file, and Benchmark Builder's blends and Stress Tester positions refer to indices by their `name`.

> **Data files are not included in this folder.** Index return series (MSCI, S&P, Russell, Bloomberg, HFRI, etc.) are licensed by their providers. Source `Returns.csv` under your own data licenses. Some FRED series, such as the ICE BofA credit spreads, also carry their provider's terms of use.

## Browser storage

Everything stays in the user's own browser. Nothing is sent to a server.

| Key (localStorage) | Used by | Holds |
|---|---|---|
| `pm_theme` | all | dark / light theme choice |
| `bb_custom_benchmarks` | Benchmark Builder | user-created benchmark definitions |
| `st_handoff_positions` | Benchmark Builder → Stress Tester | a blend being sent to the Stress Tester (read once, then deleted) |
| `fred_pinned`, `fred_groups` | FRED Econ Data | reserved UI state |
