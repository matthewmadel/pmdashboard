# Benchmark Builder

Builds custom blended benchmarks from monthly index series and reports their returns.

- **Benchmarks:** five ACWI/Agg defaults (60/40 through 80/20), plus any number of user-defined blends saved in the browser (`bb_custom_benchmarks` in localStorage).
- **Editor:** pick indices and weights (they must sum to 100%), then **Calculate** to preview or **Save** to keep.
- **Period breaks:** model a benchmark whose composition changed over time. Each period has its own weights, and the periods are stitched together by date.
- **Results:** trailing returns (1M → 30Y, ITD) as of any month-end, and calendar-year returns for every benchmark.
- **→ Stress Tester:** sends the active blend's current weights to the Stress Tester tool.

A blend's monthly return is the weighted average of its components' monthly returns (rebalanced monthly). It covers only months where every component has data.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page layout and app bar |
| `config.js` | `TOOL_CONFIG`: data locations (the only file to edit when deploying) |
| `benchmark-builder.css` | Styles: design tokens, tool styles, app shell |
| `benchmark-builder.js` | Data loading, calculations, charts |
| `vendor/d3.v7.8.5.min.js` | d3 (bundled, so no CDN access is needed) |
| `vendor/fonts/` | Montserrat and Playfair Display (SIL Open Font License; licence texts included) |
| `data/Returns.csv` | Source monthly index returns |
| `data/returns_data.json` | Converted file the page loads |
| `pipeline/convert_returns.py` | Rebuilds `data/returns_data.json` from `data/Returns.csv` |

## Run it

```bash
python -m http.server 8000
# open http://localhost:8000
```

The page fetches `data/` over HTTP, so open it through a web server, not by double-clicking `index.html`.

`stressTesterUrl` in `config.js` points at the Stress Tester for the **→ Stress Tester** button. It works when both tools are served from the same site as sibling folders (`…/benchmark-builder/` and `…/stress-tester/`); set it to `null` otherwise.

## Refresh the data

1. Update `data/Returns.csv`: column A has month-end dates (newest first), row 1 has index names, and the cells are percentages such as `-7.18%`. Group assignments and short display names live in `convert_returns.py`.
2. Run `python pipeline/convert_returns.py`. It rewrites `data/returns_data.json`.

Index return data is licensed by its providers (MSCI, S&P, FTSE Russell, Bloomberg, HFR, …); confirm the firm's licenses cover hosting it here.

## Theme

Styled after Hirtle & Co.'s website (hirtle.com): deep teal `#063640`, green `#58c45c`, orange `#ff693a`, teal `#007674` and cream `#e5e6c2`, with Montserrat for text and a display serif for headings. Headings use `ivypresto-display` (Hirtle's licensed web font) where it is installed, otherwise the bundled Playfair Display.

Light is the default, with a dark option (stored in localStorage as `bb_theme`). Colours are CSS variables at the top of `benchmark-builder.css`; `--tool-color` is the rule under this tool's app bar. The app bar is the **APP SHELL** section at the end of the file.
