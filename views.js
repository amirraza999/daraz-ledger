/* Daraz Ledger – screens */
(() => {
'use strict';
const L = window.Ledger;
const { S, $, $$, esc, num, nOrNull, money, pct, monthKey, monthLabel, dateLabel, today, sum, groupBy, icon, modal, field, inp, sel } = L;

const STATUSES = ['Ordered', 'Shipped', 'Delivered', 'Returned', 'Damaged', 'Cancelled'];
const pill = (s) => `<span class="pill ${esc(s)}">${esc(s)}</span>`;
const editBtn = (attr) => `<button class="btn sm icon" ${attr} title="Edit" aria-label="Edit">${icon('edit')}</button>`;

function kpi(label, value, sub = '', cls = '') {
  return `<div class="card kpi ${cls}"><div class="label">${esc(label)}</div><div class="value num">${value}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
}
// animated KPI: n = number, fmt = money|int|pct, delta = {now, prev, goodUp}
function kpiA({ label, n, fmt = 'money', sub = '', ico = '', cls = '', tone = '', delta = null }) {
  const shown = fmt === 'money' ? money(n) : fmt === 'pct' ? pct(n) : L.num(n).toLocaleString('en-PK');
  let d = '';
  if (delta && delta.prev != null && isFinite(delta.prev) && delta.prev !== 0) {
    const ch = (delta.now - delta.prev) / Math.abs(delta.prev);
    const good = delta.goodUp === false ? ch <= 0 : ch >= 0;
    d = `<span class="delta ${good ? 'up' : 'down'}" title="vs previous period: ${esc(fmt === 'money' ? money(delta.prev) : delta.prev)}">${icon(ch >= 0 ? 'up' : 'down')}${Math.abs(ch * 100).toFixed(0)}%</span>`;
  }
  return `<div class="card kpi ${cls}">
    <div class="kpi-top"><span class="kpi-ico ${tone}">${icon(ico)}</span>${d}</div>
    <div class="label">${esc(label)}</div>
    <div class="value num ${tone === 'good' && n < 0 ? 'bad' : ''}"><span data-count="${L.num(n)}" data-fmt="${fmt}">${shown}</span></div>
    ${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
}
function emptyRow(cols, text = 'Nothing here for this period.') { return `<tr><td colspan="${cols}" class="empty">${esc(text)}</td></tr>`; }
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

// =========================================================== DASHBOARD
function dashboard(el) {
  const D = S.data; const fin = L.canFinance();
  const orders = D.orders.filter((o) => L.inPeriod(o.order_date));
  const st = L.orderStats(orders);
  const pr = L.prevPeriodRange();
  const stPrev = pr ? L.orderStats(D.orders.filter((o) => L.inRange(o.order_date, pr))) : null;
  const allLedger = fin ? L.monthlyLedger() : [];
  const ledger = allLedger.filter((r) => L.monthInPeriod(r.k));
  const tot = (rows) => rows.reduce((a, r) => { for (const k of ['received', 'supplier', 'packaging', 'otherVendor', 'rider', 'ads', 'costs', 'net', 'parcels', 'statements', 'adOrders']) a[k] = (a[k] || 0) + r[k]; return a; }, {});
  const t = tot(ledger); const tp = pr ? tot(allLedger.filter((r) => L.monthInRange(r.k, pr))) : null;
  const dl = (k, goodUp = true) => (tp ? { now: t[k] || 0, prev: tp[k] || 0, goodUp } : null);
  const alerts = L.dataAlerts();
  const econ = L.productEconomics(orders).filter((x) => x.units > 0).sort((a, b) => b.spent - a.spent);
  const maxSpent = Math.max(1, ...econ.map((x) => x.spent));
  const paidOut = (t.supplier || 0) + (t.packaging || 0) + (t.otherVendor || 0);
  const name = (S.profile.full_name || S.profile.email || '').split(/[ @]/)[0];
  const margin = t.received ? (t.net || 0) / t.received : NaN;
  // this calendar month, whatever period is picked
  const mk = today().slice(0, 7);
  const mOrders = D.orders.filter((o) => monthKey(o.order_date) === mk);
  const mCost = sum(mOrders, (o) => num(o.unit_cost) * num(o.qty));
  const mLed = allLedger.find((r) => r.k === mk) || {};
  const mStat = [
    ['cart', 'violet', 'Purchases', money(mCost), `${sum(mOrders, 'qty')} pcs · ${mOrders.length} lines`],
    ...(fin ? [['vendor', 'cyan', 'Paid to vendors', money((mLed.supplier || 0) + (mLed.packaging || 0) + (mLed.otherVendor || 0)), 'bank / cash transfers'],
      ['bike', 'blue', 'Rider', money(mLed.rider || 0), `${mLed.parcels || 0} parcels`],
      ['ad', 'amber', 'Ads', money(mLed.ads || 0), mLed.adOrders ? `${mLed.adOrders} orders` : 'not added yet'],
      ['wallet', 'good', 'From Daraz', money(mLed.received || 0), `${mLed.statements || 0} statements`]] : []),
  ];
  // where the money went (period)
  const spend = fin ? [['Vendors (products)', t.supplier || 0, '#7c5cff'], ['Packaging', t.packaging || 0, '#22d3ee'], ['Other vendors', t.otherVendor || 0, '#94a3b8'], ['Rider', t.rider || 0, '#60a5fa'], ['Ads', t.ads || 0, '#fbbf24']].filter((x) => x[1] > 0) : [];
  const spendTot = sum(spend, (x) => x[1]);
  // purchases per month (period)
  const pm = groupBy(orders, (o) => monthKey(o.order_date)); const pmk = Object.keys(pm).filter(Boolean).sort();
  const deltaChip = (d) => { if (!d || !d.prev || !isFinite(d.prev)) return ''; const ch = (d.now - d.prev) / Math.abs(d.prev); const good = d.goodUp === false ? ch <= 0 : ch >= 0; return `<span class="delta ${good ? 'up' : 'down'}">${icon(ch >= 0 ? 'up' : 'down')}${Math.abs(ch * 100).toFixed(0)}%</span>`; };

  el.innerHTML = `
    <section class="hero-head">
      <div>
        <div class="eyebrow">${esc(L.store().name)} · ${esc(L.periodLabel())}</div>
        <h1>${greet()}, ${esc(name)}</h1>
        <p class="lede">${fin ? `Here is your business at a glance – money in, money out and what you kept.` : `${st.lines} purchase lines · ${st.units} units in this period.`}</p>
      </div>
      <div class="chip-row">
        ${L.canWrite('orders') ? `<button class="btn primary" id="q-buy">${icon('cart')}Add purchase</button>` : ''}
        ${fin && L.canWrite('settlements') ? `<button class="btn" id="q-settle">${icon('wallet')}Daraz payment</button>` : ''}
        <button class="btn icon" id="q-refresh" title="Refresh data" aria-label="Refresh">${icon('refresh')}</button>
      </div>
    </section>

    <div class="dash-top stagger">
      ${fin ? `<div class="card profit-hero">
        <div class="ph-head"><span class="kpi-ico good">${icon('chart')}</span><span class="ph-label">Net cash profit</span>${deltaChip(dl('net'))}</div>
        <div class="ph-value num ${(t.net || 0) < 0 ? 'bad' : ''}"><span data-count="${t.net || 0}" data-fmt="money">${money(t.net || 0)}</span></div>
        <div class="ph-note">Received from Daraz minus everything paid to vendors, riders and ads.</div>
        <div class="ph-stats">
          <div><span>Received from Daraz</span><b class="num">${money(t.received || 0)}</b><em>${t.statements || 0} statements ${deltaChip(dl('received'))}</em></div>
          <div><span>Total paid out</span><b class="num">${money(t.costs || 0)}</b><em>vendors, rider, ads</em></div>
          <div><span>Profit margin</span><b class="num ${margin < 0 ? 'bad' : 'good'}">${isFinite(margin) ? pct(margin) : '—'}</b><em>of what Daraz paid you</em></div>
        </div>
        <div class="ph-spark"><canvas id="c-spark"></canvas></div>
      </div>` : ''}
      <div class="card month-card">
        <div class="mc-head"><h3>This month</h3><span class="badge">${monthLabel(mk)}</span></div>
        <div class="mc-list">${mStat.map(([ic, tone, l, v, s]) => `<div class="mc-row"><span class="kpi-ico ${tone}">${icon(ic)}</span><div class="mc-txt"><span>${l}</span><em>${s}</em></div><b class="num">${v}</b></div>`).join('')}</div>
        ${st.vendorDue ? `<button type="button" class="mc-due" id="q-due">${icon('money')}<span>Owed to vendors</span><b class="num">${money(st.vendorDue)}</b></button>` : `<div class="mc-ok">${icon('check')}All vendor bills are paid</div>`}
      </div>
    </div>

    <div class="grid kpis kpis-4 stagger" style="margin-top:16px">
      ${kpiA({ label: 'Products purchased', n: st.cost, ico: 'cart', tone: 'violet', sub: `${st.units} pcs · ${st.lines} lines`, delta: stPrev ? { now: st.cost, prev: stPrev.cost, goodUp: false } : null })}
      ${fin ? kpiA({ label: 'Paid to vendors', n: paidOut, ico: 'vendor', tone: 'cyan', sub: t.packaging ? `incl. ${money(t.packaging)} packaging` : 'transfers to suppliers', delta: tp ? { now: paidOut, prev: (tp.supplier || 0) + (tp.packaging || 0) + (tp.otherVendor || 0), goodUp: false } : null }) : kpiA({ label: 'Units bought', n: st.units, fmt: 'int', ico: 'box', tone: 'cyan', sub: `${st.lines} lines` })}
      ${fin ? kpiA({ label: 'Ad spend', n: t.ads || 0, ico: 'ad', tone: 'amber', sub: t.adOrders ? `${t.adOrders} orders · ${money((t.ads || 0) / t.adOrders)} each` : 'Daraz sponsored ads', delta: dl('ads', false) }) : kpiA({ label: 'Owed to vendors', n: st.vendorDue, ico: 'money', tone: st.vendorDue ? 'amber' : 'good', sub: `${st.vendorDueLines} unpaid lines` })}
      ${fin ? kpiA({ label: 'Rider payments', n: t.rider || 0, ico: 'bike', tone: 'blue', sub: `${L.num(t.parcels)} parcels${t.parcels ? ' · ' + money((t.rider || 0) / t.parcels) + ' each' : ''}`, delta: dl('rider', false) }) : kpiA({ label: 'Returned', n: st.returned, fmt: 'int', ico: 'ret', tone: 'bad', sub: `return rate ${pct(st.returnRate)}` })}
    </div>

    ${fin ? `<div class="grid cols-3 stagger" style="margin-top:16px">
      <div class="card"><div class="card-head"><div><h3>Monthly cash flow</h3><p>Money in from Daraz vs. money paid out</p></div></div><div class="chart-box"><canvas id="c-cash"></canvas></div></div>
      <div class="card"><div class="card-head"><div><h3>Where the money went</h3><p>${esc(L.periodLabel())}</p></div></div>
        <div class="donut-wrap"><canvas id="c-spend"></canvas><div class="donut-center"><b class="num">${money(spendTot)}</b><span>paid out</span></div></div>
        <div class="legend-list">${spend.map(([l, v, c]) => `<div class="lg-row"><i style="background:${c}"></i><span>${esc(l)}</span><b class="num">${money(v)}</b><em class="num">${spendTot ? pct(v / spendTot, 0) : ''}</em></div>`).join('') || '<div class="muted">Nothing paid out in this period.</div>'}</div>
      </div>
    </div>` : ''}

    <div class="grid cols-2 stagger" style="margin-top:16px">
      <div class="card"><div class="card-head"><div><h3>Purchases by month</h3><p>Amount spent and pieces bought</p></div><button class="btn sm" data-go="purchases">Open</button></div><div class="chart-box sm"><canvas id="c-pur"></canvas></div></div>
      <div class="card"><div class="card-head"><div><h3>Top products</h3><p>By money spent · ${esc(L.periodLabel())}</p></div><button class="btn sm" data-go="pricelist">Price list</button></div>
        <div class="rank">${econ.slice(0, 6).map((x, i) => `<div class="rank-row">
          <span class="rank-n">${i + 1}</span>
          <div class="rank-main"><div class="rank-name">${esc(x.p.name)}</div><div class="bar thin"><i data-w="${(x.spent / maxSpent) * 100}"></i></div><div class="rank-meta">${esc(x.cat?.name || 'No category')}</div></div>
          <div class="rank-val"><b class="num">${money(x.spent)}</b><span class="faint">${x.units} pcs</span></div>
        </div>`).join('') || '<div class="muted">No purchases in this period.</div>'}</div></div>
    </div>

    <div class="grid cols-2 stagger" style="margin-top:16px">
      <div class="card"><div class="card-head"><div><h3>Needs attention</h3><p>${alerts.length ? `${alerts.length} thing${alerts.length > 1 ? 's' : ''} to check` : 'Nothing to fix'}</p></div></div><div class="bars">
        ${alerts.length ? alerts.map((a, i) => `<button type="button" class="alert" data-alert="${i}"><span class="dot" style="background:var(--${a.c})"></span><div><b>${esc(a.t)}</b><span class="muted">${esc(a.d)}</span></div><span class="go">→</span></button>`).join('') : `<div class="alert"><span class="dot" style="background:var(--good)"></span><div><b>All good</b><span class="muted">Nothing needs fixing right now.</span></div></div>`}
      </div></div>
      <div class="card"><div class="card-head"><div><h3>Order status</h3><p>${st.lines} lines · ${st.delivered} delivered · return rate ${pct(st.returnRate)}</p></div></div>
        <div class="bars">${STATUSES.map((s) => { const n = st.byStatus[s] || 0; return `<div class="bar-row"><span>${pill(s)}</span><div class="bar"><i class="s-${s}" data-w="${st.lines ? (n / st.lines) * 100 : 0}"></i></div><span class="num" style="text-align:right">${n}</span></div>`; }).join('')}
          <div class="bar-row"><span><span class="pill plain tag">Re-dispatched</span></span><div class="bar"><i data-w="${st.lines ? (st.redispatched / st.lines) * 100 : 0}"></i></div><span class="num" style="text-align:right">${st.redispatched}</span></div></div>
      </div>
    </div>
    ${fin ? `<div class="card stagger-1" style="margin-top:16px"><div class="card-head"><div><h3>Ad spend vs. orders</h3><p>Monthly spend and what each order cost</p></div><button class="btn sm" data-go="ads">Ad spend</button></div><div class="chart-box sm"><canvas id="c-ads"></canvas></div></div>` : ''}`;

  $$('[data-alert]', el).forEach((b) => b.addEventListener('click', () => { const a = alerts[+b.dataset.alert]; L.go(a.go, a.f); }));
  $$('[data-go]', el).forEach((b) => b.addEventListener('click', () => L.go(b.dataset.go)));
  $('#q-buy')?.addEventListener('click', () => purchaseForm());
  $('#q-due')?.addEventListener('click', () => L.go('purchases'));
  $('#q-settle')?.addEventListener('click', () => { finTab = 'settle'; finForm(); });
  $('#q-refresh').addEventListener('click', async () => { await L.loadStoreData(); L.renderView(); L.toast('Data refreshed'); });
  L.countUp(el); L.growBars(el);

  const c = L.chartColors();
  const grad = (ctx, c1, c2, h = 300) => { const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, c1); g.addColorStop(1, c2); return g; };
  const kfmt = (v) => (Math.abs(v) >= 1000 ? `${Math.round(v / 1000)}k` : v);
  const moneyTip = { callbacks: { label: (x) => `${x.dataset.label}: ${money(x.raw)}` } };
  // purchases by month
  { const cv = $('#c-pur'); const ctx = cv.getContext('2d');
    L.makeChart(cv, { type: 'bar', data: { labels: pmk.map(monthLabel), datasets: [
      { label: 'Spent', data: pmk.map((k) => sum(pm[k], (o) => num(o.unit_cost) * num(o.qty))), backgroundColor: grad(ctx, 'rgba(124,92,255,.95)', 'rgba(124,92,255,.35)', 220), borderRadius: 6, maxBarThickness: 22, yAxisID: 'y' },
      { label: 'Pieces', type: 'line', data: pmk.map((k) => sum(pm[k], 'qty')), borderColor: c.accent2, backgroundColor: c.accent2, tension: .4, pointRadius: 2, borderWidth: 2, yAxisID: 'y1' }] },
      options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: (x) => (x.dataset.yAxisID === 'y' ? `Spent: ${money(x.raw)}` : `Pieces: ${x.raw}`) } } },
        scales: { y: { ticks: { callback: kfmt }, grid: { color: c.grid } }, y1: { position: 'right', grid: { display: false }, beginAtZero: true }, x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } } } } }); }
  if (fin) {
    // net-profit sparkline
    const sp = allLedger.slice(-12); const sc = $('#c-spark'); const sctx = sc.getContext('2d');
    L.makeChart(sc, { type: 'line', data: { labels: sp.map((r) => monthLabel(r.k)), datasets: [{ label: 'Net', data: sp.map((r) => r.net), borderColor: c.good, backgroundColor: grad(sctx, 'rgba(52,211,153,.28)', 'rgba(52,211,153,0)', 90), fill: true, tension: .4, pointRadius: 0, borderWidth: 2 }] },
      options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: moneyTip }, scales: { x: { display: false }, y: { display: false } } } });
    const cv = $('#c-cash'); const ctx = cv.getContext('2d');
    L.makeChart(cv, {
      type: 'bar',
      data: { labels: ledger.map((r) => monthLabel(r.k)), datasets: [
        { label: 'Received from Daraz', data: ledger.map((r) => r.received), backgroundColor: grad(ctx, 'rgba(34,211,238,.95)', 'rgba(34,211,238,.35)'), borderRadius: 6, maxBarThickness: 22 },
        { label: 'Paid out', data: ledger.map((r) => r.costs), backgroundColor: grad(ctx, 'rgba(124,92,255,.95)', 'rgba(124,92,255,.35)'), borderRadius: 6, maxBarThickness: 22 },
        { label: 'Net', type: 'line', data: ledger.map((r) => r.net), borderColor: c.good, backgroundColor: c.good, tension: .4, pointRadius: 2, pointHoverRadius: 6, borderWidth: 2.5 },
      ] },
      options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' }, tooltip: moneyTip }, scales: { y: { ticks: { callback: kfmt }, grid: { color: c.grid } }, x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 9 } } } },
    });
    L.makeChart($('#c-spend'), { type: 'doughnut', data: { labels: spend.map((x) => x[0]), datasets: [{ data: spend.map((x) => x[1]), backgroundColor: spend.map((x) => x[2]), borderWidth: 0, hoverOffset: 6 }] },
      options: { maintainAspectRatio: false, cutout: '76%', plugins: { legend: { display: false }, tooltip: { callbacks: { label: (x) => `${x.label}: ${money(x.raw)}` } } }, animation: L.reduceMotion() ? false : { animateRotate: true, duration: 1200 } } });
    const ads = [...S.data.ads].filter((a) => L.inPeriod(a.month)).sort((a, b) => a.month.localeCompare(b.month));
    const ac = $('#c-ads'); const actx = ac.getContext('2d');
    L.makeChart(ac, {
      type: 'bar',
      data: { labels: ads.map((a) => monthLabel(monthKey(a.month))), datasets: [
        { label: 'Ad spend', data: ads.map((a) => num(a.amount)), backgroundColor: grad(actx, 'rgba(251,191,36,.9)', 'rgba(251,191,36,.3)', 220), borderRadius: 6, maxBarThickness: 24, yAxisID: 'y' },
        { label: 'Cost per order', type: 'line', data: ads.map((a) => (num(a.orders) ? num(a.amount) / num(a.orders) : null)), borderColor: c.accent, backgroundColor: c.accent, tension: .35, borderWidth: 2.5, pointRadius: 2, yAxisID: 'y1' },
      ] },
      options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' }, tooltip: moneyTip }, scales: { y: { position: 'left', ticks: { callback: kfmt } }, y1: { position: 'right', grid: { display: false } }, x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 9 } } } },
    });
  }
}

// =========================================================== ORDERS
const orderUI = { q: '', status: '', product: '', purpose: '', paid: '', missing: false, stale: false, selected: new Set(), limit: 100 };
function orders(el) {
  const D = S.data;
  if (S.viewFilters) { Object.assign(orderUI, { missing: false, stale: false }, S.viewFilters); S.viewFilters = null; }
  const filtered = () => D.orders.filter((o) => {
    if (!L.inPeriod(o.order_date)) return false;
    if (orderUI.status && (orderUI.status === 'Redispatched' ? !o.redispatched : o.status !== orderUI.status)) return false;
    if (orderUI.product && o.product_id !== orderUI.product) return false;
    if (orderUI.purpose && o.purpose !== orderUI.purpose) return false;
    if (orderUI.paid && o.vendor_paid !== orderUI.paid) return false;
    if (orderUI.missing && o.unit_cost !== null) return false;
    if (orderUI.stale && !(['Ordered', 'Shipped'].includes(o.status) && (Date.now() - new Date(o.order_date)) / 864e5 > 14)) return false;
    if (orderUI.q) {
      const q = orderUI.q.toLowerCase();
      if (![L.productName(o.product_id), o.daraz_order_no, o.notes, o.variant, L.vendorName(o.vendor_id)].some((v) => (v || '').toLowerCase().includes(q))) return false;
    }
    return true;
  });
  const canW = L.canWrite('orders');
  el.innerHTML = `
    <div class="toolbar">
      <input class="input grow" id="o-q" placeholder="Search product, order no, notes…" value="${esc(orderUI.q)}">
      <select class="input" id="o-status"><option value="">All statuses</option>${[...STATUSES, 'Redispatched'].map((s) => `<option ${orderUI.status === s ? 'selected' : ''} value="${s}">${s === 'Redispatched' ? 'Re-dispatched' : s}</option>`).join('')}</select>
      <select class="input" id="o-product"><option value="">All products</option>${D.products.map((p) => `<option value="${p.id}" ${orderUI.product === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      <select class="input" id="o-purpose"><option value="">Daraz + Personal</option><option ${orderUI.purpose === 'Daraz' ? 'selected' : ''}>Daraz</option><option ${orderUI.purpose === 'Personal' ? 'selected' : ''}>Personal</option></select>
      <select class="input" id="o-paid"><option value="">Vendor paid: any</option><option ${orderUI.paid === 'Paid' ? 'selected' : ''}>Paid</option><option ${orderUI.paid === 'Pending' ? 'selected' : ''}>Pending</option></select>
      <label class="check"><input type="checkbox" id="o-missing" ${orderUI.missing ? 'checked' : ''}> Missing cost</label>
      <label class="check"><input type="checkbox" id="o-stale" ${orderUI.stale ? 'checked' : ''}> Older than 14 days &amp; not closed</label>
      <span style="flex:1"></span>
      <button class="btn" id="o-csv">${icon('dl')}Export</button>
      ${canW ? `<button class="btn primary" id="o-add">${icon('plus')}New order</button>` : ''}
    </div>
    <div id="o-bulk" class="card hidden" style="margin-bottom:12px;display:flex;gap:8px;flex-wrap:wrap;align-items:center"></div>
    <div id="o-summary" class="chip-row" style="margin-bottom:12px"></div>
    <div id="o-list"></div>`;

  const draw = () => {
    const rows = filtered();
    const st = L.orderStats(rows);
    $('#o-summary').innerHTML = [
      `<span class="tag">${rows.length} lines</span>`, `<span class="tag">${sum(rows, 'qty')} units</span>`,
      `<span class="tag">Cost ${money(sum(rows, (o) => num(o.unit_cost) * o.qty))}</span>`,
      `<span class="tag">Delivered ${st.delivered}</span>`, `<span class="tag">Returned ${st.returned}</span>`, `<span class="tag">Re-dispatched ${st.redispatched}</span>`,
    ].join('');
    const shown = rows.slice(0, orderUI.limit);
    const cb = (o) => (canW ? `<input type="checkbox" data-sel="${o.id}" ${orderUI.selected.has(o.id) ? 'checked' : ''} aria-label="Select">` : '');
    $('#o-list').innerHTML = `
      <div class="table-wrap cardify"><table><thead><tr>
        ${canW ? `<th style="width:32px"><input type="checkbox" id="sel-all" aria-label="Select all"></th>` : ''}
        <th>Date</th><th>Product</th><th class="r">Qty</th><th class="r">Unit cost</th><th class="r">Total</th><th>Status</th><th>Vendor</th><th>Paid</th><th>Notes</th><th></th></tr></thead><tbody>
        ${shown.map((o) => `<tr>
          ${canW ? `<td>${cb(o)}</td>` : ''}
          <td>${dateLabel(o.order_date)}${o.daraz_order_no ? `<span class="sub">#${esc(o.daraz_order_no)}</span>` : ''}</td>
          <td class="wrap"><b>${esc(L.productName(o.product_id))}</b>${o.variant ? ` <span class="tag">${esc(o.variant)}</span>` : ''}${o.purpose === 'Personal' ? ' <span class="tag">Personal</span>' : ''}</td>
          <td class="r num">${o.qty}</td>
          <td class="r num ${o.unit_cost == null ? 'warn' : ''}">${o.unit_cost == null ? 'missing' : money(o.unit_cost, 2)}</td>
          <td class="r num">${money(num(o.unit_cost) * o.qty, 2)}</td>
          <td>${pill(o.status)}${o.redispatched ? ' <span class="tag">Re-dispatched</span>' : ''}</td>
          <td>${esc(L.vendorName(o.vendor_id))}</td>
          <td>${pill(o.vendor_paid)}</td>
          <td class="wrap faint" style="max-width:220px">${esc(o.notes || '')}</td>
          <td>${canW ? editBtn(`data-edit="${o.id}"`) : ''}</td></tr>`).join('') || emptyRow(11)}
      </tbody></table></div>
      <div class="list-cards">${shown.map((o) => `<div class="lc">
          <div><div class="t">${esc(L.productName(o.product_id))}${o.variant ? ` <span class="tag">${esc(o.variant)}</span>` : ''}</div><div class="s">${dateLabel(o.order_date)} · ${o.qty} × ${o.unit_cost == null ? '<span class="warn">cost missing</span>' : money(o.unit_cost, 2)} · ${esc(L.vendorName(o.vendor_id))}</div></div>
          <div class="v num">${money(num(o.unit_cost) * o.qty)}</div>
          <div class="acts">${cb(o)} ${pill(o.status)} ${o.redispatched ? '<span class="tag">Re-dispatched</span>' : ''} ${pill(o.vendor_paid)} ${o.purpose === 'Personal' ? '<span class="tag">Personal</span>' : ''}<span style="flex:1"></span>${canW ? editBtn(`data-edit="${o.id}"`) : ''}</div>
        </div>`).join('') || '<div class="card empty">No orders match.</div>'}</div>
      ${rows.length > shown.length ? `<div style="text-align:center;margin-top:12px"><button class="btn" id="o-more">Show ${Math.min(200, rows.length - shown.length)} more (${rows.length - shown.length} hidden)</button></div>` : ''}`;
    $$('[data-edit]', el).forEach((b) => b.addEventListener('click', () => orderForm(D.orders.find((o) => o.id === b.dataset.edit))));
    $$('[data-sel]', el).forEach((b) => b.addEventListener('change', () => { b.checked ? orderUI.selected.add(b.dataset.sel) : orderUI.selected.delete(b.dataset.sel); bulkBar(); }));
    $('#sel-all')?.addEventListener('change', (e) => { shown.forEach((o) => (e.target.checked ? orderUI.selected.add(o.id) : orderUI.selected.delete(o.id))); draw(); bulkBar(); });
    $('#o-more')?.addEventListener('click', () => { orderUI.limit += 200; draw(); });
  };
  const bulkBar = () => {
    const n = orderUI.selected.size; const bar = $('#o-bulk');
    bar.classList.toggle('hidden', !n);
    if (!n) return;
    bar.innerHTML = `<b>${n} selected</b>
      <select class="input" id="b-status" style="width:auto"><option value="">Set status…</option>${STATUSES.map((s) => `<option>${s}</option>`).join('')}</select>
      <button class="btn sm" data-b="redis">Mark re-dispatched</button>
      <button class="btn sm" data-b="paid">Mark vendor paid</button>
      <button class="btn sm" data-b="pending">Mark vendor pending</button>
      ${L.canDelete() ? `<button class="btn sm danger" data-b="del">${icon('trash')}Delete</button>` : ''}
      <button class="btn sm ghost" data-b="clear">Clear</button>`;
    const apply = async (patch) => {
      const ids = [...orderUI.selected];
      const { error } = await L.sb.from('orders').update(patch).in('id', ids);
      if (error) return L.toast(L.friendlyError(error), true);
      L.toast(`Updated ${ids.length} orders`); orderUI.selected.clear(); await L.loadStoreData(); L.renderView();
    };
    $('#b-status').addEventListener('change', (e) => e.target.value && apply({ status: e.target.value }));
    $$('[data-b]', bar).forEach((b) => b.addEventListener('click', async () => {
      const a = b.dataset.b;
      if (a === 'clear') { orderUI.selected.clear(); draw(); bulkBar(); }
      if (a === 'redis') apply({ redispatched: true, status: 'Shipped' });
      if (a === 'paid') apply({ vendor_paid: 'Paid' });
      if (a === 'pending') apply({ vendor_paid: 'Pending' });
      if (a === 'del' && confirm(`Delete ${orderUI.selected.size} orders?`)) {
        const { error } = await L.sb.from('orders').delete().in('id', [...orderUI.selected]);
        if (error) return L.toast(L.friendlyError(error), true);
        orderUI.selected.clear(); await L.loadStoreData(); L.renderView();
      }
    }));
  };
  const re = L.debounce(() => { orderUI.limit = 100; draw(); }, 150);
  $('#o-q').addEventListener('input', (e) => { orderUI.q = e.target.value; re(); });
  for (const [id, k] of [['o-status', 'status'], ['o-product', 'product'], ['o-purpose', 'purpose'], ['o-paid', 'paid']]) $('#' + id).addEventListener('change', (e) => { orderUI[k] = e.target.value; re(); });
  $('#o-missing').addEventListener('change', (e) => { orderUI.missing = e.target.checked; re(); });
  $('#o-stale').addEventListener('change', (e) => { orderUI.stale = e.target.checked; re(); });
  $('#o-add')?.addEventListener('click', () => orderForm());
  $('#o-csv').addEventListener('click', () => L.downloadCSV('orders', filtered().map((o) => ({
    date: o.order_date, daraz_order_no: o.daraz_order_no, product: L.productName(o.product_id), variant: o.variant, qty: o.qty, unit_cost: o.unit_cost,
    total_cost: num(o.unit_cost) * o.qty, sale_price: o.sale_price, status: o.status, redispatched: o.redispatched ? 'yes' : '', purpose: o.purpose,
    vendor: L.vendorName(o.vendor_id), vendor_paid: o.vendor_paid, notes: o.notes,
  }))));
  draw(); bulkBar();
}

function orderForm(o = null) {
  const D = S.data; const isNew = !o;
  o = o || { order_date: today(), qty: 1, status: 'Ordered', purpose: 'Daraz', vendor_paid: 'Pending', vendor_id: D.vendors.find((v) => v.kind === 'Supplier')?.id };
  const m = modal({
    title: isNew ? 'New order' : 'Edit order',
    body: `<div class="form-grid">
      ${field('Product', sel('product_id', [['', 'Choose product…'], ...D.products.filter((p) => p.active || p.id === o.product_id).map((p) => [p.id, p.name])], o.product_id, 'required'), 'span2')}
      ${field('Vendor', sel('vendor_id', [['', '—'], ...D.vendors.map((v) => [v.id, v.name])], o.vendor_id))}
      ${field('Order date', inp('order_date', o.order_date, 'type="date" required'))}
      ${field('Quantity', inp('qty', o.qty, 'type="number" min="1" step="1" required'))}
      ${field('Variant / size / colour', inp('variant', o.variant, 'placeholder="e.g. L, Grey"'))}
      ${field('Unit cost (from vendor)', inp('unit_cost', o.unit_cost, 'type="number" step="0.01" min="0"'))}
      ${field('Daraz sale price (per unit)', inp('sale_price', o.sale_price, 'type="number" step="0.01" min="0"'))}
      ${field('Status', sel('status', STATUSES.map((s) => [s, s]), o.status))}
      ${field('Vendor payment', sel('vendor_paid', [['Pending', 'Pending'], ['Paid', 'Paid']], o.vendor_paid))}
      ${field('Purpose', sel('purpose', [['Daraz', 'Daraz order'], ['Personal', 'Personal use']], o.purpose))}
      ${field('Daraz order no.', inp('daraz_order_no', o.daraz_order_no))}
      <label class="check span2"><input type="checkbox" name="redispatched" ${o.redispatched ? 'checked' : ''}> Returned parcel that was dispatched again</label>
      ${field('Notes', `<textarea class="input" name="notes">${esc(o.notes || '')}</textarea>`, 'span2')}
      <div class="span2 hint" id="of-hint"></div>
    </div>`,
    extraLeft: !isNew && L.canDelete() ? `<button type="button" class="btn danger" id="of-del">${icon('trash')}Delete</button>` : '',
    onSave: async (f) => {
      if (!f.product_id) { L.toast('Choose a product', true); return false; }
      const row = { store_id: S.storeId, product_id: f.product_id, vendor_id: f.vendor_id || null, order_date: f.order_date, qty: Math.max(1, parseInt(f.qty) || 1), variant: f.variant || null,
        unit_cost: nOrNull(f.unit_cost), sale_price: nOrNull(f.sale_price), status: f.status, vendor_paid: f.vendor_paid, purpose: f.purpose, daraz_order_no: f.daraz_order_no || null, redispatched: f.redispatched, notes: f.notes || null };
      if (!(await L.save('orders', row, o.id))) return false;
      await L.loadStoreData(); L.renderView();
    },
  });
  const f = m.form;
  const autofill = () => {
    const pid = f.product_id.value; const vid = f.vendor_id.value;
    if (!pid) return;
    const p = D.productById[pid];
    const cost = L.currentCost(pid, vid);
    if (cost != null && (isNew || !f.unit_cost.value)) f.unit_cost.value = cost;
    if (p?.sale_price && (isNew || !f.sale_price.value)) f.sale_price.value = p.sale_price;
    const comm = L.commissionOf(p);
    $('#of-hint').innerHTML = `${esc(L.categoryOf(p)?.name || 'No category')} · commission ${pct(comm, 2)} · current vendor price ${cost != null ? money(cost, 2) : 'not set'}`;
  };
  f.product_id.addEventListener('change', autofill); f.vendor_id.addEventListener('change', autofill);
  if (!isNew) autofill();
  $('#of-del', m.root)?.addEventListener('click', async () => { if (await L.remove('orders', o.id, 'this order')) { m.close(); await L.loadStoreData(); L.renderView(); } });
}

// =========================================================== PRODUCTS
const prodUI = { q: '', cat: '' };
function products(el) {
  const D = S.data; const st = L.settings();
  const econ = L.productEconomics(D.orders.filter((o) => L.inPeriod(o.order_date)));
  const canW = L.canWrite('products');
  el.innerHTML = `
    <div class="toolbar">
      <input class="input grow" id="p-q" placeholder="Search products…" value="${esc(prodUI.q)}">
      <select class="input" id="p-cat"><option value="">All categories</option>${S.categories.map((c) => `<option value="${c.id}" ${prodUI.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <span style="flex:1"></span>
      <button class="btn" id="p-csv">${icon('dl')}Export</button>
      ${canW ? `<button class="btn primary" id="p-add">${icon('plus')}New product</button>` : ''}
    </div>
    <p class="hint" style="margin:-6px 0 12px">Profit per unit uses the category commission, ${pct(st.payment_fee_pct / 100, 2)} payment fee, ${pct(st.tax_on_fees_pct / 100, 0)} tax on fees, ${pct(st.wht_cod_pct / 100, 0)} COD withholding, packaging ${money(st.packaging_cost)} and rider ${money(L.avgRiderPerParcel())}/parcel (FBM). Change these in Settings → Store fees.</p>
    <div id="p-list"></div>`;
  const draw = () => {
    const rows = econ.filter((x) => (!prodUI.cat || x.p.category_id === prodUI.cat) && (!prodUI.q || x.p.name.toLowerCase().includes(prodUI.q.toLowerCase())));
    $('#p-list').innerHTML = `
      <div class="table-wrap cardify"><table><thead><tr><th>Product</th><th>Category</th><th class="r">Commission</th><th class="r">Vendor cost</th><th class="r">Sale price</th><th class="r">Profit / unit FBM</th><th class="r">Profit / unit FBD</th><th class="r">Units</th><th class="r">Delivered</th><th class="r">Returned</th><th class="r">Spent</th><th class="r">Est. profit</th><th></th></tr></thead><tbody>
      ${rows.map((x) => `<tr ${x.p.active ? '' : 'style="opacity:.55"'}>
        <td class="wrap"><b>${esc(x.p.name)}</b>${x.p.sku ? `<span class="sub">SKU ${esc(x.p.sku)}</span>` : ''}${x.p.active ? '' : ' <span class="tag">inactive</span>'}</td>
        <td>${esc(x.cat?.name || '—')}</td>
        <td class="r num">${x.cat ? num(x.cat.commission_pct).toFixed(2) + '%' : '—'}</td>
        <td class="r num">${x.cost != null ? money(x.cost, 2) : '<span class="faint">not set</span>'}</td>
        <td class="r num">${x.p.sale_price ? money(x.p.sale_price) : '<span class="faint">not set</span>'}</td>
        <td class="r num ${x.calcFbm ? (x.calcFbm.profit >= 0 ? 'good' : 'bad') : 'faint'}">${x.calcFbm ? money(x.calcFbm.profit) + `<span class="sub">${pct(x.calcFbm.margin)}</span>` : '—'}</td>
        <td class="r num ${x.calcFbd ? (x.calcFbd.profit >= 0 ? 'good' : 'bad') : 'faint'}">${x.calcFbd ? money(x.calcFbd.profit) + `<span class="sub">${pct(x.calcFbd.margin)}</span>` : '—'}</td>
        <td class="r num">${x.units}</td><td class="r num">${x.deliveredUnits}</td><td class="r num">${x.returnedUnits}</td>
        <td class="r num">${money(x.spent)}</td>
        <td class="r num ${x.estProfit == null ? 'faint' : x.estProfit >= 0 ? 'good' : 'bad'}">${x.estProfit == null ? '—' : money(x.estProfit)}</td>
        <td><button class="btn sm" data-open="${x.p.id}">Open</button></td></tr>`).join('') || emptyRow(13, 'No products.')}
      </tbody></table></div>
      <div class="list-cards">${rows.map((x) => `<div class="lc" data-open="${x.p.id}">
        <div><div class="t">${esc(x.p.name)}</div><div class="s">${esc(x.cat?.name || 'No category')} · ${x.cat ? num(x.cat.commission_pct).toFixed(2) + '% comm.' : ''}</div>
        <div class="s">Cost ${x.cost != null ? money(x.cost, 2) : '—'} · Sale ${x.p.sale_price ? money(x.p.sale_price) : '—'} · ${x.units} units</div></div>
        <div class="v num ${x.calcSel ? (x.calcSel.profit >= 0 ? 'good' : 'bad') : 'faint'}">${x.calcSel ? money(x.calcSel.profit) : '—'}<div class="s">per unit</div></div></div>`).join('')}</div>`;
    $$('[data-open]', el).forEach((b) => b.addEventListener('click', () => productDetail(b.dataset.open)));
  };
  $('#p-q').addEventListener('input', L.debounce((e) => { prodUI.q = e.target.value; draw(); }, 120));
  $('#p-cat').addEventListener('change', (e) => { prodUI.cat = e.target.value; draw(); });
  $('#p-add')?.addEventListener('click', () => productForm());
  $('#p-csv').addEventListener('click', () => L.downloadCSV('products', econ.map((x) => ({
    product: x.p.name, sku: x.p.sku, category: x.cat?.name, commission_pct: x.cat?.commission_pct, vendor_cost: x.cost, sale_price: x.p.sale_price, fulfilment: x.p.fulfilment,
    profit_per_unit_fbm: x.calcFbm?.profit?.toFixed(2), profit_per_unit_fbd: x.calcFbd?.profit?.toFixed(2), units: x.units, delivered: x.deliveredUnits, returned: x.returnedUnits, spent: x.spent.toFixed(2), est_profit: x.estProfit?.toFixed(2),
  }))));
  draw();
}

function productDetail(id) {
  const D = S.data; const p = D.productById[id];
  const prices = D.prices.filter((x) => x.product_id === id);
  const canW = L.canWrite('products');
  const m = modal({
    title: p.name, wide: true,
    body: `<div class="chip-row" style="margin-bottom:12px"><span class="tag">${esc(L.categoryOf(p)?.name || 'No category')}</span><span class="tag">Commission ${pct(L.commissionOf(p), 2)}</span><span class="tag">${esc(p.fulfilment)}</span>${p.sale_price ? `<span class="tag">Sale ${money(p.sale_price)}</span>` : ''}</div>
      <div class="section-title" style="margin-top:0"><h3>Vendor price list</h3>${L.canWrite('vendor_prices') ? `<button type="button" class="btn sm primary" id="pd-price">${icon('plus')}Add price</button>` : ''}</div>
      <div class="table-wrap"><table><thead><tr><th>Vendor</th><th class="r">Price</th><th>From</th><th>Notes</th><th></th></tr></thead><tbody>
      ${prices.map((x) => `<tr><td>${esc(L.vendorName(x.vendor_id))}${D.curPrice[x.vendor_id + '|' + id]?.id === x.id ? ' <span class="pill Delivered">current</span>' : ''}</td><td class="r num">${money(x.price, 2)}</td><td>${dateLabel(x.effective_from)}</td><td class="faint wrap">${esc(x.notes || '')}</td><td>${L.canDelete() ? `<button type="button" class="btn sm icon danger" data-delp="${x.id}" aria-label="Delete">${icon('trash')}</button>` : ''}</td></tr>`).join('') || emptyRow(5, 'No vendor prices yet.')}
      </tbody></table></div>
      <div class="section-title"><h3>FBM vs FBD per unit</h3><button type="button" class="btn sm" id="pd-calc">${icon('calc')}Open in calculator</button></div>
      <div id="pd-cmp" class="muted"></div>`,
    extraLeft: canW ? `<button type="button" class="btn" id="pd-edit">${icon('edit')}Edit product</button>` : '',
  });
  const cost = L.currentCost(id);
  if (p.sale_price && cost != null) {
    const o = { commission: L.commissionOf(p), payment: 'COD', settings: L.settings(), riderPerParcel: L.avgRiderPerParcel() };
    const a = L.darazCalc(p.sale_price, cost, { ...o, mode: 'FBM' }); const b = L.darazCalc(p.sale_price, cost, { ...o, mode: 'FBD' });
    $('#pd-cmp', m.root).innerHTML = `<div class="breakdown">${[['FBM', a], ['FBD', b]].map(([k, c]) => `<div class="card"><h3>${k}</h3>
      <div class="brow"><span>Daraz deductions</span><span class="num">${money(c.totalDarazDeductions, 2)}</span></div>
      <div class="brow"><span>Payout from Daraz</span><span class="num">${money(c.payout, 2)}</span></div>
      <div class="brow"><span>Product + packaging + rider</span><span class="num">${money(c.cost + c.packaging + c.rider, 2)}</span></div>
      <div class="brow total"><span>Profit</span><span class="num ${c.profit >= 0 ? 'good' : 'bad'}">${money(c.profit, 2)} · ${pct(c.margin)}</span></div>
      <div class="hint">Break-even price ${money(c.breakEven)}</div></div>`).join('')}</div>`;
  } else $('#pd-cmp', m.root).textContent = 'Add a sale price and a vendor price to see the comparison.';
  $('#pd-edit', m.root)?.addEventListener('click', () => { m.close(); productForm(p); });
  $('#pd-calc', m.root).addEventListener('click', () => { m.close(); calcUI = { ...calcUI, productId: id, price: '', cost: '' }; L.go('calculator'); });
  $('#pd-price', m.root)?.addEventListener('click', () => { m.close(); priceForm(id); });
  $$('[data-delp]', m.root).forEach((b) => b.addEventListener('click', async () => { if (await L.remove('vendor_prices', b.dataset.delp, 'this price')) { m.close(); await L.loadStoreData(); L.renderView(); } }));
}

function productForm(p = null) {
  const isNew = !p; p = p || { fulfilment: 'FBM', active: true };
  const m = modal({
    title: isNew ? 'New product' : 'Edit product',
    body: `<div class="form-grid">
      ${field('Product name (as you want it shown)', inp('name', p.name, 'required'), 'span2')}
      ${field('Daraz category (sets commission)', sel('category_id', [['', '—'], ...S.categories.map((c) => [c.id, `${c.name} · ${num(c.commission_pct)}%`])], p.category_id))}
      ${field('Daraz sale price', inp('sale_price', p.sale_price, 'type="number" step="0.01" min="0"'))}
      ${field('Fulfilment', sel('fulfilment', [['FBM', 'FBM – I ship it'], ['FBD', 'FBD – Daraz warehouse']], p.fulfilment))}
      ${field('SKU', inp('sku', p.sku))}
      ${field('Weight (kg)', inp('weight_kg', p.weight_kg, 'type="number" step="0.01" min="0"'))}
      <label class="check" style="align-self:end"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}> Active</label>
      ${isNew ? `${field('First vendor', sel('vendor_id', [['', '—'], ...S.data.vendors.map((v) => [v.id, v.name])], S.data.vendors.find((v) => v.kind === 'Supplier')?.id))}${field('Vendor price', inp('price', '', 'type="number" step="0.01" min="0"'))}` : ''}
      ${field('Notes', `<textarea class="input" name="notes">${esc(p.notes || '')}</textarea>`, 'span2')}
    </div>`,
    extraLeft: !isNew && L.canDelete() ? `<button type="button" class="btn danger" id="pf-del">${icon('trash')}Delete</button>` : '',
    onSave: async (f) => {
      if (!f.name) { L.toast('Name is required', true); return false; }
      const row = { store_id: S.storeId, name: f.name, category_id: f.category_id || null, sale_price: nOrNull(f.sale_price), fulfilment: f.fulfilment, sku: f.sku || null, weight_kg: nOrNull(f.weight_kg), active: f.active, notes: f.notes || null };
      if (isNew) {
        const { data, error } = await L.sb.from('products').insert(row).select().single();
        if (error) { L.toast(L.friendlyError(error), true); return false; }
        if (f.vendor_id && nOrNull(f.price) != null) await L.sb.from('vendor_prices').insert({ store_id: S.storeId, vendor_id: f.vendor_id, product_id: data.id, price: +f.price, effective_from: today() });
        L.toast('Product added');
      } else if (!(await L.save('products', row, p.id))) return false;
      await L.loadStoreData(); L.renderView();
    },
  });
  $('#pf-del', m.root)?.addEventListener('click', async () => { if (await L.remove('products', p.id, `"${p.name}" (its orders are kept)`)) { m.close(); await L.loadStoreData(); L.renderView(); } });
}

function priceForm(productId = '', vendorId = '') {
  const D = S.data;
  const pre = D.products.find((p) => p.id === productId);
  const m = modal({
    title: 'Add vendor price',
    body: `<div class="form-grid">
      ${field('Product', `${inp('product_name', pre?.name || '', 'list="pf-products" placeholder="Type a product name or pick from the list" autocomplete="off" required')}
        <datalist id="pf-products">${D.products.map((p) => `<option value="${esc(p.name)}"></option>`).join('')}</datalist>
        <div class="hint" id="pf-new" style="margin-top:6px;display:none">✚ New product – it will be added to this store when you save.</div>`, 'span2')}
      <div class="span2" id="pf-cat-wrap" style="display:none">${field('Category (for the new product)', sel('category_id', [['', 'Choose later…'], ...S.categories.map((c) => [c.id, `${c.name} · ${num(c.commission_pct).toFixed(2)}%`])]))}</div>
      ${field('Vendor', sel('vendor_id', [['', 'Choose…'], ...D.vendors.map((v) => [v.id, v.name])], vendorId || D.vendors.find((v) => v.kind === 'Supplier')?.id))}
      ${field('Price per unit', inp('price', '', 'type="number" step="0.01" min="0" required'))}
      ${field('Effective from', inp('effective_from', today(), 'type="date"'))}
      ${field('Notes', inp('notes'))}
      <p class="hint span2">New orders for this product and vendor will auto-fill this price. Older orders keep the price they had.</p></div>`,
    onSave: async (f) => {
      const name = (f.product_name || '').replace(/\s+/g, ' ').trim();
      if (!name || !f.vendor_id || nOrNull(f.price) == null) { L.toast('Product, vendor and price are required', true); return false; }
      let prod = D.products.find((p) => p.name.toLowerCase() === name.toLowerCase());
      if (!prod) {
        const { data, error } = await L.sb.from('products').insert({ store_id: S.storeId, name, category_id: f.category_id || null, fulfilment: 'FBM', active: true }).select('id,name').single();
        if (error) { L.toast(error.message, true); return false; }
        prod = data;
      }
      if (!(await L.save('vendor_prices', { store_id: S.storeId, product_id: prod.id, vendor_id: f.vendor_id, price: +f.price, effective_from: f.effective_from || today(), notes: f.notes || null }))) return false;
      await L.loadStoreData(); L.renderView();
    },
  });
  const nameIn = $('[name=product_name]', m.root);
  const sync = () => {
    const v = nameIn.value.trim().toLowerCase();
    const isNew = !!v && !D.products.some((p) => p.name.toLowerCase() === v);
    $('#pf-new', m.root).style.display = isNew ? '' : 'none';
    $('#pf-cat-wrap', m.root).style.display = isNew ? '' : 'none';
  };
  nameIn.addEventListener('input', sync); sync();
}

// =========================================================== PURCHASES (daily buying from vendors, paid / pending, month-wise)
let purMonth = '';   // '' = all months, else 'YYYY-MM' (used by export too)
let purVendor = '';  // '' = all vendors
const PF = { q: '', product: '', pay: '', period: 'all', from: '', to: '', issues: false };

// Things on a purchase line that look wrong, so they can be checked.
const ISSUE_LABEL = { noprice: 'No price', novendor: 'No vendor', price: 'Price differs from price list', dup: 'Possible double entry', old: 'Pending for a long time', future: 'Date in the future', qty: 'Unusual quantity', noproduct: 'Product removed' };
function purchaseIssues(orders) {
  const D = S.data; const t = today(); const out = {};
  const dupKey = (o) => [o.order_date, o.product_id, (o.variant || '').toLowerCase(), o.qty, o.unit_cost, o.vendor_id].join('|');
  const dups = groupBy(orders, dupKey);
  const qtys = groupBy(orders, (o) => o.product_id);
  const median = {};
  for (const [k, rows] of Object.entries(qtys)) { const q = rows.map((o) => num(o.qty)).sort((a, b) => a - b); median[k] = q[Math.floor(q.length / 2)] || 1; }
  const days = (d) => Math.round((Date.parse(t) - Date.parse(d)) / 86400000);
  for (const o of orders) {
    const list = [];
    if (!D.productById[o.product_id]) list.push(['noproduct', 'This product was deleted']);
    if (o.unit_cost == null) list.push(['noprice', 'No price – total is counted as Rs 0']);
    else if (num(o.unit_cost) === 0) list.push(['noprice', 'Price is Rs 0 – was it free, or is the price missing?']);
    if (!o.vendor_id) list.push(['novendor', 'No vendor chosen']);
    const lp = D.curPrice[o.vendor_id + '|' + o.product_id] || D.curPriceByProduct[o.product_id];
    if (o.unit_cost != null && num(o.unit_cost) > 0 && lp && num(lp.price) > 0 && Math.abs(num(o.unit_cost) - num(lp.price)) / num(lp.price) > 0.1)
      list.push(['price', `Price ${money(o.unit_cost)} but price list says ${money(lp.price)}`]);
    if ((dups[dupKey(o)] || []).length > 1) list.push(['dup', `Same product, qty and price entered ${dups[dupKey(o)].length}× on this day`]);
    if (o.vendor_paid !== 'Paid' && o.order_date && days(o.order_date) > 30) list.push(['old', `Pending for ${days(o.order_date)} days`]);
    if (o.order_date && o.order_date > t) list.push(['future', 'Date is in the future']);
    if (num(o.qty) >= 10 && num(o.qty) > 4 * (median[o.product_id] || 1)) list.push(['qty', `Qty ${o.qty} – usually ${median[o.product_id]}`]);
    const ok = new Set(String(o.checked_issues || '').split(',').filter(Boolean));
    const open = list.filter(([c]) => !ok.has(c));
    if (open.length) out[o.id] = open;
  }
  return out;
}
const warnIcon = (title) => `<span class="warn-ic" title="${esc(title)}" aria-label="Needs checking">⚠</span>`;

function purPeriodRange() {
  const t = today(); const ym = t.slice(0, 7);
  const end = (k) => { const [y, m] = k.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
  const back = (n) => new Date(Date.parse(t) - n * 86400000).toISOString().slice(0, 10);
  const lm = (() => { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; })();
  switch (PF.period) {
    case 'today': return [t, t];
    case '7d': return [back(6), t];
    case '30d': return [back(29), t];
    case 'tm': return [ym + '-01', end(ym)];
    case 'lm': return [lm + '-01', end(lm)];
    case 'custom': return [PF.from || '', PF.to || ''];
    default: return /^\d{4}-\d{2}$/.test(PF.period) ? [PF.period + '-01', end(PF.period)] : ['', ''];
  }
}

function purchases(el) {
  const D = S.data; const fin = L.canFinance(); const canW = L.canWrite('orders');
  const lineTotal = (o) => num(o.unit_cost) * num(o.qty);
  const vName = (id) => D.vendorById[id]?.name || '—';
  const pName = (id) => D.productById[id]?.name || '(product removed)';
  const issues = purchaseIssues(D.orders);
  const [from, to] = purPeriodRange();
  purMonth = /^\d{4}-\d{2}$/.test(PF.period) ? PF.period : PF.period === 'tm' || PF.period === 'lm' ? from.slice(0, 7) : '';
  const words = PF.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const base = D.orders.filter((o) => (!purVendor || o.vendor_id === purVendor) && (!PF.product || o.product_id === PF.product)
    && (!from || (o.order_date || '') >= from) && (!to || (o.order_date || '') <= to)
    && (!words.length || words.every((w) => [pName(o.product_id), o.variant, o.notes, vName(o.vendor_id), o.daraz_order_no].join(' ').toLowerCase().includes(w))));
  const shown = base.filter((o) => (!PF.pay || (PF.pay === 'Paid' ? o.vendor_paid === 'Paid' : o.vendor_paid !== 'Paid')) && (!PF.issues || issues[o.id]))
    .sort((a, b) => (b.order_date || '').localeCompare(a.order_date || '') || (b.created_at || '').localeCompare(a.created_at || ''));
  const paidRows = base.filter((o) => o.vendor_paid === 'Paid'); const pendRows = base.filter((o) => o.vendor_paid !== 'Paid');
  const issueRows = shown.filter((o) => issues[o.id]);
  const allIssues = Object.keys(issues).length;
  const pays = D.vpay.filter((p) => (!purVendor || p.vendor_id === purVendor) && (!from || p.pay_date >= from) && (!to || p.pay_date <= to));

  // month-wise summary of what is shown
  const months = {};
  for (const o of shown) {
    const b = (months[monthKey(o.order_date)] ||= { lines: 0, units: 0, bought: 0, paid: 0, pending: 0, issues: 0 });
    b.lines++; b.units += num(o.qty); b.bought += lineTotal(o);
    if (o.vendor_paid === 'Paid') b.paid += lineTotal(o); else b.pending += lineTotal(o);
    if (issues[o.id]) b.issues++;
  }
  const mkeys = Object.keys(months).filter(Boolean).sort().reverse();
  const allMonths = [...new Set(D.orders.map((o) => monthKey(o.order_date)).filter(Boolean))].sort().reverse();
  const byDay = groupBy(shown, (o) => o.order_date || '');
  const psum = purchaseSummary(shown);
  const prodOpts = [...new Set(D.orders.map((o) => o.product_id))].map((id) => [id, pName(id)]).sort((a, b) => a[1].localeCompare(b[1]));
  const periodOpts = [['all', 'All dates'], ['today', 'Today'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['tm', 'This month'], ['lm', 'Last month'], ...allMonths.map((k) => [k, monthLabel(k)]), ['custom', 'Custom dates…']];
  const active = [purVendor && ['vendor', 'Vendor: ' + vName(purVendor)], PF.product && ['product', pName(PF.product)], PF.period !== 'all' && ['period', from || to ? `${from ? dateLabel(from) : '…'} – ${to ? dateLabel(to) : '…'}` : 'Dates'],
    PF.pay && ['pay', PF.pay], PF.issues && ['issues', '⚠ Only issues'], PF.q && ['q', `“${PF.q}”`]].filter(Boolean);
  const payBtn = (row) => canW ? `<button type="button" class="paytag ${row.vendor_paid === 'Paid' ? 'paid' : 'pending'}" data-ptog="${row.id}" title="Tap to switch Paid / Pending">${row.vendor_paid === 'Paid' ? '✓ Paid' : '● Pending'}</button>`
    : `<span class="paytag ${row.vendor_paid === 'Paid' ? 'paid' : 'pending'}">${row.vendor_paid === 'Paid' ? '✓ Paid' : '● Pending'}</span>`;

  el.innerHTML = `
  <div class="hero-head"><div><div class="eyebrow">${esc(L.store()?.name || '')} · purchases from vendors</div>
    <h1 style="margin:4px 0 2px">Purchases</h1><p class="faint" style="margin:0">Har purchase – date, vendor, price aur Paid / Pending. Filter karein, totals check karein, ⚠ wali lines verify karein.</p></div>
    <div class="chip-row">${canW ? `<button class="btn primary" id="pu-add">${icon('plus')}Add purchase</button>` : ''}<button class="btn" id="pu-csv">${icon('dl')}Export</button></div></div>

  <div class="card filter-card" style="margin-top:12px">
    <div class="filter-grid">
      <label class="f-search"><span>Search</span><input class="input" id="pf-q" type="search" placeholder="Product, variant, notes, vendor…" value="${esc(PF.q)}" autocomplete="off"></label>
      <label><span>Date</span>${sel('pf-period', periodOpts, PF.period).replace('name="pf-period"', 'id="pf-period"')}</label>
      ${PF.period === 'custom' ? `<label><span>From</span><input class="input" type="date" id="pf-from" value="${esc(PF.from)}"></label><label><span>To</span><input class="input" type="date" id="pf-to" value="${esc(PF.to)}"></label>` : ''}
      <label><span>Vendor</span>${sel('pf-vendor', [['', 'All vendors'], ...D.vendors.map((v) => [v.id, v.name])], purVendor).replace('name="pf-vendor"', 'id="pf-vendor"')}</label>
      <label><span>Product</span>${sel('pf-product', [['', 'All products'], ...prodOpts], PF.product).replace('name="pf-product"', 'id="pf-product"')}</label>
    </div>
    <div class="filter-row2">
      <div class="seg big-seg" role="group" aria-label="Payment status">
        <button data-pay="" class="${!PF.pay ? 'on' : ''}">All <b class="num">${base.length}</b></button>
        <button data-pay="Paid" class="${PF.pay === 'Paid' ? 'on paid' : ''}">✓ Paid <b class="num">${paidRows.length}</b></button>
        <button data-pay="Pending" class="${PF.pay === 'Pending' ? 'on pending' : ''}">● Pending <b class="num">${pendRows.length}</b></button>
      </div>
      <button class="btn ${PF.issues ? 'warn-on' : ''}" id="pf-issues">⚠ Issues to check <b class="num">${allIssues}</b></button>
      ${active.length ? `<div class="chip-row active-chips">${active.map(([k, l]) => `<button class="fchip" data-clr="${k}">${esc(l)} ✕</button>`).join('')}<button class="btn sm ghost" id="pf-clear">Clear all</button></div>` : ''}
    </div>
  </div>

  <div class="grid kpis stagger" style="margin-top:12px">
    ${kpi('Total purchased', money(sum(shown, lineTotal)), `${shown.length} lines · ${sum(shown, 'qty')} units`)}
    <button class="card kpi good kpi-btn" data-pay="Paid"><div class="label">✓ Paid</div><div class="value num">${money(sum(paidRows, lineTotal))}</div><div class="sub">${paidRows.length} lines · tap to show</div></button>
    <button class="card kpi ${pendRows.length ? 'bad' : ''} kpi-btn" data-pay="Pending"><div class="label">● Pending – still to pay</div><div class="value num">${money(sum(pendRows, lineTotal))}</div><div class="sub">${pendRows.length} lines · tap to show</div></button>
    ${fin ? kpi('Money transferred', money(sum(pays, 'amount')), `${pays.length} bank transfers to vendors`) : ''}
  </div>

  ${issueRows.length ? `<div class="card issue-card" style="margin-top:14px">
    <div class="section-title" style="margin-top:0"><h3>⚠ ${issueRows.length} line${issueRows.length > 1 ? 's' : ''} to check</h3><span class="faint">open to fix it, or press “OK” once you have checked it</span></div>
    <div class="table-wrap"><table><thead><tr><th>Date</th><th>Product</th><th>What looks wrong</th><th class="r">Total</th><th></th></tr></thead><tbody>
    ${issueRows.slice(0, 60).map((o) => `<tr><td class="num">${esc(dateLabel(o.order_date))}</td><td><b>${esc(pName(o.product_id))}</b>${o.variant ? ` <span class="pill">${esc(o.variant)}</span>` : ''}<div class="faint" style="font-size:12px">${esc(vName(o.vendor_id))} · qty ${o.qty}</div></td>
      <td class="wrap">${issues[o.id].map(([c, t]) => `<div class="warn"><b>${esc(ISSUE_LABEL[c])}</b> – ${esc(t)}</div>`).join('')}</td><td class="r num">${money(lineTotal(o))}</td>
      <td style="white-space:nowrap">${canW ? `${editBtn(`data-pe="${o.id}"`)} <button class="btn sm" data-pok="${o.id}" title="I checked this – it is correct">✓ OK</button>` : ''}</td></tr>`).join('')}
    </tbody></table></div>${issueRows.length > 60 ? `<p class="hint">Showing 60 of ${issueRows.length}. Use the filters to narrow it down.</p>` : ''}</div>` : ''}

  <div class="card" style="margin-top:14px"><div class="section-title" style="margin-top:0"><h3>Month by month</h3><span class="faint">tap a month to filter</span></div>
    <div class="table-wrap"><table><thead><tr><th>Month</th><th class="r">Lines</th><th class="r">Units</th><th class="r">Purchased</th><th class="r">Paid</th><th class="r">Pending</th></tr></thead><tbody>
    ${mkeys.map((k) => { const b = months[k]; return `<tr class="click ${k === purMonth ? 'on' : ''}" data-pm="${k}" style="cursor:pointer"><td><b>${monthLabel(k)}</b>${b.issues ? ` ${warnIcon(b.issues + ' line(s) to check')}<span class="warn" style="font-size:12px"> ${b.issues}</span>` : ''}</td><td class="r num">${b.lines}</td><td class="r num">${b.units}</td><td class="r num"><b>${money(b.bought)}</b></td><td class="r num good">${money(b.paid)}</td><td class="r num ${b.pending ? 'bad' : ''}">${money(b.pending)}</td></tr>`; }).join('') || emptyRow(6, 'No purchases for this filter.')}
    </tbody><tfoot><tr><td>Total</td><td class="r num">${shown.length}</td><td class="r num">${sum(shown, 'qty')}</td><td class="r num">${money(sum(shown, lineTotal))}</td><td class="r num">${money(sum(mkeys, (k) => months[k].paid))}</td><td class="r num">${money(sum(mkeys, (k) => months[k].pending))}</td></tr></tfoot></table></div></div>

  <div class="card" style="margin-top:14px"><div class="section-title" style="margin-top:0"><h3>Product totals</h3><span class="faint">for the filter above</span></div>
    <div class="table-wrap"><table><thead><tr><th>Product</th><th class="r">Qty</th><th class="r">Times</th><th class="r">Avg price</th><th class="r">Total</th></tr></thead><tbody>
    ${psum.products.map((x) => `<tr><td><b>${esc(x.name)}</b></td><td class="r num">${x.units}</td><td class="r num faint">${x.lines}</td><td class="r num faint">${money(x.total / (x.units || 1))}</td><td class="r num"><b>${money(x.total)}</b></td></tr>`).join('') || emptyRow(5)}
    </tbody><tfoot><tr><td>Total</td><td class="r num">${psum.units}</td><td class="r num">${psum.lines}</td><td></td><td class="r num">${money(psum.total)}</td></tr></tfoot></table></div></div>

  <div class="section-title"><h3>Day by day</h3>${canW && shown.some((o) => o.vendor_paid !== 'Paid') ? `<button class="btn sm" id="pu-payall">${icon('check')}Mark all shown as Paid</button>` : ''}</div>
  ${Object.keys(byDay).sort().reverse().map((d) => { const rows = byDay[d]; const pend = rows.filter((o) => o.vendor_paid !== 'Paid'); const bad = rows.filter((o) => issues[o.id]).length; return `
    <div class="card day-card" style="margin-bottom:10px;padding:0">
      <div class="day-head"><b>${d ? dateLabel(d) : 'No date'}</b>${bad ? ` ${warnIcon(bad + ' line(s) to check')}` : ''}<span class="faint" style="margin-left:auto">${rows.length} item${rows.length > 1 ? 's' : ''} · ${pend.length ? `<span class="paytag pending sm">${money(sum(pend, lineTotal))} pending</span> · ` : '<span class="paytag paid sm">all paid</span> · '}<b class="num" style="color:var(--text)">${money(sum(rows, lineTotal))}</b></span></div>
      <div class="table-wrap" style="border:0;border-radius:0"><table><thead><tr><th>Product</th><th>Vendor</th><th class="r">Qty</th><th class="r">Price</th><th class="r">Total</th><th>Payment</th><th></th></tr></thead><tbody>
      ${rows.map((o) => `<tr class="${issues[o.id] ? 'row-warn' : ''}"><td>${issues[o.id] ? warnIcon(issues[o.id].map(([, t]) => t).join(' · ')) + ' ' : ''}<b>${esc(pName(o.product_id))}</b>${o.variant ? ` <span class="pill">${esc(o.variant)}</span>` : ''}${o.notes ? `<div class="faint" style="font-size:12px">${esc(o.notes)}</div>` : ''}${issues[o.id] ? `<div class="warn" style="font-size:12px">${issues[o.id].map(([, t]) => esc(t)).join(' · ')}</div>` : ''}</td><td>${esc(vName(o.vendor_id))}</td><td class="r num">${o.qty}</td><td class="r num">${o.unit_cost == null ? '<span class="warn">add price</span>' : money(o.unit_cost)}</td><td class="r num"><b>${money(lineTotal(o))}</b></td>
        <td>${payBtn(o)}</td>
        <td>${canW ? editBtn(`data-pe="${o.id}"`) : ''}</td></tr>`).join('')}
      </tbody></table></div></div>`; }).join('') || '<div class="card empty faint">No purchases for this filter.</div>'}`;

  const rerender = () => L.renderView();
  const q = $('#pf-q', el);
  let qt; q.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => { PF.q = q.value; rerender(); const n = $('#pf-q'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); });
  $('#pf-period', el).addEventListener('change', (e) => { PF.period = e.target.value; if (PF.period === 'custom' && !PF.from) { PF.from = today().slice(0, 7) + '-01'; PF.to = today(); } rerender(); });
  $('#pf-from', el)?.addEventListener('change', (e) => { PF.from = e.target.value; rerender(); });
  $('#pf-to', el)?.addEventListener('change', (e) => { PF.to = e.target.value; rerender(); });
  $('#pf-vendor', el).addEventListener('change', (e) => { purVendor = e.target.value; rerender(); });
  $('#pf-product', el).addEventListener('change', (e) => { PF.product = e.target.value; rerender(); });
  $$('[data-pay]', el).forEach((b) => b.addEventListener('click', () => { PF.pay = PF.pay === b.dataset.pay && b.classList.contains('kpi-btn') ? '' : b.dataset.pay; rerender(); }));
  $('#pf-issues', el).addEventListener('click', () => { PF.issues = !PF.issues; rerender(); });
  $$('[data-clr]', el).forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.clr;
    if (k === 'vendor') purVendor = ''; else if (k === 'period') PF.period = 'all'; else if (k === 'issues') PF.issues = false; else PF[k] = '';
    rerender();
  }));
  $('#pf-clear', el)?.addEventListener('click', () => { Object.assign(PF, { q: '', product: '', pay: '', period: 'all', from: '', to: '', issues: false }); purVendor = ''; rerender(); });
  $$('[data-pm]', el).forEach((r) => r.addEventListener('click', () => { PF.period = PF.period === r.dataset.pm ? 'all' : r.dataset.pm; rerender(); }));
  $('#pu-add', el)?.addEventListener('click', () => purchaseForm());
  $$('[data-pe]', el).forEach((b) => b.addEventListener('click', () => purchaseForm(D.orders.find((o) => o.id === b.dataset.pe))));
  $$('[data-pok]', el).forEach((b) => b.addEventListener('click', async () => {
    const o = D.orders.find((x) => x.id === b.dataset.pok);
    const codes = [...new Set([...String(o.checked_issues || '').split(',').filter(Boolean), ...(issues[o.id] || []).map(([c]) => c)])].join(',');
    const { error } = await L.sb.from('orders').update({ checked_issues: codes }).eq('id', o.id);
    if (error) return L.toast(L.friendlyError(error), true);
    o.checked_issues = codes; L.toast('Marked as checked'); rerender();
  }));
  $$('[data-ptog]', el).forEach((b) => b.addEventListener('click', async () => {
    const o = D.orders.find((x) => x.id === b.dataset.ptog); const next = o.vendor_paid === 'Paid' ? 'Pending' : 'Paid';
    const { error } = await L.sb.from('orders').update({ vendor_paid: next }).eq('id', o.id);
    if (error) return L.toast(L.friendlyError(error), true);
    o.vendor_paid = next; L.toast(`Marked ${next}`); rerender();
  }));
  $('#pu-payall', el)?.addEventListener('click', async () => {
    const ids = shown.filter((o) => o.vendor_paid !== 'Paid').map((o) => o.id);
    if (!confirm(`Mark ${ids.length} purchase line(s) as Paid?`)) return;
    const { error } = await L.sb.from('orders').update({ vendor_paid: 'Paid' }).in('id', ids);
    if (error) return L.toast(L.friendlyError(error), true);
    await L.loadStoreData(); rerender(); L.toast('Marked as Paid');
  });
  $('#pu-csv', el).addEventListener('click', () => purchaseExport());
}

// Add / edit purchases. A new purchase can hold several products (one line each);
// picking a product fills its price from the price list, so you only type the quantity.
function purchaseForm(o = null, preset = null) {
  const D = S.data; const isNew = !o;
  o = o || { order_date: today(), qty: 1, status: 'Ordered', purpose: 'Daraz', vendor_paid: 'Pending', vendor_id: purVendor || lastVendor() };
  const pre = D.productById[o.product_id];
  const items = isNew ? (preset && preset.length ? preset : [{}]) : [{ product_id: o.product_id, variant: o.variant, qty: o.qty, unit_cost: o.unit_cost }];
  const itemRow = (it = {}) => `<div class="pi-row">
      <div class="pi-prod"><input class="input" data-k="product_name" list="pu-products" placeholder="Product – type or pick" autocomplete="off" value="${esc(D.productById[it.product_id]?.name || it.name || '')}">
        <div class="hint pi-hint"></div></div>
      <input class="input" data-k="variant" placeholder="Variant" value="${esc(it.variant || '')}">
      <input class="input num" data-k="qty" type="number" min="1" step="1" placeholder="Qty" value="${esc(it.qty ?? 1)}" inputmode="numeric">
      <input class="input num" data-k="unit_cost" type="number" min="0" step="0.01" placeholder="Price" value="${esc(it.unit_cost ?? '')}" inputmode="decimal">
      <div class="pi-total num">—</div>
      ${isNew ? `<button type="button" class="btn sm icon ghost" data-rm aria-label="Remove line" title="Remove line">${icon('x')}</button>` : '<span></span>'}
    </div>`;
  const m = modal({
    title: isNew ? 'Add purchase' : 'Edit purchase', wide: true,
    body: `<div class="form-grid">
      ${field('Date you bought it', inp('order_date', o.order_date, 'type="date" required'))}
      ${field('Vendor', sel('vendor_id', [['', 'Choose…'], ...D.vendors.map((v) => [v.id, v.name])], o.vendor_id))}
      <div class="span2"><div class="pi-head"><span>Product</span><span>Variant</span><span class="r">Qty</span><span class="r">Price / unit</span><span class="r">Total</span><span></span></div>
        <div id="pi-list">${items.map(itemRow).join('')}</div>
        <datalist id="pu-products">${D.products.filter((p) => p.active !== false).map((p) => { const cp = D.curPriceByProduct[p.id]; return `<option value="${esc(p.name)}">${cp ? money(cp.price) : 'no price yet'}</option>`; }).join('')}</datalist>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;gap:8px;flex-wrap:wrap">
          ${isNew ? `<button type="button" class="btn sm" id="pi-add">${icon('plus')}Add another product</button>` : '<span></span>'}
          <div>Grand total <b class="num" id="pi-grand" style="font-size:18px;margin-left:6px">—</b></div></div>
        <p class="hint" style="margin-top:6px">Prices come from the <b>Price list</b>. Change a price here and the list is updated for next time. A new product name is added to the store.</p></div>
      ${field('Payment status', sel('vendor_paid', [['Pending', 'Pending – not paid yet'], ['Paid', 'Paid']], o.vendor_paid))}
      ${field('Bought for', sel('purpose', [['Daraz', 'Daraz order / stock'], ['Personal', 'Personal']], o.purpose))}
      ${field('Notes', inp('notes', o.notes, 'placeholder="bill no., remarks…"'), 'span2')}
      </div>`,
    extraLeft: !isNew && L.canDelete() ? `<button type="button" class="btn danger" id="pu-del">${icon('trash')}Delete</button>` : '',
    onSave: async (f) => {
      const lines = $$('.pi-row', m.root).map((r) => ({ name: $('[data-k=product_name]', r).value.replace(/\s+/g, ' ').trim(), variant: $('[data-k=variant]', r).value.trim(),
        qty: Math.max(1, Math.round(num($('[data-k=qty]', r).value)) || 1), price: nOrNull($('[data-k=unit_cost]', r).value) })).filter((l) => l.name);
      if (!f.order_date || !lines.length) { L.toast('Add the date and at least one product', true); return false; }
      if (lines.some((l) => l.price == null)) { L.toast('Every product needs a price', true); return false; }
      const rows = [];
      for (const l of lines) {
        let prod = D.products.find((p) => p.name.toLowerCase() === l.name.toLowerCase());
        if (!prod) {
          const { data, error } = await L.sb.from('products').insert({ store_id: S.storeId, name: l.name, fulfilment: 'FBM', active: true }).select('id,name').single();
          if (error) { L.toast(L.friendlyError(error), true); return false; }
          prod = data; D.products.push(data);
        }
        rows.push({ prod, l, row: { store_id: S.storeId, order_date: f.order_date, product_id: prod.id, vendor_id: f.vendor_id || null, variant: l.variant || null, qty: l.qty,
          unit_cost: l.price, vendor_paid: f.vendor_paid, purpose: f.purpose, notes: f.notes || null } });
      }
      if (isNew) {
        const { error } = await L.sb.from('orders').insert(rows.map((x) => ({ ...x.row, status: 'Ordered', redispatched: false })));
        if (error) { L.toast(L.friendlyError(error), true); return false; }
      } else if (!(await L.save('orders', rows[0].row, o.id))) return false;
      // keep the price list current so the next purchase fills itself
      const newPrices = rows.filter(({ prod, l }) => f.vendor_id && num(D.curPrice[f.vendor_id + '|' + prod.id]?.price) !== l.price)
        .map(({ prod, l }) => ({ store_id: S.storeId, product_id: prod.id, vendor_id: f.vendor_id, price: l.price, effective_from: f.order_date, notes: 'from purchase' }));
      if (newPrices.length) await L.sb.from('vendor_prices').insert(newPrices);
      if (f.vendor_id) localStorage.setItem('ledger.lastVendor.' + S.storeId, f.vendor_id);
      L.toast(isNew ? `${rows.length} product${rows.length > 1 ? 's' : ''} added` : 'Saved');
      await L.loadStoreData(); L.renderView();
    },
  });
  const vendorId = () => $('[name=vendor_id]', m.root).value;
  const priceOf = (p) => D.curPrice[vendorId() + '|' + p.id] || D.curPriceByProduct[p.id];
  const grand = () => { const t = sum($$('.pi-row', m.root), (r) => num($('[data-k=qty]', r).value) * num($('[data-k=unit_cost]', r).value)); $('#pi-grand', m.root).textContent = t ? money(t) : '—'; };
  const wire = (r) => {
    const g = (k) => $(`[data-k=${k}]`, r);
    const line = () => { const t = num(g('qty').value) * num(g('unit_cost').value); $('.pi-total', r).textContent = t ? money(t) : '—'; grand(); };
    const onProduct = (fill) => {
      const v = g('product_name').value.trim().toLowerCase();
      const p = D.products.find((x) => x.name.toLowerCase() === v);
      const cp = p && priceOf(p);
      $('.pi-hint', r).innerHTML = !v ? '' : !p ? '✚ New product – added when you save' : cp ? `Price list: <b>${money(cp.price)}</b> · ${esc(D.vendorById[cp.vendor_id]?.name || '')}` : '<span class="warn">No price in the list yet – type it once</span>';
      if (fill && cp && (r.dataset.auto === '1' || !g('unit_cost').value)) { g('unit_cost').value = cp.price; r.dataset.auto = '1'; }
      line();
    };
    g('product_name').addEventListener('input', () => onProduct(true));
    g('product_name').addEventListener('change', () => onProduct(true));
    g('unit_cost').addEventListener('input', () => { r.dataset.auto = '0'; line(); });
    g('qty').addEventListener('input', line);
    $('[data-rm]', r)?.addEventListener('click', () => { if ($$('.pi-row', m.root).length > 1) { r.remove(); grand(); } else { g('product_name').value = ''; g('unit_cost').value = ''; onProduct(false); } });
    r.dataset.auto = isNew && !g('unit_cost').value ? '1' : '0';
    onProduct(isNew);
  };
  $$('.pi-row', m.root).forEach(wire);
  $('#pi-add', m.root)?.addEventListener('click', () => {
    $('#pi-list', m.root).insertAdjacentHTML('beforeend', itemRow({})); const r = $$('.pi-row', m.root).pop(); wire(r); $('[data-k=product_name]', r).focus();
  });
  $('[name=vendor_id]', m.root).addEventListener('change', () => $$('.pi-row', m.root).forEach((r) => $('[data-k=product_name]', r).dispatchEvent(new Event('change'))));
  $('#pu-del', m.root)?.addEventListener('click', async () => { if (await L.remove('orders', o.id, 'this purchase')) { m.close(); await L.loadStoreData(); L.renderView(); } });
  void pre;
}
const lastVendor = () => {
  const D = S.data; const saved = localStorage.getItem('ledger.lastVendor.' + S.storeId);
  if (saved && D.vendorById[saved]) return saved;
  const counts = {}; for (const o of D.orders) if (o.vendor_id) counts[o.vendor_id] = (counts[o.vendor_id] || 0) + 1;
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || D.vendors[0]?.id || '';
};

// =========================================================== PRICE LIST
const plUI = { q: '', vendor: '', missing: false };
function priceList(el) {
  const D = S.data; const canW = L.canWrite('vendor_prices');
  const vid = plUI.vendor;
  const stats = {};
  for (const o of D.orders) { const s = (stats[o.product_id] ||= { n: 0, units: 0, last: '' }); s.n++; s.units += num(o.qty); if ((o.order_date || '') > s.last) s.last = o.order_date; }
  const priceFor = (p) => (vid ? D.curPrice[vid + '|' + p.id] : D.curPriceByProduct[p.id]);
  const q = plUI.q.toLowerCase();
  const rows = D.products.filter((p) => p.active !== false)
    .map((p) => ({ p, cp: priceFor(p), s: stats[p.id] || { n: 0, units: 0, last: '' } }))
    .filter((r) => (!q || r.p.name.toLowerCase().includes(q)) && (!plUI.missing || !r.cp))
    .sort((a, b) => (!!a.cp - !!b.cp) || b.s.n - a.s.n || a.p.name.localeCompare(b.p.name));
  const all = D.products.filter((p) => p.active !== false);
  const missing = all.filter((p) => !priceFor(p)).length;
  el.innerHTML = `
  <div class="hero-head"><div><div class="eyebrow">${esc(L.store()?.name || '')} · what each product costs you</div>
    <h1 style="margin:4px 0 2px">Price list</h1><p class="faint" style="margin:0">Set a price once – every new purchase fills it in. Type the quantity and tap <b>Buy</b>.</p></div>
    <div class="chip-row">${L.canWrite('orders') ? `<button class="btn primary" id="pl-buy-sel" disabled>${icon('cart')}Buy selected <span id="pl-n"></span></button>` : ''}<button class="btn" id="pl-csv">${icon('dl')}Export</button></div></div>
  <div class="grid kpis stagger" style="margin-top:12px">
    ${kpi('Products', all.length, 'active in this store')}
    ${kpi('With a price', all.length - missing, 'ready to auto-fill', 'good')}
    ${kpi('Without a price', missing, missing ? 'type the price once below' : 'all set', missing ? 'bad' : '')}
  </div>
  <div class="toolbar" style="margin-top:12px">
    <input class="input" id="pl-q" placeholder="Search product…" value="${esc(plUI.q)}" style="max-width:260px">
    ${sel('pl-vendor', [['', 'Latest price (any vendor)'], ...D.vendors.map((v) => [v.id, v.name])], vid).replace('name="pl-vendor"', 'id="pl-vendor" style="width:auto"')}
    <label class="chk"><input type="checkbox" id="pl-missing" ${plUI.missing ? 'checked' : ''}> Only without price</label>
  </div>
  <div class="table-wrap" style="margin-top:10px"><table class="pl-table"><thead><tr>${L.canWrite('orders') ? '<th style="width:30px"></th>' : ''}<th>Product</th><th>Vendor</th><th class="r">Price / unit</th><th>Updated</th><th class="r">Bought</th>${L.canWrite('orders') ? '<th class="r">Qty</th><th></th>' : ''}</tr></thead><tbody>
    ${rows.map(({ p, cp, s }) => `<tr data-pid="${p.id}" class="${cp ? '' : 'nop'}">
      ${L.canWrite('orders') ? `<td><input type="checkbox" class="pl-sel" aria-label="Select ${esc(p.name)}"></td>` : ''}
      <td><b>${esc(p.name)}</b><div class="faint" style="font-size:12px">${esc(D.catById[p.category_id]?.name || 'no category')}</div></td>
      <td>${cp ? esc(D.vendorById[cp.vendor_id]?.name || '—') : '<span class="faint">—</span>'}</td>
      <td class="r">${canW ? `<input class="input num pl-price" type="number" min="0" step="0.01" inputmode="decimal" value="${cp ? cp.price : ''}" placeholder="add price" style="width:120px;text-align:right">` : (cp ? money(cp.price, 2) : '—')}</td>
      <td class="faint">${cp ? dateLabel(cp.effective_from) : ''}</td>
      <td class="r num faint">${s.n ? `${s.units} pcs<div style="font-size:12px">last ${dateLabel(s.last)}</div>` : '—'}</td>
      ${L.canWrite('orders') ? `<td class="r"><input class="input num pl-qty" type="number" min="1" step="1" value="1" inputmode="numeric" style="width:70px;text-align:right"></td>
      <td><button class="btn sm pl-buy">${icon('cart')}Buy</button></td>` : ''}
    </tr>`).join('') || emptyRow(8, 'No products match.')}
  </tbody></table></div>`;
  $('#pl-q', el).addEventListener('input', (e) => { plUI.q = e.target.value; const pos = e.target.selectionStart; L.renderView(); const i = $('#pl-q'); i.focus(); i.setSelectionRange(pos, pos); });
  $('#pl-vendor', el).addEventListener('change', (e) => { plUI.vendor = e.target.value; L.renderView(); });
  $('#pl-missing', el).addEventListener('change', (e) => { plUI.missing = e.target.checked; L.renderView(); });
  const rowOf = (n) => n.closest('tr');
  const pick = (tr) => ({ product_id: tr.dataset.pid, qty: Math.max(1, Math.round(num($('.pl-qty', tr).value)) || 1), unit_cost: nOrNull($('.pl-price', tr)?.value) ?? priceFor(D.productById[tr.dataset.pid])?.price ?? '' });
  $$('.pl-buy', el).forEach((b) => b.addEventListener('click', () => purchaseForm(null, [pick(rowOf(b))])));
  const selUpd = () => { const n = $$('.pl-sel:checked', el).length; const b = $('#pl-buy-sel', el); if (b) { b.disabled = !n; $('#pl-n', el).textContent = n ? `(${n})` : ''; } };
  $$('.pl-sel', el).forEach((c) => c.addEventListener('change', selUpd));
  $('#pl-buy-sel', el)?.addEventListener('click', () => purchaseForm(null, $$('.pl-sel:checked', el).map((c) => pick(rowOf(c)))));
  $$('.pl-price', el).forEach((inpEl) => {
    const commit = async () => {
      const tr = rowOf(inpEl); const p = D.productById[tr.dataset.pid]; const v = nOrNull(inpEl.value); const cp = priceFor(p);
      if (v == null || (cp && num(cp.price) === v)) return;
      const vendor = vid || cp?.vendor_id || lastVendor();
      if (!vendor) return L.toast('Add a vendor first (Vendors screen)', true);
      const { error } = await L.sb.from('vendor_prices').insert({ store_id: S.storeId, product_id: p.id, vendor_id: vendor, price: v, effective_from: today(), notes: 'price list' });
      if (error) return L.toast(L.friendlyError(error), true);
      L.toast(`${p.name}: ${money(v)} saved`); await L.loadStoreData(); L.renderView();
    };
    inpEl.addEventListener('change', commit);
    inpEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inpEl.blur(); } });
  });
  $('#pl-csv', el).addEventListener('click', () => L.downloadCSV('price-list', rows.map(({ p, cp, s }) => ({ Product: p.name, Category: D.catById[p.category_id]?.name || '', Vendor: cp ? D.vendorById[cp.vendor_id]?.name || '' : '', Price: cp ? cp.price : '', Updated: cp?.effective_from || '', 'Units bought': s.units }))));
}

// =========================================================== RIDER PAYMENTS
let riderMonth = '';
function riders(el) {
  const D = S.data; const canW = L.canWrite('rider_payments');
  const all = [...D.rider].sort((a, b) => (b.pay_date || '').localeCompare(a.pay_date || ''));
  const months = {};
  for (const r of all) { const k = monthKey(r.pay_date); const b = (months[k] ||= { n: 0, amount: 0, parcels: 0 }); b.n++; b.amount += num(r.amount); b.parcels += num(r.parcels); }
  const mkeys = Object.keys(months).filter(Boolean).sort().reverse();
  if (riderMonth && !months[riderMonth]) riderMonth = '';
  const shown = all.filter((r) => !riderMonth || monthKey(r.pay_date) === riderMonth);
  const thisM = monthKey(today()); const tm = months[thisM] || { amount: 0, parcels: 0, n: 0 };
  const tot = { amount: sum(shown, 'amount'), parcels: sum(shown, 'parcels') };
  const perParcel = L.avgRiderPerParcel();
  const byRider = groupBy(shown, (r) => r.rider_name || 'Not named');
  el.innerHTML = `
  <div class="hero-head"><div><div class="eyebrow">${esc(L.store()?.name || '')} · Daraz rider / pickup payments</div>
    <h1 style="margin:4px 0 2px">Rider payments</h1><p class="faint" style="margin:0">What you pay the rider for parcels (FBM). Enter parcels × rate – the total is worked out for you and used in profit.</p></div>
    <div class="chip-row">${canW ? `<button class="btn primary" id="rd-add">${icon('plus')}Add rider payment</button>` : ''}<button class="btn" id="rd-csv">${icon('dl')}Export</button></div></div>
  <div class="grid kpis stagger" style="margin-top:12px">
    ${kpi(`${monthLabel(thisM)}`, money(tm.amount), `${tm.parcels} parcels · ${tm.n} payments`, 'hero')}
    ${kpi(riderMonth ? `Paid in ${monthLabel(riderMonth)}` : 'Paid (all time)', money(tot.amount), `${tot.parcels} parcels`)}
    ${kpi('Cost per parcel', money(perParcel, 2), 'used in product profit (FBM)')}
    ${kpi('Last payment', all[0] ? money(all[0].amount) : '—', all[0] ? dateLabel(all[0].pay_date) : 'nothing yet')}
  </div>
  <div class="grid cols-2" style="margin-top:14px;align-items:start">
    <div class="card"><div class="section-title" style="margin-top:0"><h3>Month by month</h3><span class="faint">tap a month</span></div>
      <div class="table-wrap"><table><thead><tr><th>Month</th><th class="r">Payments</th><th class="r">Parcels</th><th class="r">Paid</th><th class="r">Per parcel</th></tr></thead><tbody>
      ${mkeys.map((k) => { const b = months[k]; return `<tr data-rm="${k}" class="${k === riderMonth ? 'on' : ''}" style="cursor:pointer"><td><b>${monthLabel(k)}</b></td><td class="r num">${b.n}</td><td class="r num">${b.parcels || '—'}</td><td class="r num"><b>${money(b.amount)}</b></td><td class="r num faint">${b.parcels ? money(b.amount / b.parcels, 1) : '—'}</td></tr>`; }).join('') || emptyRow(5, 'No rider payments yet.')}
      </tbody></table></div></div>
    <div class="card"><div class="section-title" style="margin-top:0"><h3>By rider</h3><span class="faint">${riderMonth ? monthLabel(riderMonth) : 'all time'}</span></div>
      <div class="table-wrap"><table><thead><tr><th>Rider</th><th class="r">Parcels</th><th class="r">Paid</th><th></th></tr></thead><tbody>
      ${Object.entries(byRider).sort((a, b) => sum(b[1], 'amount') - sum(a[1], 'amount')).map(([n, rs]) => `<tr><td><b>${esc(n)}</b><div class="faint" style="font-size:12px">${rs.length} payment${rs.length > 1 ? 's' : ''}</div></td><td class="r num">${sum(rs, 'parcels') || '—'}</td><td class="r num"><b>${money(sum(rs, 'amount'))}</b></td><td>${canW ? `<button class="btn sm icon" data-rren="${esc(n)}" title="Change rider name" aria-label="Change rider name">${icon('edit')}</button>` : ''}</td></tr>`).join('') || emptyRow(4)}
      </tbody></table></div></div>
  </div>
  <div class="section-title"><h3>${riderMonth ? monthLabel(riderMonth) : 'All payments'}</h3></div>
  <div class="table-wrap"><table><thead><tr><th>Date</th><th>Rider</th><th class="r">Parcels</th><th class="r">Rate</th><th class="r">Amount</th><th>Paid from</th><th>Notes</th><th></th></tr></thead><tbody>
    ${shown.map((r) => `<tr><td>${dateLabel(r.pay_date)}</td><td>${esc(r.rider_name || '—')}</td><td class="r num">${r.parcels ?? '—'}</td><td class="r num faint">${r.rate_per_parcel != null ? money(r.rate_per_parcel) : r.parcels ? money(num(r.amount) / num(r.parcels), 1) : '—'}</td><td class="r num"><b>${money(r.amount)}</b></td><td>${esc(r.account || '')}</td><td class="faint wrap" style="max-width:240px">${esc(r.notes || '')}</td><td>${canW ? editBtn(`data-re="${r.id}"`) : ''}</td></tr>`).join('') || emptyRow(8, 'No rider payments yet – tap “Add rider payment”.')}
  </tbody></table></div>`;
  $$('[data-rm]', el).forEach((r) => r.addEventListener('click', () => { riderMonth = riderMonth === r.dataset.rm ? '' : r.dataset.rm; L.renderView(); }));
  $('#rd-add', el)?.addEventListener('click', () => riderForm());
  $$('[data-rren]', el).forEach((b) => b.addEventListener('click', () => riderRename(b.dataset.rren)));
  $$('[data-re]', el).forEach((b) => b.addEventListener('click', () => riderForm(D.rider.find((r) => r.id === b.dataset.re))));
  $('#rd-csv', el).addEventListener('click', () => L.downloadCSV('rider-payments', shown.map((r) => ({ Date: r.pay_date, Rider: r.rider_name || '', Parcels: r.parcels ?? '', 'Rate per parcel': r.rate_per_parcel ?? '', Amount: r.amount, 'Paid from': r.account || '', Notes: r.notes || '' }))));
}
// rename a rider on every payment of this store (e.g. "Not named" -> "Danish Daraz")
function riderRename(oldName) {
  const D = S.data; const unnamed = oldName === 'Not named';
  const rows = D.rider.filter((r) => (unnamed ? !r.rider_name : r.rider_name === oldName));
  const names = [...new Set(D.rider.map((x) => x.rider_name).filter(Boolean))];
  const m = modal({
    title: 'Change rider name',
    body: `<div class="form-grid">
      ${field('Rider name', inp('name', unnamed ? '' : oldName, 'list="rr-names" required autocomplete="off" placeholder="e.g. Danish Daraz"') + `<datalist id="rr-names">${names.map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>`, 'span2')}
      <p class="hint span2">This changes the name on all ${rows.length} payment${rows.length > 1 ? 's' : ''} of “${esc(oldName)}” in this store. Type an existing name to merge them.</p></div>`,
    onSave: async (f) => {
      const name = (f.name || '').replace(/\s+/g, ' ').trim();
      if (!name) { L.toast('Type a name', true); return false; }
      const { error } = await L.sb.from('rider_payments').update({ rider_name: name }).in('id', rows.map((r) => r.id));
      if (error) { L.toast(L.friendlyError(error), true); return false; }
      L.toast(`Rider name set to ${name}`); await L.loadStoreData(); L.renderView();
    },
  });
  void m;
}
function riderForm(r = null) {
  const D = S.data; const isNew = !r;
  const last = [...D.rider].sort((a, b) => (b.pay_date || '').localeCompare(a.pay_date || ''))[0];
  r = r || { pay_date: today(), rider_name: last?.rider_name || '', rate_per_parcel: last?.rate_per_parcel ?? (L.avgRiderPerParcel() ? Math.round(L.avgRiderPerParcel()) : ''), account: last?.account || '' };
  const names = [...new Set(D.rider.map((x) => x.rider_name).filter(Boolean))];
  const m = modal({
    title: isNew ? 'Add rider payment' : 'Edit rider payment',
    body: `<div class="form-grid">
      ${field('Date paid', inp('pay_date', r.pay_date, 'type="date" required'))}
      ${field('Rider name', inp('rider_name', r.rider_name, 'list="rd-names" placeholder="e.g. Daraz pickup rider" autocomplete="off"') + `<datalist id="rd-names">${names.map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>`)}
      ${field('Parcels handed over', inp('parcels', r.parcels, 'type="number" min="0" step="1" inputmode="numeric"'))}
      ${field('Rate per parcel', inp('rate_per_parcel', r.rate_per_parcel, 'type="number" min="0" step="0.01" inputmode="decimal"'))}
      ${field('Amount paid', inp('amount', r.amount, 'type="number" min="0" step="0.01" required inputmode="decimal"'), 'span2')}
      <p class="hint span2" id="rd-hint" style="margin-top:-6px">Parcels × rate fills the amount – you can still change it.</p>
      ${field('Paid from (cash / account)', inp('account', r.account, 'placeholder="Cash, JazzCash, bank…"'))}
      ${field('Notes', inp('notes', r.notes, 'placeholder="optional"'))}
    </div>`,
    extraLeft: !isNew && L.canDelete() ? `<button type="button" class="btn danger" id="rd-del">${icon('trash')}Delete</button>` : '',
    onSave: async (f) => {
      const amount = nOrNull(f.amount);
      if (!f.pay_date || amount == null) { L.toast('Date and amount are required', true); return false; }
      const row = { store_id: S.storeId, pay_date: f.pay_date, rider_name: f.rider_name || null, parcels: f.parcels === '' ? null : parseInt(f.parcels), rate_per_parcel: nOrNull(f.rate_per_parcel), amount, account: f.account || null, notes: f.notes || null };
      if (!(await L.save('rider_payments', row, r.id))) return false;
      await L.loadStoreData(); L.renderView();
    },
  });
  const g = (n) => $(`[name=${n}]`, m.root);
  let auto = isNew || !r.amount;
  const calc = () => { const p = num(g('parcels').value), rt = num(g('rate_per_parcel').value); if (auto && p && rt) g('amount').value = +(p * rt).toFixed(2); };
  g('parcels').addEventListener('input', calc); g('rate_per_parcel').addEventListener('input', calc);
  g('amount').addEventListener('input', () => { auto = false; });
  $('#rd-del', m.root)?.addEventListener('click', async () => { if (await L.remove('rider_payments', r.id)) { m.close(); await L.loadStoreData(); L.renderView(); } });
}


// =========================================================== PURCHASE EXPORT
// Pick a date range / vendor / status, see the totals, then download a printable report (PDF) or Excel files (CSV).
function purchaseExport() {
  const D = S.data;
  const ym = (d) => d.toISOString().slice(0, 7);
  const now = new Date(today() + 'T00:00:00');
  const monthEnd = (k) => { const [y, m] = k.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
  const lastM = ym(new Date(Date.UTC(now.getFullYear(), now.getMonth() - 1, 1)));
  const dates = D.orders.map((o) => o.order_date).filter(Boolean).sort();
  const first = dates[0] || today(), last = dates[dates.length - 1] || today();
  const init = purMonth ? [purMonth + '-01', monthEnd(purMonth)] : [first, last];
  const quick = [['all', 'Everything', first, last], ['tm', 'This month', today().slice(0, 7) + '-01', monthEnd(today().slice(0, 7))], ['lm', 'Last month', lastM + '-01', monthEnd(lastM)], ['ty', 'This year', today().slice(0, 4) + '-01-01', today().slice(0, 4) + '-12-31']];
  const m = modal({
    title: 'Export purchases', wide: true,
    body: `<div class="form-grid">
      <div class="span2 chip-row" style="justify-content:flex-start">${quick.map(([k, l]) => `<button type="button" class="btn sm" data-q="${k}">${l}</button>`).join('')}</div>
      ${field('From', inp('from', init[0], 'type="date"'))}
      ${field('To', inp('to', init[1], 'type="date"'))}
      ${field('Vendor', sel('vendor', [['', 'All vendors'], ...D.vendors.map((v) => [v.id, v.name])], purVendor))}
      ${field('Payment', sel('paid', [['', 'Paid + pending'], ['Paid', 'Only paid'], ['Pending', 'Only pending']], ''))}
      <div class="span2 card" id="ex-sum" style="padding:12px 14px"></div>
      <div class="span2"><div class="faint" style="font-size:13px;margin-bottom:8px">Download</div>
        <div class="chip-row" style="justify-content:flex-start">
          <button type="button" class="btn primary" id="ex-pdf">${icon('dl')}Report – PDF / print</button>
          <button type="button" class="btn" id="ex-detail">${icon('dl')}Excel – every purchase</button>
          <button type="button" class="btn" id="ex-month">${icon('dl')}Excel – month totals</button>
          <button type="button" class="btn" id="ex-prod">${icon('dl')}Excel – product totals</button></div>
        <p class="hint" style="margin-top:8px">The PDF report has the totals, a month table, a product table and every purchase day by day. Excel files open in Excel or Google Sheets.</p></div>
    </div>`,
  });
  const g = (n) => $(`[name=${n}]`, m.root);
  const pick = () => {
    const from = g('from').value || '0000', to = g('to').value || '9999', v = g('vendor').value, pd = g('paid').value;
    return D.orders.filter((o) => (o.order_date || '') >= from && (o.order_date || '') <= to && (!v || o.vendor_id === v) && (!pd || (pd === 'Paid' ? o.vendor_paid === 'Paid' : o.vendor_paid !== 'Paid')))
      .sort((a, b) => (a.order_date || '').localeCompare(b.order_date || '') || (a.created_at || '').localeCompare(b.created_at || ''));
  };
  const show = () => {
    const r = purchaseSummary(pick());
    $('#ex-sum', m.root).innerHTML = r.lines ? `<div style="display:flex;flex-wrap:wrap;gap:18px"><div><div class="faint" style="font-size:12px">Lines</div><b>${r.lines}</b></div><div><div class="faint" style="font-size:12px">Quantity</div><b>${r.units} pcs</b></div><div><div class="faint" style="font-size:12px">Total</div><b>${money(r.total)}</b></div><div><div class="faint" style="font-size:12px">Paid</div><b class="good">${money(r.paid)}</b></div><div><div class="faint" style="font-size:12px">Pending</div><b class="${r.pending ? 'bad' : ''}">${money(r.pending)}</b></div><div><div class="faint" style="font-size:12px">Months</div><b>${r.months.length}</b></div></div>` : '<span class="faint">No purchases in this range.</span>';
  };
  ['from', 'to', 'vendor', 'paid'].forEach((n) => g(n).addEventListener('change', show));
  $$('[data-q]', m.root).forEach((b) => b.addEventListener('click', () => { const q = quick.find((x) => x[0] === b.dataset.q); g('from').value = q[2]; g('to').value = q[3]; show(); }));
  show();
  const tag = () => `${g('from').value}_to_${g('to').value}`;
  const pName = (id) => D.productById[id]?.name || '(removed product)';
  const vName = (id) => D.vendorById[id]?.name || '';
  $('#ex-detail', m.root).addEventListener('click', () => L.downloadCSV(`purchases_${tag()}`, pick().map((o) => ({
    Date: o.order_date, Month: monthLabel(monthKey(o.order_date)), Product: pName(o.product_id), Variant: o.variant || '', Vendor: vName(o.vendor_id),
    Qty: o.qty, 'Price per unit': o.unit_cost ?? '', Total: +(num(o.qty) * num(o.unit_cost)).toFixed(2), Payment: o.vendor_paid, 'Bought for': o.purpose, Notes: o.notes || '' }))));
  $('#ex-month', m.root).addEventListener('click', () => { const r = purchaseSummary(pick()); L.downloadCSV(`purchases-by-month_${tag()}`, [...r.months.map((x) => ({ Month: monthLabel(x.k), Lines: x.lines, Qty: x.units, Total: +x.total.toFixed(2), Paid: +x.paid.toFixed(2), Pending: +x.pending.toFixed(2) })),
    { Month: 'TOTAL', Lines: r.lines, Qty: r.units, Total: +r.total.toFixed(2), Paid: +r.paid.toFixed(2), Pending: +r.pending.toFixed(2) }]); });
  $('#ex-prod', m.root).addEventListener('click', () => { const r = purchaseSummary(pick()); L.downloadCSV(`purchases-by-product_${tag()}`, [...r.products.map((x) => ({ Product: x.name, Qty: x.units, 'Times bought': x.lines, 'Average price': +(x.total / (x.units || 1)).toFixed(2), Total: +x.total.toFixed(2), 'First bought': x.first, 'Last bought': x.last })),
    { Product: 'TOTAL', Qty: r.units, 'Times bought': r.lines, 'Average price': '', Total: +r.total.toFixed(2), 'First bought': '', 'Last bought': '' }]); });
  $('#ex-pdf', m.root).addEventListener('click', () => purchaseReport(pick(), { from: g('from').value, to: g('to').value, vendor: vName(g('vendor').value) || 'All vendors', paid: g('paid').selectedOptions[0].textContent }));
}
function purchaseSummary(rows) {
  const D = S.data; const t = (o) => num(o.qty) * num(o.unit_cost);
  const months = {}, prods = {};
  for (const o of rows) {
    const k = monthKey(o.order_date); const mm = (months[k] ||= { k, lines: 0, units: 0, total: 0, paid: 0, pending: 0 });
    mm.lines++; mm.units += num(o.qty); mm.total += t(o); if (o.vendor_paid === 'Paid') mm.paid += t(o); else mm.pending += t(o);
    const name = D.productById[o.product_id]?.name || '(removed product)';
    const p = (prods[name] ||= { name, lines: 0, units: 0, total: 0, first: o.order_date, last: o.order_date });
    p.lines++; p.units += num(o.qty); p.total += t(o); if (o.order_date < p.first) p.first = o.order_date; if (o.order_date > p.last) p.last = o.order_date;
  }
  return { lines: rows.length, units: sum(rows, 'qty'), total: sum(rows, t), paid: sum(rows.filter((o) => o.vendor_paid === 'Paid'), t), pending: sum(rows.filter((o) => o.vendor_paid !== 'Paid'), t),
    months: Object.values(months).sort((a, b) => a.k.localeCompare(b.k)), products: Object.values(prods).sort((a, b) => b.total - a.total) };
}
function purchaseReport(rows, f) {
  const D = S.data; const r = purchaseSummary(rows);
  if (!rows.length) return L.toast('Nothing to export', true);
  const t = (o) => num(o.qty) * num(o.unit_cost);
  const st = L.store();
  const byMonth = groupBy(rows, (o) => monthKey(o.order_date));
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Purchases ${esc(f.from)} – ${esc(f.to)}</title><style>
    *{box-sizing:border-box} body{font:13px/1.45 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#111827;margin:28px}
    h1{font-size:22px;margin:0} h2{font-size:15px;margin:26px 0 8px;padding-bottom:4px;border-bottom:2px solid #111827}
    .sub{color:#6b7280;margin:2px 0 16px} .kp{display:flex;gap:10px;flex-wrap:wrap} .kp div{border:1px solid #e5e7eb;border-radius:10px;padding:8px 12px;min-width:120px}
    .kp small{display:block;color:#6b7280;font-size:11px;text-transform:uppercase;letter-spacing:.04em} .kp b{font-size:16px}
    table{width:100%;border-collapse:collapse;margin-top:4px} th,td{padding:5px 8px;border-bottom:1px solid #e5e7eb;text-align:left;vertical-align:top}
    th{background:#f3f4f6;font-size:11px;text-transform:uppercase;letter-spacing:.03em} .r{text-align:right;font-variant-numeric:tabular-nums}
    tfoot td{font-weight:700;border-top:2px solid #111827;background:#f9fafb} .mh td{background:#eef2ff;font-weight:700} .muted{color:#6b7280} .pend{color:#b91c1c} .ok{color:#047857}
    .bar{position:fixed;top:0;left:0;right:0;background:#111827;color:#fff;padding:10px 16px;display:flex;gap:10px;align-items:center} .bar button{font:inherit;padding:6px 14px;border-radius:8px;border:0;cursor:pointer}
    @media print{.bar{display:none} body{margin:12mm} h2{break-after:avoid} tr{break-inside:avoid}} @media screen{body{padding-top:44px}}
  </style></head><body>
  <div class="bar"><b style="flex:1">Purchase report</b><button onclick="print()">Save as PDF / Print</button><button onclick="close()">Close</button></div>
  <h1>${esc(st?.name || '')} – Purchase report</h1>
  <div class="sub">${esc(dateLabel(f.from))} to ${esc(dateLabel(f.to))} · ${esc(f.vendor)} · ${esc(f.paid)} · made ${esc(dateLabel(today()))}</div>
  <div class="kp"><div><small>Total bought</small><b>${money(r.total)}</b></div><div><small>Quantity</small><b>${r.units} pcs</b></div><div><small>Purchase lines</small><b>${r.lines}</b></div><div><small>Paid</small><b class="ok">${money(r.paid)}</b></div><div><small>Pending</small><b class="${r.pending ? 'pend' : ''}">${money(r.pending)}</b></div></div>
  <h2>Month by month</h2>
  <table><thead><tr><th>Month</th><th class="r">Lines</th><th class="r">Qty</th><th class="r">Total</th><th class="r">Paid</th><th class="r">Pending</th></tr></thead><tbody>
  ${r.months.map((x) => `<tr><td>${monthLabel(x.k)}</td><td class="r">${x.lines}</td><td class="r">${x.units}</td><td class="r"><b>${money(x.total)}</b></td><td class="r">${money(x.paid)}</td><td class="r ${x.pending ? 'pend' : ''}">${money(x.pending)}</td></tr>`).join('')}
  </tbody><tfoot><tr><td>Total</td><td class="r">${r.lines}</td><td class="r">${r.units}</td><td class="r">${money(r.total)}</td><td class="r">${money(r.paid)}</td><td class="r">${money(r.pending)}</td></tr></tfoot></table>
  <h2>Product totals</h2>
  <table><thead><tr><th>Product</th><th class="r">Qty</th><th class="r">Avg price</th><th class="r">Total</th><th>Last bought</th></tr></thead><tbody>
  ${r.products.map((x) => `<tr><td>${esc(x.name)}</td><td class="r">${x.units}</td><td class="r">${money(x.total / (x.units || 1), 2)}</td><td class="r"><b>${money(x.total)}</b></td><td class="muted">${dateLabel(x.last)}</td></tr>`).join('')}
  </tbody><tfoot><tr><td>Total</td><td class="r">${r.units}</td><td></td><td class="r">${money(r.total)}</td><td></td></tr></tfoot></table>
  <h2>Every purchase</h2>
  <table><thead><tr><th>Date</th><th>Product</th><th>Vendor</th><th class="r">Qty</th><th class="r">Price</th><th class="r">Total</th><th>Payment</th></tr></thead><tbody>
  ${Object.keys(byMonth).sort().map((k) => { const rs = byMonth[k]; return `<tr class="mh"><td colspan="3">${monthLabel(k)}</td><td class="r">${sum(rs, 'qty')}</td><td></td><td class="r">${money(sum(rs, t))}</td><td></td></tr>` +
    rs.map((o) => `<tr><td>${dateLabel(o.order_date)}</td><td>${esc(D.productById[o.product_id]?.name || '')}${o.variant ? ` <span class="muted">(${esc(o.variant)})</span>` : ''}${o.notes ? `<div class="muted" style="font-size:11px">${esc(o.notes)}</div>` : ''}</td><td>${esc(D.vendorById[o.vendor_id]?.name || '')}</td><td class="r">${o.qty}</td><td class="r">${o.unit_cost == null ? '—' : money(o.unit_cost, 2)}</td><td class="r">${money(t(o))}</td><td class="${o.vendor_paid === 'Paid' ? 'ok' : 'pend'}">${esc(o.vendor_paid)}</td></tr>`).join(''); }).join('')}
  </tbody><tfoot><tr><td colspan="3">Grand total</td><td class="r">${r.units}</td><td></td><td class="r">${money(r.total)}</td><td></td></tr></tfoot></table>
  </body></html>`;
  const w = window.open('', '_blank');
  if (!w) { // popup blocked – download the report as a file instead
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' })); a.download = `purchase-report-${f.from}-to-${f.to}.html`; a.click(); return;
  }
  w.document.open(); w.document.write(html); w.document.close();
}

// =========================================================== AD SPEND
const AD_PLATFORMS = ['Daraz Sponsored', 'Facebook / Instagram', 'TikTok', 'Google', 'Other'];
function adSpend(el) {
  const D = S.data; const canW = L.canWrite('ad_spend');
  const rows = [...D.ads].sort((a, b) => (b.month || '').localeCompare(a.month || ''));
  const months = {};
  for (const r of rows) { const k = monthKey(r.month); const b = (months[k] ||= { k, amount: 0, orders: 0, sales: 0, n: 0, plats: new Set() }); b.amount += num(r.amount); b.orders += num(r.orders); b.sales += num(r.sales); b.n++; if (r.platform) b.plats.add(r.platform); }
  const mk = Object.keys(months).sort().reverse();
  const thisK = today().slice(0, 7); const tm = months[thisK] || { amount: 0, orders: 0, sales: 0 };
  const tot = { amount: sum(rows, 'amount'), orders: sum(rows, 'orders'), sales: sum(rows, 'sales') };
  const active = mk.filter((k) => months[k].amount > 0);
  const byPlat = groupBy(rows, (r) => r.platform || 'Not set');
  el.innerHTML = `
  <div class="hero-head"><div><div class="eyebrow">${esc(L.store()?.name || '')} · advertising</div>
    <h1 style="margin:4px 0 2px">Ad spend</h1><p class="faint" style="margin:0">Add what you spend on ads each month and how many orders they brought. It is taken out of your profit.</p></div>
    <div class="chip-row">${canW ? `<button class="btn primary" id="ad-add">${icon('plus')}Add ad spend</button>` : ''}<button class="btn" id="ad-csv">${icon('dl')}Export</button></div></div>
  <div class="grid kpis stagger" style="margin-top:12px">
    ${kpi(monthLabel(thisK), money(tm.amount), tm.orders ? `${tm.orders} orders · ${money(tm.amount / tm.orders)} each` : 'nothing added yet', 'hero')}
    ${kpi('Spent (all time)', money(tot.amount), `${tot.orders} orders from ads`)}
    ${kpi('Cost per order', tot.orders ? money(tot.amount / tot.orders) : '—', 'ad spend ÷ orders from ads')}
    ${kpi('Monthly average', money(active.length ? tot.amount / active.length : 0), `${active.length} months with ads`)}
  </div>
  <div class="card" style="margin-top:14px"><div class="section-title" style="margin-top:0"><h3>Spend by month</h3></div><div style="height:220px"><canvas id="ad-chart"></canvas></div></div>
  <div class="grid cols-2" style="margin-top:14px;align-items:start">
    <div class="card"><div class="section-title" style="margin-top:0"><h3>Month by month</h3></div>
      <div class="table-wrap"><table><thead><tr><th>Month</th><th class="r">Spent</th><th class="r">Orders</th><th class="r">Per order</th><th class="r">Ad sales</th><th class="r">ROAS</th></tr></thead><tbody>
      ${mk.map((k) => { const b = months[k]; return `<tr><td><b>${monthLabel(k)}</b>${b.plats.size ? `<div class="faint" style="font-size:12px">${esc([...b.plats].join(', '))}</div>` : ''}</td><td class="r num"><b>${money(b.amount)}</b></td><td class="r num">${b.orders || '—'}</td><td class="r num faint">${b.orders ? money(b.amount / b.orders) : '—'}</td><td class="r num">${b.sales ? money(b.sales) : '—'}</td><td class="r num">${b.sales && b.amount ? (b.sales / b.amount).toFixed(1) + '×' : '—'}</td></tr>`; }).join('') || emptyRow(6, 'No ad spend yet.')}
      </tbody><tfoot><tr><td>Total</td><td class="r num">${money(tot.amount)}</td><td class="r num">${tot.orders}</td><td class="r num">${tot.orders ? money(tot.amount / tot.orders) : '—'}</td><td class="r num">${tot.sales ? money(tot.sales) : '—'}</td><td class="r num">${tot.sales && tot.amount ? (tot.sales / tot.amount).toFixed(1) + '×' : '—'}</td></tr></tfoot></table></div></div>
    <div class="card"><div class="section-title" style="margin-top:0"><h3>Entries</h3><span class="faint">by platform</span></div>
      <div class="table-wrap"><table><thead><tr><th>Month</th><th>Platform</th><th class="r">Spent</th><th class="r">Orders</th><th></th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td>${monthLabel(monthKey(r.month))}</td><td>${esc(r.platform || '—')}${r.notes ? `<div class="faint" style="font-size:12px">${esc(r.notes)}</div>` : ''}</td><td class="r num">${money(r.amount)}</td><td class="r num">${r.orders ?? '—'}</td><td>${canW ? editBtn(`data-ae="${r.id}"`) : ''}</td></tr>`).join('') || emptyRow(5)}
      </tbody></table></div>
      ${Object.keys(byPlat).length > 1 ? `<div class="faint" style="margin-top:10px;font-size:13px">${Object.entries(byPlat).map(([p, rs]) => `${esc(p)}: <b>${money(sum(rs, 'amount'))}</b>`).join(' · ')}</div>` : ''}</div>
  </div>`;
  const keys = [...mk].reverse(); const c = L.chartColors();
  if (keys.length) L.makeChart($('#ad-chart', el), { type: 'bar', data: { labels: keys.map(monthLabel), datasets: [{ label: 'Ad spend', data: keys.map((k) => months[k].amount), backgroundColor: c.accent, borderRadius: 7, yAxisID: 'y' }, { type: 'line', label: 'Orders', data: keys.map((k) => months[k].orders), borderColor: c.accent2, backgroundColor: c.accent2, tension: .35, yAxisID: 'y2' }] },
    options: { maintainAspectRatio: false, scales: { y: { beginAtZero: true }, y2: { beginAtZero: true, position: 'right', grid: { display: false } } } } });
  $('#ad-add', el)?.addEventListener('click', () => adForm());
  $$('[data-ae]', el).forEach((b) => b.addEventListener('click', () => adForm(D.ads.find((r) => r.id === b.dataset.ae))));
  $('#ad-csv', el).addEventListener('click', () => L.downloadCSV('ad-spend', [...rows].reverse().map((r) => ({ Month: monthLabel(monthKey(r.month)), Platform: r.platform || '', 'Amount spent': r.amount, 'Orders from ads': r.orders ?? '', 'Cost per order': r.orders ? +(num(r.amount) / r.orders).toFixed(2) : '', 'Sales from ads': r.sales ?? '', Notes: r.notes || '' }))));
}
function adForm(r = null) {
  const D = S.data; const isNew = !r;
  const lastPlat = [...D.ads].sort((a, b) => (b.month || '').localeCompare(a.month || '')).find((x) => x.platform)?.platform || 'Daraz Sponsored';
  r = r || { month: today().slice(0, 7) + '-01', platform: lastPlat };
  const m = modal({
    title: isNew ? 'Add ad spend' : 'Edit ad spend',
    body: `<div class="form-grid">
      ${field('Month', inp('month', (r.month || '').slice(0, 7), 'type="month" required'))}
      ${field('Platform', sel('platform', AD_PLATFORMS.map((p) => [p, p]), r.platform || 'Daraz Sponsored'))}
      ${field('Amount spent', inp('amount', r.amount, 'type="number" min="0" step="0.01" required inputmode="decimal"'))}
      ${field('Orders from ads', inp('orders', r.orders, 'type="number" min="0" step="1" inputmode="numeric" placeholder="optional"'))}
      ${field('Sales from ads (Rs)', inp('sales', r.sales, 'type="number" min="0" step="0.01" inputmode="decimal" placeholder="optional – for ROAS"'))}
      ${field('Notes', inp('notes', r.notes, 'placeholder="campaign, product…"'))}
      <p class="hint span2" id="ad-hint"></p></div>`,
    extraLeft: !isNew && L.canDelete() ? `<button type="button" class="btn danger" id="ad-del">${icon('trash')}Delete</button>` : '',
    onSave: async (f) => {
      const amount = nOrNull(f.amount);
      if (!f.month || amount == null) { L.toast('Month and amount are required', true); return false; }
      const row = { store_id: S.storeId, month: f.month + '-01', platform: f.platform || null, amount, orders: f.orders === '' ? null : parseInt(f.orders), sales: nOrNull(f.sales), notes: f.notes || null };
      const dup = isNew && D.ads.find((x) => (x.month || '').slice(0, 7) === f.month && (x.platform || '') === (f.platform || ''));
      if (dup && !confirm(`${monthLabel(f.month)} ${f.platform} already has ${money(dup.amount)}. Add this as another entry? (Cancel = edit the existing one instead)`)) { m.close(); adForm(dup); return false; }
      if (!(await L.save('ad_spend', row, r.id))) return false;
      await L.loadStoreData(); L.renderView();
    },
  });
  const g = (n) => $(`[name=${n}]`, m.root);
  const hint = () => { const a = num(g('amount').value), o = num(g('orders').value), s = num(g('sales').value); $('#ad-hint', m.root).textContent = [o && a ? `Cost per order ${money(a / o)}` : '', s && a ? `ROAS ${(s / a).toFixed(1)}× (sales ÷ spend)` : ''].filter(Boolean).join(' · '); };
  ['amount', 'orders', 'sales'].forEach((n) => g(n).addEventListener('input', hint)); hint();
  $('#ad-del', m.root)?.addEventListener('click', async () => { if (await L.remove('ad_spend', r.id)) { m.close(); await L.loadStoreData(); L.renderView(); } });
}

// =========================================================== VENDORS
function vendors(el) {
  const D = S.data; const fin = L.canFinance();
  const rows = D.vendors.map((v) => {
    const os = D.orders.filter((o) => o.vendor_id === v.id && L.inPeriod(o.order_date));
    const pays = D.vpay.filter((p) => p.vendor_id === v.id && L.inPeriod(p.pay_date));
    const due = sum(os.filter((o) => o.vendor_paid === 'Pending'), (o) => num(o.unit_cost) * o.qty);
    return { v, lines: os.length, units: sum(os, 'qty'), bought: sum(os, (o) => num(o.unit_cost) * o.qty), paid: sum(pays, 'amount'), payCount: pays.length, due,
      priced: Object.values(D.curPrice).filter((x) => x.vendor_id === v.id).length };
  });
  const canW = L.canWrite('vendors');
  el.innerHTML = `
    <div class="toolbar"><span class="muted">Purchases and payments for ${esc(L.periodLabel().toLowerCase())}.</span><span style="flex:1"></span>
      ${L.canWrite('vendor_prices') ? `<button class="btn" id="v-price">${icon('plus')}Vendor price</button>` : ''}
      ${canW ? `<button class="btn primary" id="v-add">${icon('plus')}New vendor</button>` : ''}</div>
    <div class="grid cols-2">${rows.map((r) => `<div class="card">
      <h3>${esc(r.v.name)} <span class="tag">${esc(r.v.kind)}</span></h3>
      <div class="muted" style="font-size:13px;margin:-6px 0 10px">${[r.v.contact_person, r.v.phone, r.v.email].filter(Boolean).map(esc).join(' · ') || 'No contact details'}</div>
      <div class="brow"><span>Order lines / units</span><span class="num">${r.lines} / ${r.units}</span></div>
      <div class="brow"><span>Purchased (orders)</span><span class="num">${money(r.bought)}</span></div>
      ${fin ? `<div class="brow"><span>Paid (${r.payCount} payments)</span><span class="num">${money(r.paid)}</span></div>` : ''}
      <div class="brow"><span>Unpaid order lines</span><span class="num ${r.due ? 'warn' : ''}">${money(r.due)}</span></div>
      <div class="brow"><span>Products with a price</span><span class="num">${r.priced}</span></div>
      <div class="chip-row" style="margin-top:10px"><button class="btn sm" data-vlist="${r.v.id}">Price list</button>${canW ? `<button class="btn sm" data-vedit="${r.v.id}">${icon('edit')}Edit</button>` : ''}${r.due && L.canWrite('orders') ? `<button class="btn sm" data-vpaid="${r.v.id}">Mark all paid</button>` : ''}</div>
    </div>`).join('') || '<div class="card empty">No vendors yet.</div>'}</div>
    <p class="hint" style="margin-top:12px">“Purchased” covers itemised orders only. Your sheet itemises orders from Feb 2026; earlier months exist only as payment totals in Finance → Vendor payments.</p>`;
  $('#v-add')?.addEventListener('click', () => vendorForm());
  $('#v-price')?.addEventListener('click', () => priceForm());
  $$('[data-vedit]', el).forEach((b) => b.addEventListener('click', () => vendorForm(D.vendorById[b.dataset.vedit])));
  $$('[data-vlist]', el).forEach((b) => b.addEventListener('click', () => vendorPriceList(b.dataset.vlist)));
  $$('[data-vpaid]', el).forEach((b) => b.addEventListener('click', async () => {
    const ids = D.orders.filter((o) => o.vendor_id === b.dataset.vpaid && o.vendor_paid === 'Pending' && L.inPeriod(o.order_date)).map((o) => o.id);
    if (!confirm(`Mark ${ids.length} order lines as paid to ${L.vendorName(b.dataset.vpaid)}?`)) return;
    const { error } = await L.sb.from('orders').update({ vendor_paid: 'Paid' }).in('id', ids);
    if (error) return L.toast(L.friendlyError(error), true);
    L.toast('Marked as paid'); await L.loadStoreData(); L.renderView();
  }));
}

function vendorPriceList(vid) {
  const D = S.data;
  const list = Object.values(D.curPrice).filter((x) => x.vendor_id === vid).sort((a, b) => L.productName(a.product_id).localeCompare(L.productName(b.product_id)));
  const m = modal({
    title: `${L.vendorName(vid)} – current prices`, wide: true,
    body: `<div class="table-wrap"><table><thead><tr><th>Product</th><th class="r">Price</th><th>Since</th><th></th></tr></thead><tbody>
      ${list.map((x) => `<tr><td>${esc(L.productName(x.product_id))}</td><td class="r num">${money(x.price, 2)}</td><td>${dateLabel(x.effective_from)}</td><td>${L.canWrite('vendor_prices') ? `<button type="button" class="btn sm" data-np="${x.product_id}">New price</button>` : ''}</td></tr>`).join('') || emptyRow(4, 'No prices yet.')}
    </tbody></table></div>`,
    extraLeft: L.canWrite('vendor_prices') ? `<button type="button" class="btn primary" id="vl-add">${icon('plus')}Add product price</button>` : '',
  });
  $$('[data-np]', m.root).forEach((b) => b.addEventListener('click', () => { m.close(); priceForm(b.dataset.np, vid); }));
  $('#vl-add', m.root)?.addEventListener('click', () => { m.close(); priceForm('', vid); });
}

function vendorForm(v = null) {
  const isNew = !v; v = v || { kind: 'Supplier' };
  const m = modal({
    title: isNew ? 'New vendor' : 'Edit vendor',
    body: `<div class="form-grid">
      ${field('Vendor name', inp('name', v.name, 'required'), 'span2')}
      ${field('Type', sel('kind', [['Supplier', 'Product supplier'], ['Packaging', 'Packaging'], ['Other', 'Other']], v.kind))}
      ${field('Contact person', inp('contact_person', v.contact_person))}
      ${field('Phone', inp('phone', v.phone, 'type="tel"'))}
      ${field('Email', inp('email', v.email, 'type="email"'))}
      ${field('Address', inp('address', v.address), 'span2')}
      ${field('Notes', `<textarea class="input" name="notes">${esc(v.notes || '')}</textarea>`, 'span2')}</div>`,
    extraLeft: !isNew && L.canDelete() ? `<button type="button" class="btn danger" id="vf-del">${icon('trash')}Delete</button>` : '',
    onSave: async (f) => {
      if (!f.name) { L.toast('Name is required', true); return false; }
      if (!(await L.save('vendors', { store_id: S.storeId, name: f.name, kind: f.kind, contact_person: f.contact_person || null, phone: f.phone || null, email: f.email || null, address: f.address || null, notes: f.notes || null }, v.id))) return false;
      await L.loadStoreData(); L.renderView();
    },
  });
  $('#vf-del', m.root)?.addEventListener('click', async () => { if (await L.remove('vendors', v.id, `vendor "${v.name}" and its price list`)) { m.close(); await L.loadStoreData(); L.renderView(); } });
}

// =========================================================== FINANCE
const FIN = {
  settle: { table: 'settlements', title: 'Daraz settlements', date: 'period_end', add: 'Add statement',
    cols: [['statement_no', 'Statement no.'], ['period_start', 'From', 'date'], ['period_end', 'To', 'date', true], ['amount', 'Amount received', 'money', true], ['account', 'Bank account'], ['notes', 'Notes', 'textarea']] },
  vpay: { table: 'vendor_payments', title: 'Vendor payments', date: 'pay_date', add: 'Add payment',
    cols: [['pay_date', 'Date', 'date', true], ['vendor_id', 'Paid to', 'vendor', true], ['amount', 'Amount', 'money', true], ['txn_ref', 'Transaction ID'], ['account', 'Paid from account'], ['notes', 'Notes', 'textarea']] },
  rider: { table: 'rider_payments', title: 'Rider payments', date: 'pay_date', add: 'Add rider payment',
    cols: [['pay_date', 'Date', 'date', true], ['rider_name', 'Rider'], ['parcels', 'Parcels', 'int'], ['rate_per_parcel', 'Rate', 'money'], ['amount', 'Amount', 'money', true], ['account', 'Paid from'], ['notes', 'Notes', 'textarea']] },
  ads: { table: 'ad_spend', title: 'Ad spend', date: 'month', add: 'Add month',
    cols: [['month', 'Month', 'month', true], ['platform', 'Platform'], ['amount', 'Amount spent', 'money', true], ['orders', 'Orders from ads', 'int'], ['sales', 'Sales from ads', 'money'], ['notes', 'Notes', 'textarea']] },
};
let finTab = 'settle';
function finance(el) {
  const D = S.data; const cfg = FIN[finTab];
  const rows = D[finTab].filter((r) => L.inPeriod(r[cfg.date]));
  const total = sum(rows, 'amount');
  const canW = L.canWrite(cfg.table);
  const cell = (r, [k, , t]) => {
    const v = r[k];
    if (t === 'money') return `<td class="r num">${money(v, 2)}</td>`;
    if (t === 'date') return `<td>${dateLabel(v)}</td>`;
    if (t === 'month') return `<td>${monthLabel(monthKey(v))}</td>`;
    if (t === 'vendor') return `<td>${esc(L.vendorName(v))}</td>`;
    if (t === 'int') return `<td class="r num">${v ?? ''}</td>`;
    if (t === 'textarea') return `<td class="wrap ${/duplicate|verify/i.test(v || '') ? 'warn' : 'faint'}" style="max-width:260px">${esc(v || '')}</td>`;
    return `<td>${esc(v || '')}</td>`;
  };
  const byMonth = groupBy(rows, (r) => monthKey(r[cfg.date]));
  el.innerHTML = `
    <div class="toolbar"><div class="seg">${Object.entries(FIN).map(([k, c]) => `<button data-ft="${k}" class="${finTab === k ? 'on' : ''}">${c.title}</button>`).join('')}</div><span style="flex:1"></span>
      <button class="btn" id="f-csv">${icon('dl')}Export</button>${canW ? `<button class="btn primary" id="f-add">${icon('plus')}${cfg.add}</button>` : ''}</div>
    <div class="grid kpis" style="margin-bottom:14px">
      ${kpi('Total', money(total), `${rows.length} entries · ${esc(L.periodLabel())}`, 'hero')}
      ${kpi('Monthly average', money(Object.keys(byMonth).length ? total / Object.keys(byMonth).length : 0), `${Object.keys(byMonth).length} months`)}
      ${finTab === 'rider' ? kpi('Cost per parcel', money(L.avgRiderPerParcel(), 2), 'entries with a parcel count') : ''}
      ${finTab === 'ads' ? kpi('Cost per order', money(sum(rows, 'orders') ? total / sum(rows, 'orders') : 0, 2), `${sum(rows, 'orders')} orders`) : ''}
      ${finTab === 'settle' ? kpi('Average statement', money(rows.length ? total / rows.length : 0)) : ''}
    </div>
    <div class="table-wrap cardify"><table><thead><tr>${cfg.cols.map(([, l, t]) => `<th class="${['money', 'int'].includes(t) ? 'r' : ''}">${l}</th>`).join('')}<th></th></tr></thead><tbody>
      ${rows.map((r) => `<tr>${cfg.cols.map((c) => cell(r, c)).join('')}<td>${canW ? editBtn(`data-fe="${r.id}"`) : ''}</td></tr>`).join('') || emptyRow(cfg.cols.length + 1)}
    </tbody><tfoot><tr><td colspan="${cfg.cols.findIndex((c) => c[0] === 'amount')}">Total</td><td class="r num">${money(total, 2)}</td><td colspan="${cfg.cols.length - cfg.cols.findIndex((c) => c[0] === 'amount')}"></td></tr></tfoot></table></div>
    <div class="list-cards">${rows.map((r) => `<div class="lc"><div><div class="t">${cfg.cols[0][2] === 'month' ? monthLabel(monthKey(r[cfg.date])) : dateLabel(r[cfg.date])}${r.vendor_id ? ' · ' + esc(L.vendorName(r.vendor_id)) : ''}</div><div class="s">${esc([r.statement_no, r.txn_ref, r.parcels != null ? r.parcels + ' parcels' : '', r.orders != null ? r.orders + ' orders' : '', r.account].filter(Boolean).join(' · '))}</div>${r.notes ? `<div class="s ${/duplicate|verify/i.test(r.notes) ? 'warn' : ''}">${esc(r.notes)}</div>` : ''}</div><div class="v num">${money(r.amount)}</div>${canW ? `<div class="acts"><span style="flex:1"></span>${editBtn(`data-fe="${r.id}"`)}</div>` : ''}</div>`).join('') || '<div class="card empty">No entries.</div>'}</div>`;
  $$('[data-ft]', el).forEach((b) => b.addEventListener('click', () => { finTab = b.dataset.ft; L.renderView(); }));
  $('#f-add')?.addEventListener('click', () => finForm());
  $$('[data-fe]', el).forEach((b) => b.addEventListener('click', () => finForm(D[finTab].find((r) => r.id === b.dataset.fe))));
  $('#f-csv').addEventListener('click', () => L.downloadCSV(cfg.table, rows.map((r) => Object.fromEntries(cfg.cols.map(([k, l, t]) => [l, t === 'vendor' ? L.vendorName(r[k]) : r[k]])))));
}
function finForm(r = null) {
  const cfg = FIN[finTab]; const isNew = !r; r = r || {};
  const input = ([k, l, t, req]) => {
    const rq = req ? 'required' : '';
    if (t === 'date') return field(l, inp(k, r[k] || (req ? today() : ''), `type="date" ${rq}`));
    if (t === 'month') return field(l, inp(k, (r[k] || today()).slice(0, 7), `type="month" ${rq}`));
    if (t === 'money') return field(l, inp(k, r[k], `type="number" step="0.01" ${rq}`));
    if (t === 'int') return field(l, inp(k, r[k], 'type="number" step="1" min="0"'));
    if (t === 'vendor') return field(l, sel(k, [['', 'Choose…'], ...S.data.vendors.map((v) => [v.id, v.name])], r[k]));
    if (t === 'textarea') return field(l, `<textarea class="input" name="${k}">${esc(r[k] || '')}</textarea>`, 'span2');
    return field(l, inp(k, r[k]));
  };
  const m = modal({
    title: `${isNew ? 'Add' : 'Edit'} – ${cfg.title}`,
    body: `<div class="form-grid">${cfg.cols.map(input).join('')}</div>`,
    extraLeft: !isNew && L.canDelete() ? `<button type="button" class="btn danger" id="ff-del">${icon('trash')}Delete</button>` : '',
    onSave: async (f) => {
      const row = { store_id: S.storeId };
      for (const [k, l, t, req] of cfg.cols) {
        let v = f[k];
        if (t === 'money') v = nOrNull(v); else if (t === 'int') v = v === '' ? null : parseInt(v); else if (t === 'month') v = v ? v + '-01' : null; else v = v || null;
        if (req && (v === null || v === '')) { L.toast(`${l} is required`, true); return false; }
        row[k] = v;
      }
      if (!(await L.save(cfg.table, row, r.id))) return false;
      await L.loadStoreData(); L.renderView();
    },
  });
  $('#ff-del', m.root)?.addEventListener('click', async () => { if (await L.remove(cfg.table, r.id)) { m.close(); await L.loadStoreData(); L.renderView(); } });
}

// =========================================================== P&L
function pnl(el) {
  const ledger = L.monthlyLedger().filter((r) => L.monthInPeriod(r.k));
  const T = ledger.reduce((a, r) => { for (const k in r) if (typeof r[k] === 'number') a[k] = (a[k] || 0) + r[k]; return a; }, {});
  const orders = S.data.orders.filter((o) => L.inPeriod(o.order_date));
  const econ = L.productEconomics(orders).filter((x) => x.units > 0).sort((a, b) => (b.estProfit ?? -1e12) - (a.estProfit ?? -1e12));
  el.innerHTML = `
    <div class="grid kpis">
      ${kpi('Net cash profit', `<span class="${(T.net || 0) >= 0 ? 'good' : 'bad'}">${money(T.net || 0)}</span>`, esc(L.periodLabel()), 'hero')}
      ${kpi('Received from Daraz', money(T.received || 0))}
      ${kpi('Total paid out', money(T.costs || 0))}
      ${kpi('Return on spend', pct(T.costs ? (T.net || 0) / T.costs : NaN), 'net ÷ paid out')}
    </div>
    <div class="section-title"><h3>Monthly ledger <small class="muted" style="font-weight:500">cash basis</small></h3><button class="btn sm" id="pl-csv">${icon('dl')}Export</button></div>
    <div class="table-wrap"><table><thead><tr><th>Month</th><th class="r">Daraz received</th><th class="r">Supplier</th><th class="r">Packaging</th><th class="r">Other</th><th class="r">Rider</th><th class="r">Ads</th><th class="r">Total out</th><th class="r">Net</th><th class="r">Orders cost*</th><th class="r">Units*</th></tr></thead><tbody>
      ${ledger.map((r) => `<tr><td><b>${monthLabel(r.k)}</b></td><td class="r num">${money(r.received)}</td><td class="r num">${money(r.supplier)}</td><td class="r num">${money(r.packaging)}</td><td class="r num">${money(r.otherVendor)}</td><td class="r num">${money(r.rider)}</td><td class="r num">${money(r.ads)}</td><td class="r num">${money(r.costs)}</td><td class="r num ${r.net >= 0 ? 'good' : 'bad'}"><b>${money(r.net)}</b></td><td class="r num faint">${r.lines ? money(r.cogs) : '—'}</td><td class="r num faint">${r.units || '—'}</td></tr>`).join('') || emptyRow(11)}
    </tbody><tfoot><tr><td>Total</td>${['received', 'supplier', 'packaging', 'otherVendor', 'rider', 'ads', 'costs'].map((k) => `<td class="r num">${money(T[k] || 0)}</td>`).join('')}<td class="r num ${(T.net || 0) >= 0 ? 'good' : 'bad'}">${money(T.net || 0)}</td><td class="r num">${money(T.cogs || 0)}</td><td class="r num">${T.units || 0}</td></tr></tfoot></table></div>
    <p class="hint">Cash basis: money in from Daraz (by statement end date) minus money paid out that month. *Orders cost and units come from itemised orders (by order date) and are shown for comparison only – they are already counted in supplier payments.</p>
    <div class="card" style="margin-top:14px"><h3>Monthly net profit</h3><div class="chart-box sm"><canvas id="pl-chart"></canvas></div></div>
    <div class="section-title"><h3>Profit by product <small class="muted" style="font-weight:500">estimated from sale price, category commission and fees</small></h3></div>
    <div class="table-wrap"><table><thead><tr><th>Product</th><th class="r">Units</th><th class="r">Delivered</th><th class="r">Returned</th><th class="r">Spent</th><th class="r">Est. revenue</th><th class="r">Est. profit</th><th class="r">Margin</th></tr></thead><tbody>
      ${econ.map((x) => `<tr><td>${esc(x.p.name)}<span class="sub">${esc(x.cat?.name || '')} · ${x.cat ? num(x.cat.commission_pct) + '%' : ''}</span></td><td class="r num">${x.units}</td><td class="r num">${x.deliveredUnits}</td><td class="r num">${x.returnedUnits}</td><td class="r num">${money(x.spent)}</td><td class="r num">${x.revenue ? money(x.revenue) : '<span class="faint">no sale price</span>'}</td><td class="r num ${x.estProfit == null ? 'faint' : x.estProfit >= 0 ? 'good' : 'bad'}">${x.estProfit == null ? '—' : money(x.estProfit)}</td><td class="r num">${x.estProfit != null && x.revenue ? pct(x.estProfit / x.revenue) : '—'}</td></tr>`).join('') || emptyRow(8)}
    </tbody></table></div>`;
  L.countUp(el);
  const c = L.chartColors();
  L.makeChart($('#pl-chart'), { type: 'bar', data: { labels: ledger.map((r) => monthLabel(r.k)), datasets: [{ label: 'Net', data: ledger.map((r) => r.net), backgroundColor: ledger.map((r) => (r.net >= 0 ? c.good : c.bad)), borderRadius: 6 }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (x) => money(x.raw) } } }, scales: { x: { grid: { display: false } } } } });
  $('#pl-csv').addEventListener('click', () => L.downloadCSV('profit-and-loss', ledger.map((r) => ({ month: monthLabel(r.k), daraz_received: r.received.toFixed(2), supplier: r.supplier.toFixed(2), packaging: r.packaging, other: r.otherVendor, rider: r.rider, ads: r.ads.toFixed(2), total_out: r.costs.toFixed(2), net: r.net.toFixed(2), orders_cost: r.cogs.toFixed(2), units: r.units }))));
}

// =========================================================== CALCULATOR
// Daraz FBM / FBD profit calculator – 2026 fee rules:
// commission + 2.25% payment fee + handling (drop-off by price / pickup by weight / FBD pick & pack Rs 60),
// provincial VAT on Daraz service fees (commission, payment fee, shipping, handling, FSM),
// 2% sales tax + 2% withholding tax on the selling price, optional Voucher Max and Free Shipping Max.
// Shipping is paid by the buyer, so only its VAT is a seller cost.
const DZ = {
  paymentPct: 2.25, salesTaxPct: 2, whtPct: 2, vmPct: 3, vmCap: 5000, fsmPct: 6, fsmMin: 30, fsmMaxInclVat: 200, fbdPickPack: 60, bulkyKg: 8,
  vat: { Punjab: 16, Sindh: 15, Balochistan: 15, KPK: 15 },
  tiers: ['Karachi', 'Lahore', 'Tier 2 city', 'Tier 3 city'],
  zoneOf: [[1, 2, 3, 4], [2, 1, 3, 4], [3, 3, 4, 5], [3, 3, 4, 5]], // [your city][buyer city]
  zoneText: { 1: 'Same city (Tier 1)', 2: 'Tier 1 ↔ Tier 1, e.g. Karachi ↔ Lahore', 3: 'Tier 2/3 → Tier 1, or Tier 1 → Tier 2', 4: 'Tier 2/3 → Tier 2, or Tier 1 → Tier 3', 5: 'Tier 2/3 → Tier 3' },
  d2d: { 1: [145, 210, 245, 275, 335], 2: [170, 280, 360, 415, 515], 3: [195, 310, 450, 545, 695], 4: [220, 345, 475, 565, 720], 5: [300, 380, 520, 590, 765] },
  cp: { 1: [35, 100, 110, 135, 220], 2: [40, 160, 195, 240, 395], 3: [60, 175, 305, 385, 540], 4: [105, 190, 315, 410, 560], 5: [140, 200, 340, 420, 585] },
  bulky: [[9, [560, 560, 655, 770, 1050, 1405]], [10, [700, 700, 815, 965, 1315, 1765]], [18, [840, 840, 980, 1165, 1580, 2135]], [25, [1140, 1140, 1350, 1605, 2180, 2965]], [35, [1660, 1660, 1960, 2345, 3200, 4355]], [55, [2065, 2065, 2445, 2920, 4010, 5455]], [90, [3570, 3570, 4230, 5050, 6935, 9445]], [120, [4055, 4575, 5430, 6480, 8910, 12150]], [150, [4055, 5280, 6275, 7490, 10285, 14035]], [180, [4055, 6725, 7985, 9535, 13110, 17885]], [210, [4055, 8080, 9595, 11480, 15765, 21515]], [240, [4055, 9280, 11025, 13175, 18115, 24715]], [270, [4055, 10400, 12355, 14775, 20310, 27710]], [300, [4055, 11560, 13730, 16425, 22580, 30810]], [330, [11570, 12805, 15210, 18185, 25005, 34120]], [360, [11570, 14080, 16725, 20010, 27505, 37540]], [390, [11570, 14680, 17445, 20855, 28685, 39135]], [420, [11570, 16405, 19490, 23305, 32050, 43740]], [Infinity, [11570, 28080, 33380, 39910, 54895, 74925]]],
};
function dzShipping(kg, delivery, zone, level) {
  if (kg >= DZ.bulkyKg) return DZ.bulky.find(([max]) => kg <= max)[1]['ABCDEF'.indexOf(level)] || 0;
  const i = kg <= 1 ? 0 : kg <= 2 ? 1 : kg <= 3 ? 2 : kg <= 5 ? 3 : 4;
  return (delivery === 'CP' ? DZ.cp : DZ.d2d)[zone]?.[i] || 0;
}
function dzCalc(mode, x, priceOverride) {
  const price = priceOverride ?? num(x.price); const kg = num(x.grams) / 1000; const vat = DZ.vat[x.province] ?? 16;
  const commission = price * num(x.commission) / 100;
  const paymentFee = price * num(x.paymentPct) / 100;
  const shipping = dzShipping(kg, x.delivery, num(x.zone), x.level);
  let handling, storage = 0, handlingLabel;
  if (mode === 'FBD') { handling = DZ.fbdPickPack; storage = num(x.storage); handlingLabel = 'Pick & pack fee (FBD)'; }
  else if (x.handling === 'pickup') { handling = kg < 3 ? 30 : kg < 8 ? 70 : kg < 35 ? 100 : 200; handlingLabel = 'Pickup service fee (by weight)'; }
  else { handling = price <= 500 ? 10 : price <= 1000 ? 15 : price <= 2000 ? 20 : 60; handlingLabel = 'Item handling fee (drop-off)'; }
  const vm = x.vm ? Math.min(DZ.vmCap, price * DZ.vmPct / 100) : 0;
  const fsm = x.fsm ? Math.min(DZ.fsmMaxInclVat / (1 + vat / 100), Math.max(DZ.fsmMin, price * DZ.fsmPct / 100)) : 0;
  const vatAmt = vat * (commission + paymentFee + shipping + handling + fsm) / 100;
  const salesTax = price * DZ.salesTaxPct / 100; const wht = price * DZ.whtPct / 100;
  const penalties = num(x.penalties); const cost = num(x.cost); const extra = num(x.extra);
  const deductions = commission + paymentFee + handling + storage + vatAmt + salesTax + wht + vm + fsm + penalties;
  const total = deductions + cost + extra; const profit = price - total;
  return { mode, price, vat, kg, commission, paymentFee, shipping, handling, handlingLabel, storage, vm, fsm, vatAmt, salesTax, wht, penalties, cost, extra, deductions, payout: price - deductions, total, profit, margin: price ? profit / price : 0, roi: cost ? profit / cost : 0 };
}
// lowest price that gives at least this margin (fees step with price, so search instead of a formula)
function dzPriceFor(mode, x, margin) {
  const ok = (p) => { const r = dzCalc(mode, x, p); return r.profit >= margin * p; };
  let hi = Math.max(100, num(x.cost) + num(x.extra) + 500);
  for (let i = 0; i < 40 && !ok(hi); i++) hi *= 2;
  if (!ok(hi)) return NaN;
  let lo = 0;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
  return Math.ceil(hi);
}

let calcUI = (() => { try { return JSON.parse(localStorage.getItem('ledger.calc2')) || {}; } catch { return {}; } })();
function calculator(el) {
  const D = S.data;
  const c = Object.assign({ productId: '', price: '', cost: '', categoryId: '', commission: 10, paymentPct: DZ.paymentPct, province: 'Punjab', grams: 500, handling: 'dropoff', delivery: 'D2D', from: 0, to: 1, zone: 2, level: 'A', extra: '', penalties: '', storage: '', vm: false, fsm: false }, calcUI);
  const pp = D.productById[c.productId];
  if (pp && !c.price) { c.price = pp.sale_price || ''; c.cost = L.currentCost(pp.id) ?? ''; if (pp.category_id) { c.categoryId = pp.category_id; c.commission = num(D.catById[pp.category_id]?.commission_pct); } }
  const opt = (name, list, v) => sel(name, list, String(v));
  el.innerHTML = `<div class="hero-head"><div><div class="eyebrow">Daraz fees 2026 · FBM vs FBD</div><h1 style="margin:4px 0 2px">Profit calculator</h1>
    <p class="faint" style="margin:0">Price daalein – Daraz ki har katoti (commission, payment fee, handling, VAT, sales tax, withholding tax, VM/FSM) FBM aur FBD dono ke liye saath saath.</p></div></div>
  <div class="calc" style="margin-top:12px">
    <div class="card"><form id="calc-f" class="grid" style="gap:12px" autocomplete="off">
      ${field('Product (optional – fills price, cost, category)', opt('productId', [['', '— custom —'], ...D.products.map((p) => [p.id, p.name])], c.productId))}
      <div class="form-grid">
        ${field('Selling price (Rs)', inp('price', c.price, 'type="number" step="1" min="0" inputmode="decimal" placeholder="e.g. 1500"'))}
        ${field('Purchasing price (Rs)', inp('cost', c.cost, 'type="number" step="0.01" min="0" inputmode="decimal"'))}
      </div>
      <div class="form-grid">
        ${field('Category', opt('categoryId', [['', 'Custom %'], ...S.categories.map((k) => [k.id, `${k.name} · ${num(k.commission_pct)}%`])], c.categoryId))}
        ${field('Commission %', `<div style="display:flex;gap:6px">${inp('commission', c.commission, 'type="number" step="0.01" min="0"')}<button type="button" class="btn" id="calc-rc" title="Search the Daraz rate card">Rate card</button></div>`)}
        ${field('Payment fee %', inp('paymentPct', c.paymentPct, 'type="number" step="0.01" min="0"'))}
        ${field('Province (VAT on fees)', opt('province', Object.entries(DZ.vat).map(([k, v]) => [k, `${k} (${v}%)`]), c.province))}
      </div>
      <div class="form-grid">
        ${field('Weight (grams)', inp('grams', c.grams, 'type="number" step="1" min="0" inputmode="numeric"'))}
        ${field('FBM handling', opt('handling', [['dropoff', 'Drop-off (fee by price)'], ['pickup', 'Pickup (fee by weight)']], c.handling))}
        ${field('Delivery type', opt('delivery', [['D2D', 'Door-to-door'], ['CP', 'Collection point']], c.delivery))}
        ${field('Bulky level (8 kg+)', opt('level', 'ABCDEF'.split('').map((l) => [l, 'Level ' + l]), c.level))}
        ${field('Your city', opt('from', DZ.tiers.map((t, i) => [i, t]), c.from))}
        ${field('Buyer city', opt('to', DZ.tiers.map((t, i) => [i, t]), c.to))}
      </div>
      <div class="hint" id="calc-zone"></div>
      <div class="form-grid">
        ${field('Extra charges (packaging, ads, rider)', inp('extra', c.extra, 'type="number" step="1" min="0" placeholder="0"'))}
        ${field('Penalties', inp('penalties', c.penalties, 'type="number" step="1" min="0" placeholder="0"'))}
        ${field('FBD storage fee / unit', inp('storage', c.storage, 'type="number" step="1" min="0" placeholder="0"'))}
        <div></div>
        <label class="check"><input type="checkbox" name="vm" ${c.vm ? 'checked' : ''}> Voucher Max (3%, max Rs 5,000)</label>
        <label class="check"><input type="checkbox" name="fsm" ${c.fsm ? 'checked' : ''}> Free Shipping Max (6%, Rs 30–200)</label>
      </div>
    </form></div>
    <div id="calc-out"></div></div>
    <p class="hint" style="margin-top:12px">Rates: Daraz 2026 fee rules (payment fee 2.25%; drop-off handling Rs 10/15/20/60 by price; pickup Rs 30/70/100/200 by weight; FBD pick &amp; pack Rs 60; VAT 16% Punjab, 15% Sindh/KPK/Balochistan on Daraz fees; 2% sales tax + 2% withholding tax). Shipping is paid by the buyer, so only its VAT is your cost. Always confirm with your Seller Center statement.</p>`;
  const f = $('#calc-f');
  const read = () => {
    const x = {}; for (const k of Object.keys(c)) { const i = f.elements[k]; if (i) x[k] = i.type === 'checkbox' ? i.checked : i.value; }
    x.zone = DZ.zoneOf[num(x.from)][num(x.to)];
    return x;
  };
  const row = (label, v, cls = 'bad', sign = '−') => `<div class="brow"><span>${label}</span><span class="num ${cls}">${sign}${money(v, 2)}</span></div>`;
  const run = () => {
    const x = read(); calcUI = x; localStorage.setItem('ledger.calc2', JSON.stringify(x));
    const kg = num(x.grams) / 1000;
    $('#calc-zone').innerHTML = `Zone <b>${x.zone}</b> – ${esc(DZ.zoneText[x.zone])}${kg >= DZ.bulkyKg ? ` · <b>bulky</b> (8 kg+), level ${esc(x.level)}` : ''} · shipping on rate card <b>${money(dzShipping(kg, x.delivery, x.zone, x.level))}</b> (paid by buyer)`;
    if (!num(x.price)) { $('#calc-out').innerHTML = '<div class="card empty">Selling price daalein – FBM aur FBD ka profit saath saath dikhay ga.</div>'; return; }
    const a = dzCalc('FBM', x), b = dzCalc('FBD', x);
    const better = Math.abs(a.profit - b.profit) < 0.005 ? '' : a.profit > b.profit ? 'FBM' : 'FBD';
    const col = (r) => {
      const be = dzPriceFor(r.mode, x, 0), p20 = dzPriceFor(r.mode, x, 0.2);
      return `<div class="card ${better === r.mode ? 'kpi hero' : ''}"><h3>${r.mode === 'FBM' ? 'FBM · Fulfilled by Merchant' : 'FBD · Fulfilled by Daraz'} ${better === r.mode ? '<span class="pill Delivered">more profit</span>' : ''}</h3>
      <div class="big-profit num ${r.profit >= 0 ? 'good' : 'bad'}">${money(r.profit, 2)}</div>
      <div class="muted" style="margin-bottom:10px">profit per unit · margin <b>${pct(r.margin)}</b> · ROI <b>${r.cost ? pct(r.roi) : '—'}</b></div>
      <div class="brow"><span>Selling price</span><span class="num">${money(r.price, 2)}</span></div>
      ${row(`Daraz commission (${num(x.commission)}%)`, r.commission)}
      ${row(`Payment fee (${num(x.paymentPct)}%)`, r.paymentFee)}
      ${row(esc(r.handlingLabel), r.handling)}
      ${row(`VAT ${r.vat}% on Daraz fees`, r.vatAmt)}
      ${row('Sales tax (2%)', r.salesTax)}
      ${row('Withholding tax (2%)', r.wht)}
      ${r.fsm ? row('Free Shipping Max', r.fsm) : ''}${r.vm ? row('Voucher Max', r.vm) : ''}
      ${r.penalties ? row('Penalties', r.penalties) : ''}${r.storage ? row('Storage fee', r.storage) : ''}
      <div class="brow faint"><span>Shipping ${money(r.shipping)} – paid by buyer</span><span class="num">only VAT counted</span></div>
      <div class="brow total"><span>Daraz deducts</span><span class="num bad">−${money(r.deductions, 2)}</span></div>
      <div class="brow total"><span>Payout from Daraz</span><span class="num">${money(r.payout, 2)}</span></div>
      ${row('Purchasing price', r.cost)}${r.extra ? row('Extra charges', r.extra) : ''}
      <div class="brow total"><span>Net profit</span><span class="num ${r.profit >= 0 ? 'good' : 'bad'}">${money(r.profit, 2)}</span></div>
      <div class="hint">Break-even price <b>${isNaN(be) ? '—' : money(be)}</b> · for 20% margin sell at <b>${isNaN(p20) ? '—' : money(p20)}</b></div></div>`;
    };
    $('#calc-out').innerHTML = `<div class="breakdown">${col(a)}${col(b)}</div>`;
  };
  f.productId.addEventListener('change', () => {
    const p = D.productById[f.productId.value];
    if (p) {
      f.price.value = p.sale_price || ''; f.cost.value = L.currentCost(p.id) ?? '';
      f.categoryId.value = p.category_id || ''; if (p.category_id) f.commission.value = num(D.catById[p.category_id]?.commission_pct);
    }
    run();
  });
  f.categoryId.addEventListener('change', () => { if (f.categoryId.value) f.commission.value = num(D.catById[f.categoryId.value]?.commission_pct); run(); });
  f.commission.addEventListener('input', () => { f.categoryId.value = ''; });
  $('#calc-rc').addEventListener('click', () => rateCardPicker((r) => { f.commission.value = r[3]; f.categoryId.value = ''; run(); }));
  f.addEventListener('input', run); f.addEventListener('change', run);
  run();
}

// =========================================================== SETTINGS
let setTab = 'store';
function settingsView(el) {
  const tabs = [['store', 'Store & fees'], ['categories', 'Categories & commission'], ...(L.isAdmin() ? [['users', 'Users & access'], ['stores', 'All stores'], ['sheets', 'Google Sheets']] : [])];
  el.innerHTML = `<div class="toolbar"><div class="seg">${tabs.map(([k, l]) => `<button data-st="${k}" class="${setTab === k ? 'on' : ''}">${l}</button>`).join('')}</div></div><div id="set-body"></div>`;
  $$('[data-st]', el).forEach((b) => b.addEventListener('click', () => { setTab = b.dataset.st; L.renderView(); }));
  const body = $('#set-body');
  ({ store: storeSettings, categories: categoriesView, users: usersView, stores: storesView, sheets: sheetsView }[setTab] || storeSettings)(body);
}

function storeSettings(el) {
  const st = L.store(); const s = L.settings();
  const canEdit = L.isAdmin() || L.role() === 'manager';
  const f = (k, l, step = '1', hint = '') => field(l, inp(k, s[k], `type="number" step="${step}" ${canEdit ? '' : 'disabled'}`) + (hint ? `<span class="hint">${hint}</span>` : ''));
  el.innerHTML = `<form id="st-f" class="grid cols-2">
    <div class="card"><h3>Store details</h3><div class="grid" style="gap:12px">
      ${field('Store name', inp('name', st.name, canEdit ? 'required' : 'disabled'))}
      ${field('Address', inp('address', st.address, canEdit ? '' : 'disabled'))}
      ${field('Phone', inp('phone', st.phone, canEdit ? '' : 'disabled'))}
      ${field('Daraz seller ID', inp('seller_id', st.seller_id, canEdit ? '' : 'disabled'))}</div></div>
    <div class="card"><h3>Daraz fees for this store</h3><div class="form-grid">
      ${f('payment_fee_pct', 'Payment fee %', '0.01', 'Charged on every order')}
      ${f('tax_on_fees_pct', 'Sales tax on fees %', '0.01', 'Sindh 15%, Punjab 16%')}
      ${f('wht_cod_pct', 'Income tax withheld – COD %', '0.01')}
      ${f('wht_online_pct', 'Income tax withheld – online %', '0.01')}
      ${f('fbm_shipping_fee', 'FBM shipping fee (Rs)', '1', 'From your Seller Center rate card')}
      ${f('fbm_handling_fee', 'FBM handling fee (Rs)')}
      ${f('fbd_pick_pack_fee', 'FBD pick & pack (Rs)')}
      ${f('fbd_storage_fee', 'FBD storage per unit (Rs)')}
      ${f('fbd_inbound_fee', 'FBD inbound per unit (Rs)')}
      ${f('packaging_cost', 'Packaging per order (Rs)', '1', 'Your 2026 Gentlook spend ÷ units ≈ Rs 36')}
      ${f('other_fee_pct', 'Other % fees (vouchers, free shipping programs)', '0.01')}
    </div></div>
    ${canEdit ? '<div><button class="btn primary">Save store settings</button></div>' : ''}</form>`;
  $('#st-f').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const settings = {}; for (const k of Object.keys(L.DEFAULT_SETTINGS)) settings[k] = num(fd[k]);
    const { error } = await L.sb.from('stores').update({ name: fd.name, address: fd.address || null, phone: fd.phone || null, seller_id: fd.seller_id || null, settings }).eq('id', S.storeId);
    if (error) return L.toast(L.friendlyError(error), true);
    Object.assign(L.store(), { name: fd.name, address: fd.address, phone: fd.phone, seller_id: fd.seller_id, settings });
    L.toast('Store settings saved'); L.renderShell(); L.renderView();
  });
}

// Searchable Daraz commission reference; onPick(row, version) when a rate is chosen.
function rateCardPicker(onPick) {
  const cards = window.DARAZ_RATECARD || [];
  const m = modal({
    title: 'Daraz commission rate card',
    body: `<p class="hint" style="margin:0 0 10px">Search a Daraz category. Newer rates (1 Jun 2026) are listed first; the full 2021 table fills the gaps. Always confirm in Seller Center › Finance.</p>
      <input class="input" id="rc-q" placeholder="e.g. pen, pillow, car, medical, bags…" autocomplete="off">
      <div id="rc-list" style="margin-top:10px;max-height:55vh;overflow:auto"></div>`,
  });
  const list = $('#rc-list', m.root);
  const draw = () => {
    const words = $('#rc-q', m.root).value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let html = '';
    cards.forEach((v, vi) => {
      const rows = v.rows.map((r, ri) => [r, ri]).filter(([r]) => words.every((w) => r.slice(0, 3).join(' ').toLowerCase().includes(w)));
      if (!rows.length) return;
      html += `<div class="eyebrow" style="margin:12px 0 6px">${esc(v.label)} · ${rows.length}</div>`;
      html += rows.slice(0, 120).map(([r, ri]) => `<button type="button" class="rc-row" data-rc="${vi}:${ri}" style="width:100%;text-align:left;display:flex;gap:10px;align-items:center;padding:9px 10px;border:1px solid var(--line);border-radius:10px;background:var(--card);color:var(--text);margin-bottom:6px;cursor:${onPick ? 'pointer' : 'default'}">
        <span style="flex:1;min-width:0"><b>${esc(r[0])}</b><span class="faint"> › ${esc(rcPath(r).split(' › ').slice(1).join(' › '))}</span></span>
        <b class="num">${num(r[3]).toFixed(2)}%</b></button>`).join('');
    });
    list.innerHTML = html || '<div class="empty faint">No match. Try a broader word.</div>';
    if (onPick) $$('[data-rc]', list).forEach((b) => b.addEventListener('click', () => { const [vi, ri] = b.dataset.rc.split(':').map(Number); m.close(); onPick(cards[vi].rows[ri], cards[vi]); }));
  };
  $('#rc-q', m.root).addEventListener('input', draw);
  draw();
  setTimeout(() => $('#rc-q', m.root)?.focus(), 50);
}
const rcPath = (r) => [r[0], r[1], r[2]].filter((x, i, a) => x && a.indexOf(x) === i).join(' › ');
const RC_SOURCE = { 2026: 'Daraz rate card eff. 1 Jun 2026', 2021: 'Daraz commission table (Jan 2021)' };

function categoriesView(el) {
  const canEdit = L.isAdmin() || L.role() === 'manager';
  const used = groupBy(S.data.products, (p) => p.category_id || '');
  el.innerHTML = `<p class="hint" style="margin:0 0 12px">Commission is set per category and applies to every product in it, in every store. Each rate shows the Daraz category it was matched to and where the rate came from. Use <b>Daraz rate card</b> to look up any category, and update a rate here when your Seller Center commission sheet changes.</p>
    <div class="toolbar">${canEdit ? `<button class="btn primary" id="cat-add">${icon('plus')}New category</button>` : ''}<button class="btn" id="cat-rc">${icon('calc')}Daraz rate card</button></div>
    <div class="table-wrap"><table><thead><tr><th>Category</th><th class="r">Commission %</th><th>Matched Daraz category</th><th>Products</th><th></th></tr></thead><tbody>
    ${S.categories.map((c) => `<tr><td><b>${esc(c.name)}</b></td><td class="r num"><b>${num(c.commission_pct).toFixed(2)}%</b></td><td class="wrap">${esc(c.daraz_ref || '—')}<div class="faint" style="font-size:12px">${esc(c.rate_source || c.notes || '')}${c.rate_updated ? ' · set ' + esc(dateLabel(c.rate_updated)) : ''}</div></td><td class="wrap faint">${(used[c.id] || []).map((p) => esc(p.name)).join(', ') || '—'}</td><td>${canEdit ? editBtn(`data-ce="${c.id}"`) : ''}</td></tr>`).join('')}
    </tbody></table></div>`;
  const form = (c = {}) => {
    const m = modal({
      title: c.id ? 'Edit category' : 'New category',
      body: `<div class="form-grid">${field('Name', inp('name', c.name, 'required'), 'span2')}
        ${field('Commission %', inp('commission_pct', c.commission_pct ?? 10, 'type="number" step="0.01" min="0" max="100" required'))}
        ${field('Rate source', inp('rate_source', c.rate_source || 'My Seller Center'))}
        ${field('Matched Daraz category', `<div style="display:flex;gap:6px">${inp('daraz_ref', c.daraz_ref)}<button type="button" class="btn" id="cf-rc">Pick</button></div>`, 'span2')}
        ${field('Notes', inp('notes', c.notes), 'span2')}</div>`,
      extraLeft: c.id && L.canDelete() ? `<button type="button" class="btn danger" id="cd">${icon('trash')}Delete</button>` : '',
      onSave: async (f) => {
        if (!f.name) { L.toast('Name is required', true); return false; }
        const changed = !c.id || num(f.commission_pct) !== num(c.commission_pct) || (f.daraz_ref || null) !== (c.daraz_ref || null);
        const row = { name: f.name, commission_pct: num(f.commission_pct), notes: f.notes || null, daraz_ref: f.daraz_ref || null, rate_source: f.rate_source || null };
        if (changed) row.rate_updated = today();
        if (!(await L.save('categories', row, c.id))) return false;
        await L.refresh();
      },
    });
    $('#cf-rc', m.root).addEventListener('click', () => rateCardPicker((r, v) => {
      $('[name=commission_pct]', m.root).value = r[3];
      $('[name=daraz_ref]', m.root).value = rcPath(r);
      $('[name=rate_source]', m.root).value = RC_SOURCE[v.key] || v.label;
    }));
    $('#cd', m.root)?.addEventListener('click', async () => { if (await L.remove('categories', c.id, `category "${c.name}"`)) { m.close(); await L.refresh(); } });
  };
  $('#cat-add')?.addEventListener('click', () => form());
  $('#cat-rc').addEventListener('click', () => rateCardPicker(null));
  $$('[data-ce]', el).forEach((b) => b.addEventListener('click', () => form(S.categories.find((c) => c.id === b.dataset.ce))));
}

const ROLE_HELP = {
  admin: 'Everything, in every store. Manages users and stores.',
  manager: 'Full access to the stores you assign, including finance and deleting.',
  staff: 'Adds and edits orders, products, vendors and prices. Cannot delete. Finance only if ticked.',
  viewer: 'Read-only. Finance only if ticked.',
};
function genPassword() {
  const a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint32Array(10)), (n) => a[n % a.length]).join('');
}
async function adminUsers(body) {
  const { data, error } = await L.sb.functions.invoke('admin-users', { body });
  if (error) {
    let msg = error.message;
    try { msg = (await error.context.json()).error || msg; } catch (_) { /* keep message */ }
    L.toast(msg, true); return null;
  }
  return data;
}
async function usersView(el) {
  el.innerHTML = `<div class="grid cols-2">${'<div class="card sk" style="height:170px"></div>'.repeat(2)}</div>`;
  const [profiles, members] = await Promise.all([L.fetchAll('profiles', (q) => q.order('created_at')), L.fetchAll('store_members')]);
  if (!el.isConnected || setTab !== 'users') return; // user switched tab while loading
  const mem = groupBy(members, (m) => m.user_id);
  el.innerHTML = `<div class="toolbar"><button class="btn primary" id="u-add">${icon('plus')}Add user</button></div>
    <p class="hint" style="margin:0 0 12px"><b>Add user</b> creates a ready-to-use login (no email needed) – share the email and password with the person. People can also sign up on the login screen; they appear here as <b>pending</b> until you activate them. The database enforces every limit, so a user cannot get around it.</p>
    <div class="grid cols-2">${profiles.map((p) => `<div class="card">
      <h3>${esc(p.full_name || p.email)} ${p.active ? `<span class="pill Delivered">active</span>` : `<span class="pill Pending">pending</span>`}</h3>
      <div class="muted" style="font-size:13px;margin:-6px 0 10px">${esc(p.email)}</div>
      <div class="brow"><span>Role</span><b>${esc(p.role)}</b></div>
      <div class="brow"><span>Access</span><span>${!['admin', 'manager'].includes(p.role) && p.perms?.purchases_only ? '<b>Purchases only</b>' : ['admin', 'manager'].includes(p.role) || p.perms?.finance ? 'Finance visible' : 'Finance hidden'}</span></div>
      <div class="brow"><span>Stores</span><span class="wrap" style="text-align:right">${p.role === 'admin' ? 'All stores' : (mem[p.id] || []).map((m) => esc(S.stores.find((s) => s.id === m.store_id)?.name || '?')).join(', ') || 'None'}</span></div>
      ${p.id !== S.profile.id ? `<div class="chip-row" style="margin-top:10px"><button class="btn sm" data-ue="${p.id}">${icon('edit')}Edit access</button><button class="btn sm" data-upw="${p.id}">Set password</button></div>` : '<div class="hint" style="margin-top:8px">This is you.</div>'}
    </div>`).join('')}</div>`;
  $('#u-add', el).addEventListener('click', () => {
    const m = modal({
      title: 'Add user',
      body: `<div class="form-grid">
        ${field('Full name', inp('full_name', '', 'required'), 'span2')}
        ${field('Email (their login)', inp('email', '', 'type="email" required autocomplete="off"'))}
        ${field('Password (min 6 characters)', inp('password', genPassword(), 'required autocomplete="off"'))}
        ${field('Role', sel('role', Object.keys(ROLE_HELP).map((r) => [r, r[0].toUpperCase() + r.slice(1)]), 'staff'))}
        <label class="check" style="align-self:end"><input type="checkbox" name="finance"> Can see finance</label>
        <label class="check span2"><input type="checkbox" name="purchases_only"> <b>Purchases only</b> – sirf Purchases aur Price list dikhay (staff ya viewer ke liye)</label>
        <div class="hint span2" id="rh">${esc(ROLE_HELP.staff)}</div>
        <div class="span2 field" style="font-size:13px;color:var(--muted);font-weight:600">Stores</div>
        ${S.stores.map((s) => `<label class="check"><input type="checkbox" name="store_${s.id}" ${s.id === S.storeId ? 'checked' : ''}> ${esc(s.name)}</label>`).join('')}
      </div>`,
      saveText: 'Create user',
      onSave: async (f) => {
        const r = await adminUsers({ action: 'create', email: f.email, password: f.password, full_name: f.full_name, role: f.role, finance: f.finance, stores: S.stores.filter((s) => f['store_' + s.id]).map((s) => s.id) });
        if (!r) return false;
        if (f.purchases_only) {
          const { data: np } = await L.sb.from('profiles').select('id,perms').eq('email', f.email.trim().toLowerCase()).maybeSingle();
          if (np) await L.sb.from('profiles').update({ perms: { ...(np.perms || {}), purchases_only: true, finance: false } }).eq('id', np.id);
        }
        L.toast(`User created – share the login: ${f.email}`); usersView(el);
      },
    });
    m.form.role.addEventListener('change', (e) => ($('#rh', m.root).textContent = ROLE_HELP[e.target.value]));
  });
  $$('[data-upw]', el).forEach((b) => b.addEventListener('click', () => {
    const p = profiles.find((x) => x.id === b.dataset.upw);
    modal({
      title: `New password – ${p.full_name || p.email}`,
      body: field('New password (min 6 characters)', inp('password', genPassword(), 'required autocomplete="off"')) + '<p class="hint">Copy it before saving and share it with the user.</p>',
      onSave: async (f) => { const r = await adminUsers({ action: 'set_password', user_id: p.id, password: f.password }); if (!r) return false; L.toast('Password changed'); },
    });
  }));
  $$('[data-ue]', el).forEach((b) => b.addEventListener('click', () => {
    const p = profiles.find((x) => x.id === b.dataset.ue);
    const mine = new Set((mem[p.id] || []).map((m) => m.store_id));
    const m = modal({
      title: `Access – ${p.full_name || p.email}`,
      body: `<div class="grid" style="gap:12px">
        ${field('Role', sel('role', Object.keys(ROLE_HELP).map((r) => [r, r[0].toUpperCase() + r.slice(1)]), p.role))}
        <div class="hint" id="rh">${esc(ROLE_HELP[p.role])}</div>
        <label class="check"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}> Account active (can sign in and see data)</label>
        <label class="check"><input type="checkbox" name="finance" ${p.perms?.finance ? 'checked' : ''}> Can see finance (settlements, payments, ads, P&amp;L) – staff &amp; viewers</label>
        <label class="check"><input type="checkbox" name="purchases_only" ${p.perms?.purchases_only ? 'checked' : ''}> <b>Purchases only</b> – sirf Purchases aur Price list (staff &amp; viewers)</label>
        <div class="field" style="font-size:13px;color:var(--muted);font-weight:600">Stores this user can access</div>
        ${S.stores.map((s) => `<label class="check"><input type="checkbox" name="store_${s.id}" ${mine.has(s.id) ? 'checked' : ''}> ${esc(s.name)}</label>`).join('')}
      </div>`,
      extraLeft: `<button type="button" class="btn danger" id="ud">${icon('trash')}Remove user</button>`,
      onSave: async (f) => {
        const { error } = await L.sb.from('profiles').update({ role: f.role, active: f.active, perms: { ...(p.perms || {}), finance: f.finance && !f.purchases_only, purchases_only: !!f.purchases_only } }).eq('id', p.id);
        if (error) { L.toast(L.friendlyError(error), true); return false; }
        const want = S.stores.filter((s) => f['store_' + s.id]).map((s) => s.id);
        const add = want.filter((id) => !mine.has(id)).map((store_id) => ({ store_id, user_id: p.id }));
        const del = [...mine].filter((id) => !want.includes(id));
        if (add.length) { const r = await L.sb.from('store_members').insert(add); if (r.error) L.toast(L.friendlyError(r.error), true); }
        if (del.length) { const r = await L.sb.from('store_members').delete().eq('user_id', p.id).in('store_id', del); if (r.error) L.toast(L.friendlyError(r.error), true); }
        L.toast('Access updated'); usersView(el);
      },
    });
    m.form.role.addEventListener('change', (e) => ($('#rh', m.root).textContent = ROLE_HELP[e.target.value]));
    $('#ud', m.root).addEventListener('click', async () => {
      if (!confirm(`Delete the account ${p.email}? They will not be able to sign in again.`)) return;
      const r = await adminUsers({ action: 'delete', user_id: p.id });
      if (!r) return;
      m.close(); L.toast('User removed'); usersView(el);
    });
  }));
}

function storesView(el) {
  el.innerHTML = `<div class="toolbar"><button class="btn primary" id="sn">${icon('plus')}New store</button></div>
    <div class="grid cols-2">${S.stores.map((s) => `<div class="card"><h3>${esc(s.name)} ${s.id === S.storeId ? '<span class="pill Delivered">open</span>' : ''}</h3>
      <div class="muted" style="font-size:13px">${esc([s.address, s.phone, s.seller_id && 'Seller ' + s.seller_id].filter(Boolean).join(' · ') || 'No details')}</div>
      <div class="chip-row" style="margin-top:10px"><button class="btn sm" data-se="${s.id}">${icon('edit')}Edit name &amp; details</button>${s.id !== S.storeId ? `<button class="btn sm" data-sw="${s.id}">Switch to this store</button>` : ''}<button class="btn sm danger" data-sd="${s.id}">${icon('trash')}Delete</button></div></div>`).join('')}</div>`;
  $('#sn').addEventListener('click', () => storeForm());
  $$('[data-se]', el).forEach((b) => b.addEventListener('click', () => storeEdit(b.dataset.se)));
  $$('[data-sw]', el).forEach((b) => b.addEventListener('click', async () => { S.storeId = b.dataset.sw; localStorage.setItem('ledger.store', S.storeId); await L.refresh(); }));
  $$('[data-sd]', el).forEach((b) => b.addEventListener('click', async () => {
    const s = S.stores.find((x) => x.id === b.dataset.sd);
    const typed = prompt(`This permanently deletes "${s.name}" and ALL its orders, products, vendors and finance records.\n\nType the store name to confirm:`);
    if (typed !== s.name) return typed !== null && L.toast('Name did not match – nothing deleted', true);
    const { error } = await L.sb.from('stores').delete().eq('id', s.id);
    if (error) return L.toast(L.friendlyError(error), true);
    L.toast('Store deleted'); await L.boot();
  }));
}

function storeEdit(id) {
  const st = S.stores.find((x) => x.id === id); if (!st) return;
  modal({
    title: 'Edit store',
    body: `<div class="form-grid">
      ${field('Store name', inp('name', st.name, 'required maxlength="80"'), 'span2')}
      ${field('Address', inp('address', st.address), 'span2')}
      ${field('Phone', inp('phone', st.phone, 'type="tel"'))}
      ${field('Daraz seller ID', inp('seller_id', st.seller_id))}
      <p class="hint span2">The name shows in the store switcher, the sidebar and on every screen. Fees are under Settings → Store & fees.</p></div>`,
    onSave: async (f) => {
      if (!f.name) { L.toast('Store name is required', true); return false; }
      const row = { name: f.name, address: f.address || null, phone: f.phone || null, seller_id: f.seller_id || null };
      const { error } = await L.sb.from('stores').update(row).eq('id', id);
      if (error) { L.toast(L.friendlyError(error), true); return false; }
      Object.assign(st, row); L.toast('Store updated'); L.renderShell(); L.renderView();
    },
  });
}

function storeForm() {
  modal({
    title: 'New store',
    body: `<div class="form-grid">${field('Store name', inp('name', '', 'required'), 'span2')}${field('Address', inp('address'), 'span2')}${field('Phone', inp('phone'))}${field('Daraz seller ID', inp('seller_id'))}
      <label class="check span2"><input type="checkbox" name="copy" checked> Copy fee settings from the current store</label></div>`,
    onSave: async (f) => {
      if (!f.name) { L.toast('Name is required', true); return false; }
      const row = { name: f.name, address: f.address || null, phone: f.phone || null, seller_id: f.seller_id || null };
      if (f.copy && L.store()) row.settings = L.settings();
      const { data, error } = await L.sb.from('stores').insert(row).select().single();
      if (error) { L.toast(L.friendlyError(error), true); return false; }
      S.storeId = data.id; localStorage.setItem('ledger.store', data.id);
      L.toast('Store created'); await L.boot();
    },
  });
}

// ---------- Google Sheets two-way sync (admin) ----------
async function sha256hex(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
async function sheetsView(el) {
  el.innerHTML = '<div class="empty faint">Loading…</div>';
  const { data: keys, error } = await L.sb.from('sheet_sync_keys').select('*').eq('revoked', false).order('created_at', { ascending: false });
  if (error) { el.innerHTML = `<div class="empty">${esc(L.friendlyError(error))}</div>`; return; }
  const steps = [
    ['Make a sync key', 'Neeche <b>New sync key</b> dabayein aur key copy kar lein. (Key sirf ek dafa dikhti hai.)'],
    ['Copy the script', '<b>Copy script</b> dabayein.'],
    ['Open your Google Sheet', 'Menu: <b>Extensions → Apps Script</b>. Code.gs mein jo likha hai sab mita kar script paste karein, phir <b>Save</b>.'],
    ['Reload the sheet', 'Sheet ko refresh karein. Upar <b>Daraz Ledger</b> menu aa jayega.'],
    ['Connect', '<b>Daraz Ledger → Connect sync key…</b> → key paste karein. Google pehli dafa permission maangay ga: <b>Allow</b> karein.'],
    ['Auto-sync', 'Jab poochay, <b>Yes</b> karein. Ab sheet mein jo likhein foran app mein aa jayega, aur app ki entries har 5 minute mein sheet mein.'],
  ];
  el.innerHTML = `<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(320px,1fr));align-items:start">
    <div class="card"><h3 style="margin-top:0">Connect a Google Sheet</h3>
      <p class="hint" style="margin-top:0">App aur sheet dono taraf se sync hote hain: purchases, products &amp; prices, vendors, rider payments, ad spend, vendor payments aur Daraz payments. Sheet mein sirf <b>“App · ”</b> naam wale tabs bantay hain – aap ke baqi tabs ko script haath nahi lagati.</p>
      <ol style="padding-left:20px;line-height:1.6">${steps.map(([t, d]) => `<li style="margin-bottom:8px"><b>${t}</b><br><span class="muted">${d}</span></li>`).join('')}</ol>
      <div class="toolbar"><button class="btn primary" id="sk-new">${icon('plus')}New sync key</button><button class="btn" id="sk-copy">${icon('dl')}Copy script</button><a class="btn" href="sheets/Code.gs" download="Code.gs">Download Code.gs</a></div>
      <p class="hint">Sheet mein: nayi entry neeche khaali row mein likhein · delete ke liye <b>Delete?</b> tick karein · <b>Sync status</b> column mein ✓ saved ya ⚠ ghalti nazar aaye gi.</p></div>
    <div class="card"><h3 style="margin-top:0">Sync keys</h3>
      <p class="hint" style="margin-top:0">Har key se ek sheet aap ke account ki taraf se data parh aur likh sakti hai. Agar key kisi aur ke paas chali jaye to <b>Revoke</b> kar dein.</p>
      ${keys.length ? `<div class="table-wrap"><table><thead><tr><th>Name</th><th>Key</th><th>Last used</th><th></th></tr></thead><tbody>
      ${keys.map((k) => `<tr><td><b>${esc(k.label || 'Sheet')}</b><div class="faint" style="font-size:12px">made ${esc(dateLabel(String(k.created_at).slice(0, 10)))}</div></td><td class="num">dls_…${esc(k.key_hint || '')}</td>
        <td>${k.last_used_at ? esc(new Date(k.last_used_at).toLocaleString()) + (k.last_sheet ? `<div class="faint" style="font-size:12px">${esc(k.last_sheet)}</div>` : '') : '<span class="faint">never</span>'}</td>
        <td><button class="btn danger" data-skr="${k.id}">Revoke</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty faint">No keys yet.</div>'}</div></div>`;

  $('#sk-new').addEventListener('click', () => {
    modal({
      title: 'New sync key',
      body: `<div class="form-grid">${field('Name (which sheet?)', inp('label', 'My Google Sheet', 'required'), 'span2')}</div>`,
      onSave: async (f) => {
        const bytes = crypto.getRandomValues(new Uint8Array(24));
        const key = 'dls_' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
        const { error: e } = await L.sb.from('sheet_sync_keys').insert({ label: f.label || 'Google Sheet', key_hash: await sha256hex(key), key_hint: key.slice(-4) });
        if (e) { L.toast(L.friendlyError(e), true); return false; }
        setTimeout(() => {
          const m2 = modal({
            title: 'Copy your sync key',
            body: `<p class="hint" style="margin-top:0">Ye key <b>sirf abhi</b> dikh rahi hai. Copy karke sheet mein <b>Daraz Ledger → Connect sync key…</b> mein paste karein.</p>
              <input class="input num" id="sk-val" readonly value="${esc(key)}" style="font-size:13px"><div class="toolbar" style="margin-top:10px"><button type="button" class="btn primary" id="sk-cp">Copy key</button></div>`,
          });
          $('#sk-cp', m2.root).addEventListener('click', async () => { try { await navigator.clipboard.writeText(key); L.toast('Key copied'); } catch { $('#sk-val', m2.root).select(); } });
          $('#sk-val', m2.root).select();
        }, 50);
        sheetsView(el);
      },
    });
  });
  $('#sk-copy').addEventListener('click', async () => {
    try {
      const t = await (await fetch('sheets/Code.gs', { cache: 'no-store' })).text();
      await navigator.clipboard.writeText(t);
      L.toast('Script copied – paste it in Apps Script');
    } catch { L.toast('Could not copy – use Download Code.gs instead', true); }
  });
  $$('[data-skr]', el).forEach((b) => b.addEventListener('click', async () => {
    if (!confirm('Revoke this key? The sheet using it will stop syncing.')) return;
    const { error: e } = await L.sb.from('sheet_sync_keys').update({ revoked: true }).eq('id', b.dataset.skr);
    if (e) L.toast(L.friendlyError(e), true); else { L.toast('Key revoked'); sheetsView(el); }
  }));
}

window.Views = { dashboard, orders, purchases, pricelist: priceList, riders, ads: adSpend, products, vendors, finance, pnl, calculator, settings: settingsView, storeForm, storeEdit };
})();
