/* ══════════════════════════════════════════════════════════════════════
   STRESS TESTER 
   Self-contained: loads only files in this repo (config.js, vendor/d3,
   and the data file(s) named in window.TOOL_CONFIG).
   Historical scenario analysis on monthly index returns.
══════════════════════════════════════════════════════════════════════ */

/* ══════════════════════════════════════════════════════════════════════
   THEME  light ↔ dark  (light is the default; choice stored per tool)
══════════════════════════════════════════════════════════════════════ */
const THEME_KEY = 'st_theme';
const THEMES = [
  { key: 'light', label: 'LIGHT' },
  { key: 'dark',  label: 'DARK'  },
];
let themeIdx = 0;

function themeApply(idx) {
  const t = THEMES[idx];
  if (t.key === 'dark') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', 'light');
  const lbl = document.getElementById('theme-label');
  if (lbl) lbl.textContent = t.label;
  try { localStorage.setItem(THEME_KEY, t.key); } catch (e) {}
  if (typeof onThemeChange === 'function') onThemeChange();
}

function themeNext() {
  themeIdx = (themeIdx + 1) % THEMES.length;
  themeApply(themeIdx);
}

function themeInit() {
  let saved = 'light';
  try { saved = localStorage.getItem(THEME_KEY) || 'light'; } catch (e) {}
  themeIdx = Math.max(0, THEMES.findIndex(t => t.key === saved));
  themeApply(themeIdx);
}

function chartColor(key) {
  const light = document.documentElement.dataset.theme === 'light';
  const map = {
    line:       light ? '#6d4bd8'              : 'var(--amber)',
    lineHex:    light ? '#6d4bd8'              : '#a08cff',
    area:       light ? 'rgba(109,75,216,0.1)' : 'rgba(160,140,255,0.14)',
    grid:       light ? 'rgba(0,0,0,0.07)'     : 'rgba(255,255,255,0.05)',
    zero:       light ? 'rgba(0,0,0,0.20)'     : 'rgba(255,255,255,0.15)',
    crosshair:  light ? 'rgba(0,0,0,0.15)'     : 'rgba(255,255,255,0.15)',
    axis:       light ? 'rgba(0,0,0,0.08)'     : 'rgba(255,255,255,0.08)',
    tickText:   light ? 'rgba(0,0,0,0.40)'     : 'rgba(255,255,255,0.30)',
    tooltipVal: light ? '#6d4bd8'              : 'var(--amber)',
    refLine:    light ? 'rgba(0,0,0,0.20)'     : 'rgba(255,255,255,0.20)',
    refText:    light ? 'rgba(0,0,0,0.30)'     : 'rgba(255,255,255,0.30)',
    recession:  light ? 'rgba(0,0,0,0.04)'     : 'rgba(255,255,255,0.03)',
  };
  return map[key];
}

/* ══════════════════════════════════════════════════════════════════════
   DATA
══════════════════════════════════════════════════════════════════════ */
const ST_DATA_URL    = (window.TOOL_CONFIG && window.TOOL_CONFIG.returnsUrl) || './returns_data.json';
const ST_HANDOFF_KEY = 'st_handoff_positions';   // written by Benchmark Builder
let stIndexData = null;   // { as_of, benchmarks: [{ name, group, data: [{ d, r }] }] } — data newest-first

async function stLoadData() {
  try {
    const r = await fetch(ST_DATA_URL + '?_=' + Date.now());
    if (!r.ok) throw new Error('HTTP ' + r.status);
    stIndexData = await r.json();
  } catch (e) {
    console.error('Index returns load failed:', e);
    const wrap = document.getElementById('st-results-wrap');
    if (wrap) wrap.innerHTML = `<div class="st-hint"><div>Failed to load index returns data (${e.message})</div></div>`;
  }
}

function stTakeHandoff() {
  try {
    const raw = localStorage.getItem(ST_HANDOFF_KEY);
    if (!raw) return null;
    localStorage.removeItem(ST_HANDOFF_KEY);
    const positions = JSON.parse(raw);
    return Array.isArray(positions) && positions.length ? positions : null;
  } catch (e) { return null; }
}

/* ══════════════════════════════════════════════════════════════════════
   STRESS TESTER — Historical Scenario Analysis
══════════════════════════════════════════════════════════════════════ */
const ST_SCENARIOS = [
  { id:'covid',   name:'COVID Crash',      start:'2019-12-31', end:'2020-03-31', color:'var(--red)',   desc:'Pandemic-driven crash — Jan through Mar 2020 returns' },
  { id:'rate22',  name:'2022 Rate Shock',  start:'2021-12-31', end:'2022-10-31', color:'var(--amber)', desc:'Fed hikes 425 bps — Jan through Oct 2022 returns' },
  { id:'gfc',     name:'GFC',              start:'2007-10-09', end:'2009-02-28', color:'var(--red)',   desc:'S&P peak to trough — Nov 2007 through Feb 2009 returns' },
  { id:'eu11',    name:'EU Debt Crisis',   start:'2011-07-22', end:'2011-10-03', color:'var(--amber)', desc:'Greek/Italian sovereign — S&P −21%' },
  { id:'china16', name:'China/Oil',        start:'2015-07-31', end:'2016-01-31', color:'var(--amber)', desc:'China devaluation + oil collapse — Aug 2015 through Jan 2016' },
  { id:'dotcom',  name:'Dot-com Crash',    start:'2000-03-24', end:'2002-10-09', color:'var(--red)',   desc:'Tech bubble burst — Nasdaq −78%, S&P −50%' },
  { id:'asia98',  name:'Asian Crisis',     start:'1997-07-31', end:'1998-01-31', color:'var(--red)',   desc:'EM currency contagion — Aug 1997 through Jan 1998' },
  { id:'custom',  name:'Custom Range',     start:null,         end:null,         color:'var(--blue)',  desc:'Define your own stress scenario date range' },
];

const stState = { positions:[], scenarioId:null, customStart:'', customEnd:'' };
let stBooted = false;

/* ── Boot ──────────────────────────────────────────────────────────── */
async function stBoot() {
  if (!stBooted) {
    stBooted = true;
    await stLoadData();
  }
  stPopulateIndexDropdown();
  // Positions handed over from Benchmark Builder ("→ Stress Tester")
  const handoff = stTakeHandoff();
  if (handoff) stState.positions = handoff;
  if (stState.positions.length === 0) {
    stState.positions = [
      { ticker:'MSCI ACWI (Net)',   weight:70, name:'MSCI ACWI (Net)' },
      { ticker:'Bloomberg US Agg', weight:30, name:'Bloomberg US Agg' },
    ];
  }
  stRenderScenarioGrid();
  stRenderPositions();
}

function stPopulateIndexDropdown() {
  const el = document.getElementById('st-add-index');
  if (!el || !stIndexData?.benchmarks) return;
  el.innerHTML = '<option value="">— Select index —</option>' +
    stIndexData.benchmarks.map(bm =>
      `<option value="${bm.name}">${bm.name} (${bm.group})</option>`
    ).join('');
}

/* ── Scenario grid ─────────────────────────────────────────────────── */
function stRenderScenarioGrid() {
  const grid = document.getElementById('st-scenario-grid');
  if (!grid) return;
  grid.innerHTML = ST_SCENARIOS.map(s => `
    <div class="st-card${stState.scenarioId === s.id ? ' active' : ''}" onclick="stSelectScenario('${s.id}')">
      <div class="st-card-name" style="color:${s.color}">${s.name}</div>
      <div class="st-card-period">${s.start ? s.start.slice(0,7)+' – '+s.end.slice(0,7) : 'Custom dates'}</div>
      <div class="st-card-desc">${s.desc}</div>
    </div>`).join('');
}

function stSelectScenario(id) {
  stState.scenarioId = id;
  stRenderScenarioGrid();
  const cr = document.getElementById('st-custom-row');
  if (cr) cr.style.display = id === 'custom' ? 'flex' : 'none';
  stReRun();
}

function stRunCustom() {
  const s = document.getElementById('st-date-start')?.value;
  const e = document.getElementById('st-date-end')?.value;
  if (!s || !e || s >= e) return;
  stState.customStart = s; stState.customEnd = e;
  stReRun();
}

/* ── Portfolio management ──────────────────────────────────────────── */
function stAddPosition() {
  const iEl = document.getElementById('st-add-index');
  const wEl = document.getElementById('st-add-weight');
  const indexName = iEl?.value;
  const weight    = parseFloat(wEl?.value);
  if (!indexName || isNaN(weight) || weight <= 0) return;
  stState.positions.push({ ticker: indexName, weight, name: indexName });
  if (wEl) wEl.value = '';
  stRenderPositions(); stReRun();
}

function stRemovePosition(idx) {
  stState.positions.splice(idx, 1);
  stRenderPositions(); stReRun();
}

function stUpdateWeight(idx, val) {
  const w = parseFloat(val);
  if (!isNaN(w) && w > 0) { stState.positions[idx].weight = w; stReRun(); }
  stUpdateWeightTotal();
}

function stUpdateWeightTotal() {
  const total = stState.positions.reduce((s, p) => s + p.weight, 0);
  const el = document.getElementById('st-weight-total');
  if (el) {
    el.textContent = total.toFixed(0) + '%';
    el.style.color = Math.abs(total - 100) < 0.5 ? 'var(--green)' : 'var(--amber)';
  }
}

function stRenderPositions() {
  const list = document.getElementById('st-positions-list');
  if (!list) return;
  if (!stState.positions.length) {
    list.innerHTML = '<div style="color:var(--text3);font-family:var(--mono);font-size:10px;padding:6px 0 2px;">No positions — add tickers or use a template</div>';
    stUpdateWeightTotal(); return;
  }
  list.innerHTML = stState.positions.map((p, i) => `
    <div class="st-pos-row">
      <span style="font-size:10px;color:var(--text2);flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${p.ticker}</span>
      <input class="mc-input" type="number" value="${p.weight}" min="0" max="100" style="width:46px;padding:3px 6px;" oninput="stUpdateWeight(${i},this.value)">
      <span style="font-family:var(--mono);font-size:10px;color:var(--text3)">%</span>
      <button onclick="stRemovePosition(${i})" style="font-size:14px;color:var(--text3);padding:0 2px;opacity:0.6;">×</button>
    </div>`).join('');
  stUpdateWeightTotal();
}

function stClearPositions() {
  stState.positions = []; stRenderPositions(); stReRun();
}

/* ── Calculation (index returns data) ──────────────────────────────── */

// Look up a benchmark by name in stIndexData
function stFindIndex(name) {
  return stIndexData?.benchmarks?.find(b => b.name === name) ?? null;
}

// Returns YYYY-MM of the month immediately following the given date string.
function stNextMonth(dateStr) {
  const y = parseInt(dateStr.slice(0, 4));
  const m = parseInt(dateStr.slice(5, 7));
  return m === 12
    ? `${y + 1}-01`
    : `${y}-${String(m + 1).padStart(2, '0')}`;
}

// Apply returns starting from the month AFTER the scenario start date.
// Using only full months avoids partial-month distortion at the entry point.
function stGetReturn(indexName, startDate, endDate) {
  const bm = stFindIndex(indexName);
  if (!bm?.data?.length) return null;
  const sm = stNextMonth(startDate);
  const em = endDate.slice(0, 7);
  const pts = bm.data.filter(p => p.d.slice(0,7) >= sm && p.d.slice(0,7) <= em);
  if (!pts.length) return null;
  return pts.reduce((acc, p) => acc * (1 + p.r / 100), 1) - 1;
}

// Builds NAV series from scenario start through recovery (or latest data).
// Each point is tagged inScenario:true/false so the chart can shade the recovery path.
function stBuildNavSeries(validResults, startDate, endDate) {
  const sm = stNextMonth(startDate);
  const em = endDate.slice(0, 7);
  const dateSet = new Set();
  for (const r of validResults) {
    const bm = stFindIndex(r.ticker);
    if (!bm) continue;
    bm.data.filter(p => p.d.slice(0, 7) >= sm).forEach(p => dateSet.add(p.d));
  }
  const dates = [...dateSet].sort();
  if (!dates.length) return [];
  const series = [{ date: startDate, nav: 100, inScenario: true }];
  let val = 1, drewDown = false, postRecovered = false;
  for (const d of dates) {
    let monthRet = 0;
    for (const r of validResults) {
      const bm = stFindIndex(r.ticker);
      if (!bm) continue;
      const pt = bm.data.find(p => p.d === d);
      if (pt) monthRet += r.nw * (pt.r / 100);
    }
    val *= (1 + monthRet);
    const inScenario = d.slice(0, 7) <= em;
    series.push({ date: d, nav: val * 100, inScenario });
    if (inScenario && val < 1) drewDown = true;
    if (!inScenario) {
      if (!drewDown) break; // no drawdown — don't extend past scenario
      if (val >= 1 && !postRecovered) { postRecovered = true; break; } // stop at recovery
    }
  }
  return series;
}

/* ── Recovery to high watermark (monthly index returns) ────────────── */
function stCalcRecovery(positions, scenarioStart, scenarioEnd, totalW) {
  if (!positions.length || !totalW || !stIndexData) return null;
  // Find the latest available month across all positions
  let latestDate = null;
  for (const p of positions) {
    const bm = stFindIndex(p.ticker);
    if (!bm?.data?.length) continue;
    const d = bm.data[0].d; // data is newest-first
    if (!latestDate || d > latestDate) latestDate = d;
  }
  if (!latestDate) return null;

  // Collect all month-end dates starting from the month AFTER scenario start
  const sm = stNextMonth(scenarioStart);
  const dateSet = new Set();
  for (const p of positions) {
    const bm = stFindIndex(p.ticker);
    if (!bm) continue;
    bm.data.filter(pt => pt.d.slice(0,7) >= sm).forEach(pt => dateSet.add(pt.d));
  }
  const dates = [...dateSet].sort();

  const em = scenarioEnd.slice(0, 7); // only allow recovery after scenario ends
  let portVal = 100, droppedBelow = false, recoveryResult = null;
  for (const date of dates) {
    let monthRet = 0;
    for (const p of positions) {
      const bm = stFindIndex(p.ticker);
      if (!bm) continue;
      const pt = bm.data.find(d => d.d === date);
      if (pt) monthRet += (p.weight / totalW) * (pt.r / 100);
    }
    portVal *= (1 + monthRet);
    if (portVal < 100) droppedBelow = true;
    // Require date to be after scenario end — prevents bear-market bounces during the crash from triggering false recovery
    if (droppedBelow && portVal >= 100 && !recoveryResult && date.slice(0, 7) > em) {
      const recD   = new Date(date + 'T00:00:00Z');
      const startMs = new Date(scenarioStart + 'T00:00:00Z');
      const months  = Math.round((recD - startMs) / (365.25/12 * 86400000));
      recoveryResult = {
        date: recD.toLocaleDateString('en-US', { month:'short', year:'numeric', timeZone:'UTC' }),
        months, recovered: true,
      };
      break;
    }
  }
  if (!recoveryResult) {
    if (!droppedBelow) return null; // portfolio never had a drawdown — no recovery metric applies
    const pct = ((portVal - 100) / 100 * 100).toFixed(1);
    const ld  = new Date(latestDate + 'T00:00:00Z').toLocaleDateString('en-US', { month:'short', year:'numeric', timeZone:'UTC' });
    return { recovered: false, currentPct: pct, latestDate: ld };
  }
  return recoveryResult;
}

function stReRun() {
  if (!stState.scenarioId || !stState.positions.length) { stShowHint(); return; }
  let startDate, endDate, scenLabel;
  if (stState.scenarioId === 'custom') {
    if (!stState.customStart || !stState.customEnd) { stShowHint(); return; }
    startDate = stState.customStart; endDate = stState.customEnd;
    scenLabel = 'Custom: ' + startDate + ' – ' + endDate;
  } else {
    const sc = ST_SCENARIOS.find(s => s.id === stState.scenarioId);
    startDate = sc.start; endDate = sc.end; scenLabel = sc.name;
  }

  const pv = parseFloat(document.getElementById('st-pv-input')?.value || 1e6);
  const totalW = stState.positions.reduce((s, p) => s + p.weight, 0);
  if (!totalW) { stShowHint(); return; }

  const results = stState.positions.map(p => {
    const nw = p.weight / totalW;
    const ret = stGetReturn(p.ticker, startDate, endDate);
    return { ...p, nw, ret, contrib: ret !== null ? ret * nw : null, pnl: ret !== null ? ret * nw * pv : null };
  });

  const valid = results.filter(r => r.contrib !== null);
  const portRet = valid.reduce((s, r) => s + r.contrib, 0);
  const portPnL = portRet * pv;

  // Build full NAV series (scenario + recovery path) and derive maxDD from scenario portion only
  const navSeries = stBuildNavSeries(valid.map(r=>({ticker:r.ticker, nw:r.nw})), startDate, endDate);
  let maxDD = 0;
  const scenPts = navSeries.filter(d => d.inScenario);
  if (scenPts.length > 1) {
    let peak = scenPts[0].nav;
    scenPts.forEach(d => {
      peak = Math.max(peak, d.nav);
      const dd = peak > 0 ? (d.nav - peak) / peak : 0;
      if (dd < maxDD) maxDD = dd;
    });
  }
  const maxDDPnL = maxDD * pv;

  const recovery = stCalcRecovery(valid.map(r=>({ticker:r.ticker, weight:r.nw*100})), startDate, endDate, 100);
  stRenderResults(results, portRet, portPnL, pv, scenLabel, startDate, endDate, valid.length, results.length, maxDD, maxDDPnL, navSeries, recovery);
}

function stShowHint() {
  const wrap = document.getElementById('st-results-wrap');
  if (wrap) wrap.innerHTML = `<div class="st-hint"><svg viewBox="0 0 24 24" width="30" height="30" stroke="currentColor" fill="none" stroke-width="1.2"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg><div>${!stState.scenarioId ? 'Select a scenario above' : 'Add positions to your portfolio'}</div></div>`;
}

/* ── Render results ─────────────────────────────────────────────────── */
function stRenderResults(results, portRet, portPnL, pv, scenLabel, start, end, covered, total, maxDD, maxDDPnL, navSeries, recovery) {
  const wrap = document.getElementById('st-results-wrap');
  if (!wrap) return;
  const rc = portRet >= 0 ? 'var(--green)' : 'var(--red)';
  const retStr = (portRet >= 0 ? '+' : '') + (portRet * 100).toFixed(2) + '%';
  const pnlStr = (portPnL >= 0 ? '+$' : '−$') + Math.abs(portPnL).toLocaleString('en-US', {maximumFractionDigits:0});
  const ddPnLStr = maxDD < 0 ? '−$' + Math.abs(maxDDPnL).toLocaleString('en-US', {maximumFractionDigits:0}) : '—';
  const covMsg = covered < total ? `<div style="font-family:var(--mono);font-size:9px;color:var(--amber);margin-top:6px;">⚠ ${total - covered} position(s) excluded — no price data for this period</div>` : '';
  const chartH = Math.max(160, results.length * 30 + 60);

  wrap.innerHTML = `
    <div>
      <div style="font-family:var(--mono);font-size:10px;color:var(--text3);margin-bottom:10px;letter-spacing:0.04em">${scenLabel} &nbsp;·&nbsp; ${start} → ${end}</div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;">
        <div class="st-kpi">
          <div class="st-kpi-label">Max Drawdown</div>
          <div class="st-kpi-val" style="color:var(--red)">${maxDD < 0 ? (maxDD*100).toFixed(2)+'%' : '—'}</div>
          <div class="st-kpi-sub">peak-to-trough · ${covered}/${total} positions</div>
        </div>
        <div class="st-kpi">
          <div class="st-kpi-label">Max Drawdown P&amp;L</div>
          <div class="st-kpi-val" style="color:var(--red);font-size:18px">${ddPnLStr}</div>
          <div class="st-kpi-sub">\$${(pv/1e6).toFixed(1)}M portfolio</div>
        </div>
        <div class="st-kpi">
          <div class="st-kpi-label">Recovery to HWM</div>
          ${!recovery
            ? `<div class="st-kpi-val" style="font-size:14px;color:var(--text3)">—</div><div class="st-kpi-sub">no drawdown</div>`
            : recovery.recovered
              ? `<div class="st-kpi-val" style="font-size:16px;color:var(--green)">${recovery.date}</div><div class="st-kpi-sub">${recovery.months} months from start</div>`
              : `<div class="st-kpi-val" style="font-size:14px;color:var(--amber)">Not recovered</div><div class="st-kpi-sub">${recovery.currentPct}% vs HWM · as of ${recovery.latestDate}</div>`
          }
        </div>
      </div>
      ${covMsg}
    </div>

    <div class="st-charts">
      <div class="st-chart-box">
        <div class="st-chart-title">Contribution to Return</div>
        <div id="st-contrib-wrap" style="height:${chartH}px;position:relative;"></div>
      </div>
      <div class="st-chart-box">
        <div class="st-chart-title">Portfolio NAV (Indexed 100)</div>
        <div id="st-nav-wrap" style="height:${chartH}px;position:relative;"></div>
      </div>
    </div>

    <div class="st-chart-box">
      <div class="st-chart-title">Position Detail</div>
      <table class="st-table">
        <thead><tr>
          <th>Ticker</th><th>Name</th><th style="text-align:right">Weight</th>
          <th style="text-align:right">Return</th><th style="text-align:right">Contribution</th><th style="text-align:right">P&amp;L</th>
        </tr></thead>
        <tbody>
          ${results.sort((a,b)=>(b.contrib??-9)-(a.contrib??-9)).map(r => {
            const noData = r.ret === null;
            const rC = noData ? 'var(--text3)' : r.ret >= 0 ? 'var(--green)' : 'var(--red)';
            return `<tr>
              <td style="color:var(--amber)">${r.ticker}</td>
              <td style="color:var(--text2)">${r.name}</td>
              <td style="text-align:right">${(r.nw*100).toFixed(1)}%</td>
              <td style="text-align:right;color:${rC}">${noData ? '<span style="color:var(--text3)">N/A</span>' : (r.ret>=0?'+':'')+(r.ret*100).toFixed(2)+'%'}</td>
              <td style="text-align:right;color:${rC}">${noData ? '—' : (r.contrib>=0?'+':'')+(r.contrib*100).toFixed(2)+'%'}</td>
              <td style="text-align:right;color:${rC}">${noData ? '—' : (r.pnl>=0?'+$':'−$')+Math.abs(r.pnl).toLocaleString('en-US',{maximumFractionDigits:0})}</td>
            </tr>`;
          }).join('')}
          <tr style="border-top:1px solid var(--border2)">
            <td colspan="3" style="color:var(--text3);font-style:italic">Portfolio</td>
            <td style="text-align:right">—</td>
            <td style="text-align:right;color:${rc};font-weight:500">${retStr}</td>
            <td style="text-align:right;color:${rc};font-weight:500">${pnlStr}</td>
          </tr>
        </tbody>
      </table>
    </div>`;

  requestAnimationFrame(() => {
    stDrawContribChart(results.filter(r => r.contrib !== null));
    stDrawNavChart(navSeries, end);
  });
}

/* ── Contribution bar chart ─────────────────────────────────────────── */
function stDrawContribChart(results) {
  const wrap = document.getElementById('st-contrib-wrap');
  if (!wrap || !results.length) return;
  d3.select(wrap).selectAll('*').remove();
  const sorted = [...results].sort((a, b) => a.contrib - b.contrib);
  const margin = { top:6, right:58, bottom:22, left:58 };
  const W = wrap.getBoundingClientRect().width || 320;
  const H = wrap.getBoundingClientRect().height || 200;
  const iw = W - margin.left - margin.right, ih = H - margin.top - margin.bottom;
  const svg = d3.select(wrap).append('svg').attr('width', W).attr('height', H);
  const g   = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);
  const ext  = d3.extent(sorted.map(r => r.contrib));
  const xMax = Math.max(Math.abs(ext[0] || 0), Math.abs(ext[1] || 0), 0.003);
  const xScale = d3.scaleLinear().domain([-xMax, xMax]).range([0, iw]);
  const yScale = d3.scaleBand().domain(sorted.map(r => r.ticker)).range([0, ih]).padding(0.22);

  g.append('line').attr('x1', xScale(0)).attr('x2', xScale(0)).attr('y1', 0).attr('y2', ih)
    .attr('stroke', chartColor('zero')).attr('stroke-width', 1).attr('stroke-dasharray', '3 2');

  sorted.forEach(r => {
    const x0 = xScale(Math.min(0, r.contrib));
    const bw = Math.max(Math.abs(xScale(r.contrib) - xScale(0)), 1);
    const color = r.contrib >= 0 ? 'var(--green)' : 'var(--red)';
    g.append('rect').attr('x', x0).attr('y', yScale(r.ticker)).attr('width', bw).attr('height', yScale.bandwidth())
      .attr('fill', color).attr('opacity', 0.8).attr('rx', 2);
    // Negative labels anchor just left of the zero line (inside the bar) to avoid overlapping Y-axis names
    const lx = r.contrib >= 0 ? xScale(r.contrib) + 4 : xScale(0) - 4;
    g.append('text').attr('x', lx).attr('y', yScale(r.ticker) + yScale.bandwidth()/2 + 3)
      .attr('text-anchor', r.contrib >= 0 ? 'start' : 'end')
      .attr('fill', color).attr('font-size', 9).attr('font-family', "ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, monospace")
      .text((r.contrib>=0?'+':'')+(r.contrib*100).toFixed(2)+'%');
  });

  g.append('g').call(d3.axisLeft(yScale).tickSize(0))
    .call(ax => ax.select('.domain').remove())
    .selectAll('text').attr('fill', 'var(--text3)').attr('font-size', 9).attr('font-family', "ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, monospace");
  g.append('g').attr('transform', `translate(0,${ih})`).call(
    d3.axisBottom(xScale).ticks(5).tickFormat(d => (d*100).toFixed(1)+'%').tickSize(3)
  ).call(ax => ax.select('.domain').remove())
    .selectAll('text').attr('fill', 'var(--text3)').attr('font-size', 8).attr('font-family', "ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, monospace");
}

/* ── Portfolio NAV time series ──────────────────────────────────────── */
function stDrawNavChart(series, endDate) {
  const wrap = document.getElementById('st-nav-wrap');
  if (!wrap || series.length < 2) return;
  d3.select(wrap).selectAll('*').remove();
  const vals     = series.map(d => d.nav);
  const hasRecov = series.some(d => !d.inScenario);
  const em       = endDate ? endDate.slice(0, 7) : null;
  const margin   = { top:6, right:14, bottom:22, left:42 };
  const W = wrap.getBoundingClientRect().width || 320;
  const H = wrap.getBoundingClientRect().height || 200;
  const iw = W - margin.left - margin.right, ih = H - margin.top - margin.bottom;
  const svg = d3.select(wrap).append('svg').attr('width', W).attr('height', H);
  const g   = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);
  const dateObjs = series.map(d => new Date(d.date + 'T12:00:00'));
  const xScale   = d3.scaleTime().domain(d3.extent(dateObjs)).range([0, iw]);
  const [vMin, vMax] = d3.extent(vals);
  const pad    = Math.max((vMax - vMin) * 0.05, 0.5);
  const yScale = d3.scaleLinear().domain([vMin - pad, vMax + pad]).range([ih, 0]).nice();

  // Grid lines
  yScale.ticks(5).forEach(t => {
    g.append('line').attr('x1',0).attr('x2',iw).attr('y1',yScale(t)).attr('y2',yScale(t))
      .attr('stroke',chartColor('grid')).attr('stroke-width',1);
  });
  // HWM reference line at 100
  if (yScale.domain()[0] <= 100 && yScale.domain()[1] >= 100) {
    g.append('line').attr('x1',0).attr('x2',iw).attr('y1',yScale(100)).attr('y2',yScale(100))
      .attr('stroke',chartColor('refLine')).attr('stroke-width',1).attr('stroke-dasharray','4 3');
    g.append('text').attr('x', iw - 2).attr('y', yScale(100) - 3)
      .attr('text-anchor','end').attr('fill',chartColor('refText')).attr('font-size',7).attr('font-family',"ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, monospace")
      .text('HWM 100');
  }

  // Scenario-end vertical marker
  if (hasRecov && em) {
    const endPt = series.find(d => !d.inScenario);
    if (endPt) {
      const ex = xScale(new Date(endPt.date + 'T12:00:00'));
      g.append('line').attr('x1',ex).attr('x2',ex).attr('y1',0).attr('y2',ih)
        .attr('stroke',chartColor('refLine')).attr('stroke-width',1).attr('stroke-dasharray','3 2');
      g.append('text').attr('x', ex + 3).attr('y', 10)
        .attr('fill',chartColor('refText')).attr('font-size',7).attr('font-family',"ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, monospace")
        .text('scenario end');
    }
  }

  const defs = svg.append('defs');

  // Scenario segment (red fill)
  const scenSeries  = series.filter(d => d.inScenario);
  const scenDates   = scenSeries.map(d => new Date(d.date + 'T12:00:00'));
  const scenVals    = scenSeries.map(d => d.nav);
  const gScen = defs.append('linearGradient').attr('id','st-grad-scen').attr('x1','0').attr('x2','0').attr('y1','0').attr('y2','1');
  gScen.append('stop').attr('offset','0%').attr('stop-color','#e05555').attr('stop-opacity',0.18);
  gScen.append('stop').attr('offset','100%').attr('stop-color','#e05555').attr('stop-opacity',0.01);
  g.append('path').datum(scenVals)
    .attr('d', d3.area().x((_,i)=>xScale(scenDates[i])).y0(ih).y1((_,i)=>yScale(scenVals[i])).curve(d3.curveMonotoneX))
    .attr('fill','url(#st-grad-scen)');
  g.append('path').datum(scenVals)
    .attr('d', d3.line().x((_,i)=>xScale(scenDates[i])).y((_,i)=>yScale(scenVals[i])).curve(d3.curveMonotoneX))
    .attr('fill','none').attr('stroke','#e05555').attr('stroke-width',1.5);

  // Recovery segment (green, if present)
  if (hasRecov) {
    // Stitch from last scenario point so the line is continuous
    const lastScen   = scenSeries[scenSeries.length - 1];
    const recovSeries = [lastScen, ...series.filter(d => !d.inScenario)];
    const recovDates  = recovSeries.map(d => new Date(d.date + 'T12:00:00'));
    const recovVals   = recovSeries.map(d => d.nav);
    const gRecov = defs.append('linearGradient').attr('id','st-grad-recov').attr('x1','0').attr('x2','0').attr('y1','0').attr('y2','1');
    gRecov.append('stop').attr('offset','0%').attr('stop-color','#4caf82').attr('stop-opacity',0.15);
    gRecov.append('stop').attr('offset','100%').attr('stop-color','#4caf82').attr('stop-opacity',0.01);
    g.append('path').datum(recovVals)
      .attr('d', d3.area().x((_,i)=>xScale(recovDates[i])).y0(ih).y1((_,i)=>yScale(recovVals[i])).curve(d3.curveMonotoneX))
      .attr('fill','url(#st-grad-recov)');
    g.append('path').datum(recovVals)
      .attr('d', d3.line().x((_,i)=>xScale(recovDates[i])).y((_,i)=>yScale(recovVals[i])).curve(d3.curveMonotoneX))
      .attr('fill','none').attr('stroke','#4caf82').attr('stroke-width',1.5);
  }

  g.append('g').attr('transform',`translate(0,${ih})`).call(
    d3.axisBottom(xScale).ticks(5).tickFormat(d3.timeFormat('%b %y')).tickSize(3)
  ).call(ax=>ax.select('.domain').remove()).selectAll('text').attr('fill','var(--text3)').attr('font-size',8).attr('font-family',"ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, monospace");
  g.append('g').call(
    d3.axisLeft(yScale).ticks(5).tickFormat(d=>d.toFixed(0)).tickSize(3)
  ).call(ax=>ax.select('.domain').remove()).selectAll('text').attr('fill','var(--text3)').attr('font-size',8).attr('font-family',"ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, monospace");

  // Hover
  wrap.style.position = 'relative';
  const vline = g.append('line').attr('y1',0).attr('y2',ih).attr('stroke',chartColor('crosshair')).attr('stroke-width',1).style('display','none');
  const dot   = g.append('circle').attr('r',3).attr('fill','var(--text2)').style('display','none');
  const htip  = (() => { const el = document.createElement('div'); Object.assign(el.style,{position:'absolute',pointerEvents:'none',opacity:'0',background:'var(--bg4)',border:'1px solid var(--border2)',padding:'6px 10px',borderRadius:'4px',fontFamily:"ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, monospace",fontSize:'10px',zIndex:'50',whiteSpace:'nowrap',transition:'opacity 0.1s',boxShadow:'0 4px 20px rgba(0,0,0,0.5)',lineHeight:'1.6'}); wrap.appendChild(el); return el; })();
  svg.on('mousemove', function(event) {
    const [mx] = d3.pointer(event, g.node());
    const idx  = Math.max(0, Math.min(vals.length-1, d3.bisectLeft(dateObjs, xScale.invert(mx))));
    const cx   = xScale(dateObjs[idx]), cy = yScale(vals[idx]);
    const ptColor = series[idx].inScenario ? '#e05555' : '#4caf82';
    vline.attr('x1',cx).attr('x2',cx).style('display',null);
    dot.attr('cx',cx).attr('cy',cy).attr('fill',ptColor).style('display',null);
    const chg = (vals[idx]-100).toFixed(2);
    htip.style.opacity='1';
    htip.innerHTML=`<div style="color:var(--text3);margin-bottom:2px">${series[idx].date}</div><div style="color:${ptColor};font-weight:500">NAV ${vals[idx].toFixed(1)}</div><div style="color:var(--text3)">${chg>=0?'+':''}${chg}%</div>`;
    const bx = wrap.getBoundingClientRect(), ex = event.clientX-bx.left;
    htip.style.left=(ex>W/2?ex-htip.offsetWidth-10:ex+10)+'px'; htip.style.top='10px';
  }).on('mouseleave',()=>{vline.style('display','none');dot.style('display','none');htip.style.opacity='0';});
}

window.stBoot            = stBoot;
window.stSelectScenario  = stSelectScenario;
window.stRunCustom       = stRunCustom;
window.stAddPosition     = stAddPosition;
window.stRemovePosition  = stRemovePosition;
window.stUpdateWeight    = stUpdateWeight;
window.stClearPositions  = stClearPositions;
window.stReRun           = stReRun;

/* ══════════════════════════════════════════════════════════════════════
   INIT
══════════════════════════════════════════════════════════════════════ */
themeInit();
stBoot();
