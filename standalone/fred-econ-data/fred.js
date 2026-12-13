/* ══════════════════════════════════════════════════════════════════════
   FRED ECON DATA 
   Self-contained: loads only files in this repo (config.js, vendor/d3,
   and the data file(s) named in window.TOOL_CONFIG).
   Pages: FRED series charts (all Macro series) + Yield Curve Visualizer.
══════════════════════════════════════════════════════════════════════ */

/* ══════════════════════════════════════════════════════════════════════
   THEME  light ↔ dark  (light is the default; choice stored per tool)
══════════════════════════════════════════════════════════════════════ */
const THEME_KEY = 'fred_theme';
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
    line:       light ? '#2563eb'              : 'var(--amber)',
    lineHex:    light ? '#2563eb'              : '#6ea8ff',
    area:       light ? 'rgba(37,99,235,0.1)' : 'rgba(110,168,255,0.14)',
    grid:       light ? 'rgba(0,0,0,0.07)'     : 'rgba(255,255,255,0.05)',
    zero:       light ? 'rgba(0,0,0,0.20)'     : 'rgba(255,255,255,0.15)',
    crosshair:  light ? 'rgba(0,0,0,0.15)'     : 'rgba(255,255,255,0.15)',
    axis:       light ? 'rgba(0,0,0,0.08)'     : 'rgba(255,255,255,0.08)',
    tickText:   light ? 'rgba(0,0,0,0.40)'     : 'rgba(255,255,255,0.30)',
    tooltipVal: light ? '#2563eb'              : 'var(--amber)',
    refLine:    light ? 'rgba(0,0,0,0.20)'     : 'rgba(255,255,255,0.20)',
    refText:    light ? 'rgba(0,0,0,0.30)'     : 'rgba(255,255,255,0.30)',
    recession:  light ? 'rgba(0,0,0,0.04)'     : 'rgba(255,255,255,0.03)',
  };
  return map[key];
}

/* ══════════════════════════════════════════════════════════════════════
   FRED ENGINE
   Ported from fred_dashboard.html — all series data, chart rendering,
   yield curve visualizer, data table, CSV/PNG export, pinning.
══════════════════════════════════════════════════════════════════════ */

const FRED_DATA_URL = (window.TOOL_CONFIG && window.TOOL_CONFIG.dataUrl) || './economic_data.json';
const FRED_ID_MAP = { 'DTB3': 'DGS3MO' };
let fredLocalData = {};

const FRED_PERIODS = ['1Y','3Y','5Y','7Y','10Y','15Y','20Y','30Y'];
const YC_COLORS = ['#6ea8ff','#7c6fcd','#4caf82','#4a90d9','#e05555'];

const YC_TENORS = [
  {label:'1M',id:'DGS1MO'},{label:'3M',id:'DTB3'},{label:'6M',id:'DGS6MO'},
  {label:'1Y',id:'DGS1'},{label:'2Y',id:'DGS2'},{label:'3Y',id:'DGS3'},
  {label:'5Y',id:'DGS5'},{label:'7Y',id:'DGS7'},{label:'10Y',id:'DGS10'},
  {label:'20Y',id:'DGS20'},{label:'30Y',id:'DGS30'},
];

/* ── NAV DATA STRUCTURE ──────────────────────────────────────────────── */
const FRED_NAV = [
  { emoji:'📌', label:'Pinned / Favorites', id:'pinned', items:[] },
  { emoji:'📈', label:'Interest Rates & Yield Curve', id:'rates', items:[
    { label:'Yield Curve Visualizer', id:'__yc__', ticker:'CURVE', special:true },
    { label:'Fed Funds Rate', id:'FEDFUNDS', ticker:'FEDFUNDS' },
    { label:'3M Treasury', id:'DTB3', ticker:'DTB3' },
    { label:'2Y Treasury', id:'DGS2', ticker:'DGS2' },
    { label:'5Y Treasury', id:'DGS5', ticker:'DGS5' },
    { label:'10Y Treasury', id:'DGS10', ticker:'DGS10' },
    { label:'30Y Treasury', id:'DGS30', ticker:'DGS30' },
    { label:'10Y–2Y Spread', id:'T10Y2Y', ticker:'T10Y2Y' },
    { label:'10Y–3M Spread', id:'T10Y3M', ticker:'T10Y3M' },
    { label:'SOFR', id:'SOFR', ticker:'SOFR' },
    { label:'SOFR 30-Day Avg', id:'SOFR30DAYAVG', ticker:'S30D' },
    { label:'SOFR 90-Day Avg', id:'SOFR90DAYAVG', ticker:'S90D' },
    { label:'SOFR 180-Day Avg', id:'SOFR180DAYAVG', ticker:'S180D' },
  ]},
  { emoji:'🏦', label:'Monetary Policy & Fed Balance Sheet', id:'fed', items:[
    { label:'Fed Balance Sheet', id:'WALCL', ticker:'WALCL' },
    { label:'M2 Money Supply', id:'M2SL', ticker:'M2SL' },
    { label:'Bank Reserves', id:'WRESBAL', ticker:'WRESBAL' },
    { label:'Reverse Repo (RRP)', id:'RRPONTSYD', ticker:'RRPONTSYD' },
  ]},
  { emoji:'📊', label:'Inflation', id:'inflation', items:[
    { label:'CPI – All Items', id:'CPIAUCSL', ticker:'CPIAUCSL' },
    { label:'CPI – Core', id:'CPILFESL', ticker:'CPILFESL' },
    { label:'PCE', id:'PCEPI', ticker:'PCEPI' },
    { label:'Core PCE', id:'PCEPILFE', ticker:'PCEPILFE' },
    { label:'PPI – Final Demand', id:'PPIFID', ticker:'PPIFID' },
    { label:'5Y Breakeven', id:'T5YIE', ticker:'T5YIE' },
    { label:'10Y Breakeven', id:'T10YIE', ticker:'T10YIE' },
  ]},
  { emoji:'💼', label:'Labor Market', id:'labor', items:[
    { label:'Unemployment Rate (U-3)', id:'UNRATE', ticker:'UNRATE' },
    { label:'U-6 Unemployment Rate', id:'U6RATE', ticker:'U6RATE' },
    { label:'Sahm Rule Indicator', id:'SAHMREALTIME', ticker:'SAHM' },
    { label:'Nonfarm Payrolls', id:'PAYEMS', ticker:'PAYEMS' },
    { label:'Labor Force Participation', id:'CIVPART', ticker:'CIVPART' },
    { label:'Initial Jobless Claims', id:'ICSA', ticker:'ICSA' },
    { label:'Continuing Claims', id:'CCSA', ticker:'CCSA' },
    { label:'JOLTS Job Openings', id:'JTSJOL', ticker:'JTSJOL' },
    { label:'JOLTS Quit Rate', id:'JTSQUR', ticker:'JTSQUR' },
    { label:'Avg Hourly Earnings YoY', id:'CES0500000003', ticker:'AHEYOY' },
  ]},
  { emoji:'🏗️', label:'Economic Activity & Growth', id:'growth', items:[
    { label:'Real GDP', id:'GDPC1', ticker:'GDPC1' },
    { label:'GDP Growth QoQ', id:'A191RL1Q225SBEA', ticker:'GDPGR' },
    { label:'ISM Manufacturing PMI', id:'NAPM', ticker:'NAPM' },
    { label:'ISM Services PMI', id:'NMFCI', ticker:'NMFCI' },
    { label:'Industrial Production', id:'INDPRO', ticker:'INDPRO' },
    { label:'Capacity Utilization', id:'TCU', ticker:'TCU' },
    { label:'Retail Sales', id:'RSXFS', ticker:'RSXFS' },
  ]},
  { emoji:'🏠', label:'Housing', id:'housing', items:[
    { label:'Housing Starts', id:'HOUST', ticker:'HOUST' },
    { label:'Building Permits', id:'PERMIT', ticker:'PERMIT' },
    { label:'New Home Sales', id:'HSN1F', ticker:'HSN1F' },
    { label:'Existing Home Sales', id:'EXHOSLUSM495S', ticker:'EXHSALES' },
    { label:'Case-Shiller HPI', id:'CSUSHPISA', ticker:'CSHPI' },
    { label:'30Y Mortgage Rate', id:'MORTGAGE30US', ticker:'MTG30' },
  ]},
  { emoji:'💳', label:'Credit & Financial Conditions', id:'credit', items:[
    { label:'Chicago Fed NFCI', id:'NFCI', ticker:'NFCI' },
    { label:'HY Credit Spread', id:'BAMLH0A0HYM2', ticker:'HYSPR' },
    { label:'IG Credit Spread', id:'BAMLC0A0CM', ticker:'IGSPR' },
    { label:'Sr. Loan Officer Survey', id:'DRTSCILM', ticker:'SLOOS' },
    { label:'C&I Loans', id:'TOTCI', ticker:'TOTCI' },
    { label:'Consumer Credit', id:'TOTALSL', ticker:'CONSC' },
  ]},
  { emoji:'🌐', label:'Global & Trade', id:'global', items:[
    { label:'USD Index (DXY)', id:'DTWEXBGS', ticker:'DXY' },
    { label:'Trade Balance', id:'BOPGSTB', ticker:'TRADBAL' },
    { label:'Current Account', id:'NETFI', ticker:'CURRACCT' },
  ]},
  { emoji:'⚡', label:'Commodities & Energy', id:'energy', items:[
    { label:'WTI Crude Oil', id:'DCOILWTICO', ticker:'WTI' },
    { label:'Natural Gas', id:'DHHNGSP', ticker:'NATGAS' },
    { label:'Commodity PPI', id:'PPIACO', ticker:'PPIACO' },
  ]},
  { emoji:'📉', label:'Market & Sentiment', id:'market', items:[
    { label:'VIX', id:'VIXCLS', ticker:'VIX' },
    { label:'Consumer Sentiment', id:'UMCSENT', ticker:'UMCSENT' },
    { label:'Conference Board LEI', id:'USSLIND', ticker:'LEI' },
  ]},
];

/* ── Series metadata ─────────────────────────────────────────────────── */
const FRED_SERIES_META = {
  FEDFUNDS:{unit:'%',fmt:'rate'},SOFR:{unit:'%',fmt:'rate4'},
  SOFR30DAYAVG:{unit:'%',fmt:'rate4'},SOFR90DAYAVG:{unit:'%',fmt:'rate4'},SOFR180DAYAVG:{unit:'%',fmt:'rate4'},
  DTB3:{unit:'%',fmt:'rate'},
  DGS2:{unit:'%',fmt:'rate'},DGS5:{unit:'%',fmt:'rate'},DGS10:{unit:'%',fmt:'rate'},
  DGS30:{unit:'%',fmt:'rate'},T10Y2Y:{unit:'%',fmt:'rate'},T10Y3M:{unit:'%',fmt:'rate'},
  WALCL:{unit:'$M',fmt:'dollar_m'},M2SL:{unit:'$B',fmt:'dollar_b'},
  WRESBAL:{unit:'$M',fmt:'dollar_m'},RRPONTSYD:{unit:'$B',fmt:'dollar_b'},
  CPIAUCSL:{unit:'idx',fmt:'idx'},CPILFESL:{unit:'idx',fmt:'idx'},
  PCEPI:{unit:'idx',fmt:'idx'},PCEPILFE:{unit:'idx',fmt:'idx'},
  PPIFID:{unit:'idx',fmt:'idx'},T5YIE:{unit:'%',fmt:'rate'},T10YIE:{unit:'%',fmt:'rate'},
  UNRATE:{unit:'%',fmt:'pct'},PAYEMS:{unit:'K',fmt:'payrolls'},
  CIVPART:{unit:'%',fmt:'pct'},ICSA:{unit:'K',fmt:'num_k'},JTSJOL:{unit:'K',fmt:'num_k'},
  CES0500000003:{unit:'$/hr',fmt:'dollar_hr'},
  GDPC1:{unit:'$B',fmt:'dollar_b'},A191RL1Q225SBEA:{unit:'%',fmt:'rate'},
  INDPRO:{unit:'idx',fmt:'idx'},TCU:{unit:'%',fmt:'pct'},RSXFS:{unit:'$M',fmt:'dollar_m'},
  HOUST:{unit:'K',fmt:'num_k'},PERMIT:{unit:'K',fmt:'num_k'},
  EXHOSLUSM495S:{unit:'K',fmt:'num_k'},CSUSHPISA:{unit:'idx',fmt:'idx'},
  MORTGAGE30US:{unit:'%',fmt:'rate'},
  BAMLH0A0HYM2:{unit:'%',fmt:'rate'},BAMLC0A0CM:{unit:'%',fmt:'rate'},
  TOTCI:{unit:'$M',fmt:'dollar_m'},TOTALSL:{unit:'$B',fmt:'dollar_b'},
  DTWEXBGS:{unit:'idx',fmt:'idx'},BOPGSTB:{unit:'$M',fmt:'dollar_m'},NETFI:{unit:'$M',fmt:'dollar_m'},
  DCOILWTICO:{unit:'$/bbl',fmt:'dollar_bbl'},DHHNGSP:{unit:'$/MCF',fmt:'dollar_bbl'},PPIACO:{unit:'idx',fmt:'idx'},
  VIXCLS:{unit:'idx',fmt:'idx'},UMCSENT:{unit:'idx',fmt:'idx'},USSLIND:{unit:'idx',fmt:'idx'},
  DGS1MO:{unit:'%',fmt:'rate'},DGS6MO:{unit:'%',fmt:'rate'},DGS1:{unit:'%',fmt:'rate'},
  DGS3:{unit:'%',fmt:'rate'},DGS7:{unit:'%',fmt:'rate'},DGS20:{unit:'%',fmt:'rate'},
  // TIPS Real Yields
  DFII2:{unit:'%',fmt:'rate'},DFII5:{unit:'%',fmt:'rate'},
  DFII10:{unit:'%',fmt:'rate'},DFII30:{unit:'%',fmt:'rate'},
  T5YIFR:{unit:'%',fmt:'rate'},
  // Financial conditions
  NFCI:{unit:'idx',fmt:'idx2'},
  // Business surveys
  NAPM:{unit:'idx',fmt:'idx'},NMFCI:{unit:'idx',fmt:'idx'},
  // Labor additions
  U6RATE:{unit:'%',fmt:'pct'},CCSA:{unit:'K',fmt:'num_k'},
  JTSQUR:{unit:'%',fmt:'pct'},SAHMREALTIME:{unit:'pp',fmt:'pct'},
  // Money velocity
  M2V:{unit:'ratio',fmt:'idx2'},
  // Lending standards
  DRTSCILM:{unit:'%',fmt:'pct'},
  // Housing addition
  HSN1F:{unit:'K',fmt:'num_k'},
};

const FRED_DEFAULT_TRANSFORM = {
  CPIAUCSL:'yoy',CPILFESL:'yoy',PCEPI:'yoy',PCEPILFE:'yoy',
  PPIFID:'yoy',PPIACO:'yoy',INDPRO:'yoy',RSXFS:'yoy',
  CSUSHPISA:'yoy',CES0500000003:'yoy',GDPC1:'yoy',
};

const FRED_DEFINITIONS = {
  FEDFUNDS:  { def:"The Fed's target overnight lending rate between banks.", why:"Controls the cost of all borrowing in the economy — the single most powerful monetary policy lever." },
  SOFR:         { def:"Secured Overnight Financing Rate — the near risk-free rate anchored to Treasury repo markets.", why:"Has replaced LIBOR as the primary benchmark for floating-rate debt globally." },
  SOFR30DAYAVG: { def:"30-day compound average of SOFR, published by the NY Fed.", why:"Smooths daily SOFR volatility — used as a benchmark for floating-rate notes and CLO pricing." },
  SOFR90DAYAVG: { def:"90-day compound average of SOFR, published by the NY Fed.", why:"The most widely referenced SOFR average for loan pricing and derivatives — the LIBOR replacement benchmark." },
  SOFR180DAYAVG:{ def:"180-day compound average of SOFR, published by the NY Fed.", why:"Used for longer-tenor floating-rate instruments; captures the 6-month borrowing cost signal." },
  DGS2:      { def:"Yield on a 2-year US Treasury note.", why:"The curve's most sensitive Fed policy tracker — moves before the FOMC does." },
  DGS5:      { def:"Yield on a 5-year US Treasury note.", why:"Benchmarks medium-term corporate bonds, auto loans, and 5Y fixed mortgages." },
  DGS10:     { def:"Yield on a 10-year US Treasury note — the world's most important interest rate.", why:"Directly prices 30Y mortgages, equity discount rates, and sovereign borrowing costs globally." },
  DGS30:     { def:"Yield on a 30-year US Treasury bond.", why:"Sets the rate for 30Y fixed mortgages; a key gauge of long-run inflation and fiscal credibility." },
  T10Y2Y:    { def:"Spread between 10Y and 2Y Treasury yields.", why:"The most-watched recession indicator — every US recession since 1955 was preceded by an inversion." },
  T10Y3M:    { def:"Spread between 10Y Treasury and 3M T-bill yields.", why:"The Fed's own preferred recession predictor — NY Fed publishes monthly recession probability from this alone." },
  WALCL:     { def:"Total assets on the Federal Reserve's balance sheet.", why:"Quantitative easing (QE) expands it; quantitative tightening (QT) shrinks it — directly affects liquidity." },
  M2SL:      { def:"Broad money supply: cash, checking, savings, money market accounts, and small CDs.", why:"M2 surged $6T in 2020–21, directly fueling the inflation surge. Leading indicator for inflation by 12–18 months." },
  WRESBAL:   { def:"Reserve balances held by commercial banks at the Federal Reserve.", why:"A key indicator of banking system liquidity and the effectiveness of QT." },
  RRPONTSYD: { def:"Amount of overnight reverse repurchase agreements with the Fed.", why:"A gauge of excess liquidity in the financial system — high RRP means banks have nowhere to park cash." },
  CPIAUCSL:  { def:"Consumer Price Index for all urban consumers — the headline inflation measure.", why:"Social Security COLAs, wage contracts, and financial instruments are indexed to CPI. Fed indirectly watches it." },
  CPILFESL:  { def:"CPI excluding volatile food and energy — the 'core' inflation measure.", why:"Strips out noise to reveal embedded, sticky inflation in services and shelter." },
  PCEPI:     { def:"Personal Consumption Expenditures price index — the Fed's official inflation gauge.", why:"The Fed's 2% target is stated in PCE terms. This is the number that moves the dot plot." },
  PCEPILFE:  { def:"Core PCE excluding food and energy.", why:"The Fed's single most important inflation input for rate decisions — 2% is the explicit target." },
  PPIFID:    { def:"Producer Price Index for final demand goods and services.", why:"Upstream price pressures that typically flow through to consumer prices with a 3–6 month lag." },
  T5YIE:     { def:"Market-implied 5-year inflation expectation derived from TIPS breakevens.", why:"The Fed watches breakevens to assess whether inflation expectations remain 'anchored' near 2%." },
  T10YIE:    { def:"Market-implied 10-year inflation expectation from TIPS breakevens.", why:"The long-run inflation anchor — a sustained move above 2.5% signals de-anchoring risk." },
  UNRATE:    { def:"Percentage of the civilian labor force that is unemployed and actively seeking work.", why:"One half of the Fed's dual mandate. The Sahm Rule triggers at +0.5pp above 12-month low." },
  PAYEMS:    { def:"Total nonfarm payroll employment from the BLS monthly jobs survey.", why:"The most market-moving data release — drives immediate repricing in bonds, equities, and FX." },
  CIVPART:   { def:"Share of working-age population that is employed or actively seeking work.", why:"Context for unemployment: declining participation masks true labor market slack." },
  ICSA:      { def:"First-time unemployment insurance filings — the most timely labor market signal.", why:"Only a 5-day lag. Sustained moves above 300K historically precede recessions." },
  JTSJOL:    { def:"Total number of unfilled job openings from the BLS JOLTS survey.", why:"Measures labor demand. The jobs-to-workers ratio is a key Fed input for assessing tightness." },
  CES0500000003: { def:"Average hourly earnings for all private nonfarm employees.", why:"The Fed's primary wage inflation tracker — sustained above 4% YoY keeps services inflation elevated." },
  GDPC1:     { def:"Real GDP in chained 2017 dollars — the broadest measure of economic output.", why:"Two consecutive negative quarters = technical recession. The NBER uses broader criteria." },
  A191RL1Q225SBEA: { def:"Annualized quarterly real GDP growth rate.", why:"The headline number in BEA's GDP release — reported on an annualized basis by convention." },
  INDPRO:    { def:"Federal Reserve index of output from manufacturing, mining, and utilities.", why:"One of the four NBER recession indicators. Monthly frequency makes it a timely GDP proxy." },
  TCU:       { def:"Percentage of industrial capacity currently in use.", why:"Below 78% signals slack; above 85% signals inflationary pressure from supply constraints." },
  RSXFS:     { def:"Retail and food services sales excluding food services — a proxy for consumer spending.", why:"Consumer spending is 70% of GDP. This is the real-time read on household demand." },
  HOUST:     { def:"New residential construction starts, seasonally adjusted annual rate.", why:"Housing is the most rate-sensitive sector. Leads economic activity by 6–12 months." },
  PERMIT:    { def:"Building permits issued for new residential construction.", why:"Leading indicator for housing starts — a permit must be issued before construction begins." },
  EXHOSLUSM495S: { def:"Total existing homes sold at seasonally adjusted annual rate.", why:"90% of housing transactions are existing homes. Sensitive to mortgage rates and inventory." },
  CSUSHPISA: { def:"S&P/Case-Shiller national home price index.", why:"Tracks home price appreciation — a key input to shelter inflation, which is 33% of CPI." },
  MORTGAGE30US: { def:"Average 30-year fixed mortgage rate from Freddie Mac's weekly survey.", why:"The most direct link between Fed policy/bond markets and household affordability." },
  BAMLH0A0HYM2: { def:"Option-adjusted spread on ICE BofA US High Yield index over Treasuries.", why:"The market's real-time risk barometer. Spikes above 800bps historically signal credit stress." },
  BAMLC0A0CM: { def:"Option-adjusted spread on ICE BofA US Corporate Bond index over Treasuries.", why:"Measures investment-grade credit stress. Widening signals tightening financial conditions." },
  TOTCI:     { def:"Total commercial and industrial loans outstanding at US commercial banks.", why:"C&I loan growth tracks business investment demand. Declines often precede recessions." },
  TOTALSL:   { def:"Total outstanding consumer credit (revolving + non-revolving).", why:"Measures household leverage. Rapid growth can signal over-extension; contraction signals deleveraging." },
  DTWEXBGS:  { def:"Broad trade-weighted US Dollar index against a basket of major trading partners.", why:"A strong dollar tightens global financial conditions and reduces US export competitiveness." },
  BOPGSTB:   { def:"US trade balance in goods and services (exports minus imports).", why:"A deficit means more dollars flowing abroad — feeds into currency and current account dynamics." },
  DCOILWTICO: { def:"West Texas Intermediate crude oil spot price.", why:"Energy costs feed directly into headline CPI and production costs throughout the economy." },
  DHHNGSP:   { def:"Henry Hub natural gas spot price.", why:"Drives utility costs and industrial energy prices — a key input to PPI and electricity inflation." },
  VIXCLS:    { def:"CBOE Volatility Index — 30-day implied volatility of S&P 500 options.", why:"The market fear gauge. Below 15 = calm; 15–25 = caution; above 35 = stress; above 50 = crisis." },
  UMCSENT:   { def:"University of Michigan Consumer Sentiment Index (1966=100).", why:"Consumer spending = 70% of GDP. Prolonged readings below 60 precede spending contractions." },
  USSLIND:   { def:"Conference Board Leading Economic Index — composite of 10 forward-looking indicators.", why:"Consecutive monthly declines are a historically reliable early recession warning." },
  // TIPS Real Yields
  DFII2:     { def:"Market yield on 2-year US Treasury Inflation-Protected Securities.", why:"The real short-term borrowing cost — removes inflation from the nominal 2Y yield to show true monetary tightness." },
  DFII5:     { def:"Market yield on 5-year TIPS — the real medium-term rate.", why:"Gold's primary driver: when 5Y real yields rise, gold falls. Also prices equity risk premium adjustments." },
  DFII10:    { def:"Market yield on 10-year TIPS — the most-watched real rate.", why:"The real discount rate for equities and EM assets. A rising DFII10 is typically negative for risk assets." },
  DFII30:    { def:"Market yield on 30-year TIPS.", why:"Long-run real rate expectations — useful for pension liability discounting and very long-duration asset pricing." },
  T5YIFR:   { def:"Market-implied inflation rate for the 5-year period beginning 5 years from now.", why:"The Fed's preferred long-run inflation anchor. Unlike T10YIE, it strips out near-term inflation distortions." },
  // Financial conditions
  NFCI:      { def:"Chicago Fed National Financial Conditions Index — weighted average of 105 financial variables.", why:"Zero = historical average; negative = looser than average; positive = tighter. The single broadest measure of financial conditions." },
  // Business surveys
  NAPM:      { def:"ISM Manufacturing Purchasing Managers' Index — diffusion index of US manufacturing activity.", why:"Above 50 = expansion; below 50 = contraction. One of the most market-moving monthly data releases." },
  NMFCI:     { def:"ISM Non-Manufacturing (Services) Composite Index — diffusion index of US services activity.", why:"Services are 80% of US GDP. This is the more important PMI for the current US economy." },
  // Labor additions
  U6RATE:    { def:"Broader unemployment: includes marginally attached workers and part-time-for-economic-reasons.", why:"The true slack gauge — U6 minus U3 spread measures hidden labor market weakness the Fed also watches." },
  CCSA:      { def:"Number of workers receiving unemployment insurance after their initial week.", why:"Continuing claims show whether job-seekers are finding work quickly. Rising claims signal a softening labor market." },
  JTSQUR:    { def:"Percentage of the workforce that voluntarily quit their jobs (JOLTS survey).", why:"The Fed's favorite real-time wage inflation signal. High quits = worker confidence and wage bargaining power." },
  SAHMREALTIME: { def:"Real-time Sahm Rule: 3-month average unemployment rate minus its 12-month low.", why:"Triggers at +0.50pp — has preceded every US recession since 1970 with no false positives through 2023." },
  // Money velocity
  M2V:       { def:"Velocity of M2 money supply — GDP divided by M2. Measures how fast money circulates.", why:"Low velocity offsets money supply growth on inflation. A reversal higher is a key inflation re-acceleration risk." },
  // Lending standards
  DRTSCILM:  { def:"Net percentage of senior loan officers tightening C&I lending standards (quarterly, Fed survey).", why:"Tightening standards precede credit crunches by 2–4 quarters. One of the most reliable leading recession indicators." },
  // Housing addition
  HSN1F:     { def:"New single-family homes sold, seasonally adjusted annual rate.", why:"More forward-looking than existing home sales — buyers sign contracts months before closing, making this a leading indicator." },
};

/* ── STATE ───────────────────────────────────────────────────────────── */
let fredState = {
  active: 'DGS10',
  period: '5Y',
  transforms: {},
  showRecessions: true,
  tableOpen: true,
  pinned: JSON.parse(localStorage.getItem('fred_pinned') || '[]'),
  openGroups: JSON.parse(localStorage.getItem('fred_groups') || '{"rates":true,"inflation":true}'),
  ycDates: [{ date: '', color: YC_COLORS[0], label: 'Primary' }],
};

const fredCache = {};
let fredRecessionData = null;

/* ── FORMATTING ──────────────────────────────────────────────────────── */
function fredFmtVal(v, seriesId, transform) {
  if (v == null || isNaN(v)) return '—';
  const meta = FRED_SERIES_META[seriesId] || { fmt: 'num' };
  if (transform === 'yoy' || transform === 'mom') return (v >= 0 ? '+' : '') + v.toFixed(2) + '%';
  switch (meta.fmt) {
    case 'rate':     return v.toFixed(2) + '%';
    case 'rate4':    return v.toFixed(3) + '%';
    case 'pct':      return v.toFixed(1) + '%';
    case 'idx':      return v.toFixed(1);
    case 'idx2':     return v.toFixed(2);
    case 'dollar_b': return '$' + (v >= 1000 ? (v/1000).toFixed(2)+'T' : v.toFixed(0)+'B');
    case 'dollar_m': return '$' + (v>=1e6?(v/1e6).toFixed(2)+'T':v>=1000?(v/1000).toFixed(1)+'B':v.toFixed(0)+'M');
    case 'payrolls': return v >= 1000 ? (v/1000).toFixed(1)+'M' : v.toFixed(0)+'K';
    case 'num_k':    return v.toFixed(0) + 'K';
    case 'dollar_hr':   return '$' + v.toFixed(2);
    case 'dollar_bbl':  return '$' + v.toFixed(2);
    default: return v.toFixed(2);
  }
}

function fredFmtDate(d) {
  if (!d) return '—';
  const dt = new Date(d + 'T00:00:00');
  return dt.toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' });
}

function fredFmtDateShort(d) {
  if (!d) return '—';
  const dt = new Date(d + 'T00:00:00');
  return dt.toLocaleDateString('en-US', { month:'short', year:'2-digit' });
}

function fredFmtAxisDate(d, period) {
  const yr = parseInt(period);
  if (yr <= 3)  return d3.timeFormat("%b '%y")(d);
  return d3.timeFormat("%Y")(d);
}

/* ── DATA FETCH (from local economic_data.json) ──────────────────────── */
async function fredFetchSeries(id, startDate) {
  const localId = FRED_ID_MAP[id] || id;
  const key = id + '_' + (startDate||'');
  if (fredCache[key]) return fredCache[key];
  const pts = (fredLocalData[localId] || []).filter(p => !startDate || p.date >= startDate);
  fredCache[key] = pts;
  if (!pts.length) console.warn('No local data for:', id);
  return pts;
}

async function fredFetchRecessions() {
  if (fredRecessionData) return fredRecessionData;
  const pts = fredLocalData['USREC'] || [];
  const bands = [];
  let start = null;
  for (const o of pts) {
    if (o.value === 1 && !start) start = o.date;
    if (o.value === 0 && start) { bands.push({ start, end: o.date }); start = null; }
  }
  if (start && pts.length) bands.push({ start, end: pts[pts.length-1].date });
  fredRecessionData = bands;
  return bands;
}

function fredPeriodStart(period) {
  if (period === 'ALL') return null;
  const now = new Date();
  now.setFullYear(now.getFullYear() - (parseInt(period) || 5));
  return now.toISOString().slice(0,10);
}

function fredApplyTransform(pts, transform) {
  if (transform === 'level') return pts;
  if (transform === 'yoy') {
    return pts.map((p) => {
      const prevDate = new Date(p.date+'T00:00:00');
      prevDate.setFullYear(prevDate.getFullYear()-1);
      const prevStr = prevDate.toISOString().slice(0,10);
      const prev = [...pts].reverse().find(q => q.date <= prevStr);
      if (!prev || prev.value === 0) return null;
      return { date: p.date, value: ((p.value - prev.value) / Math.abs(prev.value)) * 100 };
    }).filter(Boolean);
  }
  if (transform === 'mom') {
    return pts.slice(1).map((p,i) => {
      const prev = pts[i];
      if (!prev || prev.value === 0) return null;
      return { date: p.date, value: ((p.value - prev.value) / Math.abs(prev.value)) * 100 };
    }).filter(Boolean);
  }
  return pts;
}

/* fredBuildNav and fredNavSearch removed — nav is now static HTML in the left sidebar */

/* ── SERIES SELECTION (kept for internal use) ───────────────────────── */

/* ── CHART RENDER ────────────────────────────────────────────────────── */
async function fredRenderChart(seriesId) {
  const content = document.getElementById('fred-main');
  if (!content) return;
  content.innerHTML = `<div class="fred-skeleton fred-skeleton-chart"></div>`;

  const meta = FRED_SERIES_META[seriesId] || { unit:'', fmt:'num' };
  // Get name from HTML nav item data-label (most accurate), fall back to FRED_NAV
  const navEl = document.querySelector(`.nav-item[data-series="${seriesId}"]`);
  const navItem = FRED_NAV.flatMap(g=>g.items||[]).find(i=>i.id===seriesId);
  const seriesName = (navEl && navEl.dataset.label) ? navEl.dataset.label : (navItem ? navItem.label : seriesId);

  // Update the page-level header
  const titleEl = document.getElementById('fred-page-title');
  const subEl   = document.getElementById('fred-page-subtitle');
  if (titleEl) titleEl.innerHTML = `${seriesName} <span class="page-title-badge">FRED API</span>`;
  if (subEl)   subEl.textContent = `${seriesId} · ${meta.unit} · 10-year forward estimates`;

  const effectiveTransform = fredState.transforms[seriesId] ?? FRED_DEFAULT_TRANSFORM[seriesId] ?? 'level';
  const start = fredPeriodStart(fredState.period);

  const [pts, recessions] = await Promise.all([
    fredFetchSeries(seriesId, start),
    fredFetchRecessions()
  ]);

  const data = fredApplyTransform(pts, effectiveTransform);
  const latest = data[data.length-1];
  const prev   = data[data.length-2];
  const delta  = latest && prev ? latest.value - prev.value : null;
  const deltaStr = delta!=null ? (delta>=0?'▲ ':' ▼ ')+fredFmtVal(Math.abs(delta),seriesId,effectiveTransform==='level'?seriesId:effectiveTransform) : '';
  const deltaClass = delta==null?'flat':delta>=0?'up':'dn';

  const defBlock = FRED_DEFINITIONS[seriesId]
    ? `<div class="fred-definition"><strong>${FRED_DEFINITIONS[seriesId].def}</strong> ${FRED_DEFINITIONS[seriesId].why}</div>`
    : '';

  // Check if "All" period should show
  const raw = fredLocalData[FRED_ID_MAP[seriesId]||seriesId]||[];
  const cutoff = new Date(); cutoff.setFullYear(cutoff.getFullYear()-30);
  const showAll = raw.length && raw[0].date < cutoff.toISOString().slice(0,10);

  content.innerHTML = `
  <div class="fred-chart-page">
    <div class="fred-chart-header">
      <div class="fred-chart-meta">
        <div class="fred-series-name">${seriesName}</div>
        <div class="fred-series-id">${seriesId} &nbsp;·&nbsp; ${meta.unit} &nbsp;·&nbsp; FRED</div>
        ${defBlock}
        <div class="fred-latest">${latest ? fredFmtVal(latest.value,seriesId,effectiveTransform) : '—'}</div>
        <div class="fred-latest-sub">
          <span class="${deltaClass}">${deltaStr}</span>
          &nbsp; ${latest ? fredFmtDate(latest.date) : ''}
        </div>
      </div>
      <div class="fred-chart-controls">
        <div class="fred-period-pills">
          ${FRED_PERIODS.map(p=>`<button class="fred-period-pill${p===fredState.period?' active':''}" data-p="${p}">${p}</button>`).join('')}
          ${showAll?`<button class="fred-period-pill${fredState.period==='ALL'?' active':''}" data-p="ALL">All</button>`:''}
        </div>
        <div class="fred-transform-pills">
          <button class="fred-transform-pill${effectiveTransform==='level'?' active':''}" data-t="level">Level</button>
          <button class="fred-transform-pill${effectiveTransform==='yoy'?' active':''}" data-t="yoy">YoY %</button>
          <button class="fred-transform-pill${effectiveTransform==='mom'?' active':''}" data-t="mom">MoM %</button>
        </div>
        <label class="fred-rec-toggle">
          <input type="checkbox" id="fred-cb-recession" ${fredState.showRecessions?'checked':''}>
          <span>Recessions</span>
        </label>
        <button class="fred-export-btn" id="fred-btn-csv">CSV ↓</button>
        <button class="fred-export-btn" id="fred-btn-csv-all">Full History ↓</button>
        <button class="fred-export-btn" id="fred-btn-png">PNG ↓</button>
      </div>
    </div>

    <div id="fred-svg-wrap">
      <div id="fred-chart-tooltip">
        <div class="fred-tt-date" id="fred-tt-date"></div>
        <div class="fred-tt-val" id="fred-tt-val"></div>
        <div class="fred-tt-chg" id="fred-tt-chg"></div>
      </div>
    </div>

    <div class="fred-data-table-wrap">
      <div class="fred-data-table-header" id="fred-table-toggle">
        <span class="fred-data-table-title">Recent Observations (last 24)</span>
        <span class="fred-data-table-toggle">${fredState.tableOpen?'▲ Collapse':'▼ Expand'}</span>
      </div>
      <div class="fred-data-table-body" id="fred-data-table-body" style="${fredState.tableOpen?'':'display:none'}">
        <table>
          <thead><tr><th>Date</th><th>Value</th><th>Change</th><th>% Change</th></tr></thead>
          <tbody id="fred-data-table-rows"></tbody>
        </table>
      </div>
    </div>
  </div>`;

  // Wire controls
  content.querySelectorAll('.fred-period-pill').forEach(b => b.addEventListener('click', () => {
    fredState.period = b.dataset.p; fredRenderChart(seriesId);
  }));
  content.querySelectorAll('.fred-transform-pill').forEach(b => b.addEventListener('click', () => {
    fredState.transforms[seriesId] = b.dataset.t; fredRenderChart(seriesId);
  }));
  document.getElementById('fred-table-toggle').addEventListener('click', () => {
    fredState.tableOpen = !fredState.tableOpen;
    document.getElementById('fred-data-table-body').style.display = fredState.tableOpen ? '' : 'none';
    document.querySelector('.fred-data-table-toggle').textContent = fredState.tableOpen ? '▲ Collapse' : '▼ Expand';
  });
  document.getElementById('fred-cb-recession').addEventListener('change', function() {
    fredState.showRecessions = this.checked; fredRenderChart(seriesId);
  });
  document.getElementById('fred-btn-csv').addEventListener('click', () => fredExportCSV(data, seriesId));
  document.getElementById('fred-btn-csv-all').addEventListener('click', () => fredExportAllCSV(seriesId));
  document.getElementById('fred-btn-png').addEventListener('click', () => fredExportPNG('fred-svg-wrap', seriesId));

  fredDrawLineChart(data, seriesId, fredState.showRecessions ? recessions : []);
  fredFillDataTable(data, seriesId);
}

/* ── D3 LINE CHART ───────────────────────────────────────────────────── */
function fredDrawLineChart(data, seriesId, recessions) {
  const wrap = document.getElementById('fred-svg-wrap');
  if (!wrap || !data.length) {
    if (wrap) wrap.innerHTML = '<div class="fred-state-msg"><span>No data available for this period.</span></div>';
    return;
  }

  const margin = { top:20, right:64, bottom:36, left:16 };
  const W = wrap.clientWidth || 800;
  const H = Math.max(360, Math.min(500, window.innerHeight - 300));
  const iw = W - margin.left - margin.right;
  const ih = H - margin.top - margin.bottom;

  d3.select(wrap).select('svg').remove();
  d3.select(wrap).select('.fred-state-msg').remove();

  const svg = d3.select(wrap).append('svg').attr('width',W).attr('height',H).attr('id','fred-main-svg');
  const g   = svg.append('g').attr('transform',`translate(${margin.left},${margin.top})`);

  const parseDate = d3.timeParse('%Y-%m-%d');
  const parsed = data.map(d=>({date:parseDate(d.date),value:d.value})).filter(d=>d.date);

  const xScale = d3.scaleTime().domain(d3.extent(parsed,d=>d.date)).range([0,iw]);
  const [vmin,vmax] = d3.extent(parsed,d=>d.value);
  const pad = (vmax-vmin)*0.07 || 0.5;
  const yScale = d3.scaleLinear().domain([vmin-pad,vmax+pad]).range([ih,0]).nice();

  // Recession bands
  if (recessions && recessions.length) {
    for (const r of recessions) {
      const rx = xScale(parseDate(r.start)||parsed[0].date);
      const rw = xScale(parseDate(r.end)||parsed[parsed.length-1].date) - rx;
      if (rw>0) g.append('rect').attr('class','fred-recession-band')
        .attr('x',Math.max(0,rx)).attr('y',0)
        .attr('width',Math.min(rw,iw-Math.max(0,rx))).attr('height',ih);
    }
  }

  // Zero line
  if (vmin<0 && vmax>0) {
    g.append('line').attr('class','fred-zero-line').attr('x1',0).attr('x2',iw).attr('y1',yScale(0)).attr('y2',yScale(0));
  }

  // Grid
  yScale.ticks(6).forEach(t => {
    g.append('line').attr('class','fred-grid-line').attr('x1',0).attr('x2',iw).attr('y1',yScale(t)).attr('y2',yScale(t));
  });

  // X axis
  const xAxis = d3.axisBottom(xScale)
    .ticks(parseInt(fredState.period)<=3?8:6)
    .tickFormat(d=>fredFmtAxisDate(d,fredState.period))
    .tickSize(0);
  g.append('g').attr('transform',`translate(0,${ih+8})`).call(xAxis).select('.domain').remove();
  g.selectAll('.tick text').attr('fill','#4a5068').attr('font-family',"ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, monospace").attr('font-size','10');

  // Y axis
  const yAxis = d3.axisRight(yScale).ticks(6)
    .tickFormat(v=>fredFmtVal(v,seriesId,fredState.transforms[seriesId]??FRED_DEFAULT_TRANSFORM[seriesId]??'level'))
    .tickSize(0);
  g.append('g').attr('transform',`translate(${iw+8},0)`).call(yAxis).select('.domain').remove();
  g.selectAll('.tick text').attr('fill','#4a5068').attr('font-family',"ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, monospace").attr('font-size','10');

  // Gradient
  const defs = svg.append('defs');
  const grad = defs.append('linearGradient').attr('id','fred-amber-grad').attr('x1',0).attr('x2',0).attr('y1',0).attr('y2',1);
  grad.append('stop').attr('offset','0%').attr('stop-color',chartColor('lineHex'));
  grad.append('stop').attr('offset','100%').attr('stop-color',chartColor('lineHex')).attr('stop-opacity',0);

  // Area
  const area = d3.area().x(d=>xScale(d.date)).y0(ih).y1(d=>yScale(d.value)).defined(d=>!isNaN(d.value)).curve(d3.curveMonotoneX);
  g.append('path').datum(parsed).attr('d',area).attr('fill','url(#fred-amber-grad)').attr('opacity',0.15);

  // Line
  const line = d3.line().x(d=>xScale(d.date)).y(d=>yScale(d.value)).defined(d=>!isNaN(d.value)).curve(d3.curveMonotoneX);
  g.append('path').datum(parsed).attr('d',line).attr('class','fred-chart-line').attr('stroke',chartColor('line'));

  // Hover
  const crossV = g.append('line').attr('class','fred-crosshair').attr('y1',0).attr('y2',ih).style('opacity',0);
  const crossH = g.append('line').attr('class','fred-crosshair').attr('x1',0).attr('x2',iw).style('opacity',0);
  const dot    = g.append('circle').attr('class','fred-hover-dot').attr('r',4).style('opacity',0);
  const tt     = document.getElementById('fred-chart-tooltip');
  const bisect = d3.bisector(d=>d.date).left;

  svg.append('rect')
    .attr('width',iw).attr('height',ih)
    .attr('transform',`translate(${margin.left},${margin.top})`)
    .attr('fill','transparent')
    .on('mousemove', function(event) {
      const [mx] = d3.pointer(event,this);
      const xDate = xScale.invert(mx);
      const i = bisect(parsed,xDate);
      const d = parsed[i]||parsed[i-1];
      if (!d) return;
      const px=xScale(d.date), py=yScale(d.value);
      crossV.attr('x1',px).attr('x2',px).style('opacity',1);
      crossH.attr('y1',py).attr('y2',py).style('opacity',1);
      dot.attr('cx',px).attr('cy',py).style('opacity',1);
      const prev2 = i>0?parsed[i-1]:null;
      const dc = prev2 ? d.value - prev2.value : null;
      const transform = fredState.transforms[seriesId]??FRED_DEFAULT_TRANSFORM[seriesId]??'level';
      document.getElementById('fred-tt-date').textContent = fredFmtDate(data[i]?data[i].date:'');
      document.getElementById('fred-tt-val').textContent  = fredFmtVal(d.value,seriesId,transform);
      const ttChg = document.getElementById('fred-tt-chg');
      ttChg.textContent = dc!=null?(dc>=0?'▲ ':' ▼ ')+Math.abs(dc).toFixed(3):'';
      ttChg.className = 'fred-tt-chg '+(dc==null?'':dc>=0?'up':'dn');
      const rx=margin.left+px+12, ry=margin.top+py-20;
      if (tt) { tt.style.left=(rx+180>W?rx-190:rx)+'px'; tt.style.top=Math.max(0,ry)+'px'; tt.style.opacity=1; }
    })
    .on('mouseleave', () => {
      crossV.style('opacity',0); crossH.style('opacity',0); dot.style('opacity',0);
      if (tt) tt.style.opacity=0;
    });
}

/* ── DATA TABLE ──────────────────────────────────────────────────────── */
function fredFillDataTable(data, seriesId) {
  const tbody = document.getElementById('fred-data-table-rows');
  if (!tbody) return;
  const transform = fredState.transforms[seriesId]??FRED_DEFAULT_TRANSFORM[seriesId]??'level';
  const recent = data.slice(-24).reverse();
  tbody.innerHTML = recent.map((p,i) => {
    const prev = recent[i+1];
    const chg  = prev ? p.value - prev.value : null;
    const pchg = prev && prev.value!==0 ? (chg/Math.abs(prev.value))*100 : null;
    const cls  = chg==null?'':chg>=0?'td-up':'td-dn';
    return `<tr>
      <td class="fred-td-date">${fredFmtDate(p.date)}</td>
      <td class="fred-td-val">${fredFmtVal(p.value,seriesId,transform)}</td>
      <td class="${cls}">${chg!=null?(chg>=0?'▲ ':' ▼ ')+Math.abs(chg).toFixed(3):'—'}</td>
      <td class="${cls}">${pchg!=null?(pchg>=0?'+':'')+pchg.toFixed(2)+'%':'—'}</td>
    </tr>`;
  }).join('');
}

/* ══════════════════════════════════════════════════════════════════════
   YIELD CURVE — rendered into mtab-content-yc
══════════════════════════════════════════════════════════════════════ */
async function renderMacroYieldCurve() {
  const container = document.getElementById('page-fred-yc');
  if (!container) return;

  container.innerHTML = `
  <div class="yc-page" style="display:flex;flex:1;flex-direction:column;overflow:hidden;">
    <div class="yc-header">
      <div style="display:flex;align-items:center;gap:12px">
        <span class="yc-title">US Treasury Yield Curve</span>
        <span class="yc-shape-badge shape-normal" id="yc-shape-badge">—</span>
      </div>
      <div style="display:flex;gap:8px">
        <button class="fred-export-btn" id="yc-btn-csv">Table CSV ↓</button>
        <button class="fred-export-btn" id="yc-btn-png">Chart PNG ↓</button>
      </div>
    </div>
    <div class="yc-body" style="flex:1;overflow:hidden;">
      <div class="yc-sidebar">
        <div>
          <div class="yc-section-label">Curves to Display</div>
          <div id="yc-date-rows"></div>
          <button class="yc-add-btn" id="yc-add-btn">+ Add Comparison Date</button>
        </div>
        <div>
          <div class="yc-section-label" style="margin-top:4px">Quick Presets</div>
          <div class="preset-grid" id="yc-presets">
            <button class="preset-btn" data-date="1y">1Y Ago</button>
            <button class="preset-btn" data-date="2y">2Y Ago</button>
            <button class="preset-btn" data-date="5y">5Y Ago</button>
            <button class="preset-btn" data-date="2020-01-02">Pre-COVID</button>
            <button class="preset-btn" data-date="2008-12-01">GFC Trough</button>
            <button class="preset-btn" data-date="2001-01-02">Dot-com Peak</button>
          </div>
        </div>
      </div>
      <div class="yc-main">
        <div id="yc-chart-wrap">
          <div class="fred-state-msg"><div class="fred-spinner"></div><span>Loading yield curve…</span></div>
          <div id="yc-tooltip"></div>
        </div>
        <div id="yc-table-wrap">
          <div style="padding:8px 10px 4px;border-bottom:1px solid var(--border)">
            <span class="fred-data-table-title">Yield Comparison Table</span>
          </div>
          <div id="yc-table-inner"></div>
        </div>
      </div>
    </div>
  </div>`;

  if (!fredState.ycDates[0].date) {
    fredState.ycDates[0].date = new Date().toISOString().slice(0,10);
  }
  ycRenderDateRows();

  document.getElementById('yc-add-btn').addEventListener('click', () => {
    if (fredState.ycDates.length >= 5) return;
    const i = fredState.ycDates.length;
    fredState.ycDates.push({ date:'', color:YC_COLORS[i], label:`Comp. ${i}` });
    ycRenderDateRows(); ycLoadAndDraw();
  });

  document.getElementById('yc-presets').querySelectorAll('.preset-btn').forEach(b => {
    b.addEventListener('click', () => {
      let d = b.dataset.date;
      if (d==='1y'||d==='2y'||d==='5y') {
        const now = new Date();
        now.setFullYear(now.getFullYear()-parseInt(d));
        d = now.toISOString().slice(0,10);
      }
      if (fredState.ycDates.length >= 5) return;
      const i = fredState.ycDates.length;
      fredState.ycDates.push({ date:d, color:YC_COLORS[i%YC_COLORS.length], label:b.textContent.trim() });
      ycRenderDateRows(); ycLoadAndDraw();
    });
  });

  document.getElementById('yc-btn-csv').addEventListener('click', ycExportCSV);
  document.getElementById('yc-btn-png').addEventListener('click', () => fredExportPNG('yc-chart-wrap','yield_curve'));

  ycLoadAndDraw();
}

function ycRenderDateRows() {
  const wrap = document.getElementById('yc-date-rows');
  if (!wrap) return;
  wrap.innerHTML = '';
  fredState.ycDates.forEach((d,i) => {
    const row = document.createElement('div');
    row.className = 'yc-date-row';
    row.innerHTML = `
      <div class="yc-color-swatch" style="background:${d.color}"></div>
      <input class="yc-date-input" type="date" value="${d.date}" data-i="${i}">
      <span class="yc-label-tag">${i===0?'Primary':'Comp.'}</span>
      ${i>0?`<button class="yc-remove" data-i="${i}" title="Remove">×</button>`:'<span style="width:22px"></span>'}
    `;
    row.querySelector('.yc-date-input').addEventListener('change', function() {
      fredState.ycDates[parseInt(this.dataset.i)].date = this.value;
      ycLoadAndDraw();
    });
    const rmv = row.querySelector('.yc-remove');
    if (rmv) rmv.addEventListener('click', function() {
      fredState.ycDates.splice(parseInt(this.dataset.i),1);
      ycRenderDateRows(); ycLoadAndDraw();
    });
    wrap.appendChild(row);
  });
}

async function ycLoadAndDraw() {
  const allDates = fredState.ycDates.filter(d=>d.date);
  if (!allDates.length) return;
  const wrap = document.getElementById('yc-chart-wrap');
  if (!wrap) return;

  const tenorData = {};
  await Promise.all(YC_TENORS.map(async t => {
    tenorData[t.id] = await fredFetchSeries(t.id, '2000-01-01');
  }));

  function findNearest(pts, dateStr) {
    if (!pts||!pts.length) return null;
    let best = null;
    for (const p of pts) { if (p.date<=dateStr) best=p; else break; }
    return best ? best.value : null;
  }

  const curves = allDates.map(d => ({
    ...d, values: YC_TENORS.map(t => findNearest(tenorData[t.id],d.date))
  }));

  ycDrawChart(curves);
  ycDrawTable(curves);
  ycUpdateShapeBadge(curves[0]);
}

function ycDrawChart(curves) {
  const wrap = document.getElementById('yc-chart-wrap');
  if (!wrap) return;
  d3.select(wrap).select('.fred-state-msg').remove();
  d3.select(wrap).select('svg').remove();

  const margin = { top:24, right:64, bottom:40, left:16 };
  const W = wrap.clientWidth || 700;
  const H = Math.max(300, Math.min(440, window.innerHeight - 420));
  const iw = W - margin.left - margin.right;
  const ih = H - margin.top - margin.bottom;

  const svg = d3.select(wrap).append('svg').attr('width',W).attr('height',H);
  const g   = svg.append('g').attr('transform',`translate(${margin.left},${margin.top})`);

  const xScale = d3.scalePoint().domain(YC_TENORS.map(t=>t.label)).range([0,iw]).padding(0.2);
  const allVals = curves.flatMap(c=>c.values.filter(v=>v!=null));
  const [vmin,vmax] = d3.extent(allVals);
  const pad = (vmax-vmin)*0.18||0.3;
  const yScale = d3.scaleLinear().domain([vmin-pad,vmax+pad]).range([ih,0]).nice();

  yScale.ticks(5).forEach(tick => {
    g.append('line').attr('class','fred-grid-line').attr('x1',0).attr('x2',iw).attr('y1',yScale(tick)).attr('y2',yScale(tick));
  });

  if (vmin<=0) g.append('line').attr('class','fred-zero-line').attr('x1',0).attr('x2',iw).attr('y1',yScale(0)).attr('y2',yScale(0));

  g.append('g').attr('transform',`translate(0,${ih})`).call(d3.axisBottom(xScale).tickSize(4))
    .select('.domain').attr('stroke',chartColor('axis'));
  g.selectAll('.tick line').attr('stroke',chartColor('axis'));
  g.selectAll('.tick text').attr('fill','#4a5068').attr('font-family',"ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, monospace").attr('font-size','10').attr('dy','1.2em');

  g.append('g').attr('transform',`translate(${iw+8},0)`)
    .call(d3.axisRight(yScale).ticks(5).tickFormat(v=>v.toFixed(1)+'%').tickSize(0))
    .select('.domain').remove();
  g.selectAll('.tick text').attr('fill','#4a5068').attr('font-family',"ui-monospace, 'SF Mono', 'Cascadia Mono', Consolas, monospace").attr('font-size','10');

  curves.forEach((curve,ci) => {
    const lineData = YC_TENORS.map((t,i)=>({label:t.label,value:curve.values[i],x:xScale(t.label)})).filter(d=>d.value!=null);
    const lineGen = d3.line().x(d=>d.x).y(d=>yScale(d.value)).curve(d3.curveMonotoneX);

    if (ci===0) {
      for (let i=1;i<lineData.length;i++) {
        const a=lineData[i-1],b=lineData[i];
        if (a.value>b.value-0.01) {
          g.append('rect').attr('x',a.x).attr('y',yScale(Math.max(a.value,b.value)))
            .attr('width',b.x-a.x).attr('height',Math.abs(yScale(a.value)-yScale(b.value))+0.5)
            .attr('fill','rgba(224,85,85,0.12)');
        }
      }
    }

    g.append('path').datum(lineData).attr('d',lineGen)
      .attr('fill','none').attr('stroke',curve.color)
      .attr('stroke-width',ci===0?2:1.2)
      .attr('opacity',ci===0?1:0.7)
      .attr('stroke-dasharray',ci===0?'none':'5 3');

    g.selectAll(`.yc-dot-${ci}`).data(lineData).enter().append('circle')
      .attr('class',`yc-dot-${ci}`)
      .attr('cx',d=>d.x).attr('cy',d=>yScale(d.value)).attr('r',ci===0?4:3)
      .attr('fill',curve.color).attr('stroke','#141920').attr('stroke-width',1.5);
  });

  const tt = document.getElementById('yc-tooltip');
  const overlay = svg.append('g').attr('transform',`translate(${margin.left},${margin.top})`);
  YC_TENORS.forEach((tenor,ti) => {
    const bx = xScale(tenor.label);
    overlay.append('rect')
      .attr('x',bx-xScale.step()*0.4).attr('y',0)
      .attr('width',xScale.step()*0.8).attr('height',ih).attr('fill','transparent')
      .on('mouseover', function(event) {
        let html = `<div style="color:var(--text3);font-size:9px;margin-bottom:5px">${tenor.label} MATURITY</div>`;
        curves.forEach(c => {
          const v=c.values[ti];
          html += `<div style="display:flex;align-items:center;gap:6px;margin-bottom:3px">
            <span style="width:8px;height:8px;border-radius:1px;background:${c.color};display:inline-block"></span>
            <span style="color:var(--text2);font-size:10px">${c.date}</span>
            <span style="color:${c.color};font-weight:500;margin-left:auto">${v!=null?v.toFixed(2)+'%':'—'}</span>
          </div>`;
        });
        if (tt) { tt.innerHTML=html; tt.style.opacity=1; }
      })
      .on('mousemove', function(event) {
        const [mx,my] = d3.pointer(event,wrap);
        if (tt) { tt.style.left=(mx+12)+'px'; tt.style.top=(my-20)+'px'; }
      })
      .on('mouseleave', () => { if (tt) tt.style.opacity=0; });
  });
}

function ycDrawTable(curves) {
  const wrap = document.getElementById('yc-table-inner');
  if (!wrap) return;
  const primary = curves[0];
  const headers = ['Date',...YC_TENORS.map(t=>t.label)];
  let html = `<table class="yc-table"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>`;

  curves.forEach((c,ci) => {
    html += `<tr>
      <td class="yc-td-date${ci===0?' yc-td-primary':''}">
        <span class="yc-color-swatch" style="background:${c.color};width:8px;height:8px;border-radius:1px;display:inline-block"></span>
        ${c.date}${ci===0?' <span style="font-size:9px;color:var(--text3)">(primary)</span>':''}
      </td>
      ${c.values.map((v,i)=>{
        const pv=primary.values[i];
        const cls=ci===0?'yc-td-primary':(v==null||pv==null?'':v>pv?'yc-td-higher':'yc-td-lower');
        return `<td class="${cls}">${v!=null?v.toFixed(2)+'%':'—'}</td>`;
      }).join('')}
    </tr>`;
  });

  html += '</tbody></table>';
  wrap.innerHTML = html;
}

function ycUpdateShapeBadge(curve) {
  const badge = document.getElementById('yc-shape-badge');
  if (!badge) return;
  const get = l => { const i=YC_TENORS.findIndex(t=>t.label===l); return i>=0?curve.values[i]:null; };
  const v2=get('2Y'),v10=get('10Y'),v5=get('5Y');
  if (!v2||!v10) return;
  const spread=v10-v2;
  let shape='Normal',cls='shape-normal';
  if (spread<-0.05) { shape='Inverted'; cls='shape-inv'; }
  else if (Math.abs(spread)<=0.25) { shape='Flat'; cls='shape-flat'; }
  else if (v5&&v5>v10&&v5>v2) { shape='Humped'; cls='shape-humped'; }
  badge.textContent=shape; badge.className='yc-shape-badge '+cls;
}

function ycExportCSV() {
  const rows = [['Date',...YC_TENORS.map(t=>t.label)].join(',')];
  const blob = new Blob([rows.join('\n')],{type:'text/csv'});
  const a = document.createElement('a'); a.href=URL.createObjectURL(blob);
  a.download='yield_curve.csv'; a.click();
}

/* ══════════════════════════════════════════════════════════════════════
   EXPORT UTILS
══════════════════════════════════════════════════════════════════════ */
function fredExportCSV(data, id) {
  const rows = ['Date,Value',...data.map(d=>`${d.date},${d.value}`)];
  const blob = new Blob([rows.join('\n')],{type:'text/csv'});
  const a = document.createElement('a'); a.href=URL.createObjectURL(blob);
  a.download=`${id}_${fredState.period}.csv`; a.click();
}

// Export full inception-to-present history for the active FRED series
function fredExportAllCSV(id) {
  const full = fredLocalData[id];
  if (!full || !full.length) { alert('No data loaded for ' + id); return; }
  const meta = FRED_SERIES_META[id] || {};
  const header = `Date,${id}${meta.unit ? ' (' + meta.unit + ')' : ''}`;
  const rows = [header, ...full.map(d => `${d.date},${d.value}`)];
  const blob = new Blob([rows.join('\n')], {type:'text/csv'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `${id}_full_history.csv`; a.click();
}

function fredExportPNG(wrapperId, name) {
  const wrap = document.getElementById(wrapperId);
  const svg  = wrap ? wrap.querySelector('svg') : null;
  if (!svg) return;
  const s = new XMLSerializer().serializeToString(svg);
  const canvas = document.createElement('canvas');
  canvas.width = (svg.getAttribute('width')||800)*2;
  canvas.height= (svg.getAttribute('height')||400)*2;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle='#0e1117'; ctx.fillRect(0,0,canvas.width,canvas.height);
  const img = new Image();
  img.onload = () => {
    ctx.scale(2,2); ctx.drawImage(img,0,0);
    const a=document.createElement('a'); a.download=name+'.png';
    a.href=canvas.toDataURL('image/png'); a.click();
  };
  img.src = 'data:image/svg+xml;base64,'+btoa(unescape(encodeURIComponent(s)));
}

async function fredBoot() {
  try {
    const r = await fetch(FRED_DATA_URL+'?_='+Date.now());
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json();
    fredLocalData = j.series || {};
  } catch(e) {
    console.warn('FRED data not loaded:', e.message);
  }

}

/* ══════════════════════════════════════════════════════════════════════
   PAGE ROUTER + NAVIGATION
   type: 'series' | 'yc'     id: FRED series ID (only for type='series')
══════════════════════════════════════════════════════════════════════ */
let fredYCInitialized = false;

function showPage(id) {
  document.querySelectorAll('.section-page').forEach(p => p.classList.remove('active'));
  const page = document.getElementById('page-' + id);
  if (page) page.classList.add('active');
}

function showFredPage(type, seriesId) {
  document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
  const targetSeries = type === 'series' ? seriesId : '__yc__';
  document.querySelectorAll(`.nav-item[data-series="${targetSeries}"]`).forEach(el => el.classList.add('active'));

  if (type === 'yc') {
    showPage('fred-yc');
    if (!fredYCInitialized) {
      fredYCInitialized = true;
      renderMacroYieldCurve();
    }
  } else {
    showPage('fred-series');
    fredState.active = seriesId;
    fredRenderChart(seriesId);
  }
}

function fredRedraw() {
  if (document.getElementById('page-fred-series')?.classList.contains('active')) {
    fredRenderChart(fredState.active);
  }
}
function onThemeChange() { fredRedraw(); }

function toggleSubGroup(id) {
  const el = document.getElementById(id);
  if (el) el.classList.toggle('collapsed');
}

function filterNav(q) {
  const query = q.toLowerCase();
  document.querySelectorAll('#nav .nav-item').forEach(item => {
    const label = (item.dataset.label || item.textContent).toLowerCase();
    item.style.display = !query || label.includes(query) ? '' : 'none';
  });
  document.querySelectorAll('#nav .nav-sub-group').forEach(sg => {
    if (!query) { sg.classList.remove('collapsed'); return; }
    const anyVisible = [...sg.querySelectorAll('.nav-item')].some(i => i.style.display !== 'none');
    sg.classList.toggle('collapsed', !anyVisible);
  });
}

/* ══════════════════════════════════════════════════════════════════════
   INIT — load data, then open the default series
══════════════════════════════════════════════════════════════════════ */
(async function fredInit() {
  themeInit();
  await fredBoot();
  showFredPage('series', fredState.active);
})();
