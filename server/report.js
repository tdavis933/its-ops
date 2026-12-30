// Turns punches, submitted days and finished visits into the payroll report. No network or database code in here.
const Q = ms => Math.floor(ms / 6e4) * 6e4, len = p => Q(p.out) - Q(p.in);
const drove = p => p.drive ? Q(p.arr || p.out) - Q(p.in) : p.what === 'Drive' ? len(p) : 0;
export const dur = ms => { const m = Math.max(0, Math.floor(ms / 6e4)); return Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm'; };
const dec = ms => (ms / 36e5).toFixed(2);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const addDays = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
export const nice = (d, o = { weekday: 'short', month: 'short', day: 'numeric' }) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
// Pay periods are two weeks, Sunday to Saturday, and payroll is the Monday after. `anchor` is any payroll Monday.
export const period = (anchor, today, back = 0) => {
  const n = Math.floor((Date.parse(today + 'T12:00:00Z') - Date.parse(addDays(anchor, -15) + 'T12:00:00Z')) / 864e5 / 14) + back;
  const from = addDays(anchor, -15 + n * 14); return { from, to: addDays(from, 13), monday: addDays(from, 15) };
};
export const build = (x, p, today) => {
  const tz = x.tz, day = ms => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms), time = ms => new Date(ms).toLocaleTimeString('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' });
  const jobs = new Map(x.jobs.map(j => [j.id, j])), sent = new Set(x.days.map(d => d.who + '|' + d.day));
  const all = x.punches.filter(q => { const d = day(q.in); return d >= p.from && d <= p.to; }).sort((a, b) => a.in - b.in);
  const open = all.filter(q => !q.out), done = all.filter(q => q.out && q.what !== 'Lunch');
  const cname = q => jobs.get(q.job)?.client || q.label || 'Deleted job', sum = (l, f = len) => l.reduce((s, q) => s + f(q), 0);
  const people = x.people.map(m => ({ ...m, l: done.filter(q => q.who === m.id) })).filter(m => m.active || m.l.length), over = today > p.to;
  const warn = [];
  for (const q of open) warn.push(`${q.name} never clocked out on ${nice(day(q.in))} (in at ${time(q.in)}, ${q.what === 'Job' ? cname(q) : q.what}). That time is not counted.`);
  for (const m of people) { const miss = [...new Set(m.l.map(q => day(q.in)))].filter(d => !sent.has(m.id + '|' + d)); if (miss.length) warn.push(`${m.name} has not submitted ${miss.map(d => nice(d)).join(', ')}. Those hours may still change.`); }
  const weeks = [[p.from, addDays(p.from, 6)], [addDays(p.from, 7), p.to]];
  const persons = people.map(m => ({ name: m.name, total: sum(m.l), drive: sum(m.l, drove), weeks: weeks.map(([a, b]) => { const l = m.l.filter(q => day(q.in) >= a && day(q.in) <= b); return { a, b, total: sum(l), days: [...new Set(l.map(q => day(q.in)))].map(d => { const t = l.filter(q => day(q.in) === d); return { d, total: sum(t), drive: sum(t, drove), ok: sent.has(m.id + '|' + d) }; }) }; }) }));
  const groups = new Map(), grp = n => { const k = n.trim().toLowerCase(); if (!groups.has(k)) groups.set(k, { name: n.trim(), l: [], work: [] }); return groups.get(k); };
  for (const q of done) if (q.what === 'Job') grp(cname(q)).l.push(q);
  for (const j of x.jobs) {
    for (const e of j.log || []) if (e.r !== undefined && e.d >= p.from && e.d <= p.to) grp(j.client).work.push({ d: e.d, type: j.type, t: e.t });
    const g = groups.get((j.client || '').trim().toLowerCase()); if (g && j.used?.length && g.l.some(q => q.job === j.id)) g.work.push({ d: '', type: j.type, t: 'Visit not finished in the app yet.\nParts used so far: ' + j.used.join(', ') });
  }
  const clients = [...groups.values()].map(g => ({ ...g, total: sum(g.l), drive: sum(g.l, drove), visits: [...new Set(g.l.map(q => day(q.in)))].sort(), who: [...new Set(g.l.map(q => q.name))].map(n => n + ' ' + dur(sum(g.l.filter(q => q.name === n)))), work: g.work.sort((a, b) => (a.d || '9') < (b.d || '9') ? -1 : 1) })).sort((a, b) => a.name.localeCompare(b.name));
  const other = [...new Set(done.filter(q => q.what !== 'Job').map(q => q.what))].map(w => [w, sum(done.filter(q => q.what === w))]), edits = done.filter(q => q.why);
  const off = (x.off || []).filter(o => o.from <= p.to && o.to >= p.from).sort((a, b) => a.from < b.from ? -1 : 1).map(o => { const t = v => { const [h, m] = v.split(':').map(Number); return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' AM' : ' PM'); }; return `${o.name || 'Someone'}: ${nice(o.from)}${o.to !== o.from ? ' to ' + nice(o.to) : ''}${o.t0 && o.from === o.to ? `, ${t(o.t0)} to ${t(o.t1)}` : ''}${o.why ? ` (${o.why})` : ''}`; });
  const range = nice(p.from, { month: 'short', day: 'numeric' }) + ' to ' + nice(p.to, { month: 'short', day: 'numeric', year: 'numeric' }), subject = `ITS payroll report: ${range}`;
  // email
  const S = { c: 'padding:7px 8px;border-bottom:1px solid #dfe4e9;text-align:left;vertical-align:top', r: 'padding:7px 8px;border-bottom:1px solid #dfe4e9;text-align:right;white-space:nowrap;vertical-align:top', h: 'padding:7px 8px;border-bottom:2px solid #1d5fbf;text-align:left;font-size:13px;color:#53606d', t: 'width:100%;border-collapse:collapse;font-size:15px;color:#1b2632' };
  const H2 = t => `<h2 style="font-size:19px;line-height:1.3;margin:28px 0 8px;color:#1b2632">${t}</h2>`, soft = t => `<span style="color:#53606d">${t}</span>`;
  const html = `<div style="background:#ffffff;color:#1b2632;font:16px/1.45 Arial,Helvetica,sans-serif;max-width:640px;margin:0 auto;padding:16px">
<h1 style="font-size:23px;line-height:1.25;margin:0;color:#1b2632">Payroll report</h1><p style="margin:4px 0 0;color:#53606d">${esc(range)}. Payroll Monday: ${esc(nice(p.monday, { month: 'long', day: 'numeric' }))}.</p>
${over ? '' : '<p style="margin:14px 0 0"><strong>This pay period is not over yet.</strong></p>'}
${warn.length ? `<div style="margin:16px 0 0;padding:12px 14px;border:1px solid #b3261e;border-radius:6px"><strong style="color:#b3261e">Check before payroll</strong><ul style="margin:6px 0 0;padding-left:20px">${warn.map(w => `<li>${esc(w)}</li>`).join('')}</ul></div>` : over && done.length ? '<p style="margin:14px 0 0">Every day worked has been submitted.</p>' : ''}
${H2('Hours')}${persons.map(m => `<table style="${S.t};margin-bottom:18px"><tr><th style="${S.h}">${esc(m.name)}</th><th style="${S.h};text-align:right">Driving</th><th style="${S.h};text-align:right">Hours</th></tr>
${m.weeks.map(w => w.days.map(d => `<tr><td style="${S.c}">${esc(nice(d.d))}${d.ok ? '' : ' <span style="color:#b3261e">not submitted</span>'}</td><td style="${S.r}">${d.drive ? dur(d.drive) : ''}</td><td style="${S.r}">${dur(d.total)}</td></tr>`).join('') + `<tr><td style="${S.c}" colspan="2">${soft('Week of ' + esc(nice(w.a, { month: 'short', day: 'numeric' })))}</td><td style="${S.r}">${dur(w.total)}</td></tr>`).join('')}
<tr><td style="${S.c}" colspan="2"><strong>Total</strong></td><td style="${S.r}"><strong>${dur(m.total)}</strong><br>${soft(dec(m.total) + ' hours')}</td></tr></table>`).join('')}
${H2('Time and parts by client')}${clients.map(c => `<div style="border-top:1px solid #dfe4e9;padding:12px 0"><strong>${esc(c.name)}</strong>${c.l.length ? `<br>${c.visits.length} visit${c.visits.length > 1 ? 's' : ''} (${esc(c.visits.map(d => nice(d, { month: 'short', day: 'numeric' })).join(', '))})<br>On site ${dur(c.total - c.drive)}, driving ${dur(c.drive)}, total <strong>${dur(c.total)}</strong><br>${soft(esc(c.who.join(', ')))}` : `<br>${soft('No time logged in this pay period.')}`}${c.work.map(w => `<div style="margin-top:8px">${w.d ? soft(esc(nice(w.d) + ', ' + w.type)) + '<br>' : ''}${esc(w.t).replace(/\n/g, '<br>')}</div>`).join('')}</div>`).join('') || '<p style="margin:0">No client visits logged.</p>'}
${other.length ? H2('Time not tied to a client') + `<table style="${S.t}">${other.map(([w, t]) => `<tr><td style="${S.c}">${esc(w)}</td><td style="${S.r}">${dur(t)}</td></tr>`).join('')}</table>` : ''}
${off.length ? H2('Time off') + `<ul style="margin:0;padding-left:20px">${off.map(o => `<li>${esc(o)}</li>`).join('')}</ul>` : ''}
${edits.length ? H2('Times changed or added by hand') + `<ul style="margin:0;padding-left:20px">${edits.map(q => `<li>${esc(q.name)}, ${esc(nice(day(q.in)))}, ${esc(q.what === 'Job' ? cname(q) : q.what)}, ${time(q.in)} to ${time(q.out)}: ${esc(q.why)}</li>`).join('')}</ul>` : ''}
<p style="margin:26px 0 0;font-size:14px;color:#53606d">Lunch is left out. Driving is included in the hours. Overtime and dollar amounts are not calculated.</p></div>`;
  const text = [subject, `Payroll Monday: ${nice(p.monday)}`, ...(over ? [] : ['This pay period is not over yet.']), ...(warn.length ? ['', 'CHECK BEFORE PAYROLL', ...warn.map(w => '- ' + w)] : []), '', 'HOURS', ...persons.flatMap(m => [`${m.name}: ${dur(m.total)} (${dec(m.total)} hours), driving ${dur(m.drive)}`, ...m.weeks.flatMap(w => [...w.days.map(d => `  ${nice(d.d)}: ${dur(d.total)}${d.ok ? '' : ' (not submitted)'}`), `  Week of ${nice(w.a, { month: 'short', day: 'numeric' })}: ${dur(w.total)}`])]), '', 'TIME AND PARTS BY CLIENT', ...(clients.length ? clients.flatMap(c => [`${c.name}: ${c.visits.length} visits, on site ${dur(c.total - c.drive)}, driving ${dur(c.drive)}, total ${dur(c.total)}`, ...c.work.map(w => '  ' + (w.d ? nice(w.d) + ': ' : '') + w.t.replace(/\n/g, '\n  '))]) : ['No client visits logged.']), ...(other.length ? ['', 'NOT TIED TO A CLIENT', ...other.map(([w, t]) => `${w}: ${dur(t)}`)] : []), ...(off.length ? ['', 'TIME OFF', ...off.map(o => '- ' + o)] : []), ...(edits.length ? ['', 'CHANGED OR ADDED BY HAND', ...edits.map(q => `- ${q.name}, ${nice(day(q.in))}, ${time(q.in)} to ${time(q.out)}: ${q.why}`)] : []), '', 'Lunch is left out. Driving is included in the hours. Overtime and dollar amounts are not calculated.'].join('\n');
  return { subject, html, text, warnings: warn.length, total: sum(done) };
};
