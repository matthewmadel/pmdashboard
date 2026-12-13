# FRED Econ Data

Interactive charts for 67 FRED macroeconomic series, plus a US Treasury Yield Curve Visualizer.

- **Series pages:** 1Y–30Y/All periods, Level / YoY % / MoM % transforms, NBER recession shading, a 24-observation table, and CSV (period or full history) and PNG export. Each series includes a plain-English definition and why it matters.
- **Yield Curve Visualizer:** compares up to five curve dates, with presets (1Y/2Y/5Y ago, pre-COVID, GFC, dot-com), shading for inverted segments, a curve-shape badge (normal / flat / inverted / humped) and a comparison table.
- **Left navigation:** grouped series list with search.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page layout and app bar |
| `config.js` | `TOOL_CONFIG`: data locations (the only file to edit when deploying) |
| `fred.css` | Styles: design tokens, tool styles, app shell |
| `fred.js` | Data loading, calculations, charts |
| `vendor/d3.v7.8.5.min.js` | d3 (bundled, so no CDN access is needed) |
| `vendor/fonts/` | Montserrat and Playfair Display (SIL Open Font License; licence texts included) |
| `data/economic_data.json` | FRED series store |
| `pipeline/fred_fetch.py` | Refreshes `data/economic_data.json` from the FRED API |
| `pipeline/update_fred_data.example.yml` | Optional scheduled GitHub Action for the refresh |

## Run it

```bash
python -m http.server 8000
# open http://localhost:8000
```

The page fetches `data/` over HTTP, so open it through a web server, not by double-clicking `index.html`.

## Refresh the data

```bash
set FRED_API_KEY=your_key        # PowerShell: $env:FRED_API_KEY="your_key"
python pipeline/fred_fetch.py    # first run on an empty file: add --start 1990-01-01
```

A free API key is available at https://fred.stlouisfed.org/docs/api/api_key.html. To refresh automatically, move `pipeline/update_fred_data.example.yml` to `.github/workflows/` and add a `FRED_API_KEY` repository secret.

## Theme

Styled after Hirtle & Co.'s website (hirtle.com): deep teal `#063640`, green `#58c45c`, orange `#ff693a`, teal `#007674` and cream `#e5e6c2`, with Montserrat for text and a display serif for headings. Headings use `ivypresto-display` (Hirtle's licensed web font) where it is installed, otherwise the bundled Playfair Display.

Light is the default, with a dark option (stored in localStorage as `fred_theme`). Colours are CSS variables at the top of `fred.css`; `--tool-color` is the rule under this tool's app bar. The app bar is the **APP SHELL** section at the end of the file.
