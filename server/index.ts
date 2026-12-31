// Payroll report: an admin can view or send it from the app, and the database asks for it every other Monday.
import { build, period } from './report.js';
const URL_ = Deno.env.get('SUPABASE_URL')!, KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const cors = { 'Access-Control-Allow-Origin': 'https://tdavis933.github.io', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-supabase-api-version, x-region', 'Vary': 'Origin' };
const out = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const rpc = async (fn: string, body: unknown) => { const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(`${fn}: ${r.status} ${await r.text()}`); return r.status === 204 ? null : r.json(); };
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return out({ error: 'Not allowed' }, 405);
  let key = '';
  try {
    const body = await req.json().catch(() => ({})), cron = req.headers.get('x-report-key');
    if (cron) { if (!(await rpc('report_key_ok', { p_key: cron }))) return out({ error: 'Not allowed' }, 401); }
    else {
      const a = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: KEY, Authorization: req.headers.get('authorization') || '' } });
      if (!a.ok) return out({ error: 'Sign in again.' }, 401);
      if (!(await rpc('report_admin', { p_user: (await a.json()).id }))) return out({ error: 'Only admins can see payroll.' }, 403);
    }
    const test = !!cron && body.test === true, back = test ? 0 : cron ? -1 : Math.max(-26, Math.min(0, Math.trunc(Number(body.back) || 0)));
    const set = await rpc('report_settings', {}), p = period(set.anchor, set.today, back), x = await rpc('payroll_input', { p_from: p.from, p_to: p.to }), r = build(x, p, set.today);
    if (set.only_to) x.emails = [set.only_to];
    const ready = !!Deno.env.get('RESEND_API_KEY') && !!set.sender;
    if (!cron && body.action !== 'send') return out({ ...r, ...p, ready, to: x.emails, last: set.last });
    key = test ? `payroll-test-${Date.now()}` : cron ? `payroll-${p.monday}` : `payroll-${p.monday}-${Date.now()}`;
    if (!ready) { if (cron) await rpc('report_done', { p_key: key, p_error: 'Email is not set up yet' }); return out({ error: 'Email is not set up yet.' }, 503); }
    if (!x.emails.length) throw new Error('Nobody to send to');
    if (!(await rpc('report_claim', { p_key: key }))) return out({ ok: true, already: true });
    const m = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json', 'Idempotency-Key': key }, body: JSON.stringify({ from: set.sender, to: x.emails, subject: (test ? 'Test: ' : '') + r.subject, html: r.html, text: r.text }) });
    const said = await m.text();
    await rpc('report_done', { p_key: key, p_error: m.ok ? null : `${m.status} ${said}`.slice(0, 400) });
    return m.ok ? out({ ok: true, to: x.emails }) : out({ error: 'The email service refused it. Ask Claude to check the report log.' }, 502);
  } catch (e) { console.error(e); if (key) await rpc('report_done', { p_key: key, p_error: String(e).slice(0, 400) }).catch(() => {}); return out({ error: 'Something went wrong making the report.' }, 500); }
});
