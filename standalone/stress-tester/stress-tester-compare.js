/* ══════════════════════════════════════════════════════════════════════
   ALLOCATION COMPARISON
   Max peak-to-trough drawdown of MSCI ACWI / Bloomberg US Agg blends
   (0/100 … 100/0 in 5% steps) across the historical stress scenarios.

   Uses the single-portfolio view's own calculation: stBuildNavSeries()
   compounds monthly-rebalanced blend returns from the month after the
   scenario start through the scenario end, and max drawdown is the largest
   peak-to-trough decline of that month-end NAV path.

   The chart is one 16:9 SVG (1600×900) that serves as both the on-screen
   preview and the PowerPoint export, so what you see is what you paste.
   Loaded after stress-tester.js (uses ST_SCENARIOS, stBuildNavSeries, stReady).
══════════════════════════════════════════════════════════════════════ */

const CMP_EQUITY_INDEX = 'MSCI ACWI (Net)';
const CMP_BOND_INDEX   = 'Bloomberg US Agg';
const CMP_LEVELS       = Array.from({ length: 21 }, (_, i) => i * 5);   // equity %, 0 … 100
const CMP_STORE_KEY    = 'st_compare_v1';
const CMP_MODE_KEY     = 'st_mode';

const CMP_DEFAULT_TEXT = {
  title:    'Maximum drawdown by equity allocation',
  subtitle: 'Peak-to-trough decline in historical stress periods · MSCI ACWI / Bloomberg US Aggregate blends',
  showTitle: true,
  showSubtitle: true,
};

// Ordinal ramp: more equity = darker teal. Validated (one hue, monotone lightness,
// visible steps, light end ≥ 2:1 on white). The ramp is stretched across the
// allocations switched on (least equity = lightest, most = darkest), so 60/40 vs
// 70/30 vs 80/20 are as distinct as 0/100 vs 100/0. Order is the encoding; the
// legend and the bar order inside each group carry it too.
const CMP_RAMP = d3.piecewise(d3.interpolateLab, ['#6cc2b2', '#3aa596', '#0f8580', '#0a6468', '#063f4a']);
function cmpColor(eq) {
  const on = cmpState.equity.slice().sort((a, b) => a - b);
  const i = on.indexOf(eq);
  if (i < 0) return '#b9c4c2';                     // not selected: neutral swatch
  return d3.color(CMP_RAMP(on.length === 1 ? 0.6 : i / (on.length - 1))).formatHex();
}
const cmpShort = eq => `${eq}/${100 - eq}`;                      // compact form for the selector chips
const cmpLabel = eq => eq === 100 ? '100% MSCI ACWI'                   // chart, table, tooltip, CSV
                     : eq === 0   ? '100% US Agg'
                     : `${eq}% MSCI ACWI ${100 - eq}% US Agg`;

// Slide palette: always the light brand theme, because the chart is a slide.
const SLIDE = {
  W: 1600, H: 900, M: 72,
  bg: '#ffffff', ink: '#063640', ink2: '#3e5f66', muted: '#7a9093',
  grid: '#e4e8e3', rule: '#063640', accent: '#58c45c',
  sans: "Montserrat, 'Segoe UI', Arial, sans-serif",
  display: "ivypresto-display, 'Playfair Display', Georgia, serif",
};

const cmpState = {
  equity: [60, 70, 80],
  scenarios: null,          // filled from ST_SCENARIOS on init (all historical ones)
  labels: true,
  recovery: true,
  title: CMP_DEFAULT_TEXT.title,
  subtitle: CMP_DEFAULT_TEXT.subtitle,
  showTitle: true,
  showSubtitle: true,
  custom: [],               // user scenarios: [{ id, name, start, end }] (same shape as ST_SCENARIOS)
};
const cmpCache = new Map();   // `${eq}|${scenarioId}` → max drawdown (decimal) or null
let cmpLabelsTooTight = false;
let cmpRecTooTight = false;
let cmpAsOf = '';

/* ── Data ──────────────────────────────────────────────────────────── */
function cmpScenarios() {
  // Historical scenarios plus the user's named custom ones, oldest first: reads as a timeline on a slide.
  return ST_SCENARIOS.filter(s => s.start).concat(cmpState.custom)
    .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
}

// Months both indices have data for, as YYYY-MM (custom scenarios must sit inside this).
function cmpDataRange() {
  const months = [CMP_EQUITY_INDEX, CMP_BOND_INDEX].map(n => stFindIndex(n)?.data?.map(p => p.d.slice(0, 7)) || []);
  if (months.some(m => !m.length)) return null;
  return { min: months.map(m => m.reduce((a, b) => a < b ? a : b)).reduce((a, b) => a > b ? a : b),
           max: months.map(m => m.reduce((a, b) => a > b ? a : b)).reduce((a, b) => a < b ? a : b) };
}
// A custom scenario is entered as first and last month used. The engine applies returns from
// the month after `start`, so `start` is the last day of the month before the first month.
const cmpMonthEnd = (ym, offset = 0) => {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m + offset, 0)).toISOString().slice(0, 10);
};

function cmpMonthLabel(ym) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}
// Months actually used: first full month after the start date → end month.
const cmpPeriod = sc => `${cmpMonthLabel(stNextMonth(sc.start))} – ${cmpMonthLabel(sc.end.slice(0, 7))}`;

function cmpMaxDD(eq, sc) {
  const key = `${eq}|${sc.id}`;
  if (cmpCache.has(key)) return cmpCache.get(key);
  const pos = [];
  if (eq > 0)   pos.push({ ticker: CMP_EQUITY_INDEX, nw: eq / 100 });
  if (eq < 100) pos.push({ ticker: CMP_BOND_INDEX,   nw: (100 - eq) / 100 });
  const covered = pos.every(p => stGetReturn(p.ticker, sc.start, sc.end) !== null);
  let mdd = null;
  if (covered) {
    const nav = stBuildNavSeries(pos, sc.start, sc.end).filter(d => d.inScenario);
    if (nav.length > 1) {
      let peak = nav[0].nav;
      mdd = 0;
      for (const d of nav) {
        peak = Math.max(peak, d.nav);
        const dd = (d.nav - peak) / peak;
        if (dd < mdd) mdd = dd;
      }
    }
  }
  cmpCache.set(key, mdd);
  return mdd;
}

// Months to recover, the Custom portfolio view's own measure (stCalcRecovery): months from
// the scenario start until the blend's value is back to its starting level, counted only
// after the scenario ends. Returns null (no drawdown), {recovered:true, months} or {recovered:false}.
const cmpRecCache = new Map();
function cmpRecovery(eq, sc) {
  const key = `${eq}|${sc.id}`;
  if (cmpRecCache.has(key)) return cmpRecCache.get(key);
  const pos = [];
  if (eq > 0)   pos.push({ ticker: CMP_EQUITY_INDEX, weight: eq });
  if (eq < 100) pos.push({ ticker: CMP_BOND_INDEX,   weight: 100 - eq });
  const r = cmpMaxDD(eq, sc) === null ? null : stCalcRecovery(pos, sc.start, sc.end, 100);
  cmpRecCache.set(key, r);
  return r;
}
// Short form for the chart row and table: "49", "n.r." (not yet recovered), "–" (no loss to recover)
const cmpRecText = r => !r ? '–' : r.recovered ? String(r.months) : 'n.r.';
const cmpRecLong = r => !r ? 'no loss to recover' : r.recovered ? `recovered in ${r.months} months` : 'not yet recovered';

/* ── State ─────────────────────────────────────────────────────────── */
function cmpLoad() {
  cmpState.scenarios = cmpScenarios().map(s => s.id);
  try {
    const saved = JSON.parse(localStorage.getItem(CMP_STORE_KEY) || 'null');
    if (saved) {
      const ymd = /^\d{4}-\d{2}-\d{2}$/;
      if (Array.isArray(saved.custom)) cmpState.custom = saved.custom.filter(c => c && /^c_[a-z0-9]+$/.test(c.id)
        && typeof c.name === 'string' && ymd.test(c.start) && ymd.test(c.end));
      if (typeof saved.showTitle === 'boolean') cmpState.showTitle = saved.showTitle;
      if (typeof saved.showSubtitle === 'boolean') cmpState.showSubtitle = saved.showSubtitle;
      if (Array.isArray(saved.equity)) cmpState.equity = saved.equity.filter(e => CMP_LEVELS.includes(e));
      if (Array.isArray(saved.scenarios)) cmpState.scenarios = saved.scenarios.filter(id => cmpScenarios().some(s => s.id === id));
      if (typeof saved.labels === 'boolean') cmpState.labels = saved.labels;
      if (typeof saved.recovery === 'boolean') cmpState.recovery = saved.recovery;
      if (typeof saved.title === 'string') cmpState.title = saved.title;
      if (typeof saved.subtitle === 'string') cmpState.subtitle = saved.subtitle;
    }
  } catch (e) {}
}
function cmpSave() {
  try { localStorage.setItem(CMP_STORE_KEY, JSON.stringify(cmpState)); } catch (e) {}
}

function cmpToggleEquity(eq) {
  const i = cmpState.equity.indexOf(eq);
  if (i >= 0) cmpState.equity.splice(i, 1); else cmpState.equity.push(eq);
  cmpState.equity.sort((a, b) => a - b);
  cmpRender();
}
function cmpPresetEquity(name) {
  cmpState.equity = name === 'core' ? [60, 70, 80]
                  : name === 'range' ? [0, 20, 40, 60, 80, 100]
                  : name === 'all' ? CMP_LEVELS.slice() : [];
  cmpRender();
}
function cmpToggleScenario(id) {
  const i = cmpState.scenarios.indexOf(id);
  if (i >= 0) cmpState.scenarios.splice(i, 1); else cmpState.scenarios.push(id);
  cmpRender();
}
function cmpAllScenarios(on) {
  cmpState.scenarios = on ? cmpScenarios().map(s => s.id) : [];
  cmpRender();
}
function cmpSetText(field, value) {
  cmpState[field] = value;
  cmpRenderChart(); cmpSave();
}
function cmpResetText() {
  Object.assign(cmpState, CMP_DEFAULT_TEXT);
  cmpRender();
}
function cmpSetShow(field, on) { cmpState[field] = on; cmpRenderControls(); cmpRenderChart(); cmpSave(); }

/* ── Custom scenarios (named date ranges) ──────────────────────────── */
function cmpAddCustom() {
  const nameEl = document.getElementById('cmp-cs-name');
  const fromEl = document.getElementById('cmp-cs-from'), toEl = document.getElementById('cmp-cs-to');
  const msg = document.getElementById('cmp-cs-msg');
  const say = t => { if (msg) { msg.textContent = t; msg.classList.toggle('err', !!t); } };
  const name = (nameEl?.value || '').trim(), from = fromEl?.value, to = toEl?.value;
  const range = cmpDataRange();
  if (!name) return say('Enter a name for the scenario.');
  if (!from || !to) return say('Pick a first and last month.');
  if (from > to) return say('The first month must be on or before the last month.');
  if (range && (from < range.min || to > range.max))
    return say(`Data covers ${cmpMonthLabel(range.min)} – ${cmpMonthLabel(range.max)}.`);
  const sc = { id: 'c_' + Date.now().toString(36), name, start: cmpMonthEnd(from, -1), end: cmpMonthEnd(to) };
  cmpState.custom.push(sc);
  cmpState.scenarios.push(sc.id);
  nameEl.value = '';
  say('');
  cmpRender();
}
function cmpRemoveCustom(id) {
  cmpState.custom = cmpState.custom.filter(c => c.id !== id);
  cmpState.scenarios = cmpState.scenarios.filter(s => s !== id);
  for (const k of [...cmpCache.keys()]) if (k.endsWith('|' + id)) { cmpCache.delete(k); cmpRecCache.delete(k); }
  cmpRender();
}

function cmpSetLabels(on) { cmpState.labels = on; cmpRenderChart(); cmpSave(); }
function cmpSetRecovery(on) { cmpState.recovery = on; cmpRenderChart(); cmpSave(); }

/* ── Mode switch (Allocation comparison ↔ Custom portfolio) ───────────── */
function stSetMode(mode) {
  const compare = mode !== 'portfolio';
  document.getElementById('cmp-layout').style.display = compare ? '' : 'none';
  document.getElementById('st-layout').style.display = compare ? 'none' : '';
  document.querySelectorAll('#st-mode-pills .pill').forEach(p => p.classList.toggle('active', p.dataset.mode === (compare ? 'compare' : 'portfolio')));
  try { localStorage.setItem(CMP_MODE_KEY, compare ? 'compare' : 'portfolio'); } catch (e) {}
  if (compare) cmpRenderChart(); else stReRun();
}

/* ── Controls ──────────────────────────────────────────────────────── */
const cmpEsc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function cmpRenderControls() {
  const chips = document.getElementById('cmp-alloc-chips');
  if (chips) chips.innerHTML = CMP_LEVELS.map(eq => {
    const on = cmpState.equity.includes(eq);
    return `<button class="cmp-chip${on ? ' on' : ''}" aria-pressed="${on}" title="${cmpLabel(eq)}" onclick="cmpToggleEquity(${eq})">
      <span class="cmp-swatch" style="background:${cmpColor(eq)}"></span>${cmpShort(eq)}</button>`;
  }).join('');
  const count = document.getElementById('cmp-alloc-count');
  if (count) count.textContent = `${cmpState.equity.length} selected`;

  const list = document.getElementById('cmp-scen-list');
  if (list) list.innerHTML = cmpScenarios().map(sc => {
    const custom = sc.id.startsWith('c_');
    return `
    <label class="cmp-scen">
      <input type="checkbox" ${cmpState.scenarios.includes(sc.id) ? 'checked' : ''} onchange="cmpToggleScenario('${sc.id}')">
      <span class="cmp-scen-body"><span class="cmp-scen-name">${cmpEsc(sc.name)}${custom ? ' <span class="cmp-tag">Custom</span>' : ''}</span><span class="cmp-scen-period">${cmpPeriod(sc)}</span></span>
      ${custom ? `<button class="cmp-scen-del" title="Delete this scenario" aria-label="Delete ${cmpEsc(sc.name)}" onclick="event.preventDefault();cmpRemoveCustom('${sc.id}')">×</button>` : ''}
    </label>`;
  }).join('');

  const range = cmpDataRange();
  ['cmp-cs-from', 'cmp-cs-to'].forEach(id => {
    const el = document.getElementById(id);
    if (el && range) { el.min = range.min; el.max = range.max; }
  });

  const t = document.getElementById('cmp-title'), s = document.getElementById('cmp-subtitle'), l = document.getElementById('cmp-labels');
  if (t && document.activeElement !== t) t.value = cmpState.title;
  if (s && document.activeElement !== s) s.value = cmpState.subtitle;
  const st = document.getElementById('cmp-show-title'), ss = document.getElementById('cmp-show-subtitle');
  if (st) st.checked = cmpState.showTitle;
  if (ss) ss.checked = cmpState.showSubtitle;
  if (t) t.disabled = !cmpState.showTitle;
  if (s) s.disabled = !cmpState.showSubtitle;
  if (l) l.checked = cmpState.labels;
  const rc = document.getElementById('cmp-recovery');
  if (rc) rc.checked = cmpState.recovery;
}

/* ── Slide SVG ─────────────────────────────────────────────────────── */
let cmpMeasureCtx = null;
function cmpTextWidth(text, size, weight = 500, family = SLIDE.sans) {
  if (!cmpMeasureCtx) cmpMeasureCtx = document.createElement('canvas').getContext('2d');
  cmpMeasureCtx.font = `${weight} ${size}px ${family}`;
  return cmpMeasureCtx.measureText(text).width;
}
const cmpPct = (v, dp = 1) => (v < 0 ? '−' : '') + Math.abs(v * 100).toFixed(dp) + '%';

function cmpBuildSvg() {
  const { W, H, M } = SLIDE;
  const eqs = cmpState.equity.slice().sort((a, b) => a - b);
  const scens = cmpScenarios().filter(s => cmpState.scenarios.includes(s.id));
  const out = [];
  const text = (x, y, str, { size = 16, weight = 400, fill = SLIDE.ink, anchor = 'start', family = SLIDE.sans, extra = '' } = {}) =>
    out.push(`<text x="${x}" y="${y}" font-family="${family}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${extra}>${cmpEsc(str)}</text>`);

  out.push(`<rect width="${W}" height="${H}" fill="${SLIDE.bg}"/>`);
  // Header: brand accent rule, title, subtitle. Each is optional; the chart moves up to fill the space.
  const showT = cmpState.showTitle && cmpState.title.trim();
  const showS = cmpState.showSubtitle && cmpState.subtitle.trim();
  let headY = null;                                   // baseline of the last header line
  if (showT || showS) {
    out.push(`<rect x="${M}" y="52" width="56" height="5" fill="${SLIDE.accent}"/>`);
    headY = 52;
    if (showT) { headY += 64; text(M, headY, cmpState.title, { size: 46, fill: SLIDE.ink, family: SLIDE.display }); }
    if (showS) {
      // Subtitle wraps onto a second line if it is wider than the slide.
      const words = cmpState.subtitle.trim().split(/\s+/), lines = [''];
      for (const w of words) {
        const tryLine = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + w : w;
        if (cmpTextWidth(tryLine, 20, 400) > W - 2 * M && lines[lines.length - 1]) lines.push(w);
        else lines[lines.length - 1] = tryLine;
      }
      lines.slice(0, 2).forEach((ln, i) => { headY += i === 0 ? (showT ? 40 : 46) : 28; text(M, headY, ln, { size: 20, fill: SLIDE.ink2 }); });
    }
  }

  // Footer: hairline + source / method notes (the recovery line is written once we know the row is shown)
  const footY = H - 96;
  out.push(`<line x1="${M}" x2="${W - M}" y1="${footY}" y2="${footY}" stroke="${SLIDE.grid}" stroke-width="1"/>`);
  text(M, footY + 28, `Source: MSCI ACWI (Net) and Bloomberg US Aggregate monthly total returns; blends rebalanced monthly. Data through ${cmpAsOf}.`, { size: 13, fill: SLIDE.muted });
  text(M, footY + 47, 'Maximum drawdown is the largest peak-to-trough decline in month-end value within each scenario window.', { size: 13, fill: SLIDE.muted });
  const footLast = note => text(M, footY + 66, (note ? note + ' ' : '') + 'Past performance does not guarantee future results.', { size: 13, fill: SLIDE.muted });

  if (!eqs.length || !scens.length) {
    footLast('');
    text(W / 2, H / 2, !eqs.length ? 'Select at least one allocation' : 'Select at least one scenario', { size: 22, fill: SLIDE.muted, anchor: 'middle' });
    return wrapSvg(out);
  }

  // Legend (wraps if many allocations)
  let lx = M, ly = headY === null ? M : headY + 54;
  const legendStart = lx;
  for (const eq of eqs) {
    const w = 16 + 8 + cmpTextWidth(cmpLabel(eq), 16, 500) + 34;
    if (lx + w > W - M) { lx = legendStart; ly += 30; }
    out.push(`<rect x="${lx}" y="${ly - 13}" width="16" height="16" rx="3" fill="${cmpColor(eq)}"/>`);
    text(lx + 24, ly, cmpLabel(eq), { size: 16, weight: 500 });
    lx += w;
  }

  // Plot geometry (left gutter holds the y ticks and the "Months to recover" row title)
  const plotL = M + 84, plotR = W - M;
  // Scenario names wrap onto two lines when wider than their column (e.g. "Great Financial Crisis").
  const colW = (plotR - plotL) / scens.length - 16;
  const fits = (s, size, weight = 600) => cmpTextWidth(s, size, weight) <= colW + 12;
  const splitName = (name, size) => {
    if (fits(name, size)) return [name];
    const words = name.split(' ');
    // Best balanced two-line split first ("Great / Financial Crisis")
    let best = null, bestW = Infinity;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
      const w = Math.max(cmpTextWidth(a, size, 600), cmpTextWidth(b, size, 600));
      if (w < bestW) { bestW = w; best = [a, b]; }
    }
    if (best && best.every(l => fits(l, size))) return best;
    // Otherwise wrap greedily (long custom names)
    const lines = [''];
    for (const w of words) {
      const tryLine = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + w : w;
      if (!fits(tryLine, size) && lines[lines.length - 1]) lines.push(w); else lines[lines.length - 1] = tryLine;
    }
    return lines;
  };
  // One name size for every scenario: the largest at which every name fits in at most three lines.
  const nameOk = s => scens.every(sc => { const l = splitName(sc.name, s); return l.length <= 3 && l.every(x => fits(x, s)); });
  const nameSize = [18, 16, 14, 13].find(s => scens.every(sc => splitName(sc.name, s).length <= 2) && nameOk(s))
                || [18, 16, 14, 13].find(nameOk) || 13;
  const nameLines = scens.map(sc => splitName(sc.name, nameSize).slice(0, 3));
  const nLines = Math.max(...nameLines.map(l => l.length));
  // Period under each name: full ("Aug 1997 – Jan 1998") if every one fits, else short ("Aug '97 – Jan '98").
  const shortPeriod = sc => cmpPeriod(sc).replace(/ (\d{2})(\d{2})/g, " '$2");
  const periodSize = [14, 13, 12].find(s => scens.every(sc => fits(cmpPeriod(sc), s, 400)));
  const periodText = sc => periodSize ? cmpPeriod(sc) : shortPeriod(sc);
  const pSize = periodSize || 13;

  // Bar geometry (needed first: the recovery row only shows if every number fits over its bar)
  const bandW = (plotR - plotL) / scens.length;
  const gap = 4;
  const barW = Math.min(64, (bandW * 0.8 - gap * (eqs.length - 1)) / eqs.length);
  const groupW = barW * eqs.length + gap * (eqs.length - 1);
  const room = barW + gap + 2;
  const recTexts = scens.flatMap(sc => eqs.map(eq => cmpRecText(cmpRecovery(eq, sc))));
  const recSize = [16, 15, 14, 13].find(s => recTexts.every(t => cmpTextWidth(t, s, 600) <= room));
  const showRec = cmpState.recovery && !!recSize;
  cmpRecTooTight = cmpState.recovery && !recSize;

  // Months-to-recover row sits above the zero line, which moves down to make room for it.
  const recY = ly + 66;
  const plotT = showRec ? recY + 34 : ly + 44;
  const plotB = footY - (68 + nLines * 22);
  if (showRec) {
    out.push(`<rect x="${plotL}" y="${recY - 24}" width="${plotR - plotL}" height="36" fill="#f3f5f0"/>`);
    text(plotL - 14, recY - 9, 'Months to', { size: 13, weight: 600, fill: SLIDE.ink2, anchor: 'end' });
    text(plotL - 14, recY + 7, 'recover', { size: 13, weight: 600, fill: SLIDE.ink2, anchor: 'end' });
  }
  const anyNR = showRec && recTexts.includes('n.r.');
  footLast(showRec ? 'Months to recover: from scenario start until the blend regains its starting value' + (anyNR ? '; n.r. = not yet recovered.' : '.') : '');
  const values = scens.flatMap(sc => eqs.map(eq => cmpMaxDD(eq, sc))).filter(v => v !== null);
  const minV = Math.min(-0.05, ...values);
  const step = minV > -0.2 ? 0.05 : 0.1;
  const yMin = Math.floor((minV - 1e-9) / step) * step;
  const labelPad = cmpState.labels ? 30 : 6;     // room under the deepest bar for its label
  const y = v => plotT + (v / yMin) * (plotB - labelPad - plotT);

  // Gridlines + y ticks (hairline, solid); zero baseline stronger
  for (let v = 0; v >= yMin - 1e-9; v -= step) {
    const yy = y(v).toFixed(1);
    if (v !== 0) out.push(`<line x1="${plotL}" x2="${plotR}" y1="${yy}" y2="${yy}" stroke="${SLIDE.grid}" stroke-width="1"/>`);
    text(plotL - 14, +yy + 5, v === 0 ? '0%' : cmpPct(v, 0), { size: 15, fill: SLIDE.muted, anchor: 'end' });
  }

  // Bars: grouped by scenario, ordered by equity inside each group
  const y0 = y(0);
  // One label size for the whole chart: the largest at which every value fits under its bar.
  const allLabels = values.filter(v => v < 0).map(v => cmpPct(v));
  // All or nothing: if they can't all be read at 13px, the slide shows none (the table has every value).
  const labelSize = [16, 15, 14, 13].find(s => allLabels.every(l => cmpTextWidth(l, s, 600) <= room));
  const showLabels = cmpState.labels && !!labelSize;
  cmpLabelsTooTight = cmpState.labels && !labelSize;
  scens.forEach((sc, si) => {
    const cx = plotL + bandW * (si + 0.5);
    const gx = cx - groupW / 2;
    eqs.forEach((eq, bi) => {
      const v = cmpMaxDD(eq, sc);
      const x = gx + bi * (barW + gap);
      const rec = cmpRecovery(eq, sc);
      const tip = `${sc.name} · ${cmpLabel(eq)}: ${v === null ? 'no data' : cmpPct(v) + ' · ' + cmpRecLong(rec)}`;
      if (showRec) text(x + barW / 2, recY, cmpRecText(rec), { size: recSize, weight: 600, fill: SLIDE.ink, anchor: 'middle' });
      if (v === null) {
        text(x + barW / 2, y0 + 22, 'n/a', { size: 12, fill: SLIDE.muted, anchor: 'middle' });
      } else if (v < 0) {
        const yEnd = y(v), h = yEnd - y0, r = Math.min(4, barW / 2, h);
        out.push(`<path d="M${x.toFixed(1)},${y0.toFixed(1)}H${(x + barW).toFixed(1)}V${(yEnd - r).toFixed(1)}Q${(x + barW).toFixed(1)},${yEnd.toFixed(1)} ${(x + barW - r).toFixed(1)},${yEnd.toFixed(1)}H${(x + r).toFixed(1)}Q${x.toFixed(1)},${yEnd.toFixed(1)} ${x.toFixed(1)},${(yEnd - r).toFixed(1)}Z" fill="${cmpColor(eq)}"/>`);
        if (showLabels) text(x + barW / 2, yEnd + labelSize + 6, cmpPct(v), { size: labelSize, weight: 600, fill: SLIDE.ink, anchor: 'middle' });
      } else if (showLabels) {
        text(x + barW / 2, y0 + labelSize + 6, '0.0%', { size: labelSize, weight: 600, fill: SLIDE.ink, anchor: 'middle' });
      }
      // hover / focus target: the whole column, wider than the bar
      out.push(`<rect class="cmp-hit" x="${(x - gap / 2).toFixed(1)}" y="${plotT}" width="${(barW + gap).toFixed(1)}" height="${(plotB - plotT).toFixed(1)}" fill="transparent" tabindex="0" data-tip="${cmpEsc(tip)}"/>`);
    });
    nameLines[si].forEach((line, li) => text(cx, plotB + 36 + li * 22, line, { size: nameSize, weight: 600, anchor: 'middle' }));
    text(cx, plotB + 36 + nameLines[si].length * 22 + 2, periodText(sc), { size: pSize, fill: SLIDE.muted, anchor: 'middle' });
  });
  out.push(`<line x1="${plotL}" x2="${plotR}" y1="${y0.toFixed(1)}" y2="${y0.toFixed(1)}" stroke="${SLIDE.rule}" stroke-width="1.5"/>`);
  return wrapSvg(out);
}

function wrapSvg(parts, defs = '') {
  const { W, H } = SLIDE;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${cmpEsc(cmpState.title)}">${defs}${parts.join('')}</svg>`;
}

/* ── Render ────────────────────────────────────────────────────────── */
function cmpRenderChart() {
  const slide = document.getElementById('cmp-slide');
  if (!slide || !stIndexData) return;
  slide.querySelector('.cmp-svg-host').innerHTML = cmpBuildSvg();
  const note = document.getElementById('cmp-labels-note');
  if (note) note.style.display = (cmpLabelsTooTight || cmpRecTooTight) ? '' : 'none';
}

function cmpRenderTable() {
  const host = document.getElementById('cmp-table');
  if (!host) return;
  const eqs = cmpState.equity.slice().sort((a, b) => a - b);
  const scens = cmpScenarios().filter(s => cmpState.scenarios.includes(s.id));
  if (!eqs.length || !scens.length) { host.innerHTML = ''; return; }
  host.innerHTML = `<table class="data-table">
    <thead><tr><th>Scenario</th><th style="text-align:left">Months used</th>${eqs.map(eq =>
      `<th><span class="cmp-swatch" style="background:${cmpColor(eq)};display:inline-block;vertical-align:-1px;margin-right:6px"></span>${cmpLabel(eq)}</th>`).join('')}</tr></thead>
    <tbody>${scens.map(sc => `<tr><td>${cmpEsc(sc.name)}</td><td style="text-align:left;color:var(--text3)">${cmpPeriod(sc)}</td>${eqs.map(eq => {
      const v = cmpMaxDD(eq, sc);
      const rec = cmpRecText(cmpRecovery(eq, sc));
      return `<td>${v === null ? 'n/a' : `<span class="${v < 0 ? 'td-dn' : ''}">${cmpPct(v)}</span><span class="cmp-rec">${rec === '–' ? '–' : rec === 'n.r.' ? 'not recovered' : rec + ' mo'}</span>`}</td>`;
    }).join('')}</tr>`).join('')}</tbody></table>`;
}

function cmpRender() {
  cmpRenderControls();
  cmpRenderChart();
  cmpRenderTable();
  cmpSave();
}

/* ── Hover tooltip (per bar column) ────────────────────────────────── */
function cmpWireTooltip() {
  const slide = document.getElementById('cmp-slide');
  const tip = document.getElementById('cmp-tip');
  const show = el => {
    const r = el.getBoundingClientRect(), sr = slide.getBoundingClientRect();
    tip.textContent = el.dataset.tip;
    tip.style.opacity = '1';
    const tw = tip.offsetWidth;
    let left = r.left - sr.left + r.width / 2 - tw / 2;
    left = Math.max(8, Math.min(sr.width - tw - 8, left));
    tip.style.left = left + 'px';
    tip.style.top = Math.max(8, (r.top - sr.top) + 12) + 'px';
    el.style.fill = 'rgba(6,54,64,0.04)';
  };
  const hide = el => { tip.style.opacity = '0'; if (el) el.style.fill = 'transparent'; };
  slide.addEventListener('mouseover', e => { const el = e.target.closest('.cmp-hit'); if (el) show(el); });
  slide.addEventListener('mouseout',  e => { const el = e.target.closest('.cmp-hit'); if (el) hide(el); });
  slide.addEventListener('focusin',   e => { const el = e.target.closest('.cmp-hit'); if (el) show(el); });
  slide.addEventListener('focusout',  e => { const el = e.target.closest('.cmp-hit'); if (el) hide(el); });
}

/* ── Export: PowerPoint-ready PNG / SVG / clipboard, data CSV ──────── */
let cmpFontCssCache = null;
async function cmpFontCss() {
  // Embed the bundled fonts so the exported image renders in brand type anywhere.
  if (cmpFontCssCache) return cmpFontCssCache;
  const toB64 = async url => {
    const blob = await (await fetch(url)).blob();
    return new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result.split(',')[1]); fr.readAsDataURL(blob); });
  };
  try {
    const [mont, play] = await Promise.all([toB64('vendor/fonts/montserrat-latin-var.woff2'), toB64('vendor/fonts/playfair-display-latin-var.woff2')]);
    cmpFontCssCache = `@font-face{font-family:'Montserrat';src:url(data:font/woff2;base64,${mont}) format('woff2');font-weight:100 900}` +
                      `@font-face{font-family:'Playfair Display';src:url(data:font/woff2;base64,${play}) format('woff2');font-weight:400 900}`;
  } catch (e) { cmpFontCssCache = ''; }
  return cmpFontCssCache;
}

async function cmpExportSvg() {
  const css = await cmpFontCss();
  return cmpBuildSvg().replace(/<rect class="cmp-hit"[^>]*\/>/g, '')
    .replace(/^(<svg[^>]*>)/, `$1<defs><style>${css}</style></defs>`);
}

function cmpSvgToPng(svg, scale = 2) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = SLIDE.W * scale; c.height = SLIDE.H * scale;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob(b => b ? resolve(b) : reject(new Error('PNG encode failed')), 'image/png');
    };
    img.onerror = () => reject(new Error('SVG render failed'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}

function cmpDownload(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const cmpFileBase = () => (cmpState.title || 'max-drawdown').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'max-drawdown';

function cmpFlash(btn, msg) {
  const old = btn.dataset.label || btn.textContent;
  btn.dataset.label = old; btn.textContent = msg;
  setTimeout(() => { btn.textContent = old; }, 1800);
}

async function cmpCopyImage(btn) {
  try {
    const png = cmpExportSvg().then(svg => cmpSvgToPng(svg, 2));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    cmpFlash(btn, 'Copied');
  } catch (e) {
    console.error(e);
    cmpFlash(btn, 'Copy blocked: use PNG');
  }
}
async function cmpDownloadPng() { cmpDownload(await cmpSvgToPng(await cmpExportSvg(), 2), cmpFileBase() + '.png'); }
async function cmpDownloadSvg() { cmpDownload(new Blob([await cmpExportSvg()], { type: 'image/svg+xml' }), cmpFileBase() + '.svg'); }
function cmpDownloadCsv() {
  const eqs = cmpState.equity.slice().sort((a, b) => a - b);
  const scens = cmpScenarios().filter(s => cmpState.scenarios.includes(s.id));
  const rows = [['Scenario', 'Months used',
    ...eqs.map(eq => `${cmpLabel(eq)}: max drawdown %`), ...eqs.map(eq => `${cmpLabel(eq)}: months to recover`)]];
  scens.forEach(sc => rows.push([sc.name, cmpPeriod(sc),
    ...eqs.map(eq => { const v = cmpMaxDD(eq, sc); return v === null ? '' : (v * 100).toFixed(2); }),
    ...eqs.map(eq => { const r = cmpRecovery(eq, sc); return !r ? '' : r.recovered ? String(r.months) : 'not recovered'; })]));
  const csv = rows.map(r => r.map(c => /[",]/.test(c) ? `"${String(c).replace(/"/g, '""')}"` : c).join(',')).join('\n');
  cmpDownload(new Blob([csv], { type: 'text/csv' }), cmpFileBase() + '.csv');
}

/* ── Init ──────────────────────────────────────────────────────────── */
async function cmpInit() {
  if (!stIndexData) return;
  cmpAsOf = stIndexData.as_of ? cmpMonthLabel(stIndexData.as_of.slice(0, 7)) : '';
  cmpLoad();
  // Load the brand fonts before the first layout: label sizes and wrapping are measured with them.
  try {
    await Promise.all([document.fonts.load("400 16px Montserrat"), document.fonts.load("600 16px Montserrat"),
                       document.fonts.load("400 46px 'Playfair Display'")]);
    await document.fonts.ready;
  } catch (e) {}
  // If a font arrives later anyway, lay the slide out again with the real metrics.
  try { document.fonts.addEventListener('loadingdone', () => cmpRenderChart()); } catch (e) {}
  cmpWireTooltip();
  cmpRender();
  let mode = 'compare';
  try { mode = localStorage.getItem(CMP_MODE_KEY) || 'compare'; } catch (e) {}
  stSetMode(mode);
}

Object.assign(window, { cmpToggleEquity, cmpPresetEquity, cmpToggleScenario, cmpAllScenarios, cmpSetText, cmpResetText,
  cmpSetLabels, cmpSetRecovery, cmpSetShow, cmpAddCustom, cmpRemoveCustom, cmpCopyImage, cmpDownloadPng, cmpDownloadSvg, cmpDownloadCsv, stSetMode });

stReady.then(cmpInit);
