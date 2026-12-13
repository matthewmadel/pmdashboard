# Stress Tester

Shows the trade-off in taking equity risk by replaying portfolios through historical stress periods using actual monthly index returns. It has two views, switched at the top right.

### Allocation comparison (default)

Maximum peak-to-trough drawdown of MSCI ACWI (Net) / Bloomberg US Agg blends, from 0/100 to 100/0 in 5% steps, across the historical scenarios.

- **Toggles:** switch any number of allocations and scenarios on or off. Quick picks are 60 · 70 · 80, every 20%, all, and clear.
- **Custom scenarios:** under **Custom scenario**, enter a name and the first and last month to include, then **Add scenario**. It joins the chart and table in date order, is remembered in the browser, and can be deleted with its ×. Months must fall inside the data both indices cover.
- **Chart:** a 16:9 slide (title, subtitle, legend such as "60% MSCI ACWI 40% US Agg", and source note) in the Hirtle brand, with no logo so it can sit on a branded slide. Bars are grouped by scenario and shaded light to dark by equity share. Value labels appear when every bar can be labelled legibly. The title and subtitle are editable, and each has a **Show on chart** switch; the chart moves up to use the space when they are hidden.
- **Export:** **Copy image** puts a 3200×1800 PNG on the clipboard to paste straight into PowerPoint. **PNG** and **SVG** download files, and **CSV** downloads the table. The exported image embeds the brand fonts.
- **Calculation:** the same as the Custom portfolio view's max drawdown. Blends are rebalanced monthly, from the first full month after the scenario start through the scenario end month.

Selections and slide text are remembered in the browser (`st_compare_v1`).

### Custom portfolio

- **Scenarios:** COVID crash, 2022 rate shock, GFC, EU debt crisis, China/oil 2015–16, dot-com crash, Asian crisis, or a custom date range.
- **Results:** max drawdown (and its $ P&L on the entered portfolio value), recovery date to the high-water mark (or "not recovered" with the current gap), a contribution-to-return chart, a portfolio NAV path (scenario in red, recovery in green), and a position detail table.
- **Months used:** returns are applied from the first full month after the scenario start through the scenario end month.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page layout and app bar |
| `config.js` | `TOOL_CONFIG`: data locations (the only file to edit when deploying) |
| `stress-tester.css` | Styles: design tokens, tool styles, app shell |
| `stress-tester.js` | Data loading, calculations, Custom portfolio view |
| `stress-tester-compare.js` | Allocation comparison view: drawdown grid, slide chart, exports |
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

If the Benchmark Builder is served from the same site, its **→ Stress Tester** button pre-loads a blend here (localStorage key `st_handoff_positions`).

## Refresh the data

1. Update `data/Returns.csv`: column A has month-end dates (newest first), row 1 has index names, and the cells are percentages such as `-7.18%`. Group assignments and short display names live in `convert_returns.py`.
2. Run `python pipeline/convert_returns.py`. It rewrites `data/returns_data.json`.

Index return data is licensed by its providers (MSCI, S&P, FTSE Russell, Bloomberg, HFR, …); confirm the firm's licenses cover hosting it here.

## Theme

Styled after Hirtle & Co.'s website (hirtle.com): deep teal `#063640`, green `#58c45c`, orange `#ff693a`, teal `#007674` and cream `#e5e6c2`, with Montserrat for text and a display serif for headings. Headings use `ivypresto-display` (Hirtle's licensed web font) where it is installed, otherwise the bundled Playfair Display.

Light is the default, with a dark option (stored in localStorage as `st_theme`). Colours are CSS variables at the top of `stress-tester.css`; `--tool-color` is the rule under this tool's app bar. The app bar is the **APP SHELL** section at the end of the file.
