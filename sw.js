// Keeps the whole app on the device so it opens with no service. It never stores or sends what you type.
const V='its-ops-a6371b3505',F=["index.html", "cloud.js", "supabase.js", "manifest.webmanifest", "pdf.min.js", "pdf.worker.min.js", "mono.woff2", "sans.woff2", "icon-180.png", "icon-192.png", "icon-512.png", "logo-light.png", "logo-dark.png", "logo-email.png", "mark-ink.png", "mark-accent.png"];
addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(V);await c.addAll(F.map(f=>new Request(f,{cache:'reload'})));await skipWaiting()})()));
addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('its-ops-')&&k!==V)await caches.delete(k);await clients.claim()})()));
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;e.respondWith((async()=>{const c=await caches.open(V);const hit=await c.match(e.request.mode==='navigate'?'index.html':e.request,{ignoreSearch:true});if(hit)return hit;e.waitUntil(refill());return fetch(e.request)})())});
// Another app on the same address may clear this copy, so put it back whenever something is missing.
let filling;const refill=()=>filling??=(async()=>{try{const c=await caches.open(V);for(const f of F)if(!await c.match(f))await c.add(new Request(f,{cache:'reload'}))}catch{}finally{filling=null}})();
