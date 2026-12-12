/* ══════════════════════════════════════════════════════════════════════
   BENCHMARK BUILDER — standalone build
   Carved out of the PM Dashboard (index.html). This folder is self-contained:
   it loads only its own files, d3 from cdnjs, and the data file(s) named in
   window.TOOL_CONFIG (see index.html).
   Blend index series into custom benchmarks (with period breaks) and view returns.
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
   DATA
══════════════════════════════════════════════════════════════════════ */
const BB_DATA_URL       = (window.TOOL_CONFIG && window.TOOL_CONFIG.returnsUrl) || './returns_data.json';
const BB_ST_HANDOFF_KEY = 'st_handoff_positions';   // read by the standalone Stress Tester
let bbIndexData = null;   // { as_of, benchmarks: [{ name, group, data: [{ d, r }] }] } — data newest-first

async function bbLoadData() {
  try {
    const r = await fetch(BB_DATA_URL + '?_=' + Date.now());
    if (!r.ok) throw new Error('HTTP ' + r.status);
    bbIndexData = await r.json();
  } catch (e) {
    console.error('Index returns load failed:', e);
    const tbody = document.getElementById('bb-trailing-tbody');
    if (tbody) tbody.innerHTML = `<tr><td colspan="11" style="color:var(--red);font-family:var(--mono);font-size:10px">Failed to load index returns data (${e.message})</td></tr>`;
  }
}

// Hand the blend's current components to the Stress Tester, then open it.
function bbOpenStressTester(positions) {
  const url = window.TOOL_CONFIG && window.TOOL_CONFIG.stressTesterUrl;
  if (!url) { alert('Stress Tester location is not configured (TOOL_CONFIG.stressTesterUrl).'); return; }
  try { localStorage.setItem(BB_ST_HANDOFF_KEY, JSON.stringify(positions)); } catch (e) {}
  // Inside the dashboard's Tools Lab (?lab=1) let the lab switch tabs; otherwise navigate.
  if (window.parent !== window && new URLSearchParams(location.search).has('lab')) {
    window.parent.postMessage({ type: 'open-tool', tool: 'stress-tester' }, location.origin);
  } else {
    window.location.href = url;
  }
}

/* ══════════════════════════════════════════════════════════════════════
   RETURN MATH  (same calculations as the Index Returns tool)
══════════════════════════════════════════════════════════════════════ */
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

/* ══════════════════════════════════════════════════════════════════════
   BENCHMARK BUILDER
══════════════════════════════════════════════════════════════════════ */
const BB_DEFAULTS = [
  { id:'bb_6040', name:'60/40 ACWI / AGG', components:[{name:'MSCI ACWI (Net)',weight:60},{name:'Bloomberg US Agg',weight:40}] },
  { id:'bb_6535', name:'65/35 ACWI / AGG', components:[{name:'MSCI ACWI (Net)',weight:65},{name:'Bloomberg US Agg',weight:35}] },
  { id:'bb_7030', name:'70/30 ACWI / AGG', components:[{name:'MSCI ACWI (Net)',weight:70},{name:'Bloomberg US Agg',weight:30}] },
  { id:'bb_7525', name:'75/25 ACWI / AGG', components:[{name:'MSCI ACWI (Net)',weight:75},{name:'Bloomberg US Agg',weight:25}] },
  { id:'bb_8020', name:'80/20 ACWI / AGG', components:[{name:'MSCI ACWI (Net)',weight:80},{name:'Bloomberg US Agg',weight:20}] },
];

const BB_LS_KEY = 'bb_custom_benchmarks';
let bbState = {
  benchmarks: [],   // all active benchmarks (defaults + user-saved)
  activeId:   null,
  resultPanel:'trailing',
  blended:    {},   // id → [{d,r},...] synthetic series
};
let bbBooted = false;

// ── Boot & data ────────────────────────────────────────────────────────────

async function bbBoot() {
  if (!bbBooted) {
    bbBooted = true;
    await bbLoadData();
  }
  // Merge defaults + user-saved (localStorage)
  let saved = [];
  try { saved = JSON.parse(localStorage.getItem(BB_LS_KEY) || '[]'); } catch(e) {}
  // Defaults always present; user benchmarks appended after
  const defaultIds = new Set(BB_DEFAULTS.map(b => b.id));
  bbState.benchmarks = [
    ...BB_DEFAULTS,
    ...saved.filter(b => !defaultIds.has(b.id)),
  ];
  // Pre-compute blended series for all benchmarks
  for (const bm of bbState.benchmarks) bbState.blended[bm.id] = bbBlendSeries(bm.components);
  // Select first by default
  if (!bbState.activeId) bbState.activeId = bbState.benchmarks[0]?.id;
  bbRenderPills();
  bbLoadEditor(bbState.activeId);
  bbRenderResults();
}

// ── Blending ───────────────────────────────────────────────────────────────

function bbBlendSeries(components) {
  if (!bbIndexData || !components?.length) return null;
  // Resolve each component to its data array
  const resolved = components.map(c => ({
    weight: c.weight,
    data:   bbIndexData.benchmarks.find(b => b.name === c.name)?.data || [],
  }));
  if (resolved.some(c => !c.data.length)) return null;
  // Build date → return maps per component
  const maps = resolved.map(c => Object.fromEntries(c.data.map(p => [p.d, p.r])));
  // Intersection of dates where every component has a value
  const dates = resolved[0].data.map(p => p.d).filter(d => resolved.every((_, i) => maps[i][d] != null));
  if (!dates.length) return null;
  // Weighted average return for each date
  return dates.map(d => ({
    d,
    r: +resolved.reduce((s, c, i) => s + (c.weight / 100) * maps[i][d], 0).toFixed(6),
  }));  // already newest-first because source data is newest-first
}

// ── Pills ──────────────────────────────────────────────────────────────────

function bbRenderPills() {
  const el = document.getElementById('bb-pills');
  if (!el) return;
  el.innerHTML = bbState.benchmarks.map(bm =>
    `<div class="pill${bm.id === bbState.activeId ? ' active' : ''}"
      onclick="bbSelectBenchmark('${bm.id}')">${bm.name}</div>`
  ).join('') +
  `<div class="pill" onclick="bbNewBenchmark()" style="border-style:dashed">+ New</div>`;
}

function bbSelectBenchmark(id) {
  bbState.activeId = id;
  bbRenderPills();
  bbLoadEditor(id);
  bbRenderResults();
}

// ── Editor ─────────────────────────────────────────────────────────────────

function bbLoadEditor(id) {
  const bm = bbState.benchmarks.find(b => b.id === id);
  if (!bm) return;
  document.getElementById('bb-name').value = bm.name;
  // Clone components so edits don't mutate the saved state until Save
  bbState._editComponents = bm.components.map(c => ({...c}));
  bbRenderEditorRows();
  // Hide Delete for default benchmarks
  const del = document.getElementById('bb-delete-btn');
  if (del) del.style.display = BB_DEFAULTS.some(d => d.id === id) ? 'none' : '';
}

function bbRenderEditorRows() {
  const indices = bbIndexData?.benchmarks.map(b => b.name) || [];
  const tbody = document.getElementById('bb-editor-body');
  if (!tbody) return;
  tbody.innerHTML = (bbState._editComponents || []).map((c, i) => `
    <tr style="border-bottom:1px solid var(--border);">
      <td style="padding:6px 0;">
        <select onchange="bbState._editComponents[${i}].name=this.value;bbUpdateTotal()"
          style="background:var(--bg3);border:1px solid var(--border);color:var(--text);font-family:var(--mono);font-size:11px;padding:3px 6px;border-radius:4px;width:100%;max-width:320px;">
          ${indices.map(n => `<option${n===c.name?' selected':''}>${n}</option>`).join('')}
        </select>
      </td>
      <td style="padding:6px 0;text-align:right;">
        <input type="number" min="0" max="100" step="0.1" value="${c.weight}"
          onchange="bbState._editComponents[${i}].weight=+this.value;bbUpdateTotal()"
          style="width:70px;background:var(--bg3);border:1px solid var(--border);color:var(--text);font-family:var(--mono);font-size:11px;padding:3px 6px;border-radius:4px;text-align:right;">
        <span style="font-family:var(--mono);font-size:11px;color:var(--text3)">%</span>
      </td>
      <td style="padding:6px 0 6px 8px;">
        <button onclick="bbRemoveComponent(${i})"
          style="background:transparent;border:none;color:var(--text3);cursor:pointer;font-size:13px;padding:0 4px;">×</button>
      </td>
    </tr>`).join('');
  bbUpdateTotal();
}

function bbUpdateTotal() {
  const total = (bbState._editComponents || []).reduce((s, c) => s + (+c.weight || 0), 0);
  const el = document.getElementById('bb-weight-total');
  if (!el) return;
  const ok = Math.abs(total - 100) < 0.01;
  el.textContent = `Total: ${total.toFixed(1)}%`;
  el.style.color = ok ? 'var(--green)' : 'var(--red)';
}

function bbAddComponent() {
  const first = bbIndexData?.benchmarks[0]?.name || '';
  bbState._editComponents = [...(bbState._editComponents || []), { name: first, weight: 0 }];
  bbRenderEditorRows();
}

function bbRemoveComponent(i) {
  bbState._editComponents.splice(i, 1);
  bbRenderEditorRows();
}

// ── Calculate / Save / Delete ──────────────────────────────────────────────

function bbCalculate() {
  const total = (bbState._editComponents || []).reduce((s, c) => s + (+c.weight || 0), 0);
  if (Math.abs(total - 100) > 0.01) {
    alert(`Weights must sum to 100% (currently ${total.toFixed(1)}%).`);
    return;
  }
  // Update blended series for active benchmark using current editor components
  bbState.blended[bbState.activeId] = bbBlendSeries(bbState._editComponents);
  bbRenderResults();
}

function bbSave() {
  const total = (bbState._editComponents || []).reduce((s, c) => s + (+c.weight || 0), 0);
  if (Math.abs(total - 100) > 0.01) {
    alert(`Weights must sum to 100% (currently ${total.toFixed(1)}%).`);
    return;
  }
  const name = document.getElementById('bb-name')?.value.trim() || 'Custom Benchmark';
  const bm = bbState.benchmarks.find(b => b.id === bbState.activeId);
  if (bm) {
    bm.name = name;
    bm.components = bbState._editComponents.map(c => ({...c}));
    bbState.blended[bm.id] = bbBlendSeries(bm.components);
  }
  bbPersist();
  bbRenderPills();
  bbRenderResults();
}

function bbNewBenchmark() {
  const id = 'bb_custom_' + Date.now();
  const bm = { id, name: 'New Benchmark', components: [
    { name: bbIndexData?.benchmarks[0]?.name || '', weight: 100 },
  ]};
  bbState.benchmarks.push(bm);
  bbState.blended[id] = null;
  bbState.activeId = id;
  bbPersist();
  bbRenderPills();
  bbLoadEditor(id);
  bbRenderResults();
}

function bbDeleteActive() {
  if (BB_DEFAULTS.some(d => d.id === bbState.activeId)) return; // can't delete defaults
  bbState.benchmarks = bbState.benchmarks.filter(b => b.id !== bbState.activeId);
  delete bbState.blended[bbState.activeId];
  bbState.activeId = bbState.benchmarks[0]?.id;
  bbPersist();
  bbRenderPills();
  bbLoadEditor(bbState.activeId);
  bbRenderResults();
}

function bbPersist() {
  // Only persist user-created benchmarks (not defaults)
  const defaultIds = new Set(BB_DEFAULTS.map(b => b.id));
  const custom = bbState.benchmarks.filter(b => !defaultIds.has(b.id));
  try { localStorage.setItem(BB_LS_KEY, JSON.stringify(custom)); } catch(e) {}
}

// ── Results ────────────────────────────────────────────────────────────────

function bbResultTab(panel, btn) {
  bbState.resultPanel = panel;
  document.querySelectorAll('#bb-result-pills .pill').forEach(p => p.classList.remove('active'));
  if (btn) btn.classList.add('active');
  document.getElementById('bb-panel-trailing').style.display = panel === 'trailing' ? '' : 'none';
  document.getElementById('bb-panel-calendar').style.display  = panel === 'calendar'  ? '' : 'none';
  bbRenderResults();
}

function bbRenderResults() {
  if (bbState.resultPanel === 'trailing') bbRenderBBTrailing();
  else bbRenderBBCalendar();
}

function bbRenderBBTrailing() {
  const tbody = document.getElementById('bb-trailing-tbody');
  if (!tbody) return;
  let html = '';
  for (const bm of bbState.benchmarks) {
    const series = bbState.blended[bm.id];
    if (!series) {
      html += `<tr class="mk-row">
        <td style="text-align:left;padding-left:10px;font-weight:${bm.id===bbState.activeId?'600':'400'}">${bm.name}</td>
        <td colspan="10" style="color:var(--text3);font-family:var(--mono);font-size:9px">No data — check index names and weights</td>
      </tr>`;
      continue;
    }
    const synth = { data: series };
    const t = brCalcTrailing(synth, bbIndexData.as_of);
    const bold = bm.id === bbState.activeId ? 'font-weight:600' : '';
    html += `<tr class="mk-row">
      <td style="text-align:left;padding-left:10px;${bold}">${bm.name}</td>
      <td>${brFmt(t.m1)}</td><td>${brFmt(t.qtd)}</td><td>${brFmt(t.ytd)}</td>
      <td>${brFmt(t.y1)}</td><td>${brFmt(t.y3)}</td><td>${brFmt(t.y5)}</td>
      <td>${brFmt(t.y10)}</td><td>${brFmt(t.y20)}</td><td>${brFmt(t.y30)}</td>
      <td>${brFmt(t.inc)}</td>
    </tr>`;
  }
  tbody.innerHTML = html;
}

function bbRenderBBCalendar() {
  const wrap = document.getElementById('bb-calendar-wrap');
  if (!wrap) return;
  const curYear = new Date().getFullYear();
  // Find earliest year across all blended series
  let minYear = curYear;
  for (const bm of bbState.benchmarks) {
    const s = bbState.blended[bm.id];
    if (s?.length) minYear = Math.min(minYear, parseInt(s[s.length - 1].d));
  }
  const years = [];
  for (let y = curYear; y >= minYear; y--) years.push(y);
  let thead = `<tr><th style="text-align:left;min-width:170px">Benchmark</th>`;
  for (const y of years) thead += `<th style="min-width:58px">${y === curYear ? y + '*' : y}</th>`;
  thead += `</tr>`;
  let tbody = '';
  for (const bm of bbState.benchmarks) {
    const series = bbState.blended[bm.id];
    const bold = bm.id === bbState.activeId ? 'font-weight:600' : '';
    tbody += `<tr class="mk-row"><td style="text-align:left;padding-left:10px;${bold}">${bm.name}</td>`;
    if (!series) {
      tbody += `<td colspan="${years.length}" style="color:var(--text3);font-family:var(--mono);font-size:9px">No data</td>`;
    } else {
      const synth = { data: series };
      for (const y of years) {
        const v = brCalcCalYear(synth, y);
        tbody += `<td style="${brHeatStyle(v)}">${brFmtHeat(v)}</td>`;
      }
    }
    tbody += `</tr>`;
  }
  wrap.innerHTML = `<table class="data-table" style="min-width:${170 + years.length * 58}px;">
    <thead>${thead}</thead><tbody>${tbody}</tbody></table>`;
}

// ── BB as-of date wiring ───────────────────────────────────────────────────

// Override bbRenderBBTrailing to respect the as-of date selector
const _bbRenderBBTrailingOrig = bbRenderBBTrailing;
bbRenderBBTrailing = function() {
  if (!bbIndexData) return;
  const tbody = document.getElementById('bb-trailing-tbody');
  if (!tbody) return;
  // Seed as-of input on first render
  const asofEl = document.getElementById('bb-asof');
  if (asofEl && !asofEl.value && bbIndexData.as_of) asofEl.value = bbIndexData.as_of;
  const asOf = asofEl?.value || bbIndexData.as_of;

  let html = '';
  for (const bm of bbState.benchmarks) {
    const series = bbState.blended[bm.id];
    if (!series) {
      html += `<tr class="mk-row">
        <td style="text-align:left;padding-left:10px;font-weight:${bm.id===bbState.activeId?'600':'400'}">${bm.name}</td>
        <td colspan="10" style="color:var(--text3);font-family:var(--mono);font-size:9px">No data — check index names and weights</td>
      </tr>`;
      continue;
    }
    const synth = { data: series };
    const t = brCalcTrailing(synth, asOf);
    const bold = bm.id === bbState.activeId ? 'font-weight:600' : '';
    html += `<tr class="mk-row">
      <td style="text-align:left;padding-left:10px;${bold}">${bm.name}</td>
      <td>${brFmt(t.m1)}</td><td>${brFmt(t.qtd)}</td><td>${brFmt(t.ytd)}</td>
      <td>${brFmt(t.y1)}</td><td>${brFmt(t.y3)}</td><td>${brFmt(t.y5)}</td>
      <td>${brFmt(t.y10)}</td><td>${brFmt(t.y20)}</td><td>${brFmt(t.y30)}</td>
      <td>${brFmt(t.inc)}</td>
    </tr>`;
  }
  tbody.innerHTML = html;
};

// ── Sub-period reconstitution ──────────────────────────────────────────────

function bbGetActivePeriods() {
  const bm = bbState.benchmarks.find(b => b.id === bbState.activeId);
  if (!bm) return [];
  if (bm.periods?.length) return bm.periods;
  // Single-period benchmark — normalise to periods format
  return [{ end: null, components: bm.components || [] }];
}

function bbAddPeriodBreak() {
  // Get or create periods array for active benchmark
  const bm = bbState.benchmarks.find(b => b.id === bbState.activeId);
  if (!bm) return;
  // Convert to multi-period if needed
  if (!bm.periods) {
    bm.periods = [{ end: null, components: (bm.components || []).map(c => ({...c})) }];
    delete bm.components;
  }
  // Insert a new EARLIER period before the last one
  const currentComponents = bm.periods.at(-1).components.map(c => ({...c}));
  const breakDate = prompt('Enter period break date (YYYY-MM-DD):\nComponents before this date will form the earlier period.', '2020-01-01');
  if (!breakDate || !/^\d{4}-\d{2}-\d{2}$/.test(breakDate)) return;
  // Find the position to insert (maintain chronological order of ends)
  const insertBefore = bm.periods.findIndex(p => !p.end || p.end > breakDate);
  bm.periods.splice(insertBefore, 0, { end: breakDate, components: currentComponents });
  bbRenderPeriodsUI();
  bbState.blended[bm.id] = bbBlendSeries(bm);
  bbRenderResults();
}

function bbRenderPeriodsUI() {
  const bm = bbState.benchmarks.find(b => b.id === bbState.activeId);
  const listEl = document.getElementById('bb-periods-list');
  const labelEl = document.getElementById('bb-period-label');
  if (!listEl) return;

  if (!bm?.periods || bm.periods.length <= 1) {
    listEl.style.display = 'none';
    if (labelEl) labelEl.style.display = 'none';
    return;
  }

  listEl.style.display = '';
  // Show all periods except the last (current) — those are prior periods
  const prior = bm.periods.slice(0, -1);
  listEl.innerHTML = `<div style="font-family:var(--mono);font-size:9px;color:var(--text3);margin-bottom:6px;">PRIOR PERIODS</div>` +
    prior.map((p, i) => {
      const summary = p.components.map(c => `${c.name} ${c.weight}%`).join(', ');
      return `<div style="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid var(--border);">
        <span style="font-family:var(--mono);font-size:10px;color:var(--text3)">Through</span>
        <input type="date" value="${p.end||''}"
          style="background:var(--bg3);border:1px solid var(--border);color:var(--text);font-family:var(--mono);font-size:10px;padding:2px 6px;border-radius:3px;"
          onchange="bbUpdatePeriodEnd(${i},this.value)">
        <span style="font-family:var(--mono);font-size:10px;color:var(--text2);flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${summary}</span>
        <button onclick="bbEditPeriod(${i})" style="background:transparent;border:1px solid var(--border);color:var(--text3);padding:2px 8px;border-radius:3px;font-family:var(--mono);font-size:9px;cursor:pointer;">Edit</button>
        <button onclick="bbDeletePeriod(${i})" style="background:transparent;border:none;color:var(--text3);padding:2px 4px;font-size:13px;cursor:pointer;">×</button>
      </div>`;
    }).join('');

  // Label which period is active in the editor
  if (labelEl) {
    labelEl.style.display = '';
    const editIdx = bbState._editingPeriodIdx ?? bm.periods.length - 1;
    labelEl.textContent = editIdx === bm.periods.length - 1
      ? 'Editing: Current period (most recent)'
      : `Editing: Period through ${bm.periods[editIdx].end}`;
  }
}

function bbUpdatePeriodEnd(idx, newDate) {
  const bm = bbState.benchmarks.find(b => b.id === bbState.activeId);
  if (!bm?.periods) return;
  bm.periods[idx].end = newDate;
  bbState.blended[bm.id] = bbBlendSeries(bm);
  bbRenderResults();
}

function bbEditPeriod(idx) {
  const bm = bbState.benchmarks.find(b => b.id === bbState.activeId);
  if (!bm?.periods) return;
  bbState._editingPeriodIdx = idx;
  bbState._editComponents = bm.periods[idx].components.map(c => ({...c}));
  bbRenderEditorRows();
  bbRenderPeriodsUI();
}

function bbDeletePeriod(idx) {
  const bm = bbState.benchmarks.find(b => b.id === bbState.activeId);
  if (!bm?.periods || bm.periods.length <= 1) return;
  bm.periods.splice(idx, 1);
  if (bm.periods.length === 1) {
    // Revert to simple mode
    bm.components = bm.periods[0].components;
    delete bm.periods;
  }
  bbState._editingPeriodIdx = null;
  bbState._editComponents = (bm.periods?.at(-1) || bm).components.map(c => ({...c}));
  bbRenderEditorRows();
  bbRenderPeriodsUI();
  bbState.blended[bm.id] = bbBlendSeries(bm);
  bbRenderResults();
}

// Updated bbSave to handle multi-period
const _bbSaveOrig = bbSave;
bbSave = function() {
  const total = (bbState._editComponents || []).reduce((s, c) => s + (+c.weight || 0), 0);
  if (Math.abs(total - 100) > 0.01) { alert(`Weights must sum to 100% (currently ${total.toFixed(1)}%).`); return; }
  const name = document.getElementById('bb-name')?.value.trim() || 'Custom Benchmark';
  const bm = bbState.benchmarks.find(b => b.id === bbState.activeId);
  if (!bm) return;
  bm.name = name;
  if (bm.periods) {
    const idx = bbState._editingPeriodIdx ?? bm.periods.length - 1;
    bm.periods[idx].components = bbState._editComponents.map(c => ({...c}));
  } else {
    bm.components = bbState._editComponents.map(c => ({...c}));
  }
  bbState._editingPeriodIdx = null;
  bbState.blended[bm.id] = bbBlendSeries(bm);
  bbPersist();
  bbRenderPills();
  bbRenderPeriodsUI();
  bbRenderResults();
};

// Updated bbBlendSeries to handle multi-period benchmarks
const _bbBlendSeriesOrig = bbBlendSeries;
bbBlendSeries = function(bmOrComponents) {
  // Accept either a benchmark object {periods?:[], components?:[]} or a components array
  const bm = Array.isArray(bmOrComponents) ? { components: bmOrComponents } : bmOrComponents;
  if (!bm.periods || bm.periods.length === 0) {
    return _bbBlendSeriesOrig(bm.components || bm);
  }
  // Multi-period: compute each period separately then stitch together
  const allPoints = {};
  let prevEnd = null;
  for (const period of bm.periods) {
    const series = _bbBlendSeriesOrig(period.components);
    if (!series) continue;
    for (const pt of series) {
      if (prevEnd && pt.d <= prevEnd) continue;
      if (period.end && pt.d > period.end) continue;
      allPoints[pt.d] = pt.r;
    }
    prevEnd = period.end;
  }
  return Object.entries(allPoints)
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([d, r]) => ({ d, r }));
};

// ── Push to Stress Tester ─────────────────────────────────────────────────

function bbPushToStressTester() {
  const bm = bbState.benchmarks.find(b => b.id === bbState.activeId);
  if (!bm) return;
  const comps  = bm.periods ? bm.periods.at(-1).components : (bm.components || []);
  const totalW = comps.reduce((s, c) => s + (+c.weight || 0), 0);
  if (!totalW) { alert('Benchmark has no components.'); return; }
  // Index names from bbIndexData are used directly — no ETF ticker mapping needed
  const positions = comps.map(c => ({ ticker: c.name, weight: c.weight, name: c.name }));
  bbOpenStressTester(positions);
}

// Updated bbLoadEditor to reset period state and refresh periods UI
const _bbLoadEditorOrig = bbLoadEditor;
bbLoadEditor = function(id) {
  bbState._editingPeriodIdx = null;
  _bbLoadEditorOrig(id);
  bbRenderPeriodsUI();
};

/* ══════════════════════════════════════════════════════════════════════
   INIT
══════════════════════════════════════════════════════════════════════ */
themeInit();
bbBoot();
