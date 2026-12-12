# Stress Tester

Replays a weighted portfolio of indices through historical stress periods using actual monthly index returns.

- **Scenarios:** COVID crash, 2022 rate shock, GFC, EU debt crisis, China/oil 2015–16, dot-com crash, Asian crisis, or a custom date range.
- **Results:** max drawdown (and its $ P&L on the entered portfolio value), recovery date to the high-water mark (or "not recovered" with the current gap), a contribution-to-return chart, a portfolio NAV path (scenario in red, recovery in green), and a position detail table.
- **Months used:** returns are applied from the first full month after the scenario start through the scenario end month.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page layout, `TOOL_CONFIG` |
| `stress-tester.css` | Styles (dark + light theme) |
| `stress-tester.js` | Data loading, scenario math, charts (d3) |

## Setup

Set `returnsUrl` in `index.html` to a monthly index returns file (`returns_data.json`, the same format the Index Returns tool uses; see that tool's `pipeline/convert_returns.py`). Then serve the folder over HTTP and open `index.html`.

Positions are index names from that file. If the Benchmark Builder is deployed alongside, its "→ Stress Tester" button pre-loads a blend here (via the `st_handoff_positions` localStorage key).
