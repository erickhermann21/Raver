/* Ponte entre o jogo e o Supabase: login, banco em tempo real, presença na pista e envio de músicas.
   Expõe window.claude.use(nome) com a mesma interface que o jogo já usa. */
(function(){
const C=window.RAVE_CONFIG||{};window.STANDALONE=true;
const sb=window.supabase.createClient(C.SUPABASE_URL,C.SUPABASE_ANON_KEY,{realtime:{params:{eventsPerSecond:20}}});window.SB=sb;
let session=null,clockOff=0;
// relógio do servidor, pra todo mundo ouvir o mesmo ponto da música
window.NOW=()=>Date.now()+clockOff;
async function syncClock(){try{const t0=Date.now();const {data,error}=await sb.rpc('server_now');const t1=Date.now();if(!error&&data){clockOff=new Date(data).getTime()-(t0+t1)/2}}catch(e){}}
const ready=(async()=>{const {data}=await sb.auth.getSession();session=data.session;if(!session){location.replace('login.html');return false}await syncClock();setInterval(syncClock,60000);return true})();
sb.auth.onAuthStateChange((ev,s)=>{session=s;if(ev==='SIGNED_OUT')location.replace('login.html')});
window.raveLogout=async()=>{try{await sb.auth.signOut({scope:'local'})}catch(e){}try{for(const k of Object.keys(localStorage))if(k.startsWith('sb-'))localStorage.removeItem(k)}catch(e){}location.replace('login.html?saiu=1')};
const colOf=p=>p.split('/')[0];
const DOCL=new Set();let docCh=null;
function docChannel(){if(docCh)return;docCh=sb.channel('docs-all').on('postgres_changes',{event:'*',schema:'public',table:'docs'},pl=>{const r=(pl.new&&pl.new.path)?pl.new:pl.old;for(const f of [...DOCL])try{f(r||{})}catch(e){}}).subscribe()}
function watchDocs(f){DOCL.add(f);if(roomObj||docWait.done)docChannel();else docWait.q=true;return()=>DOCL.delete(f)}
const docWait={done:false,q:false};setTimeout(()=>{docWait.done=true;if(docWait.q)docChannel()},4000);
function snap(row){return{exists:!!row,data:()=>row?row.data:undefined,id:row?row.path.split('/').pop():null,metadata:{fromCache:false}}}
// ---- db: documentos por caminho, como "stage/now"
const db={doc(path){return{
  async get(){const {data,error}=await sb.from('docs').select('path,data').eq('path',path).maybeSingle();if(error)throw error;return snap(data)},
  async set(obj){const {error}=await sb.from('docs').upsert({path,col:colOf(path),data:obj,updated_at:new Date().toISOString()});if(error)throw error},
  async delete(){const {error}=await sb.from('docs').delete().eq('path',path);if(error)throw error},
  onSnapshot(cb,err){let alive=true;const load=async()=>{try{const s=await this.get();if(alive)cb(s)}catch(e){err&&err(e)}};load();
    const off=watchDocs(r=>{if(!r.path||r.path===path||(r.col&&r.col===colOf(path)&&!r.path))load()});
    return()=>{alive=false;off()}}}},
 collection(name){let lim=50;const q={orderBy(){return q},limit(n){lim=n;return q},onSnapshot(cb,err){let alive=true;const load=async()=>{const {data,error}=await sb.from('docs').select('path,data').eq('col',name).order('updated_at').limit(lim);if(error){err&&err(error);return}if(alive)cb({docs:(data||[]).map(r=>({id:r.path.split('/').pop(),data:()=>r.data}))})};load();
    const off=watchDocs(r=>{if(!r.col||r.col===name||(r.path&&r.path.split('/')[0]===name))load()});return()=>{alive=false;off()}}};return q}};
// ---- room: quem está na pista, posição, dança, chat e reações
function makeRoom(){const me='p'+Math.random().toString(36).slice(2,10);let state={},prev=new Map();const subs=[];const live=new Map();
  // presence = who is here (sent rarely, the free plan limits it); broadcast = live position and moves (up to 5 per second, plus a heartbeat)
  // every message carries the sender's clock (_t) so an old message never overrides a newer one
  const FAST={p:1,r:1,m:1,_t:1};const slowOf=o=>{const x={};for(const k in o)if(!FAST[k])x[k]=o[k];return JSON.stringify(x)};
  let ch=null,ok=false,lastTrack=0,trackT=0,lastSlow='',lastCast=0,castT=0,dirty=false,rejoinT=0,gen=0;
  const peers=()=>{if(!ch)return[];const st=ch.presenceState();const out=[];for(const k in st){const m=st[k][st[k].length-1];if(!m)continue;const lv=live.get(k);const ps=m.s||{};const newer=lv&&(+lv.s._t||0)>=(+ps._t||0);const pres=newer?Object.assign({},ps,lv.s):Object.assign({},lv?lv.s:{},ps);out.push({peer:k,by:m.by,kind:'viewer',sameTab:k===me,presence:pres})}return out};
  const emit=()=>{const now=new Map(peers().map(p=>[p.peer,p]));const joined=[],left=[],updated=[];for(const [k,p] of now){if(!prev.has(k))joined.push(p);else if(JSON.stringify(prev.get(k).presence)!==JSON.stringify(p.presence))updated.push(p)}for(const [k,p] of prev)if(!now.has(k)){left.push(p);live.delete(k)}prev=now;for(const f of subs)try{f({joined,left,updated})}catch(e){console.error(e)}};
  let emitT=0;const emitSoon=()=>{if(!emitT)emitT=setTimeout(()=>{emitT=0;emit()},50)};
  const stamp=()=>{state=Object.assign({},state,{_t:Date.now()})};
  const doTrack=()=>{trackT=0;if(!ok||!ch)return;lastTrack=Date.now();lastSlow=slowOf(state);stamp();ch.track({by:session&&session.user.id,s:state}).catch(()=>{})};
  const doCast=()=>{castT=0;if(!ok||!ch)return;dirty=false;lastCast=Date.now();stamp();ch.send({type:'broadcast',event:'s',payload:{k:me,by:session&&session.user.id,s:state}}).catch(()=>{})};
  const schedule=()=>{if(!ok)return;const slowChanged=slowOf(state)!==lastSlow;
    if(slowChanged||Date.now()-lastTrack>8000){const w=1200-(Date.now()-lastTrack);if(w<=0)doTrack();else if(!trackT)trackT=setTimeout(doTrack,w)}
    dirty=true;const w2=200-(Date.now()-lastCast);if(w2<=0)doCast();else if(!castT)castT=setTimeout(doCast,w2)};
  function join(){const my=++gen;ok=false;if(ch){try{sb.removeChannel(ch)}catch(e){}}
    ch=sb.channel('pista',{config:{presence:{key:me},broadcast:{self:false}}});
    ch.on('presence',{event:'sync'},()=>{if(my===gen)emit()});
    ch.on('broadcast',{event:'s'},({payload})=>{if(my!==gen||!payload||typeof payload.k!=='string'||payload.k===me)return;const st=ch.presenceState()[payload.k];const by=st&&st[st.length-1]&&st[st.length-1].by;if(by&&payload.by!==by)return;const s2=payload.s&&typeof payload.s==='object'?payload.s:{};const old=live.get(payload.k);if(old&&(+old.s._t||0)>(+s2._t||0))return;live.set(payload.k,{s:s2});emitSoon()});
    ch.subscribe(st=>{if(my!==gen)return;if(st==='SUBSCRIBED'){ok=true;lastSlow='';lastTrack=0;doTrack();dirty=true;doCast();docChannel()}
      else if(st==='CLOSED'||st==='CHANNEL_ERROR'||st==='TIMED_OUT'){ok=false;clearTimeout(rejoinT);rejoinT=setTimeout(()=>{if(my===gen)join()},st==='CLOSED'?1500:4000)}})}
  join();
  // heartbeat: re-send position every second and presence every 8 s, so a lost message fixes itself
  setInterval(()=>{if(!ok)return;if(Date.now()-lastCast>1000){dirty=true;doCast()}if(Date.now()-lastTrack>8000)doTrack()},1000);
  // forget live data from people who went quiet; rejoin if the channel stopped answering
  setInterval(()=>{const now=Date.now();let ch2=false;for(const [k,v] of live)if(now-(+v.s._t||0)>20000){live.delete(k);ch2=true}if(ch2)emit()},5000);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){if(!ok)join();else{doTrack();dirty=true;doCast()}}});
  addEventListener('online',()=>join());
  return{presence(obj){state=Object.assign({},state,obj);schedule();return Promise.resolve()},
    peers,onPeers(f){subs.push(f);f({joined:peers(),left:[],updated:[]})}}}
// ---- assets: envio de músicas (MP3, MP4, WebM...) pro armazenamento
const assets={async upload(file){const uid=session.user.id;const safe=file.name.replace(/[^\w.\-]+/g,'_').slice(-80);const path=uid+'/'+Date.now()+'_'+safe;
  const {error}=await sb.storage.from(C.BUCKET||'musicas').upload(path,file,{contentType:file.type||'application/octet-stream',upsert:false});if(error)throw Object.assign(new Error(error.message||'Falha no envio'),{code:'upload_failed'});
  const {data}=sb.storage.from(C.BUCKET||'musicas').getPublicUrl(path);return{id:path,url:data.publicUrl,sizeBytes:file.size,contentType:file.type}}};
const user={async id(){return session.user.id},async canEdit(){try{let r=await sb.rpc('is_owner');if(r.error)r=await sb.rpc('is_admin');if(!r.error)return r.data===true}catch(e){}const e=(session.user.email||'').toLowerCase();return (C.ADMIN_EMAILS||[]).map(x=>x.toLowerCase()).includes(e)},email(){return session.user.email}};
let roomObj=null;
window.claude={async use(name){if(!(await ready))return null;if(name==='db')return db;if(name==='user')return user;if(name==='assets')return assets;if(name==='room')return roomObj||(roomObj=makeRoom());return null}};
})();
