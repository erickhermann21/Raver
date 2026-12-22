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
window.raveLogout=()=>sb.auth.signOut();
const colOf=p=>p.split('/')[0];
function snap(row){return{exists:!!row,data:()=>row?row.data:undefined,id:row?row.path.split('/').pop():null,metadata:{fromCache:false}}}
// ---- db: documentos por caminho, como "stage/now"
const db={doc(path){return{
  async get(){const {data,error}=await sb.from('docs').select('path,data').eq('path',path).maybeSingle();if(error)throw error;return snap(data)},
  async set(obj){const {error}=await sb.from('docs').upsert({path,col:colOf(path),data:obj,updated_at:new Date().toISOString()});if(error)throw error},
  async delete(){const {error}=await sb.from('docs').delete().eq('path',path);if(error)throw error},
  onSnapshot(cb,err){let alive=true;const load=async()=>{try{const s=await this.get();if(alive)cb(s)}catch(e){err&&err(e)}};load();
    const ch=sb.channel('doc:'+path+':'+Math.random().toString(36).slice(2)).on('postgres_changes',{event:'*',schema:'public',table:'docs',filter:'col=eq.'+colOf(path)},pl=>{const r=pl.new&&pl.new.path?pl.new:pl.old;if(!r||r.path===path||!r.path)load()}).subscribe();
    return()=>{alive=false;sb.removeChannel(ch)}}}},
 collection(name){let lim=50;const q={orderBy(){return q},limit(n){lim=n;return q},onSnapshot(cb,err){let alive=true;const load=async()=>{const {data,error}=await sb.from('docs').select('path,data').eq('col',name).order('updated_at').limit(lim);if(error){err&&err(error);return}if(alive)cb({docs:(data||[]).map(r=>({id:r.path.split('/').pop(),data:()=>r.data}))})};load();
    const ch=sb.channel('col:'+name+':'+Math.random().toString(36).slice(2)).on('postgres_changes',{event:'*',schema:'public',table:'docs',filter:'col=eq.'+name},()=>load()).subscribe();return()=>{alive=false;sb.removeChannel(ch)}}};return q}};
// ---- room: quem está na pista, posição, dança, chat e reações
function makeRoom(){const me='p'+Math.random().toString(36).slice(2,10);let state={},last=0,timer=0,prev=new Map();const subs=[];
  const ch=sb.channel('pista',{config:{presence:{key:me}}});
  const peers=()=>{const st=ch.presenceState();const out=[];for(const k in st){const m=st[k][st[k].length-1];if(!m)continue;out.push({peer:k,by:m.by,kind:'viewer',sameTab:k===me,presence:m.s||{}})}return out};
  const emit=()=>{const now=new Map(peers().map(p=>[p.peer,p]));const joined=[],left=[],updated=[];for(const [k,p] of now){if(!prev.has(k))joined.push(p);else if(JSON.stringify(prev.get(k).presence)!==JSON.stringify(p.presence))updated.push(p)}for(const [k,p] of prev)if(!now.has(k))left.push(p);prev=now;for(const f of subs)try{f({joined,left,updated})}catch(e){console.error(e)}};
  ch.on('presence',{event:'sync'},emit);
  const subscribed=new Promise(res=>ch.subscribe(s=>{if(s==='SUBSCRIBED')res()}));
  const flush=async()=>{timer=0;last=Date.now();await subscribed;try{await ch.track({by:session&&session.user.id,s:state})}catch(e){}};
  return{presence(obj){state=Object.assign({},state,obj);const wait=150-(Date.now()-last);if(wait<=0){if(timer){clearTimeout(timer);timer=0}return flush()}if(!timer)timer=setTimeout(flush,wait);return Promise.resolve()},
    peers,onPeers(f){subs.push(f);f({joined:peers(),left:[],updated:[]})}}}
// ---- assets: envio de músicas (MP3, MP4, WebM...) pro armazenamento
const assets={async upload(file){const uid=session.user.id;const safe=file.name.replace(/[^\w.\-]+/g,'_').slice(-80);const path=uid+'/'+Date.now()+'_'+safe;
  const {error}=await sb.storage.from(C.BUCKET||'musicas').upload(path,file,{contentType:file.type||'application/octet-stream',upsert:false});if(error)throw Object.assign(new Error(error.message||'Falha no envio'),{code:'upload_failed'});
  const {data}=sb.storage.from(C.BUCKET||'musicas').getPublicUrl(path);return{id:path,url:data.publicUrl,sizeBytes:file.size,contentType:file.type}}};
const user={async id(){return session.user.id},async canEdit(){try{const r=await sb.rpc('is_admin');if(!r.error)return r.data===true}catch(e){}const e=(session.user.email||'').toLowerCase();return (C.ADMIN_EMAILS||[]).map(x=>x.toLowerCase()).includes(e)},email(){return session.user.email}};
let roomObj=null;
window.claude={async use(name){if(!(await ready))return null;if(name==='db')return db;if(name==='user')return user;if(name==='assets')return assets;if(name==='room')return roomObj||(roomObj=makeRoom());return null}};
})();
