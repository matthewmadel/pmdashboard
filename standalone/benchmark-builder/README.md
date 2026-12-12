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
| `index.html` | Page layout, `TOOL_CONFIG` |
| `benchmark-builder.css` | Styles (dark + light theme) |
| `benchmark-builder.js` | Data loading, blending, return math, tables |

## Setup

Set `returnsUrl` in `index.html` to a monthly index returns file (`returns_data.json`, built by the Index Returns tool's `pipeline/convert_returns.py`). Set `stressTesterUrl` to the Stress Tester's `index.html`, or to `null` if it isn't deployed alongside. Then serve the folder over HTTP and open `index.html`.
