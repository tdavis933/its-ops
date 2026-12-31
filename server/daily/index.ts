// Daily report: the database calls this a couple of minutes after someone submits a day. Nobody else can.
import { layout, subject } from './layout.js';
const URL_ = Deno.env.get('SUPABASE_URL')!, KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const out = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
const rpc = async (fn: string, body: unknown) => { const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(`${fn}: ${r.status} ${await r.text()}`); return r.status === 204 ? null : r.json(); };
Deno.serve(async (req) => {
  if (req.method !== 'POST') return out({ error: 'Not allowed' }, 405);
  try {
    const cron = req.headers.get('x-report-key');
    if (!cron || !(await rpc('report_key_ok', { p_key: cron }))) return out({ error: 'Not allowed' }, 401);
    const x = await rpc('daily_due', {}), to = x.only_to ? [x.only_to] : x.emails, api = Deno.env.get('RESEND_API_KEY');
    let sent = 0;
    for (const r of x.rows) {
      if (!(await rpc('report_claim', { p_key: r.key }))) continue;
      let error: string | null = null;
      try {
        if (!api || !x.sender || !to.length) throw new Error('Email is not set up yet');
        const m = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { Authorization: `Bearer ${api}`, 'Content-Type': 'application/json', 'Idempotency-Key': r.key }, body: JSON.stringify({ from: x.sender, to, subject: subject(r), html: layout(r.body), text: r.body }) });
        const said = await m.text();
        if (!m.ok) error = `${m.status} ${said}`;
      } catch (e) { error = String(e); }
      if (!error) sent++;
      await rpc('report_done', { p_key: r.key, p_error: error?.slice(0, 400) ?? null });
    }
    return out({ ok: true, sent });
  } catch (e) { console.error(e); return out({ error: 'Something went wrong.' }, 500); }
});
