/* Modo teste: sem servidor e sem login. Tudo fica neste navegador; abas abertas no mesmo navegador se enxergam na pista. */
(function(){
window.STANDALONE=true;window.RAVE_TEST=true;window.RAVE_CONFIG={SUPABASE_URL:'blob:'};window.NOW=()=>Date.now();
const bc=('BroadcastChannel' in window)?new BroadcastChannel('rave-teste'):null;
let docs={};try{docs=JSON.parse(localStorage.getItem('rave.teste.docs')||'{}')}catch(e){}
const save=()=>{try{localStorage.setItem('rave.teste.docs',JSON.stringify(docs))}catch(e){}};
const docSubs=new Set();
const fire=p=>{for(const f of docSubs)try{f(p)}catch(e){console.error(e)}};
let uid='';try{uid=sessionStorage.getItem('rave.teste.uid')||'';if(!uid){uid='u'+Math.random().toString(36).slice(2,10);sessionStorage.setItem('rave.teste.uid',uid)}}catch(e){uid='u'+Math.random().toString(36).slice(2,10)}
const snap=(path)=>{const r=docs[path];return{exists:!!r,data:()=>r,id:path.split('/').pop(),metadata:{fromCache:false}}};
const db={doc(path){return{get:async()=>snap(path),async set(o){docs[path]=JSON.parse(JSON.stringify(o));save();fire(path);bc&&bc.postMessage({t:'doc',path,data:docs[path]})},async delete(){delete docs[path];save();fire(path);bc&&bc.postMessage({t:'doc',path,del:1})},
  onSnapshot(cb){const f=p=>{if(p===path)cb(snap(path))};docSubs.add(f);setTimeout(()=>cb(snap(path)),0);return()=>docSubs.delete(f)}}},
 collection(name){const q={orderBy(){return q},limit(){return q},onSnapshot(cb){const run=()=>cb({docs:Object.keys(docs).filter(k=>k.startsWith(name+'/')).map(k=>({id:k.split('/').pop(),data:()=>docs[k]}))});const f=p=>{if(p.startsWith(name+'/'))run()};docSubs.add(f);setTimeout(run,0);return()=>docSubs.delete(f)}};return q}};
const me='p'+Math.random().toString(36).slice(2,10);let state={};const others=new Map();const peerSubs=[];
const list=()=>[{peer:me,by:uid,kind:'viewer',sameTab:true,presence:state},...[...others.values()].map(o=>({peer:o.k,by:o.by,kind:'viewer',sameTab:false,presence:o.s}))];
const emit=(ch)=>{for(const f of peerSubs)try{f(ch)}catch(e){console.error(e)}};
if(bc){bc.onmessage=e=>{const m=e.data||{};
  if(m.t==='doc'){if(m.del)delete docs[m.path];else docs[m.path]=m.data;fire(m.path)}
  else if(m.t==='pres'){const had=others.has(m.k);const o={k:m.k,by:m.by,s:m.s,seen:Date.now()};others.set(m.k,o);const p={peer:m.k,by:m.by,kind:'viewer',sameTab:false,presence:m.s};emit(had?{joined:[],left:[],updated:[p]}:{joined:[p],left:[],updated:[]})}
  else if(m.t==='bye'){const o=others.get(m.k);if(o){others.delete(m.k);emit({joined:[],left:[{peer:m.k}],updated:[]})}}
  else if(m.t==='hello'&&m.k!==me){bc.postMessage({t:'pres',k:me,by:uid,s:state})}};
 addEventListener('pagehide',()=>bc.postMessage({t:'bye',k:me}));
 setInterval(()=>{const now=Date.now();for(const [k,o] of others)if(now-o.seen>15000){others.delete(k);emit({joined:[],left:[{peer:k}],updated:[]})}bc.postMessage({t:'pres',k:me,by:uid,s:state})},5000)}
const room={presence(o){state=Object.assign({},state,o);bc&&bc.postMessage({t:'pres',k:me,by:uid,s:state});return Promise.resolve()},peers:list,onPeers(f){peerSubs.push(f);bc&&bc.postMessage({t:'hello',k:me})}};
const assets={async upload(file){return{id:'local',url:URL.createObjectURL(file),sizeBytes:file.size,contentType:file.type}}};
const user={id:async()=>uid,canEdit:async()=>true};
window.claude={async use(n){return n==='db'?db:n==='room'?room:n==='assets'?assets:n==='user'?user:null}};
})();
