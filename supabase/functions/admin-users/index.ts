// Admin-only user management for Daraz Ledger.
// Creates ready-to-use accounts (no confirmation email), resets passwords, deletes accounts.
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const ROLES = ['admin', 'manager', 'staff', 'viewer'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const service = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  // Who is calling? Must be an active admin.
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: who, error: whoErr } = await service.auth.getUser(token);
  if (whoErr || !who?.user) return json({ error: 'Not signed in' }, 401);
  const { data: me } = await service.from('profiles').select('role, active').eq('id', who.user.id).maybeSingle();
  if (!me || !me.active || me.role !== 'admin') return json({ error: 'Only an admin can manage users' }, 403);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: 'Invalid JSON' }, 400); }
  const action = String(body.action || '');

  if (action === 'create') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const full_name = String(body.full_name || '').trim() || null;
    const role = ROLES.includes(String(body.role)) ? String(body.role) : 'viewer';
    const finance = !!body.finance;
    const stores = Array.isArray(body.stores) ? body.stores.map(String) : [];
    if (!email || !email.includes('@')) return json({ error: 'A valid email is required' }, 400);
    if (password.length < 6) return json({ error: 'Password must be at least 6 characters' }, 400);

    const { data: created, error } = await service.auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { full_name },
    });
    if (error) return json({ error: error.message }, 400);
    const id = created.user.id;
    // profile row is created by the on_auth_user_created trigger; set its access
    const { error: pErr } = await service.from('profiles')
      .upsert({ id, email, full_name, role, active: true, perms: { finance } });
    if (pErr) return json({ error: pErr.message }, 500);
    if (stores.length) {
      const { error: mErr } = await service.from('store_members').insert(stores.map((store_id) => ({ store_id, user_id: id })));
      if (mErr) return json({ error: mErr.message }, 500);
    }
    return json({ ok: true, id });
  }

  if (action === 'set_password') {
    const id = String(body.user_id || ''); const password = String(body.password || '');
    if (password.length < 6) return json({ error: 'Password must be at least 6 characters' }, 400);
    const { error } = await service.auth.admin.updateUserById(id, { password });
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  }

  if (action === 'delete') {
    const id = String(body.user_id || '');
    if (id === who.user.id) return json({ error: 'You cannot delete your own account' }, 400);
    const { error } = await service.auth.admin.deleteUser(id);
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  }

  return json({ error: 'Unknown action' }, 400);
});
