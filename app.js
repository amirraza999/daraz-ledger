/* Daraz Ledger – core: data access, formulas, layout. Screens live in views.js */
const APP_VERSION = '14';
(() => {
'use strict';

const CFG = window.LEDGER_CONFIG;
const sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

// ---------- tiny helpers ----------
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => (v === null || v === undefined || v === '' || isNaN(+v) ? 0 : +v);
const nOrNull = (v) => (v === null || v === undefined || v === '' || isNaN(+v) ? null : +v);
const fmt0 = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 });
const fmt2 = new Intl.NumberFormat('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (v, dp = 0) => (v === null || v === undefined || isNaN(v) ? '—' : `${v < 0 ? '−' : ''}${CFG.currency} ${(dp ? fmt2 : fmt0).format(Math.abs(v))}`);
const pct = (v, dp = 1) => (isFinite(v) ? `${(v * 100).toFixed(dp)}%` : '—');
const monthKey = (d) => (d ? String(d).slice(0, 7) : '');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthLabel = (k) => (k ? `${MONTHS[+k.slice(5, 7) - 1]} ${k.slice(0, 4)}` : '');
const dateLabel = (d) => { if (!d) return ''; const [y, m, dd] = d.slice(0, 10).split('-'); return `${+dd} ${MONTHS[+m - 1]} ${y}`; };
const today = () => new Date().toISOString().slice(0, 10);
const sum = (arr, f) => arr.reduce((a, x) => a + num(typeof f === 'function' ? f(x) : x[f]), 0);
const groupBy = (arr, f) => arr.reduce((m, x) => { const k = f(x); (m[k] ||= []).push(x); return m; }, {});
const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

const ICONS = {
  dash: '<path d="M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z"/>',
  orders: '<path d="M7 4V2h10v2h4v18H3V4h4zm0 2H5v14h14V6h-2v2H7V6zm2-2v2h6V4H9zm-1 7h8v2H8v-2zm0 4h6v2H8v-2z"/>',
  box: '<path d="M21 7.5 12 2 3 7.5v9L12 22l9-5.5v-9zM12 4.3l6.3 3.8L12 11.9 5.7 8.1 12 4.3zM5 9.9l6 3.6v6.1l-6-3.7V9.9zm8 9.7v-6.1l6-3.6v6l-6 3.7z"/>',
  vendor: '<path d="M4 4h16l1 5a3 3 0 0 1-2 2.8V20H5v-8.2A3 3 0 0 1 3 9l1-5zm2 8v6h4v-4h4v4h4v-6a3 3 0 0 1-2-1 3 3 0 0 1-4 0 3 3 0 0 1-4 0 3 3 0 0 1-2 1z"/>',
  money: '<path d="M2 6h20v12H2V6zm2 2v8h16V8H4zm8 1.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM5 9h2v2H5V9zm12 4h2v2h-2v-2z"/>',
  chart: '<path d="M3 3h2v16h16v2H3V3zm4 10h3v4H7v-4zm5-6h3v10h-3V7zm5 3h3v7h-3v-7z"/>',
  calc: '<path d="M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm0 2v4h12V4H6zm0 6v10h12V10H6zm2 2h2v2H8v-2zm4 0h2v2h-2v-2zm4 0h2v6h-2v-6zm-8 4h2v2H8v-2zm4 0h2v2h-2v-2z"/>',
  gear: '<path d="M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm-1.7-8h3.4l.5 2.6 1.6.9 2.5-.9 1.7 2.9-2 1.8v1.8l2 1.8-1.7 2.9-2.5-.9-1.6.9-.5 2.6h-3.4l-.5-2.6-1.6-.9-2.5.9-1.7-2.9 2-1.8V9.3l-2-1.8 1.7-2.9 2.5.9 1.6-.9.5-2.6z"/>',
  more: '<path d="M4 6h16v2H4V6zm0 5h16v2H4v-2zm0 5h16v2H4v-2z"/>',
  plus: '<path d="M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7V4z"/>',
  edit: '<path d="M4 17.2V20h2.8l8.3-8.3-2.8-2.8L4 17.2zM17.7 9.1a1 1 0 0 0 0-1.4l-1.4-1.4a1 1 0 0 0-1.4 0l-1.1 1.1 2.8 2.8 1.1-1.1z"/>',
  trash: '<path d="M7 4V2h10v2h5v2H2V4h5zM4 7h16l-1 15H5L4 7zm5 3v9h2v-9H9zm4 0v9h2v-9h-2z"/>',
  dl: '<path d="M11 3h2v9l3.5-3.5 1.4 1.4L12 15.8 6.1 9.9l1.4-1.4L11 12V3zM4 18h16v2H4v-2z"/>',
  users: '<path d="M9 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm0-2a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm8 2a3 3 0 1 1 0-6 3 3 0 0 1 0 6zM1 20c0-3.9 3.6-6 8-6s8 2.1 8 6v1H1v-1zm2.2-1h11.6c-.5-1.9-2.8-3-5.8-3s-5.3 1.1-5.8 3zM19 14c2.8.3 4 1.9 4 4.5V20h-4.2a7.6 7.6 0 0 0-1.5-5.7L19 14z"/>',
  sun: '<path d="M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM11 1h2v3h-2V1zm0 19h2v3h-2v-3zM3.5 4.9l1.4-1.4L7 5.6 5.6 7 3.5 4.9zm13.4 13.4 1.4-1.4 2.1 2.1-1.4 1.4-2.1-2.1zM1 11h3v2H1v-2zm19 0h3v2h-3v-2zM4.9 20.5l-1.4-1.4L5.6 17 7 18.4l-2.1 2.1zM18.3 7l-1.4-1.4L19.1 3.5l1.4 1.4L18.3 7z"/>',
  out: '<path d="M10 3H4v18h6v-2H6V5h4V3zm5.6 4.6L14.2 9l2 2H9v2h7.2l-2 2 1.4 1.4L20 12l-4.4-4.4z"/>',
  moon: '<path d="M12.3 2a9 9 0 1 0 9.7 11.2A7.5 7.5 0 0 1 12.3 2z"/>',
  refresh: '<path d="M17.7 6.3A8 8 0 1 0 20 12h-2a6 6 0 1 1-1.8-4.2L13 11h7V4l-2.3 2.3z"/>',
  up: '<path d="M7 14l5-5 5 5H7z"/>',
  down: '<path d="M7 10l5 5 5-5H7z"/>',
  wallet: '<path d="M3 6a3 3 0 0 1 3-3h12v4h1a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a3 3 0 0 1-3-3V6zm2 0a1 1 0 0 0 1 1h10V5H6a1 1 0 0 0-1 1zm0 3v9a1 1 0 0 0 1 1h13v-3h-4a2 2 0 0 1 0-4h4V9H5zm11 5h3v-2h-3v2z"/>',
  truck: '<path d="M2 5h12v3h4l4 5v5h-2a3 3 0 0 1-6 0H9a3 3 0 0 1-6 0H2V5zm12 5v3h6l-2.4-3H14zM6 17a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm11 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/>',
  ret: '<path d="M10 4 4 10l6 6v-4h5a3 3 0 0 1 0 6h-2v2h2a5 5 0 0 0 0-10h-5V4z"/>',
  ad: '<path d="M3 10v4h3l5 4V6L6 10H3zm13.5 2A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z"/>',
  bike: '<path d="M5 18a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0-8a5 5 0 1 1 0 10A5 5 0 0 1 5 10zm14 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm0-8a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM12 5h3l2 5h-2.2l-.8-2-3 4.5L13 15h-2l-1.5-2.5L12 9 11 7h1V5z"/>',
  cart: '<path d="M3 3h2.4l.6 2H21l-2.5 9H8.2l.5 2H19v2H7.2L4 5H3V3zm5 16a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm10 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z"/>',
  tag: '<path d="M3 3h8.6l9.4 9.4-8.6 8.6L3 11.6V3zm2 2v5.8l7.4 7.4 5.8-5.8L10.8 5H5zm3 1.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z"/>',
  check: '<path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/>',
  x: '<path d="M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19l5.6-5.6 5.6 5.6 1.4-1.4-5.6-5.6L19 6.4 17.6 5 12 10.6 6.4 5z"/>',
};
const icon = (n) => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICONS[n] || ''}</svg>`;

// ---------- state ----------
const S = {
  session: null, profile: null, stores: [], storeId: localStorage.getItem('ledger.store') || null,
  categories: [], data: null, loading: false,
  view: 'dashboard', period: JSON.parse(localStorage.getItem('ledger.period') || '{"key":"all"}'),
  theme: localStorage.getItem('ledger.theme') || 'dark', charts: [],
};
document.documentElement.dataset.theme = S.theme;

const store = () => S.stores.find((s) => s.id === S.storeId) || null;
const settings = () => ({ ...DEFAULT_SETTINGS, ...(store()?.settings || {}) });
// Daraz 2026 fee settings per store (all numbers; flags are 0/1)
const DEFAULT_SETTINGS = {
  payment_fee_pct: 2.25, vat_pct: 16, sales_tax_pct: 2, wht_pct: 2,
  fbm_pickup: 0, weight_g: 500, ship_zone: 3, voucher_max: 0, free_shipping_max: 0,
  fbd_storage_fee: 0, packaging_cost: 35,
};

// ---------- permissions (mirror of database rules; the database is the real gatekeeper) ----------
const role = () => (S.profile?.active ? S.profile.role : null);
const isAdmin = () => role() === 'admin';
// 'Purchases only' users (staff/viewer with perms.purchases_only) see just Purchases and the Price list.
const purchasesOnly = () => !!role() && !['admin', 'manager'].includes(role()) && !!S.profile?.perms?.purchases_only;
const PO_VIEWS = ['purchases', 'pricelist'];
const canFinance = () => !purchasesOnly() && (['admin', 'manager'].includes(role()) || !!S.profile?.perms?.finance);
const canWrite = (t) => {
  const r = role();
  if (r === 'admin' || r === 'manager') return true;
  if (r === 'staff') return ['orders', 'products', 'vendors', 'vendor_prices'].includes(t) || (['vendor_payments', 'rider_payments', 'ad_spend', 'settlements'].includes(t) && canFinance());
  return false;
};
const canDelete = () => ['admin', 'manager'].includes(role());

// ---------- UI feedback ----------
function toast(msg, err = false) {
  const el = document.createElement('div');
  el.className = 'toast' + (err ? ' err' : '');
  el.textContent = msg;
  $('#toast-root').appendChild(el);
  setTimeout(() => el.remove(), err ? 5000 : 2600);
}

// ---------- data access ----------
async function fetchAll(table, build = (q) => q, select = '*') {
  const out = []; const page = 1000;
  for (let from = 0; ; from += page) {
    const { data, error } = await build(sb.from(table).select(select)).range(from, from + page - 1);
    if (error) throw error;
    out.push(...data);
    if (data.length < page) break;
  }
  return out;
}

async function loadStoreData() {
  if (!S.storeId) { S.data = null; return; }
  S.loading = true;
  const sid = S.storeId;
  const byStore = (q) => q.eq('store_id', sid);
  const fin = canFinance();
  const [orders, products, vendors, prices, vpay, rider, ads, settle] = await Promise.all([
    fetchAll('orders', (q) => byStore(q).order('order_date', { ascending: false }).order('created_at', { ascending: false })),
    fetchAll('products', (q) => byStore(q).order('name')),
    fetchAll('vendors', (q) => byStore(q).order('name')),
    fetchAll('vendor_prices', (q) => byStore(q).order('effective_from', { ascending: false }).order('created_at', { ascending: false })),
    fin ? fetchAll('vendor_payments', (q) => byStore(q).order('pay_date', { ascending: false })) : [],
    fin ? fetchAll('rider_payments', (q) => byStore(q).order('pay_date', { ascending: false })) : [],
    fin ? fetchAll('ad_spend', (q) => byStore(q).order('month', { ascending: false })) : [],
    fin ? fetchAll('settlements', (q) => byStore(q).order('period_end', { ascending: false })) : [],
  ]);
  S.data = { orders, products, vendors, prices, vpay, rider, ads, settle };
  indexData();
  S.loading = false;
}

async function loadCategories() {
  S.categories = await fetchAll('categories', (q) => q.order('name'));
}

function indexData() {
  const D = S.data;
  D.productById = Object.fromEntries(D.products.map((p) => [p.id, p]));
  D.vendorById = Object.fromEntries(D.vendors.map((v) => [v.id, v]));
  D.catById = Object.fromEntries(S.categories.map((c) => [c.id, c]));
  // latest price per vendor+product, and latest price per product (any vendor)
  D.curPrice = {}; D.curPriceByProduct = {};
  for (const p of D.prices) { // already newest first
    const k = p.vendor_id + '|' + p.product_id;
    if (!D.curPrice[k]) D.curPrice[k] = p;
    if (!D.curPriceByProduct[p.product_id]) D.curPriceByProduct[p.product_id] = p;
  }
}

const productName = (id) => S.data?.productById[id]?.name || '(deleted product)';
const vendorName = (id) => S.data?.vendorById[id]?.name || '—';
const categoryOf = (p) => (p ? S.data.catById[p.category_id] : null);
const commissionOf = (p) => num(categoryOf(p)?.commission_pct ?? 10) / 100;
const currentCost = (productId, vendorId) =>
  (vendorId && S.data.curPrice[vendorId + '|' + productId]?.price) ?? S.data.curPriceByProduct[productId]?.price ?? null;

async function save(table, row, id) {
  const q = id ? sb.from(table).update(row).eq('id', id) : sb.from(table).insert(row);
  const { error } = await q;
  if (error) { toast(friendlyError(error), true); return false; }
  toast(id ? 'Saved' : 'Added');
  return true;
}
async function remove(table, id, what = 'this record') {
  if (!confirm(`Delete ${what}? This cannot be undone.`)) return false;
  const { error } = await sb.from(table).delete().eq('id', id);
  if (error) { toast(friendlyError(error), true); return false; }
  toast('Deleted');
  return true;
}
function friendlyError(e) {
  const m = e?.message || String(e);
  if (/row-level security|permission denied/i.test(m)) return 'Your account does not have permission for this. Ask the admin.';
  if (/duplicate key/i.test(m)) return 'That name already exists.';
  return m;
}

// ---------- period filter ----------
const PERIODS = [
  ['all', 'All time'], ['this_month', 'This month'], ['last_month', 'Last month'],
  ['3m', 'Last 3 months'], ['6m', 'Last 6 months'], ['ytd', 'This year'], ['custom', 'Custom'],
];
function periodRange() {
  const p = S.period; const now = new Date();
  const ym = (y, m) => new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  const y = now.getFullYear(); const m = now.getMonth();
  switch (p.key) {
    case 'this_month': return [ym(y, m), ym(y, m + 1)];
    case 'last_month': return [ym(y, m - 1), ym(y, m)];
    case '3m': return [ym(y, m - 2), ym(y, m + 1)];
    case '6m': return [ym(y, m - 5), ym(y, m + 1)];
    case 'ytd': return [ym(y, 0), ym(y + 1, 0)];
    case 'custom': return [p.from || '0000-01-01', p.to ? addDay(p.to) : '9999-12-31'];
    default: return ['0000-01-01', '9999-12-31'];
  }
}
// the equal-length period just before the selected one (for ↑/↓ comparisons)
function prevPeriodRange() {
  const p = S.period; const now = new Date();
  const ym = (y, m) => new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  const y = now.getFullYear(); const m = now.getMonth();
  switch (p.key) {
    case 'this_month': return [ym(y, m - 1), ym(y, m)];
    case 'last_month': return [ym(y, m - 2), ym(y, m - 1)];
    case '3m': return [ym(y, m - 5), ym(y, m - 2)];
    case '6m': return [ym(y, m - 11), ym(y, m - 5)];
    case 'ytd': return [ym(y - 1, 0), ym(y - 1, m + 1)];
    case 'custom': {
      if (!p.from || !p.to) return null;
      const a = new Date(p.from + 'T00:00:00Z'); const b = new Date(addDay(p.to) + 'T00:00:00Z'); const len = b - a;
      return [new Date(a - len).toISOString().slice(0, 10), p.from];
    }
    default: return null;
  }
}
const inRange = (d, r) => !!d && !!r && d >= r[0] && d < r[1];
const monthInRange = (k, r) => !!r && `${k}-01` >= r[0].slice(0, 7) + '-01' && `${k}-01` < r[1];
function addDay(d) { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); }
const inPeriod = (d) => { if (!d) return false; const [a, b] = periodRange(); return d >= a && d < b; };
const periodLabel = () => (S.period.key === 'custom' ? `${S.period.from ? dateLabel(S.period.from) : '…'} – ${S.period.to ? dateLabel(S.period.to) : '…'}` : PERIODS.find((x) => x[0] === S.period.key)?.[1] || 'All time');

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
  const price = priceOverride ?? num(x.price); const kg = num(x.grams) / 1000; const vat = x.vatPct != null && x.vatPct !== '' ? num(x.vatPct) : (DZ.vat[x.province] ?? 16);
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
  const salesTax = price * num(x.salesTaxPct ?? DZ.salesTaxPct) / 100; const wht = price * num(x.whtPct ?? DZ.whtPct) / 100;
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


/**
 * Store-level profit per unit using the 2026 rules above and this store's fee settings.
 * price: customer price; cost: vendor cost per unit.
 * o: { commission (0-1), mode 'FBM'|'FBD', settings, adPerOrder, riderPerParcel, weightKg }
 */
function darazCalc(price, cost, o) {
  const st = o.settings; price = num(price); cost = num(cost);
  const packaging = o.mode === 'FBM' ? num(st.packaging_cost) : 0;
  const rider = o.mode === 'FBM' ? num(o.riderPerParcel) : 0;
  const ad = num(o.adPerOrder);
  const x = { price, cost, extra: packaging + rider + ad, commission: num(o.commission) * 100, paymentPct: num(st.payment_fee_pct), vatPct: num(st.vat_pct),
    salesTaxPct: num(st.sales_tax_pct), whtPct: num(st.wht_pct), grams: o.weightKg ? num(o.weightKg) * 1000 : num(st.weight_g), handling: num(st.fbm_pickup) ? 'pickup' : 'dropoff',
    delivery: 'D2D', zone: num(st.ship_zone) || 3, level: 'A', vm: !!num(st.voucher_max), fsm: !!num(st.free_shipping_max), storage: num(st.fbd_storage_fee) };
  const r = dzCalc(o.mode, x);
  return { price, cost, commission: r.commission, paymentFee: r.paymentFee, otherFee: r.vm + r.fsm, logistics: r.handling + r.storage, taxOnFees: r.vatAmt, wht: r.salesTax + r.wht,
    payout: r.payout, packaging, rider, ad, profit: r.profit, margin: price ? r.profit / price : NaN, roi: cost ? r.profit / cost : NaN,
    breakEven: dzPriceFor(o.mode, x, 0), totalDarazDeductions: r.deductions, detail: r };
}

// ---------- analytics ----------
const RETURN_STATUSES = ['Returned'];
function orderStats(orders) {
  const daraz = orders.filter((o) => o.purpose === 'Daraz');
  const by = (s) => daraz.filter((o) => o.status === s);
  const active = daraz.filter((o) => o.status !== 'Cancelled');
  const delivered = by('Delivered');
  const returned = by('Returned');
  const redispatched = daraz.filter((o) => o.redispatched);
  return {
    lines: daraz.length,
    units: sum(daraz, 'qty'),
    cost: sum(daraz, (o) => num(o.unit_cost) * o.qty),
    personalCost: sum(orders.filter((o) => o.purpose === 'Personal'), (o) => num(o.unit_cost) * o.qty),
    byStatus: Object.fromEntries(['Ordered', 'Shipped', 'Delivered', 'Returned', 'Damaged', 'Cancelled'].map((s) => [s, by(s).length])),
    delivered: delivered.length, returned: returned.length, redispatched: redispatched.length,
    returnRate: active.length ? (returned.length + redispatched.filter((o) => o.status !== 'Returned').length) / active.length : NaN,
    missingCost: daraz.filter((o) => o.unit_cost === null).length,
    vendorDue: sum(orders.filter((o) => o.vendor_paid === 'Pending'), (o) => num(o.unit_cost) * o.qty),
    vendorDueLines: orders.filter((o) => o.vendor_paid === 'Pending').length,
  };
}

function monthlyLedger() {
  const D = S.data; const m = {};
  const row = (k) => (m[k] ||= { k, received: 0, statements: 0, supplier: 0, packaging: 0, otherVendor: 0, rider: 0, parcels: 0, ads: 0, adOrders: 0, cogs: 0, units: 0, lines: 0 });
  for (const s of D.settle) { const r = row(monthKey(s.period_end)); r.received += num(s.amount); r.statements++; }
  for (const p of D.vpay) {
    const r = row(monthKey(p.pay_date)); const kind = D.vendorById[p.vendor_id]?.kind || 'Supplier';
    if (kind === 'Packaging') r.packaging += num(p.amount); else if (kind === 'Other') r.otherVendor += num(p.amount); else r.supplier += num(p.amount);
  }
  for (const p of D.rider) { const r = row(monthKey(p.pay_date)); r.rider += num(p.amount); r.parcels += num(p.parcels); }
  for (const a of D.ads) { const r = row(monthKey(a.month)); r.ads += num(a.amount); r.adOrders += num(a.orders); }
  for (const o of D.orders) {
    if (o.purpose !== 'Daraz') continue;
    const r = row(monthKey(o.order_date)); r.cogs += num(o.unit_cost) * o.qty; r.units += o.qty; r.lines++;
  }
  return Object.values(m).map((r) => ({ ...r, costs: r.supplier + r.packaging + r.otherVendor + r.rider + r.ads, net: r.received - (r.supplier + r.packaging + r.otherVendor + r.rider + r.ads) }))
    .sort((a, b) => a.k.localeCompare(b.k));
}
const monthInPeriod = (k) => { const [a, b] = periodRange(); return `${k}-01` >= a.slice(0, 7) + '-01' && `${k}-01` < b; };

function productEconomics(orders) {
  const D = S.data; const st = settings();
  const avgRider = avgRiderPerParcel();
  const lines = groupBy(orders.filter((o) => o.purpose === 'Daraz' && o.product_id), (o) => o.product_id);
  return D.products.map((p) => {
    const os = lines[p.id] || [];
    const cost = currentCost(p.id);
    const calcFbm = p.sale_price ? darazCalc(p.sale_price, cost, { commission: commissionOf(p), mode: 'FBM', payment: 'COD', settings: st, riderPerParcel: avgRider, weightKg: p.weight_kg }) : null;
    const calcFbd = p.sale_price ? darazCalc(p.sale_price, cost, { commission: commissionOf(p), mode: 'FBD', payment: 'COD', settings: st, weightKg: p.weight_kg }) : null;
    const calcSel = p.fulfilment === 'FBD' ? calcFbd : calcFbm;
    const units = sum(os, 'qty');
    const deliveredUnits = sum(os.filter((o) => o.status === 'Delivered'), 'qty');
    const returnedUnits = sum(os.filter((o) => o.status === 'Returned' || o.redispatched), 'qty');
    const spent = sum(os, (o) => num(o.unit_cost) * o.qty);
    const revenue = sum(os, (o) => num(o.sale_price ?? p.sale_price) * o.qty);
    const estProfit = calcSel ? sum(os, (o) => {
      const c = darazCalc(o.sale_price ?? p.sale_price, o.unit_cost ?? cost, { commission: commissionOf(p), mode: p.fulfilment, payment: 'COD', settings: st, riderPerParcel: avgRider, weightKg: p.weight_kg });
      return c.profit * o.qty;
    }) : null;
    return { p, cat: categoryOf(p), cost, calcFbm, calcFbd, calcSel, units, deliveredUnits, returnedUnits, lines: os.length, spent, revenue, estProfit };
  });
}
function avgRiderPerParcel() {
  const rows = (S.data?.rider || []).filter((r) => num(r.parcels) > 0);
  const parcels = sum(rows, 'parcels');
  return parcels ? sum(rows, 'amount') / parcels : 0;
}

function dataAlerts() {
  const D = S.data; const out = [];
  const miss = D.orders.filter((o) => o.purpose === 'Daraz' && o.unit_cost === null);
  if (miss.length) out.push({ c: 'warn', t: `${miss.length} orders have no purchase cost`, d: 'Profit for these lines is understated. Open Orders → filter "Missing cost".', go: 'orders', f: { missing: true } });
  const noSale = D.products.filter((p) => p.active && !p.sale_price);
  if (noSale.length) out.push({ c: 'info', t: `${noSale.length} products have no Daraz sale price`, d: 'Add sale prices in Products to unlock per-product profit and the FBM/FBD comparison.', go: 'products' });
  const noCost = D.products.filter((p) => p.active && currentCost(p.id) == null);
  if (noCost.length) out.push({ c: 'info', t: `${noCost.length} products have no vendor price`, d: 'Add a vendor price so new orders auto-fill their cost.', go: 'products' });
  const flagged = [...D.settle, ...D.vpay, ...D.rider].filter((r) => /duplicate|verify/i.test(r.notes || ''));
  if (canFinance() && flagged.length) out.push({ c: 'bad', t: `${flagged.length} finance entries need checking`, d: 'Possible duplicates or undated entries found while importing your sheet.', go: 'finance' });
  const st = orderStats(D.orders);
  if (st.vendorDue > 0) out.push({ c: 'warn', t: `${money(st.vendorDue)} owed to vendors`, d: `${st.vendorDueLines} order lines are marked "Pending" vendor payment.`, go: 'vendors' });
  const old = D.orders.filter((o) => o.purpose === 'Daraz' && ['Ordered', 'Shipped'].includes(o.status) && (Date.now() - new Date(o.order_date)) / 864e5 > 14);
  if (old.length) out.push({ c: 'info', t: `${old.length} orders older than 14 days are still "Ordered/Shipped"`, d: 'Update them to Delivered or Returned so your delivery and return rates are accurate.', go: 'orders', f: { stale: true } });
  return out;
}

// ---------- number animation ----------
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function countUp(root = document) {
  const els = $$('[data-count]', root);
  if (reduceMotion()) return;
  const t0 = performance.now(); const dur = 1100;
  const ease = (t) => 1 - Math.pow(1 - t, 4);
  const items = els.map((el) => ({ el, to: +el.dataset.count, fmt: el.dataset.fmt }));
  const paint = (it, v) => { it.el.textContent = it.fmt === 'money' ? money(v) : it.fmt === 'pct' ? pct(v) : fmt0.format(Math.round(v)); };
  items.forEach((it) => paint(it, 0));
  const tick = (now) => {
    const k = Math.min(1, (now - t0) / dur);
    items.forEach((it) => paint(it, it.to * ease(k)));
    if (k < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
function growBars(root = document) {
  requestAnimationFrame(() => requestAnimationFrame(() => $$('[data-w]', root).forEach((b) => (b.style.width = b.dataset.w + '%'))));
}

// ---------- CSV export ----------
function downloadCSV(name, rows) {
  if (!rows.length) return toast('Nothing to export', true);
  const cols = Object.keys(rows[0]);
  const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => { const v = r[c] ?? ''; return /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : v; }).join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
  a.download = `${name}-${today()}.csv`; a.click();
}

// ---------- modal ----------
function modal({ title, body, onSave, saveText = 'Save', extraLeft = '', wide = false }) {
  // each modal gets its own layer so one can open on top of another (e.g. a picker over a form)
  const root = document.createElement('div');
  $('#modal-root').appendChild(root);
  root.innerHTML = `<div class="modal-back"><div class="modal" role="dialog" aria-modal="true" ${wide ? 'style="max-width:860px"' : ''}>
    <header><h3>${esc(title)}</h3><button class="btn icon ghost" data-close aria-label="Close">${icon('x')}</button></header>
    <form class="body" novalidate>${body}</form>
    <footer>${extraLeft ? `<div class="left">${extraLeft}</div>` : ''}<button class="btn" data-close type="button">Cancel</button>${onSave ? `<button class="btn primary" data-save type="button">${esc(saveText)}</button>` : ''}</footer>
  </div></div>`;
  const close = () => { root.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape' && root === $('#modal-root').lastElementChild) close(); };
  document.addEventListener('keydown', onKey);
  $$('[data-close]', root).forEach((b) => b.addEventListener('click', close));
  $('.modal-back', root).addEventListener('mousedown', (e) => { if (e.target.classList.contains('modal-back')) close(); });
  const form = $('form', root);
  const doSave = async () => {
    const btn = $('[data-save]', root); btn.disabled = true;
    try { const ok = await onSave(formData(form), form); if (ok !== false) close(); } finally { btn.disabled = false; }
  };
  if (onSave) { $('[data-save]', root).addEventListener('click', doSave); form.addEventListener('submit', (e) => { e.preventDefault(); doSave(); }); }
  if (matchMedia('(pointer: fine)').matches) setTimeout(() => $('input,select,textarea', form)?.focus(), 30); // no surprise keyboard on phones
  return { root, form, close };
}
function formData(form) {
  const o = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') o[el.name] = el.checked;
    else o[el.name] = el.value.trim();
  }
  return o;
}
const field = (label, input, cls = '') => `<label class="field ${cls}">${esc(label)}${input}</label>`;
const inp = (name, value = '', attrs = '') => `<input class="input" name="${name}" value="${esc(value ?? '')}" ${attrs}>`;
const sel = (name, options, value, attrs = '') => `<select class="input" name="${name}" ${attrs}>${options.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;

// ---------- charts ----------
function destroyCharts() { S.charts.forEach((c) => c.destroy()); S.charts = []; }
function chartColors() {
  const cs = getComputedStyle(document.documentElement);
  return { text: cs.getPropertyValue('--muted').trim(), grid: cs.getPropertyValue('--line').trim(), accent: '#7c5cff', accent2: '#22d3ee', good: '#34d399', bad: '#fb7185', warn: '#fbbf24', info: '#60a5fa', faint: cs.getPropertyValue('--faint').trim() };
}
function makeChart(canvas, cfg) {
  const c = chartColors();
  Chart.defaults.color = c.text; Chart.defaults.borderColor = c.grid; Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  if (!reduceMotion()) Chart.defaults.animation = { duration: 1100, easing: 'easeOutQuart' };
  Chart.defaults.plugins.tooltip.backgroundColor = 'rgba(15,21,48,.95)';
  Chart.defaults.plugins.tooltip.padding = 10; Chart.defaults.plugins.tooltip.cornerRadius = 10;
  Chart.defaults.plugins.legend.labels.usePointStyle = true; Chart.defaults.plugins.legend.labels.boxWidth = 8;
  const ch = new Chart(canvas, cfg); S.charts.push(ch); return ch;
}

// ---------- layout ----------
const NAV = [
  ['dashboard', 'Dashboard', 'dash'],
  ['orders', 'Orders', 'orders'],
  ['purchases', 'Purchases', 'cart'],
  ['pricelist', 'Price list', 'tag'],
  ['products', 'Products', 'box'],
  ['vendors', 'Vendors', 'vendor'],
  ['riders', 'Rider payments', 'bike', () => canFinance()],
  ['ads', 'Ad spend', 'ad', () => canFinance()],
  ['finance', 'Finance', 'money', () => canFinance()],
  ['pnl', 'Profit & Loss', 'chart', () => canFinance()],
  ['calculator', 'FBM / FBD Calculator', 'calc'],
  ['settings', 'Settings', 'gear'],
];
const NAV_GROUP = { dashboard: 'Overview', orders: 'Stock & buying', riders: 'Money', calculator: 'Tools' };
const PAGE_INFO = {
  orders: ['Every line you bought – status, cost and vendor payment', 'Orders'],
  products: ['What each product costs, what Daraz takes and what you keep', 'Products'],
  vendors: ['Suppliers, their price lists and what you owe them', 'Vendors'],
  finance: ['Money in from Daraz and money out to vendors, riders and ads', 'Finance'],
  pnl: ['Cash profit month by month – what came in vs what went out', 'Profit & Loss'],
  settings: ['Store details, Daraz fees, users and Google Sheets sync', 'Settings'],
};
const initials = (n) => String(n || '?').trim().split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
const FULL_MOBILE_NAV = [['dashboard', 'Home', 'dash'], ['orders', 'Orders', 'orders'], ['purchases', 'Purchases', 'cart'], ['products', 'Products', 'box'], ['more', 'More', 'more']];
const PO_MOBILE_NAV = [['purchases', 'Purchases', 'cart'], ['pricelist', 'Prices', 'tag'], ['more', 'More', 'more']];
let MOBILE_NAV = FULL_MOBILE_NAV;
const navAllowed = (n) => (!n[3] || n[3]()) && (!purchasesOnly() || PO_VIEWS.includes(n[0]));

function renderShell() {
  const st = store();
  MOBILE_NAV = purchasesOnly() ? PO_MOBILE_NAV : FULL_MOBILE_NAV;
  if (purchasesOnly() && !PO_VIEWS.includes(S.view)) S.view = 'purchases';
  const navItems = NAV.filter(navAllowed);
  $('#app').innerHTML = `<div class="shell">
    <aside class="side">
      <div class="brand"><div class="logo">D</div><div>Daraz Ledger<div class="faint" style="font-size:12px;font-weight:600">${esc(st?.name || 'No store')}</div></div></div>
      <nav>${navItems.map(([k, l, i]) => `${NAV_GROUP[k] && !purchasesOnly() ? `<div class="nav-group">${NAV_GROUP[k]}</div>` : ''}<button class="nav-item ${S.view === k ? 'on' : ''}" data-go="${k}">${icon(i)}<span>${esc(l)}</span></button>`).join('')}</nav>
      <div class="side-foot">
        <div class="me"><div class="avatar">${esc(initials(S.profile.full_name || S.profile.email))}</div><div class="me-t"><b>${esc(S.profile.full_name || S.profile.email)}</b><span>${esc(S.profile.role)}${canFinance() ? '' : ' · no finance access'}</span></div></div>
        <div class="chip-row" style="margin-top:10px">
          <button class="btn sm" id="theme-btn" type="button">${icon(S.theme === 'dark' ? 'sun' : 'moon')}${S.theme === 'dark' ? 'Light' : 'Dark'}</button>
          <button class="btn sm" id="logout-btn" type="button">${icon('out')}Sign out</button>
        </div>
        <div class="faint" style="font-size:11px;margin-top:8px">App version ${APP_VERSION}</div>
      </div>
    </aside>
    <main class="main">
      <div class="topbar">
        <div class="m-logo show-m" aria-hidden="true">D</div>
        <h2 class="crumb"><span id="view-title"></span></h2>
        <div class="store-box"><select class="input store-pick" id="store-pick" aria-label="Store">${S.stores.map((s) => `<option value="${s.id}" ${s.id === S.storeId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}${isAdmin() ? '<option value="__new">+ Add store…</option>' : ''}</select>${S.storeId && (isAdmin() || role() === 'manager') ? `<button class="btn icon" id="store-edit" type="button" title="Edit store name &amp; details" aria-label="Edit store">${icon('edit')}</button>` : ''}</div>
        <div class="seg period-seg" id="period-seg">${PERIODS.map(([k, l]) => `<button data-period="${k}" class="${S.period.key === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <select class="input hidden" id="period-pick" aria-label="Period">${PERIODS.map(([k, l]) => `<option value="${k}" ${S.period.key === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <span id="custom-range" class="${S.period.key === 'custom' ? '' : 'hidden'}" style="display:inline-flex;gap:6px">
          <input type="date" class="input" style="width:auto" id="p-from" value="${esc(S.period.from || '')}"><input type="date" class="input" style="width:auto" id="p-to" value="${esc(S.period.to || '')}">
        </span>
        <button class="btn icon show-m" id="theme-btn-m" type="button" title="Switch theme" aria-label="Switch theme">${icon(S.theme === 'dark' ? 'sun' : 'moon')}</button>
      </div>
      <div class="page-head" id="page-head"></div>
      <div class="content" id="view"></div>
    </main>
    <nav class="bottom-nav">${MOBILE_NAV.map(([k, l, i]) => `<button data-go="${k}" class="${S.view === k || (k === 'more' && !MOBILE_NAV.some((m) => m[0] === S.view)) ? 'on' : ''}"><span class="bn-ic">${icon(i)}</span>${l}</button>`).join('')}</nav>
  </div>`;
  const seg = $('#period-seg'); const on = $('#period-seg .on');
  if (seg && on) seg.scrollLeft = on.offsetLeft - (seg.clientWidth - on.clientWidth) / 2;
  if (!window.__scrollHook) { window.__scrollHook = true; const f = () => document.body.classList.toggle('scrolled', window.scrollY > 90); addEventListener('scroll', f, { passive: true }); f(); }
  $$('[data-go]').forEach((b) => b.addEventListener('click', () => (b.dataset.go === 'more' ? openMoreMenu() : go(b.dataset.go))));
  $('#theme-btn').addEventListener('click', toggleTheme);
  $('#theme-btn-m').addEventListener('click', toggleTheme);
  $('#logout-btn').addEventListener('click', signOut);
  $('#store-edit')?.addEventListener('click', () => window.Views.storeEdit(S.storeId));
  $('#store-pick').addEventListener('change', async (e) => {
    if (e.target.value === '__new') { e.target.value = S.storeId; return window.Views.storeForm(); }
    S.storeId = e.target.value; localStorage.setItem('ledger.store', S.storeId);
    await refresh();
  });
  const setPeriod = (k) => { S.period = { ...S.period, key: k }; localStorage.setItem('ledger.period', JSON.stringify(S.period)); renderShell(); renderView(); };
  $$('[data-period]').forEach((b) => b.addEventListener('click', () => setPeriod(b.dataset.period)));
  $('#period-pick').addEventListener('change', (e) => setPeriod(e.target.value));
  const setCustom = () => { S.period = { key: 'custom', from: $('#p-from').value, to: $('#p-to').value }; localStorage.setItem('ledger.period', JSON.stringify(S.period)); renderView(); };
  $('#p-from').addEventListener('change', setCustom); $('#p-to').addEventListener('change', setCustom);
}

function openMoreMenu() {
  const items = NAV.filter((n) => navAllowed(n) && !MOBILE_NAV.some((m) => m[0] === n[0]));
  const m = modal({
    title: 'More',
    body: `<div class="more-me"><div class="avatar">${esc(initials(S.profile.full_name || S.profile.email))}</div><div class="me-t"><b>${esc(S.profile.full_name || S.profile.email)}</b><span>${esc(S.profile.role)} · v${APP_VERSION}</span></div></div>
      <div class="more-grid">${items.map(([k, l, i]) => `<button type="button" class="more-tile ${S.view === k ? 'on' : ''}" data-more="${k}"><span class="mt-ic">${icon(i)}</span><span>${esc(l)}</span></button>`).join('')}</div>
      <div class="more-foot"><button type="button" class="btn" data-t>${icon(S.theme === 'dark' ? 'sun' : 'moon')}${S.theme === 'dark' ? 'Light mode' : 'Dark mode'}</button><button type="button" class="btn danger" data-l>${icon('out')}Sign out</button></div>`,
  });
  $$('[data-more]', m.root).forEach((b) => b.addEventListener('click', () => { m.close(); go(b.dataset.more); }));
  $('[data-t]', m.root).addEventListener('click', (e) => { m.close(); toggleTheme(e); });
  $('[data-l]', m.root).addEventListener('click', () => { m.close(); signOut(); });
}

function toggleTheme(e) {
  e?.stopPropagation();
  S.theme = S.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('ledger.theme', S.theme);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', S.theme === 'dark' ? '#0b1020' : '#f4f6fb');
  const redraw = () => { document.documentElement.dataset.theme = S.theme; renderShell(); renderView(); };
  if (document.startViewTransition && !reduceMotion()) document.startViewTransition(redraw); else redraw();
}

function go(view, filters) {
  S.view = view; S.viewFilters = filters || null;
  location.hash = '#/' + view;
  renderShell(); renderView();
  window.scrollTo(0, 0);
}

function renderView() {
  if (purchasesOnly() && !PO_VIEWS.includes(S.view)) S.view = 'purchases';
  destroyCharts();
  const V = window.Views;
  const el = $('#view');
  const title = NAV.find((n) => n[0] === S.view)?.[1] || 'Dashboard';
  $('#view-title').textContent = title;
  const info = PAGE_INFO[S.view]; const ph = $('#page-head');
  if (ph) ph.innerHTML = info && S.storeId ? `<div class="hero-head ph-auto"><div><div class="eyebrow">${esc(store()?.name || '')} · ${esc(title)}</div><h1>${esc(info[1])}</h1><p class="lede">${esc(info[0])}</p></div></div>` : '';
  if (!S.storeId) { el.innerHTML = `<div class="card empty">No store is assigned to your account yet.${isAdmin() ? ' <br><br><button class="btn primary" id="mk">Create your first store</button>' : ' Ask the admin to give you access.'}</div>`; $('#mk')?.addEventListener('click', () => V.storeForm()); return; }
  if (!S.data) { el.innerHTML = `<div class="grid kpis">${'<div class="card sk" style="height:118px"></div>'.repeat(8)}</div><div class="grid cols-3" style="margin-top:14px"><div class="card sk" style="height:340px"></div><div class="card sk" style="height:340px"></div></div>`; return; }
  const fn = V[S.view] || V.dashboard;
  if (['finance', 'pnl', 'riders', 'ads'].includes(S.view) && !canFinance()) { el.innerHTML = '<div class="card empty">Finance is hidden for your account.</div>'; return; }
  el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter');
  fn(el);
  animateView(el);
}

// count up plain money / % values and fade table rows in, without touching the view code
function animateView(el) {
  if (reduceMotion()) return;
  const vals = $$('.kpi .value, .ph-stats b, .mc-row b', el).filter((v) => !v.children.length && !v.dataset.count && !v.closest('[data-count]'));
  const items = [];
  vals.forEach((v) => {
    const t = v.textContent.trim(); const m = t.match(/^(−|-)?\s*Rs\s?([\d,]+)$/);
    if (m) { const n = +m[2].replace(/,/g, '') * (m[1] ? -1 : 1); if (Math.abs(n) >= 10) items.push({ v, n, f: (x) => money(x) }); return; }
    const pm = t.match(/^(-?[\d.]+)%$/); if (pm) items.push({ v, n: +pm[1], f: (x) => x.toFixed((pm[1].split('.')[1] || '').length) + '%' });
  });
  if (items.length) {
    const t0 = performance.now(); const dur = 900; const ease = (k) => 1 - Math.pow(1 - k, 4);
    const final = items.map((it) => it.v.textContent);
    const tick = (now) => { const k = Math.min(1, (now - t0) / dur); items.forEach((it, i) => { it.v.textContent = k >= 1 ? final[i] : it.f(it.n * ease(k)); }); if (k < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  $$('.table-wrap tbody', el).forEach((tb) => [...tb.rows].slice(0, 14).forEach((r, i) => { r.style.animationDelay = (0.12 + i * 0.025) + 's'; r.classList.add('row-in'); }));
  $$('.list-cards', el).forEach((lc) => [...lc.children].slice(0, 10).forEach((c, i) => { c.style.animationDelay = (0.1 + i * 0.04) + 's'; c.classList.add('row-in'); }));
}

async function refresh() {
  S.data = null; renderShell(); renderView();
  try { await loadCategories(); await loadStoreData(); } catch (e) { toast(friendlyError(e), true); }
  renderView();
}

// ---------- auth ----------
function renderAuth(mode = 'in', msg = '') {
  $('#app').innerHTML = `<div class="auth"><div class="auth-card">
    <div class="brand"><div class="logo">D</div>Daraz Ledger</div>
    <h1>${mode === 'in' ? 'Welcome back' : 'Create your account'}</h1>
    <p>${mode === 'in' ? 'Sign in to your store ledger.' : 'New accounts need the admin’s approval before they can see data.'}</p>
    <div class="tabs-inline"><button class="${mode === 'in' ? 'on' : ''}" data-m="in">Sign in</button><button class="${mode === 'up' ? 'on' : ''}" data-m="up">Sign up</button></div>
    <form id="auth-form" class="grid" style="gap:12px">
      ${mode === 'up' ? field('Full name', inp('full_name', '', 'required autocomplete="name"')) : ''}
      ${field('Email', inp('email', '', 'type="email" required autocomplete="email"'))}
      ${field('Password', inp('password', '', `type="password" required minlength="6" autocomplete="${mode === 'in' ? 'current-password' : 'new-password'}"`))}
      <button class="btn primary" style="height:44px">${mode === 'in' ? 'Sign in' : 'Create account'}</button>
      ${mode === 'in' ? '<button type="button" class="btn ghost sm" id="forgot">Forgot password?</button>' : ''}
      <div id="auth-msg" class="hint" style="font-size:13px">${esc(msg)}</div>
    </form></div></div>`;
  $$('[data-m]').forEach((b) => b.addEventListener('click', () => renderAuth(b.dataset.m)));
  $('#forgot')?.addEventListener('click', async () => {
    const email = $('[name=email]').value.trim();
    if (!email) return ($('#auth-msg').textContent = 'Type your email first.');
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    $('#auth-msg').textContent = error ? error.message : 'Check your email for a reset link.';
  });
  $('#auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = formData(e.target); const btn = $('button.primary', e.target); btn.disabled = true;
    $('#auth-msg').textContent = '';
    try {
      if (mode === 'in') {
        const { error } = await sb.auth.signInWithPassword({ email: f.email, password: f.password });
        if (error) throw error;
      } else {
        const { data, error } = await sb.auth.signUp({ email: f.email, password: f.password, options: { data: { full_name: f.full_name }, emailRedirectTo: location.origin + location.pathname } });
        if (error) throw error;
        if (!data.session) renderAuth('in', 'Account created. Confirm the link we emailed you, then sign in.');
      }
    } catch (err) { $('#auth-msg').textContent = err.message; $('#auth-msg').className = 'hint bad'; btn.disabled = false; }
  });
}

function renderPending() {
  $('#app').innerHTML = `<div class="auth"><div class="auth-card">
    <div class="brand"><div class="logo">D</div>Daraz Ledger</div>
    <h1>Waiting for approval</h1>
    <p>You’re signed in as <b>${esc(S.profile?.email || S.session.user.email)}</b>. The admin needs to activate your account and give you access to a store.</p>
    <div class="chip-row"><button class="btn primary" id="re">Check again</button><button class="btn" id="so">Sign out</button></div>
  </div></div>`;
  $('#re').addEventListener('click', boot);
  $('#so').addEventListener('click', signOut);
}

async function signOut() { await sb.auth.signOut(); S.profile = null; S.data = null; renderAuth(); }

async function boot() {
  const { data: { session } } = await sb.auth.getSession();
  S.session = session;
  if (!session) return renderAuth();
  const { data: prof, error } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  if (error) { toast(error.message, true); return renderAuth(); }
  S.profile = prof;
  if (!prof || !prof.active) return renderPending();
  const { data: stores, error: e2 } = await sb.from('stores').select('*').order('name');
  if (e2) toast(e2.message, true);
  S.stores = stores || [];
  if (!S.stores.some((s) => s.id === S.storeId)) S.storeId = S.stores[0]?.id || null;
  if (S.storeId) localStorage.setItem('ledger.store', S.storeId);
  const h = location.hash.replace('#/', '');
  if (NAV.some((n) => n[0] === h)) S.view = h;
  await refresh();
}

let lastUser = null;
sb.auth.onAuthStateChange((evt, session) => {
  const uid = session?.user?.id || null;
  if (evt === 'PASSWORD_RECOVERY') {
    const pw = prompt('Enter a new password (at least 6 characters):');
    if (pw) sb.auth.updateUser({ password: pw }).then(({ error }) => toast(error ? error.message : 'Password updated', !!error));
  }
  if (uid !== lastUser) { lastUser = uid; if (evt !== 'INITIAL_SESSION') boot(); }
});
window.addEventListener('hashchange', () => {
  const h = location.hash.replace('#/', '');
  if (S.profile?.active && h && h !== S.view && NAV.some((n) => n[0] === h)) { S.view = h; renderShell(); renderView(); }
});
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  // always check for a new version; reload once when an update takes over so old cached code never lingers
  const hadController = !!navigator.serviceWorker.controller; let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => r.update()).catch(() => {});
}

// expose for views.js
window.Ledger = {
  sb, S, $, $$, esc, num, nOrNull, money, pct, monthKey, monthLabel, dateLabel, today, sum, groupBy, debounce, icon,
  store, settings, DEFAULT_SETTINGS, isAdmin, canFinance, purchasesOnly, canWrite, canDelete, role, toast, save, remove, friendlyError,
  fetchAll, refresh, loadStoreData, renderView, renderShell, go, periodLabel, inPeriod, monthInPeriod, periodRange,
  darazCalc, DZ, dzCalc, dzShipping, dzPriceFor, orderStats, monthlyLedger, productEconomics, avgRiderPerParcel, dataAlerts, downloadCSV,
  prevPeriodRange, inRange, monthInRange, countUp, growBars, reduceMotion,
  modal, field, inp, sel, makeChart, chartColors, productName, vendorName, categoryOf, commissionOf, currentCost, indexData, boot,
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else setTimeout(boot, 0);
})();
