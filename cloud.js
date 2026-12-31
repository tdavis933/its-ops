// Everything is saved on this device first, then synced with the ITS database. Records changed by two people are merged field by field.
(()=>{
const URL_='https://tomyinpsubnbbnwxibgh.supabase.co',KEY='sb_publishable_j-VNbWeDJzT2OzHREt1rKA_FZmddkTl';
const host=window.ITS_TEST_URL||URL_,sb=supabase.createClient(host,KEY,{auth:{storageKey:'itso-auth',detectSessionInUrl:false}});
const $=i=>document.getElementById(i),ls={get:k=>{try{return localStorage.getItem(k)}catch{return null}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch{}},del:k=>{try{localStorage.removeItem(k)}catch{}}};
// ---- merging
const same=(a,b)=>canon(a)===canon(b),canon=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(q=>[q,x[q]])):x);
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v),strip=d=>{if(!d)return d;const{u,...o}=d;return o};
const SLOT=['status','date','time','snooze','added','why','pre']; // these only make sense together
const ikey=x=>obj(x)?x.f||x.id||x.i||(x.n!==undefined?'n'+x.n:x.t!==undefined?(x.d||'')+'|'+x.t:canon(x)):canon(x);
const mlist=(b,m,t)=>{const ks=l=>l.map(ikey),uniq=l=>new Set(ks(l)).size===l.length;
if(![b,m,t].every(uniq)){const cnt=l=>{const c=new Map();for(const x of l){const k=canon(x);c.set(k,(c.get(k)||0)+1)}return c},B=cnt(b),M=cnt(m),T=cnt(t),out=[...t];
for(const[k,n]of B){let gone=n-(M.get(k)||0);while(gone-->0){const i=out.findIndex(x=>canon(x)===k);if(i<0)break;out.splice(i,1)}}
for(const[k,n]of M){let more=n-Math.max(B.get(k)||0,0);const theirs=Math.max(0,(T.get(k)||0)-(B.get(k)||0));more-=theirs;while(more-->0)out.push(JSON.parse(k))}return out}
const B=new Map(b.map(x=>[ikey(x),x])),M=new Map(m.map(x=>[ikey(x),x])),out=[];
for(const x of t){const k=ikey(x),bx=B.get(k),mx=M.get(k);if(mx===undefined){if(bx===undefined||!same(bx,x))out.push(x);continue}
if(same(mx,x)||bx!==undefined&&same(mx,bx))out.push(x);else if(bx!==undefined&&same(x,bx))out.push(mx);else if(bx===undefined)out.push(x,mx);else out.push(obj(mx)&&obj(x)?mobj(bx,mx,x,[],''):mx)}
const T=new Set(t.map(ikey));for(const x of m){const k=ikey(x);if(!T.has(k)&&(!B.has(k)||!same(B.get(k),x)))out.push(x)}return out};
const val=(b,m,t,cl,p)=>{if(same(m,t)||same(m,b))return t;if(same(t,b))return m;if(Array.isArray(m)&&Array.isArray(t))return mlist(Array.isArray(b)?b:[],m,t);if(obj(m)&&obj(t))return mobj(obj(b)?b:{},m,t,cl,p+'.');cl.push([p,t,m]);return m};
const mobj=(b,m,t,cl,p='')=>{const o={},ks=new Set([...Object.keys(t),...Object.keys(m)]);let slot;
if(!p&&(m.status!==undefined)){const pick=d=>SLOT.map(k=>d?.[k]??null);const[x,y,z]=[pick(b),pick(m),pick(t)];slot=same(y,x)?t:same(z,x)||same(y,z)?m:(cl.push(['slot',t,m]),m)}
for(const k of ks){if(k==='u')continue;const v=slot&&SLOT.includes(k)?slot[k]:val(b?.[k],m[k],t[k],cl,p+k);if(v!==undefined)o[k]=v}return o};
const NAMES={client:'client name',type:'type',sys:'system',phone:'phone',address:'address',ask:'what they asked for',open:'still open',name:'part',job:'job'};
const when=d=>d.status==='scheduled'?`${d.date} ${d.time||'any time'}`:d.status,say=v=>v===undefined||v===null||v===''?'(blank)':typeof v==='object'?'(details)':String(v);
const note=(cl,who)=>cl.map(([p,t,m])=>p==='slot'?`Schedule: ${who} had "${when(t)}". Kept "${when(m)}".`:`${(NAMES[p]||p.replace(/^f\.v\./,'').replace(/^f\.c\./,'checklist ').replace(/^f\.no\..*/,'reason for a No on the checklist')).replace(/^./,c=>c.toUpperCase())}: ${who} had "${say(t)}". Kept "${say(m)}".`);
const today=()=>{const d=new Date(),P=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+P(d.getMonth()+1)+'-'+P(d.getDate())};
const merge=(b,m,t,by)=>{const cl=[],o=mobj(strip(b)||{},strip(m),strip(t),cl);const real=cl.filter(c=>!/^f\.c\./.test(c[0]));if(real.length){const l=note(real,by);if(o.kind==='job'&&Array.isArray(o.log))o.log=[...o.log,{d:today(),t:'Two people changed this at the same time.\n'+l.join('\n')}];tell('You and '+by+' changed the same thing. Your version was kept'+(o.kind==='job'?', and theirs is in the job history.':'.'))}return o};
window.ITS_MERGE=merge;
const tell=t=>window.dispatchEvent(new CustomEvent('its-tell',{detail:t}));
// ---- this device's copy, one database per person
let uid='',dbp,cb,team=new Map(),clock=0;
const st={online:false,pending:0,problem:'',synced:''};window.ITS_CLOUD=st;const ping=()=>window.dispatchEvent(new Event('its-sync'));
const open=()=>dbp??=new Promise((y,n)=>{const q=indexedDB.open('its-ops-'+uid,1);q.onupgradeneeded=()=>{for(const s of['docs','base','dirty','meta'])q.result.createObjectStore(s)};q.onsuccess=()=>{const d=q.result;d.onclose=()=>dbp=null;d.onversionchange=()=>{d.close();dbp=null};y(d)};q.onerror=()=>n(q.error)}).catch(e=>{dbp=null;throw e});
const run=async(mode,f)=>{const d=await open();return new Promise((y,n)=>{let r,t;try{t=d.transaction(['docs','base','dirty','meta'],mode)}catch(e){dbp=null;return n(e)}const s=k=>t.objectStore(k),g=(k,i)=>new Promise((a,b)=>{const q=s(k).get(i);q.onsuccess=()=>a(q.result);q.onerror=()=>b(q.error)});t.oncomplete=()=>y(r);t.onerror=t.onabort=()=>n(t.error);Promise.resolve(f(s,g)).then(v=>r=v,e=>{n(e);try{t.abort()}catch{}})})};
const all=(s,keys)=>new Promise((a,b)=>{const q=keys?s.getAllKeys():s.getAll();q.onsuccess=()=>a(q.result);q.onerror=()=>b(q.error)});
const tock=()=>clock=Math.max(Date.now(),clock+1),bc='BroadcastChannel'in window?new BroadcastChannel('its-ops'):null;
const META={fromCache:false,hasPendingWrites:false};
const emit=async()=>{if(!cb)return;const[l,n,cur]=await run('readonly',async(s,g)=>[await all(s('docs')),(await all(s('dirty'),true)).length,await g('meta','cursor')]);st.pending=n;ping();if(cur===undefined)return;for(const d of l)clock=Math.max(clock,d.u||0);if(cur>0)l.push({id:'cloud',kind:'meta',u:1});const docs=l.map(d=>({id:d.id,exists:true,data:()=>d,metadata:META}));cb({docs,size:docs.length,empty:!docs.length,metadata:META})};
let et,pt;const soon=()=>{clearTimeout(et);et=setTimeout(()=>emit().catch(()=>{}),40)},push=ms=>{clearTimeout(pt);pt=setTimeout(sync,ms??150)};
if(bc)bc.onmessage=soon;
const local=async f=>{try{await run('readwrite',f)}catch(e){throw{code:e?.name==='QuotaExceededError'?'quota_exceeded':'unavailable',message:'This device could not save that.'}}soon();bc?.postMessage(1);push()};
const mine=id=>!/^(crew-|cloud$)/.test(id);
const col={doc:id=>({
set:(d,from)=>mine(id)?local(async(s,g)=>{clock=Math.max(clock,d.u||0);const now=await g('docs',id);let v=d;if(now&&from&&!same(strip(now),strip(from))){const o=merge(from,d,now,'someone');v=same(o,strip(d))?d:{...o,u:tock()}}s('docs').put({...v,id},id);s('dirty').put(1,id)}):Promise.resolve(),
delete:()=>mine(id)?local((s)=>{s('docs').delete(id);s('dirty').put(1,id)}):Promise.resolve()}),
onSnapshot(f){cb=f;soon();return()=>{cb=null}}};
// ---- syncing
let busy=false,again=false,wait=0;
const who=i=>team.get(i)?.name||'someone else';
const bad=e=>{if(!e)return;throw e};
const take=async(r)=>run('readwrite',async(s,g)=>{ // fold one row from the database into this device's copy
if(r.scope!=='team'&&r.scope!==uid){if(r.kind!=='punch'&&r.kind!=='miles')return;const mi=r.kind==='miles',id='crew-'+(mi?r.scope+'-':'')+r.id;if(r.deleted)s('docs').delete(id);else s('docs').put({...r.data,id,kind:mi?'crewmi':'crew',who:r.scope,u:tock()},id);return}
const id=r.id,b=await g('base',id),d=await g('docs',id),dirty=await g('dirty',id);if(b&&b.rev>=r.rev)return;const base={rev:r.rev,data:r.data,deleted:r.deleted,kind:r.kind};
if(!dirty){s('base').put(base,id);if(r.deleted)s('docs').delete(id);else if(!same(strip(d),{...r.data,id}))s('docs').put({...r.data,id,u:tock()},id);return}
s('base').put(base,id);
if(!d){if(r.deleted)s('dirty').delete(id);else{s('docs').put({...r.data,id,u:tock()},id);s('dirty').delete(id);tell(who(r.updated_by)+' changed something you deleted, so it was kept.')}return}
if(r.deleted){tell(who(r.updated_by)+' deleted something you changed, so your copy was kept.');return}
const o={...merge(b?.data,d,r.data,who(r.updated_by)),id};if(same(o,{...r.data,id}))s('dirty').delete(id);if(!same(o,strip(d)))s('docs').put({...o,u:tock()},id)});
const pull=async()=>{if(await run('readonly',(s,g)=>g('meta','miles'))!==1){const{data,error}=await sb.from('docs').select('scope,id,kind,data,deleted,rev,updated_by').eq('kind','miles').limit(1000);bad(error);for(const r of data)await take(r);await run('readwrite',s=>{s('meta').put(1,'miles')})}for(;;){const cur=await run('readonly',(s,g)=>g('meta','cursor'))||0;const{data,error}=await sb.from('docs').select('scope,id,kind,data,deleted,rev,updated_by').gt('rev',cur).order('rev').limit(500);bad(error);for(const r of data)await take(r);await run('readwrite',s=>{s('meta').put(data.length?data[data.length-1].rev:cur,'cursor')});if(data.length)soon();if(data.length<500)break}};
const send=async id=>{for(let n=0;n<6;n++){const[d,b]=await run('readonly',async(s,g)=>[await g('docs',id),await g('base',id)]);const kind=d?.kind||b?.kind;if(!kind||(!d&&(!b||b.deleted)))return run('readwrite',async(s,g)=>{if(!await g('docs',id))s('dirty').delete(id)});
const body=d?(({id:_,...o})=>o)(strip(d)):{};const{data:r,error}=await sb.rpc('save_doc',{p_id:id,p_kind:kind,p_data:body,p_base:b?.rev||0,p_deleted:!d});bad(error);
if(r.ok)return run('readwrite',async(s,g)=>{const now=await g('docs',id);s('base').put({rev:r.rev,data:d?body:b?.data,deleted:!d,kind},id);if(d?now&&same(strip(now),strip(d)):!now)s('dirty').delete(id)});
await take({scope:['job','part','tpl','client','off'].includes(kind)?'team':uid,id,kind,data:r.data,deleted:r.deleted,rev:r.rev,updated_by:r.by});if(!await run('readonly',(s,g)=>g('dirty',id)))return}};
const crew=async()=>{const{data,error}=await sb.from('members').select('user_id,name,role,active');bad(error);if(!data.some(m=>m.user_id===uid)){st.problem='nomember';throw{stop:true}}team=new Map(data.map(m=>[m.user_id,m]));ls.set('itso-team',JSON.stringify(data));st.team=data;st.me=team.get(uid)};
let told=0;const sync=async()=>{clearTimeout(pt);if(!uid)return;if(busy){again=true;return}busy=true;
try{const{data:{session}}=await sb.auth.getSession();if(!session){if(navigator.onLine&&!ls.get('itso-auth'))st.problem='signin';throw{stop:true}}if(session.user.id!==uid)throw{stop:true};
if(!told||Date.now()-told>6e5){await crew();told=Date.now()}st.problem='';
await pull();const l=await run('readonly',s=>all(s('dirty'),true));let sent=0;for(const id of l){try{await send(id);sent++}catch(e){if(/^(22|23)/.test(e?.code||'')){st.problem='refused';continue}throw e}st.pending=l.length-sent;ping()}
st.online=true;st.synced=Date.now();wait=0;soon()}catch(e){if(e?.code==='42501')st.problem='nomember';st.online=false;wait=Math.min(60000,(wait||2500)*2);if(!e?.stop)push(wait);soon();ping()}
finally{busy=false;if(again){again=false;push(50)}}};
let ch;const listen=()=>{if(ch||window.ITS_TEST_URL)return;ch=sb.channel('docs').on('postgres_changes',{event:'*',schema:'public',table:'docs'},()=>push(120)).subscribe(s=>{if(s==='SUBSCRIBED')push(50)})};
addEventListener('online',()=>{wait=0;push(200)});addEventListener('offline',()=>{st.online=false;ping()});document.addEventListener('visibilitychange',()=>{if(!document.hidden){wait=0;push(100)}});
setInterval(()=>{if(!document.hidden&&navigator.onLine)push(0)},window.ITS_TEST_URL?2000:45000);
window.ITS_SYNC=()=>{wait=0;push(0)};
// ---- signing in
let ready;const gate=new Promise(y=>ready=y);
const wipe=()=>{for(const k of['itso-copy','itso-undo','itso-team','itso-uid'])ls.del(k);try{for(const k of Object.keys(localStorage))if(k.startsWith('itso-out:'))ls.del(k)}catch{}};
const enter=id=>{const old=ls.get('itso-uid');if(old&&old!==id){wipe();ls.set('itso-uid',id);location.reload();return}uid=id;ls.set('itso-uid',id);$('login').hidden=true;window.dispatchEvent(new Event('its-login'));try{const t=JSON.parse(ls.get('itso-team')||'[]');team=new Map(t.map(m=>[m.user_id,m]));st.team=t;st.me=team.get(id)}catch{}ready(id);listen();push(0)};
const ask=()=>{$('login').hidden=false;window.dispatchEvent(new Event('its-login'))};
window.ITS_ASK=ask;
document.addEventListener('DOMContentLoaded',async()=>{
$('lf').addEventListener('submit',async e=>{e.preventDefault();e.stopPropagation();const b=$('lb');b.disabled=true;$('le').textContent='Signing in…';try{const{data,error}=await sb.auth.signInWithPassword({email:$('lm').value.trim(),password:$('lp').value});
if(error){$('le').textContent=!navigator.onLine||error.name==='AuthRetryableFetchError'?"Can't reach the server. You need service the first time you sign in.":error.code==='invalid_credentials'?"That email and password don't match.":error.message;return}
$('lp').value='';const{data:me,error:e2}=await sb.from('members').select('user_id').eq('user_id',data.user.id);if(e2||!me.length){await sb.auth.signOut({scope:'local'});$('le').textContent=e2?'Something went wrong. Please try again.':"This account isn't on the ITS team yet.";return}
$('le').textContent='';told=0;st.problem='';enter(data.user.id)}finally{b.disabled=false}});
const known=ls.get('itso-uid');if(known){enter(known);if(!ls.get('itso-auth'))ask()}else ask()});
window.ITS_OUT=async()=>{let n=0;try{n=(await run('readonly',s=>all(s('dirty'),true))).length}catch{}if(!confirm(n?`${n} change${n>1?'s have':' has'} not uploaded yet and will be lost. Sign out anyway?`:'Sign out? This clears the jobs saved on this device. They stay in the shared account.'))return;const id=uid;uid='';cb=null;await sb.auth.signOut({scope:'local'}).catch(()=>{});try{(await dbp)?.close()}catch{}ls.del('itso-auth');wipe();for(const d of['its-ops-'+id,'itso-files'])await new Promise(y=>{const q=indexedDB.deleteDatabase(d);q.onsuccess=q.onerror=q.onblocked=y});location.reload()};
window.ITS_PAYROLL=async body=>{const{data,error}=await sb.functions.invoke('payroll-report',{body});if(!error)return data;let m='';try{m=(await error.context.json()).error}catch{}return{error:m||(navigator.onLine?'Could not make the report. Try again in a minute.':'You need service to see the payroll report.')}};
window.ITS_STATUS=async()=>{const{data,error}=await sb.rpc('report_status');return error?null:data};
window.ITS_PASS=async p=>{const{error}=await sb.auth.updateUser({password:p});return error?error.message:''};
// ---- what the app asks for
const files=sb.storage.from('files');
const fail=e=>{throw{code:/size|large|413/i.test(e.message||'')?'too_large':/mime/i.test(e.message||'')?'unsupported':'unavailable',message:e.message}};
const assets={upload:async b=>{const id=crypto.randomUUID()+(b.type==='application/pdf'?'.pdf':'.jpg'),{error}=await files.upload(id,b,{contentType:b.type});if(error)fail(error);return{id}},
delete:async id=>{const{error}=await files.remove([id]);if(error)fail(error)},download:async id=>{const{data,error}=await files.download(id);if(error)fail(error);return data.arrayBuffer()}};
window.ITS_FILE=assets.download;
const save=async({filename,data})=>{const file=new File([data],filename,{type:data.type});if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file]});return}catch(e){if(e?.name==='AbortError')throw e}}
const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)};
const api={db:{collection:()=>col},user:{id:()=>gate},assets,downloads:{save}};
window.claude={use:async n=>api[n]||null};
})();
