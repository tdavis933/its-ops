// Turns the plain daily report into a readable email. Everything typed by a person is escaped.
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const layout = text => {
  const l = String(text).split('\n'), font = 'font-family:Arial,Helvetica,sans-serif;color:#1b2632;';
  return `<div style="${font}font-size:16px;line-height:1.5;max-width:640px;margin:0 auto;padding:16px"><img src="https://tdavis933.github.io/its-ops/logo-email.png" width="220" alt="Intelligent Technology Solutions" style="display:block;border:0;margin:0 0 14px -10px">` + l.map((x, i) => {
    if (!x.trim()) return '';
    if (i === 0) return `<h1 style="font-size:21px;line-height:1.3;margin:0 0 10px">${esc(x)}</h1>`;
    if (/^[A-Z][A-Z ]{3,}$/.test(x)) return `<h2 style="font-size:14px;letter-spacing:.04em;margin:24px 0 6px;padding-bottom:5px;border-bottom:2px solid #1d5fc4;color:#1d5fc4">${esc(x)}</h2>`;
    if (x.startsWith('- ')) return `<p style="margin:12px 0 2px;font-weight:bold">${esc(x.slice(2))}</p>`;
    const deep = (/^ */.exec(x)[0].length / 2) | 0, t = x.trim();
    return `<p style="margin:2px 0;padding-left:${Math.min(deep, 3) * 14}px${/:$/.test(t) && deep ? ';color:#53606d' : ''}">${esc(t)}</p>`;
  }).join('') + '<p style="margin:28px 0 0;font-size:13px;color:#53606d">Sent by ITS Operations when the day was submitted.</p></div>';
};
export const subject = r => (r.again ? 'Updated: ' : '') + 'ITS daily report, ' + new Date(r.day + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
