# Index Returns

Return tables for monthly index series, grouped by asset class.

- **Trailing Returns:** 1M, QTD, YTD, 1Y, and 3Y/5Y/10Y/20Y/30Y/ITD annualized, as of any month-end, plus the inception date.
- **Calendar Year:** a heat-mapped table of annual returns back to the earliest data; the current year is YTD.
- **Custom Period:** compounded return between any two dates, annualized for periods over one year. Shows NA when an index's history doesn't cover the whole period.
- **Export All Series:** one CSV with every index's monthly returns (dates as rows).

All figures compound monthly returns only.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page layout, `TOOL_CONFIG` |
| `index-returns.css` | Styles (dark + light theme) |
| `index-returns.js` | Data loading, return math, tables, CSV export |
| `pipeline/convert_returns.py` | Converts `Returns.csv` into `returns_data.json` |

## Setup

1. Export monthly total returns to `Returns.csv`: column A has month-end dates (newest first), row 1 has index names, and the cells are percentages such as `-7.18%`. Group assignments and short display names live in `convert_returns.py`.
2. Run `python pipeline/convert_returns.py` in the folder holding `Returns.csv`. It writes `returns_data.json`.
3. Set `returnsUrl` in `index.html` to that file, serve the folder over HTTP, and open `index.html`.

Index return data is licensed by its providers (MSCI, S&P, FTSE Russell, Bloomberg, HFR, …), so source it under your own licenses.
