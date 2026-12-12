# FRED Econ Data

Interactive charts for 67 FRED macroeconomic series, plus a US Treasury Yield Curve Visualizer.

- **Series pages:** 1Y–30Y/All periods, Level / YoY % / MoM % transforms, NBER recession shading, a 24-observation table, and CSV (period or full history) and PNG export. Each series includes a plain-English definition and why it matters.
- **Yield Curve Visualizer:** compares up to five curve dates, with presets (1Y/2Y/5Y ago, pre-COVID, GFC, dot-com), shading for inverted segments, a curve-shape badge (normal / flat / inverted / humped) and a comparison table.
- **Left navigation:** grouped series list with search.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page shell, series navigation, `TOOL_CONFIG` |
| `fred.css` | Styles (dark + light theme) |
| `fred.js` | Data loading, charts (d3), yield curve, exports, navigation |
| `pipeline/fred_fetch.py` | Builds and incrementally refreshes `economic_data.json` from the FRED API (`FRED_API_KEY` env var) |
| `pipeline/update_fred_data.example.yml` | Example scheduled GitHub Actions refresh |

## Setup

1. Get a FRED API key: https://fred.stlouisfed.org/docs/api/api_key.html
2. Build the data file: `mkdir data && cd data && FRED_API_KEY=… python ../pipeline/fred_fetch.py --start 1990-01-01`
3. Set `dataUrl: 'data/economic_data.json'` in `index.html`.
4. Serve the folder over HTTP (e.g. `python -m http.server`) and open `index.html`.

To add a series, add its ID to `SERIES` in `pipeline/fred_fetch.py`, add a nav item in `index.html`, and optionally add `FRED_SERIES_META` (units/format) and `FRED_DEFINITIONS` entries in `fred.js`.
