// Two-way Google Sheets sync for Daraz Ledger.
// The Apps Script in the user's sheet calls this with an "x-sync-key" made in the app (Settings → Google Sheets).
// Actions: ping, schema, pull, push. The tab layout lives here, so the sheet script stays generic.
import { createClient, SupabaseClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-sync-key',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

type Col = { h: string; f: string; t: string; ro?: boolean; req?: boolean; opts?: string[] };
type Tab = { key: string; title: string; table: string; cols: Col[]; sort: string };

const STATUSES = ['Ordered', 'Shipped', 'Delivered', 'Returned', 'Damaged', 'Cancelled'];
const TABS: Tab[] = [
  { key: 'purchases', title: 'App · Purchases', table: 'orders', sort: 'order_date', cols: [
    { h: 'ID', f: 'id', t: 'id' }, { h: 'Store', f: 'store', t: 'store' },
    { h: 'Date', f: 'order_date', t: 'date', req: true }, { h: 'Product', f: 'product', t: 'product', req: true },
    { h: 'Variant', f: 'variant', t: 'text' }, { h: 'Vendor', f: 'vendor', t: 'vendor' },
    { h: 'Qty', f: 'qty', t: 'int', req: true }, { h: 'Price per unit', f: 'unit_cost', t: 'money' },
    { h: 'Total', f: '_total', t: 'money', ro: true },
    { h: 'Payment', f: 'vendor_paid', t: 'enum', opts: ['Paid', 'Pending'] },
    { h: 'Bought for', f: 'purpose', t: 'enum', opts: ['Daraz', 'Personal'] },
    { h: 'Status', f: 'status', t: 'enum', opts: STATUSES },
    { h: 'Daraz order no', f: 'daraz_order_no', t: 'text' }, { h: 'Sale price', f: 'sale_price', t: 'money' },
    { h: 'Notes', f: 'notes', t: 'text' }] },
  { key: 'products', title: 'App · Products & prices', table: 'products', sort: 'name', cols: [
    { h: 'ID', f: 'id', t: 'id' }, { h: 'Store', f: 'store', t: 'store' },
    { h: 'Product', f: 'name', t: 'text', req: true }, { h: 'Category', f: 'category', t: 'category' },
    { h: 'Cost price', f: '_cost', t: 'money' }, { h: 'Cost from vendor', f: '_cost_vendor', t: 'vendor' },
    { h: 'Price updated', f: '_cost_date', t: 'date', ro: true },
    { h: 'Daraz sale price', f: 'sale_price', t: 'money' },
    { h: 'Fulfilment', f: 'fulfilment', t: 'enum', opts: ['FBM', 'FBD'] },
    { h: 'Active', f: 'active', t: 'enum', opts: ['Yes', 'No'] },
    { h: 'SKU', f: 'sku', t: 'text' }, { h: 'Notes', f: 'notes', t: 'text' }] },
  { key: 'vendors', title: 'App · Vendors', table: 'vendors', sort: 'name', cols: [
    { h: 'ID', f: 'id', t: 'id' }, { h: 'Store', f: 'store', t: 'store' },
    { h: 'Vendor', f: 'name', t: 'text', req: true }, { h: 'Type', f: 'kind', t: 'enum', opts: ['Supplier', 'Packaging', 'Other'] },
    { h: 'Contact person', f: 'contact_person', t: 'text' }, { h: 'Phone', f: 'phone', t: 'text' },
    { h: 'Address', f: 'address', t: 'text' }, { h: 'Notes', f: 'notes', t: 'text' }] },
  { key: 'rider', title: 'App · Rider payments', table: 'rider_payments', sort: 'pay_date', cols: [
    { h: 'ID', f: 'id', t: 'id' }, { h: 'Store', f: 'store', t: 'store' },
    { h: 'Date', f: 'pay_date', t: 'date', req: true }, { h: 'Rider', f: 'rider_name', t: 'text' },
    { h: 'Parcels', f: 'parcels', t: 'int' }, { h: 'Rate per parcel', f: 'rate_per_parcel', t: 'money' },
    { h: 'Amount', f: 'amount', t: 'money', req: true }, { h: 'Paid from', f: 'account', t: 'text' },
    { h: 'Notes', f: 'notes', t: 'text' }] },
  { key: 'ads', title: 'App · Ad spend', table: 'ad_spend', sort: 'month', cols: [
    { h: 'ID', f: 'id', t: 'id' }, { h: 'Store', f: 'store', t: 'store' },
    { h: 'Month', f: 'month', t: 'month', req: true },
    { h: 'Platform', f: 'platform', t: 'enum', opts: ['Daraz Sponsored', 'Facebook / Instagram', 'TikTok', 'Google', 'Other'] },
    { h: 'Amount', f: 'amount', t: 'money', req: true }, { h: 'Orders from ads', f: 'orders', t: 'int' },
    { h: 'Sales from ads', f: 'sales', t: 'money' }, { h: 'Notes', f: 'notes', t: 'text' }] },
  { key: 'vpay', title: 'App · Vendor payments', table: 'vendor_payments', sort: 'pay_date', cols: [
    { h: 'ID', f: 'id', t: 'id' }, { h: 'Store', f: 'store', t: 'store' },
    { h: 'Date', f: 'pay_date', t: 'date', req: true }, { h: 'Vendor', f: 'vendor', t: 'vendor', req: true },
    { h: 'Amount', f: 'amount', t: 'money', req: true }, { h: 'Transaction ID', f: 'txn_ref', t: 'text' },
    { h: 'Paid from', f: 'account', t: 'text' }, { h: 'Notes', f: 'notes', t: 'text' }] },
  { key: 'settle', title: 'App · Daraz payments', table: 'settlements', sort: 'period_end', cols: [
    { h: 'ID', f: 'id', t: 'id' }, { h: 'Store', f: 'store', t: 'store' },
    { h: 'Statement no', f: 'statement_no', t: 'text' }, { h: 'From', f: 'period_start', t: 'date' },
    { h: 'To', f: 'period_end', t: 'date', req: true }, { h: 'Amount received', f: 'amount', t: 'money', req: true },
    { h: 'Bank account', f: 'account', t: 'text' }, { h: 'Notes', f: 'notes', t: 'text' }] },
];

async function sha256(s: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
async function fetchAll(sb: SupabaseClient, table: string, storeIds: string[], cols = '*') {
  const out: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(table).select(cols).in('store_id', storeIds).range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...(data as Record<string, unknown>[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}
const low = (s: unknown) => String(s ?? '').trim().toLowerCase();
const clean = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim();

// ---- value parsing (sheet → database) ----
function parseNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? v : null;
  const s = String(v).replace(/rs\.?|pkr|,|\s/gi, '');
  if (s === '') return null;
  const n = Number(s);
  if (!isFinite(n)) throw new Error(`“${v}” is not a number`);
  return n;
}
function parseDate(v: unknown, month = false): string | null {
  const s = String(v ?? '').trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?/);
  if (m) {
    const d = month ? 1 : Number(m[3] || 1);
    return `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/); // dd/mm/yyyy
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${month ? '01' : m[1].padStart(2, '0')}`;
  const t = Date.parse(s);
  if (!isNaN(t)) { const d = new Date(t); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${month ? '01' : String(d.getUTCDate()).padStart(2, '0')}`; }
  throw new Error(`“${v}” is not a date (use YYYY-MM-DD)`);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  // ---- who is calling ----
  const key = (req.headers.get('x-sync-key') || '').trim();
  if (!key) return json({ error: 'Missing sync key' }, 401);
  const { data: k } = await sb.from('sheet_sync_keys').select('id,user_id,revoked,vendor_id').eq('key_hash', await sha256(key)).maybeSingle();
  if (!k || k.revoked) return json({ error: 'This sync key is not valid. Make a new one in the app: Settings → Google Sheets.' }, 401);
  const { data: me } = await sb.from('profiles').select('role,active').eq('id', k.user_id).maybeSingle();
  if (!me || !me.active || me.role !== 'admin') return json({ error: 'The account that made this key is no longer an active admin.' }, 403);

  let body: Record<string, any>;
  try { body = await req.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
  await sb.from('sheet_sync_keys').update({ last_used_at: new Date().toISOString(), last_sheet: body.sheet ? String(body.sheet).slice(0, 200) : null }).eq('id', k.id);

  // A key can be limited to one vendor: then the sheet only sees and edits that vendor's purchases and payments.
  let scope: { id: string; name: string; store_id: string } | null = null;
  if (k.vendor_id) {
    const { data: sv } = await sb.from('vendors').select('id,name,store_id').eq('id', k.vendor_id).maybeSingle();
    if (!sv) return json({ error: 'The vendor this key was made for no longer exists. Make a new key.' }, 403);
    scope = sv;
  }
  const ACTIVE: Tab[] = scope
    ? TABS.filter((t) => t.key === 'purchases' || t.key === 'vpay').map((t) => ({ ...t, cols: t.cols.map((c) => (c.t === 'store' || c.t === 'vendor' ? { ...c, ro: true } : c)) }))
    : TABS;
  const action = String(body.action || '');
  const schema = ACTIVE.map(({ key, title, cols }) => ({ key, title, cols: cols.map(({ h, t, ro, req, opts }) => ({ h, t, ro: !!ro, req: !!req, opts })) }));
  if (action === 'ping') return json({ ok: true });
  if (action === 'schema') return json({ ok: true, tabs: schema });

  // ---- reference data ----
  const { data: storesData, error: se } = await sb.from('stores').select('id,name').order('name');
  if (se) return json({ error: se.message }, 500);
  const stores = (storesData || []).filter((s) => !scope || s.id === scope.store_id);
  const storeIds = stores.map((s) => s.id);
  if (!storeIds.length) return json({ error: 'No stores yet' }, 400);
  const storeName = Object.fromEntries(stores.map((s) => [s.id, s.name]));
  const { data: cats } = await sb.from('categories').select('id,name').order('name');
  const catName = Object.fromEntries((cats || []).map((c) => [c.id, c.name]));
  const products = await fetchAll(sb, 'products', storeIds);
  const vendors = await fetchAll(sb, 'vendors', storeIds);
  const prodName = Object.fromEntries(products.map((p) => [p.id, p.name]));
  const vendName = Object.fromEntries(vendors.map((v) => [v.id, v.name]));
  const prices = (await fetchAll(sb, 'vendor_prices', storeIds)).sort((a: any, b: any) =>
    String(b.effective_from).localeCompare(String(a.effective_from)) || String(b.created_at).localeCompare(String(a.created_at)));
  const curPrice: Record<string, any> = {};
  for (const p of prices as any[]) if (!curPrice[p.product_id]) curPrice[p.product_id] = p;

  if (action === 'pull') {
    const tabs: Record<string, unknown[][]> = {};
    for (const tab of ACTIVE) {
      let rows = tab.key === 'products' ? products : await fetchAll(sb, tab.table, storeIds);
      if (scope) rows = rows.filter((r: any) => r.vendor_id === scope!.id);
      rows.sort((a: any, b: any) => String(storeName[a.store_id]).localeCompare(String(storeName[b.store_id]))
        || String(a[tab.sort] ?? '').localeCompare(String(b[tab.sort] ?? '')) || String(a.created_at).localeCompare(String(b.created_at)));
      tabs[tab.key] = rows.map((r: any) => tab.cols.map((c) => {
        switch (c.f) {
          case 'store': return storeName[r.store_id] || '';
          case 'product': return prodName[r.product_id] || '';
          case 'vendor': return vendName[r.vendor_id] || '';
          case 'category': return catName[r.category_id] || '';
          case '_total': return r.unit_cost == null ? '' : Math.round(Number(r.unit_cost) * Number(r.qty) * 100) / 100;
          case '_cost': return curPrice[r.id] ? Number(curPrice[r.id].price) : '';
          case '_cost_vendor': return curPrice[r.id] ? vendName[curPrice[r.id].vendor_id] || '' : '';
          case '_cost_date': return curPrice[r.id]?.effective_from || '';
          case 'active': return r.active === false ? 'No' : 'Yes';
          case 'month': return r.month ? String(r.month).slice(0, 7) : '';
        }
        const v = r[c.f];
        if (v === null || v === undefined) return '';
        if (c.t === 'money' || c.t === 'int') return Number(v);
        return String(v);
      }));
    }
    return json({ ok: true, tabs: schema, data: tabs,
      lists: { store: stores.map((s) => s.name), product: [...new Set(products.map((p) => String(p.name)))].sort(), vendor: scope ? [scope.name] : [...new Set(vendors.map((v) => String(v.name)))].sort(), category: (cats || []).map((c) => c.name) } });
  }

  if (action === 'push') {
    const tab = ACTIVE.find((t) => t.key === body.tab);
    if (!tab) return json({ error: 'Unknown tab' }, 400);
    const rows: { i: number; v: Record<string, unknown>; del?: boolean }[] = Array.isArray(body.rows) ? body.rows.slice(0, 500) : [];
    const results: { i: number; ok: boolean; id?: string; error?: string; deleted?: boolean }[] = [];

    const findStore = (v: unknown, fallback?: string) => {
      const s = low(v);
      if (!s) { if (fallback) return fallback; if (stores.length === 1) return stores[0].id; throw new Error('Store is required'); }
      const hit = stores.find((x) => low(x.name) === s);
      if (!hit) throw new Error(`Unknown store “${clean(v)}”`);
      return hit.id;
    };
    const getProduct = async (storeId: string, name: unknown) => {
      const n = clean(name); if (!n) return null;
      let p: any = products.find((x) => x.store_id === storeId && low(x.name) === low(n));
      if (!p) {
        const { data, error } = await sb.from('products').insert({ store_id: storeId, name: n, fulfilment: 'FBM', active: true, notes: 'added from Google Sheet' }).select('*').single();
        if (error) throw new Error(error.message);
        p = data; products.push(p); prodName[p.id] = p.name;
      }
      return p.id as string;
    };
    const getVendor = async (storeId: string, name: unknown) => {
      const n = clean(name); if (!n) return null;
      let v: any = vendors.find((x) => x.store_id === storeId && low(x.name) === low(n));
      if (!v) {
        const { data, error } = await sb.from('vendors').insert({ store_id: storeId, name: n, kind: 'Supplier', notes: 'added from Google Sheet' }).select('*').single();
        if (error) throw new Error(error.message);
        v = data; vendors.push(v); vendName[v.id] = v.name;
      }
      return v.id as string;
    };

    for (const row of rows) {
      try {
        const id = clean(row.v?.ID);
        let existing: any = null;
        if (id) {
          const { data } = await sb.from(tab.table).select('*').eq('id', id).maybeSingle();
          if (!data || !storeIds.includes(data.store_id) || (scope && data.vendor_id !== scope.id)) throw new Error('This row is no longer in the app (deleted?). Clear the ID to add it again.');
          existing = data;
        }
        if (row.del) {
          if (!id) { results.push({ i: row.i, ok: true, deleted: true }); continue; }
          const { error } = await sb.from(tab.table).delete().eq('id', id);
          if (error) throw new Error(error.message);
          results.push({ i: row.i, ok: true, deleted: true }); continue;
        }
        const storeId = scope ? scope.store_id : findStore(row.v?.Store, existing?.store_id);
        const rec: Record<string, unknown> = { store_id: storeId };
        let cost: number | null | undefined, costVendor: string | null = null;
        for (const c of tab.cols) {
          if (c.ro || c.t === 'id' || c.t === 'store') continue;
          const raw = row.v?.[c.h];
          const empty = raw === null || raw === undefined || String(raw).trim() === '';
          if (c.req && empty) throw new Error(`${c.h} is required`);
          let val: unknown = null;
          if (!empty) {
            switch (c.t) {
              case 'date': val = parseDate(raw); break;
              case 'month': val = parseDate(raw, true); break;
              case 'money': val = parseNum(raw); break;
              case 'int': { const n = parseNum(raw); if (n !== null && !Number.isInteger(n)) throw new Error(`${c.h} must be a whole number`); val = n; break; }
              case 'enum': { const o = c.opts!.find((x) => low(x) === low(raw)); if (!o) throw new Error(`${c.h} must be one of: ${c.opts!.join(', ')}`); val = o; break; }
              case 'product': val = await getProduct(storeId, raw); break;
              case 'vendor': val = c.f.startsWith('_') ? clean(raw) : await getVendor(storeId, raw); break;
              case 'category': { const hit = (cats || []).find((x) => low(x.name) === low(raw)); if (!hit) throw new Error(`Unknown category “${clean(raw)}” – pick one from the list`); val = hit.id; break; }
              default: val = clean(raw);
            }
          }
          if (c.f === '_cost') { cost = val as number | null; continue; }
          if (c.f === '_cost_vendor') { costVendor = val as string | null; continue; }
          const field = c.f === 'product' ? 'product_id' : c.f === 'vendor' ? 'vendor_id' : c.f === 'category' ? 'category_id' : c.f;
          if (c.f === 'active') val = val !== 'No';
          rec[field] = val;
        }
        if (scope) rec.vendor_id = scope.id;
        // defaults for new rows
        if (tab.key === 'purchases') {
          if ((rec.qty as number) <= 0) throw new Error('Qty must be at least 1');
          rec.vendor_paid ??= existing?.vendor_paid ?? 'Pending'; rec.purpose ??= existing?.purpose ?? 'Daraz'; rec.status ??= existing?.status ?? 'Ordered';
          if (!existing) rec.redispatched = false;
        }
        if (tab.key === 'products') { rec.fulfilment ??= existing?.fulfilment ?? 'FBM'; rec.name = clean(rec.name); }
        if (tab.key === 'vendors') { rec.kind ??= existing?.kind ?? 'Supplier'; rec.name = clean(rec.name); }
        const q = existing ? sb.from(tab.table).update(rec).eq('id', id) : sb.from(tab.table).insert(rec);
        const { data, error } = await q.select('*').single();
        if (error) throw new Error(/duplicate key/.test(error.message) ? `${tab.key === 'vendors' ? 'A vendor' : 'A product'} with this name already exists in this store` : error.message);
        const saved: any = data;
        if (tab.key === 'products') { const at = products.findIndex((p) => p.id === saved.id); if (at >= 0) products[at] = saved; else products.push(saved); prodName[saved.id] = saved.name; }
        if (tab.key === 'vendors') { const at = vendors.findIndex((p) => p.id === saved.id); if (at >= 0) vendors[at] = saved; else vendors.push(saved); vendName[saved.id] = saved.name; }
        // product cost → new price-list entry when it changed
        if (tab.key === 'products' && cost != null) {
          const cur = curPrice[saved.id];
          const vendorId = costVendor ? await getVendor(storeId, costVendor) : cur?.vendor_id;
          if (!vendorId) throw new Error('Saved, but the cost price needs a vendor – fill “Cost from vendor”');
          if (!cur || Number(cur.price) !== cost || cur.vendor_id !== vendorId) {
            const today = new Date().toISOString().slice(0, 10);
            const { data: np, error: pe } = await sb.from('vendor_prices').insert({ store_id: storeId, product_id: saved.id, vendor_id: vendorId, price: cost, effective_from: today, notes: 'from Google Sheet' }).select('*').single();
            if (pe) throw new Error(pe.message);
            curPrice[saved.id] = np;
          }
        }
        results.push({ i: row.i, ok: true, id: saved.id });
      } catch (e) {
        results.push({ i: row.i, ok: false, error: (e as Error).message || String(e) });
      }
    }
    return json({ ok: true, results });
  }

  return json({ error: 'Unknown action' }, 400);
});
