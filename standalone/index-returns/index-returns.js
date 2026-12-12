/* ══════════════════════════════════════════════════════════════════════
   INDEX RETURNS — standalone build
   Carved out of the PM Dashboard (index.html). This folder is self-contained:
   it loads only its own files, d3 from cdnjs, and the data file(s) named in
   window.TOOL_CONFIG (see index.html).
   Trailing, calendar-year and custom-period returns for monthly index series.
══════════════════════════════════════════════════════════════════════ */

/* ══════════════════════════════════════════════════════════════════════
   THEME  dark ↔ light  (same storage key as the dashboard, so they stay in sync)
══════════════════════════════════════════════════════════════════════ */
const THEME_KEY = 'pm_theme';
const THEMES = [
  { key: 'dark',  label: 'DARK'  },
  { key: 'light', label: 'LIGHT' },
];
let themeIdx = 0;

function themeApply(idx) {
  const t = THEMES[idx];
  if (t.key === 'dark') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', 'cream');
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
  let saved = 'dark';
  try { saved = localStorage.getItem(THEME_KEY) || 'dark'; } catch (e) {}
  themeIdx = Math.max(0, THEMES.findIndex(t => t.key === saved));
  themeApply(themeIdx);
}

function chartColor(key) {
  const light = document.documentElement.dataset.theme === 'cream';
  const map = {
    line:       light ? '#1a5cc0'              : 'var(--amber)',
    lineHex:    light ? '#1a5cc0'              : '#d4a44c',
    area:       light ? 'rgba(26,92,192,0.10)' : 'rgba(212,164,76,0.12)',
    grid:       light ? 'rgba(0,0,0,0.07)'     : 'rgba(255,255,255,0.05)',
    zero:       light ? 'rgba(0,0,0,0.20)'     : 'rgba(255,255,255,0.15)',
    crosshair:  light ? 'rgba(0,0,0,0.15)'     : 'rgba(255,255,255,0.15)',
    axis:       light ? 'rgba(0,0,0,0.08)'     : 'rgba(255,255,255,0.08)',
    tickText:   light ? 'rgba(0,0,0,0.40)'     : 'rgba(255,255,255,0.30)',
    tooltipVal: light ? '#1a5cc0'              : 'var(--amber)',
    refLine:    light ? 'rgba(0,0,0,0.20)'     : 'rgba(255,255,255,0.20)',
    refText:    light ? 'rgba(0,0,0,0.30)'     : 'rgba(255,255,255,0.30)',
    recession:  light ? 'rgba(0,0,0,0.04)'     : 'rgba(255,255,255,0.03)',
  };
  return map[key];
}

/* ══════════════════════════════════════════════════════════════════════
   BENCHMARK RETURNS
══════════════════════════════════════════════════════════════════════ */

const BR_DATA_URL = (window.TOOL_CONFIG && window.TOOL_CONFIG.returnsUrl) || './returns_data.json';
let brData = null;
let brBooted = false;
let brActivePanel = 'trailing';

async function brBoot() {
  if (!brBooted) {
    brBooted = true;
    try {
      const r = await fetch(BR_DATA_URL + '?_=' + Date.now());
      if (!r.ok) throw new Error('HTTP ' + r.status);
      brData = await r.json();
    } catch(e) {
      console.error('Benchmark returns load failed:', e);
      const el = document.getElementById('br-subtitle');
      if (el) el.textContent = 'Failed to load data';
      return;
    }
  }
  // Update subtitle
  const sub = document.getElementById('br-subtitle');
  if (sub && brData) sub.textContent = `${brData.benchmarks.length} benchmarks · as of ${brData.as_of}`;
  // Seed date inputs on first load
  const taEl = document.getElementById('br-trailing-asof');
  if (taEl && !taEl.value && brData?.as_of) taEl.value = brData.as_of;
  brInitCustomDates();
  // Render active panel
  if (brActivePanel === 'trailing') brRenderTrailing();
  else if (brActivePanel === 'calendar') brRenderCalendar();
  else brRenderCustom();
}

function brTab(panel, btn) {
  brActivePanel = panel;
  document.querySelectorAll('#br-tab-pills .pill').forEach(p => p.classList.remove('active'));
  if (btn) btn.classList.add('active');
  document.getElementById('br-panel-trailing').style.display = panel === 'trailing' ? 'flex' : 'none';
  document.getElementById('br-panel-calendar').style.display = panel === 'calendar'  ? 'flex' : 'none';
  document.getElementById('br-panel-custom').style.display   = panel === 'custom'    ? 'flex' : 'none';
  if (!brData) return;
  if (panel === 'trailing') brRenderTrailing();
  else if (panel === 'calendar') brRenderCalendar();
  else brRenderCustom();
}

function brInitCustomDates() {
  if (!brData) return;
  const endStr   = brData.as_of || new Date().toISOString().slice(0, 10);
  const startD   = new Date(endStr + 'T00:00:00Z');
  startD.setFullYear(startD.getFullYear() - 5);
  const startStr = startD.toISOString().slice(0, 10);
  const sEl = document.getElementById('br-custom-start');
  const eEl = document.getElementById('br-custom-end');
  if (sEl && !sEl.value) sEl.value = startStr;
  if (eEl && !eEl.value) eEl.value = endStr;
}

function brCalcCustom(bm, startDate, endDate) {
  const data = bm.data;
  if (!data.length) return null;
  // NA if benchmark inception is after the requested start (doesn't cover full period)
  if (data[data.length - 1].d > startDate) return null;
  const pts = data.filter(p => p.d >= startDate && p.d <= endDate);
  if (!pts.length) return null;
  const compound   = brCompound(pts);
  const months     = pts.length;
  const annualized = months > 12;
  return { value: annualized ? brAnn(compound, months / 12) : compound, annualized, months };
}

function brRenderCustom() {
  if (!brData) return;
  const startDate = document.getElementById('br-custom-start')?.value;
  const endDate   = document.getElementById('br-custom-end')?.value;

  if (!startDate || !endDate || startDate >= endDate) {
    document.getElementById('br-custom-tbody').innerHTML =
      `<tr><td colspan="2" style="text-align:center;color:var(--text3);font-family:var(--mono);font-size:11px;padding:20px">Select a valid date range and click Apply.</td></tr>`;
    return;
  }

  // Build header label
  const fmtD  = s => new Date(s + 'T00:00:00Z').toLocaleDateString('en-US', { month:'short', year:'numeric', timeZone:'UTC' });
  const start = new Date(startDate + 'T00:00:00Z');
  const end   = new Date(endDate   + 'T00:00:00Z');
  const months = Math.round((end - start) / (365.25 / 12 * 24 * 60 * 60 * 1000));
  const isAnn  = months > 12;
  const colHdr = `${fmtD(startDate)} – ${fmtD(endDate)}${isAnn ? ' (ann.)' : ''}`;

  const thead = document.getElementById('br-custom-thead');
  if (thead) thead.innerHTML =
    `<th style="text-align:left;min-width:170px">Benchmark</th><th>${colHdr}</th>`;

  const meta = document.getElementById('br-custom-meta');
  if (meta) meta.textContent = `${months} month${months !== 1 ? 's' : ''}${isAnn ? ' · annualized' : ''}`;

  const tbody = document.getElementById('br-custom-tbody');
  if (!tbody) return;
  let html = '', lastGroup = null;
  for (const bm of brData.benchmarks) {
    if (bm.group !== lastGroup) {
      html += `<tr class="mk-group-hdr"><td colspan="2">${bm.group}</td></tr>`;
      lastGroup = bm.group;
    }
    const r = brCalcCustom(bm, startDate, endDate);
    html += `<tr class="mk-row">
      <td style="text-align:left;padding-left:10px">${bm.name}</td>
      <td>${r === null ? '<span style="color:var(--text3);font-size:9px">NA</span>' : brFmt(r.value)}</td>
    </tr>`;
  }
  tbody.innerHTML = html;
}

// ── Maths ──────────────────────────────────────────────────────────────────

function brCompound(pts) {
  // pts: [{d, r}] where r is a percentage like -7.18
  // returns a decimal like -0.0718
  return pts.reduce((acc, p) => acc * (1 + p.r / 100), 1) - 1;
}

function brAnn(dec, years) {
  return Math.pow(1 + dec, 1 / years) - 1;
}

function brCalcTrailing(bm, asOf) {
  // Filter the benchmark's data to everything on or before the asOf date,
  // so all trailing windows are anchored to the user-selected end point.
  const allData = bm.data; // newest first, full history
  const data    = asOf ? allData.filter(p => p.d <= asOf) : allData;
  if (!data.length || !asOf) return {};
  const year   = asOf.substring(0, 4);
  const mo     = parseInt(asOf.substring(5, 7)) - 1; // 0-indexed
  const qStart = `${year}-${String(Math.floor(mo / 3) * 3 + 1).padStart(2, '0')}-01`;

  const m1   = data.length >= 1  ? data[0].r / 100 : null;
  const qtd  = (() => { const p = data.filter(x => x.d >= qStart); return p.length ? brCompound(p) : null; })();
  const ytd  = (() => { const p = data.filter(x => x.d.startsWith(year)); return p.length ? brCompound(p) : null; })();
  const y1   = data.length >= 12  ? brCompound(data.slice(0, 12))                          : null;
  const y3   = data.length >= 36  ? brAnn(brCompound(data.slice(0, 36)),  3)               : null;
  const y5   = data.length >= 60  ? brAnn(brCompound(data.slice(0, 60)),  5)               : null;
  const y10  = data.length >= 120 ? brAnn(brCompound(data.slice(0, 120)), 10)              : null;
  const y20  = data.length >= 240 ? brAnn(brCompound(data.slice(0, 240)), 20)              : null;
  const y30  = data.length >= 360 ? brAnn(brCompound(data.slice(0, 360)), 30)              : null;
  const inc  = data.length ? (data.length > 12 ? brAnn(brCompound(data), data.length / 12) : brCompound(data)) : null;
  // Inception date: oldest data point (last element, data is newest-first)
  const inceptionDate = data.length ? (() => {
    const d = new Date(data[data.length - 1].d + 'T00:00:00Z');
    return d.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  })() : '—';
  return { m1, qtd, ytd, y1, y3, y5, y10, y20, y30, inc, inceptionDate };
}

function brCalcCalYear(bm, year) {
  const pts = bm.data.filter(p => p.d.startsWith(String(year)));
  return pts.length ? brCompound(pts) : null;
}

// ── Formatting ─────────────────────────────────────────────────────────────

function brFmt(v) {
  if (v == null) return `<span style="color:var(--text3);font-size:9px">NA</span>`;
  const pct = v * 100;
  const cls  = pct > 0.05 ? 'td-up' : pct < -0.05 ? 'td-dn' : 'td-flat';
  return `<span class="${cls}">${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%</span>`;
}

function brFmtHeat(v) {
  if (v == null) return `<span style="color:var(--text3)">—</span>`;
  const pct = v * 100;
  const cls  = pct > 0.05 ? 'td-up' : pct < -0.05 ? 'td-dn' : 'td-flat';
  return `<span class="${cls}">${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%</span>`;
}

function brHeatStyle(v) {
  if (v == null) return '';
  const p = v * 100;
  if (p >  20) return 'background:rgba(76,175,130,0.30)';
  if (p >  10) return 'background:rgba(76,175,130,0.18)';
  if (p >   5) return 'background:rgba(76,175,130,0.10)';
  if (p >   0) return 'background:rgba(76,175,130,0.04)';
  if (p >  -5) return 'background:rgba(224,85,85,0.04)';
  if (p > -10) return 'background:rgba(224,85,85,0.10)';
  if (p > -20) return 'background:rgba(224,85,85,0.18)';
  return 'background:rgba(224,85,85,0.30)';
}

// ── Renderers ──────────────────────────────────────────────────────────────

function brRenderTrailing() {
  if (!brData) return;
  const tbody = document.getElementById('br-trailing-tbody');
  if (!tbody) return;
  const asOf = document.getElementById('br-trailing-asof')?.value || brData.as_of;
  let html = '', lastGroup = null;
  for (const bm of brData.benchmarks) {
    if (bm.group !== lastGroup) {
      html += `<tr class="mk-group-hdr"><td colspan="12">${bm.group}</td></tr>`;
      lastGroup = bm.group;
    }
    const t = brCalcTrailing(bm, asOf);
    html += `<tr class="mk-row">
      <td style="text-align:left;padding-left:10px">${bm.name}</td>
      <td>${brFmt(t.m1)}</td><td>${brFmt(t.qtd)}</td><td>${brFmt(t.ytd)}</td>
      <td>${brFmt(t.y1)}</td><td>${brFmt(t.y3)}</td><td>${brFmt(t.y5)}</td>
      <td>${brFmt(t.y10)}</td><td>${brFmt(t.y20)}</td><td>${brFmt(t.y30)}</td>
      <td>${brFmt(t.inc)}</td>
      <td style="font-family:var(--mono);font-size:10px;color:var(--text3);text-align:right">${t.inceptionDate}</td>
    </tr>`;
  }
  tbody.innerHTML = html;
}

function brRenderCalendar() {
  if (!brData) return;
  const wrap = document.getElementById('br-calendar-wrap');
  if (!wrap) return;

  // Year range: current year down to earliest year in dataset
  const curYear = new Date().getFullYear();
  let minYear = curYear;
  for (const bm of brData.benchmarks) {
    if (bm.data.length) minYear = Math.min(minYear, parseInt(bm.data[bm.data.length - 1].d));
  }
  const years = [];
  for (let y = curYear; y >= minYear; y--) years.push(y);

  const stickyTh = 'style="text-align:left;min-width:170px;position:sticky;left:0;background:var(--bg2);z-index:2"';
  const stickyTd = 'style="text-align:left;padding-left:10px;position:sticky;left:0;background:var(--bg2)"';

  let thead = `<tr><th ${stickyTh}>Benchmark</th>`;
  for (const y of years) thead += `<th style="min-width:58px">${y === curYear ? y + '*' : y}</th>`;
  thead += `</tr>`;

  let tbody = '';
  let lastGroup = null;
  for (const bm of brData.benchmarks) {
    if (bm.group !== lastGroup) {
      tbody += `<tr class="mk-group-hdr"><td colspan="${years.length + 1}" style="position:sticky;left:0">${bm.group}</td></tr>`;
      lastGroup = bm.group;
    }
    tbody += `<tr class="mk-row"><td ${stickyTd}>${bm.name}</td>`;
    for (const y of years) {
      const v = brCalcCalYear(bm, y);
      tbody += `<td style="${brHeatStyle(v)}">${brFmtHeat(v)}</td>`;
    }
    tbody += `</tr>`;
  }

  wrap.innerHTML = `<table class="data-table" style="min-width:${170 + years.length * 58}px;">
    <thead>${thead}</thead><tbody>${tbody}</tbody></table>`;
}

/* ── Export ─────────────────────────────────────────────────────────── */
// Export all index return monthly series in one CSV (dates as rows, indices as columns)
function brExportAllCSV() {
  if (!brData?.benchmarks?.length) { alert('Index returns data not loaded'); return; }
  const asOf = brData.as_of || '';

  // Collect all unique dates across all benchmarks (sorted oldest → newest)
  const dateSet = new Set();
  brData.benchmarks.forEach(bm => bm.data.forEach(pt => dateSet.add(pt.d)));
  const dates = Array.from(dateSet).sort();

  // Build a lookup: benchmarkName → { date → return }
  const lookup = {};
  brData.benchmarks.forEach(bm => {
    lookup[bm.name] = {};
    bm.data.forEach(pt => { lookup[bm.name][pt.d] = pt.r; });
  });

  const names = brData.benchmarks.map(bm => bm.name);
  // Quote names that contain commas
  const headers = ['Date', ...names.map(n => n.includes(',') ? `"${n}"` : n)];
  const rows = [
    `# Index Returns — Monthly Total Return (%) — As of ${asOf}`,
    headers.join(','),
    ...dates.map(d => {
      const vals = names.map(n => {
        const v = lookup[n][d];
        return v !== undefined ? v : '';
      });
      return [d, ...vals].join(',');
    })
  ];

  const blob = new Blob([rows.join('\n')], {type:'text/csv'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `index_returns_monthly_${asOf}.csv`; a.click();
}

/* ══════════════════════════════════════════════════════════════════════
   INIT
══════════════════════════════════════════════════════════════════════ */
themeInit();
brBoot();
