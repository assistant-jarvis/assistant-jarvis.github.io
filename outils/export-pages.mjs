// Export statique de Jarvis pour GitHub Pages : exécute le Worker existant hors ligne
// à partir d'une archive publique (bootstrap) et écrit les réponses en fichiers.
import {readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {dirname} from 'node:path';
const worker=(await import(new URL(process.env.JARVIS_MOTEUR||'../dist/server/index.js',import.meta.url))).default;
const [,, source='.standalone-data/online-mirror.json', out='site', complements=''] = process.argv;
const raw=JSON.parse(await readFile(source,'utf8'));
const data=raw.data&&raw.data.corpus?raw.data:raw;
if(!Array.isArray(data.editions)||!Array.isArray(data.corpus))throw Error('Archive publique non reconnue');
delete data.annotations;
const store=new Map();
const BUCKET={async get(k){return store.has(k)?{etag:'x',text:async()=>store.get(k),json:async()=>JSON.parse(store.get(k))}:null},async head(k){return this.get(k)},async put(k,v){store.set(k,String(v));return {etag:'x'}},async list({prefix}){return {objects:[...store.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key})),truncated:false}},async delete(k){store.delete(k)}};
const env={BUCKET,REPLICA:{data,lastSuccess:raw.lastSuccess||null,error:null}};
const origin='https://assistant-jarvis.github.io';
async function get(path){const r=await worker.fetch(new Request(origin+path),env);return r;}
await rm(out,{recursive:true,force:true});
// Originaux Word/PDF conservés dans le dépôt public (outils/originaux) : chargés tels quels, empreinte contrôlée.
const originaux={charges:0,refuses:[]};
if(process.env.JARVIS_ORIGINAUX){
  const {readdir}=await import('node:fs/promises');const {createHash}=await import('node:crypto');
  const meta=new Map((data.reports||[]).map(r=>[r.date+'-'+r.format,r]));
  for(const nom of await readdir(process.env.JARVIS_ORIGINAUX).catch(()=>[])){
    const m=/^(\d{4}-\d{2}-\d{2})-(pdf|docx)\.(pdf|docx)$/.exec(nom);if(!m||m[2]!==m[3])continue;
    const r=meta.get(m[1]+'-'+m[2]);const octets=await readFile(process.env.JARVIS_ORIGINAUX+'/'+nom);
    if(!r||(r.sha256&&createHash('sha256').update(octets).digest('hex')!==r.sha256)){originaux.refuses.push(nom);continue;}
    await BUCKET.put('report-files/'+m[1]+'-'+m[2]+'.json',JSON.stringify({...r,base64:octets.toString('base64')}));originaux.charges++;
  }
}
// 14 décembre 2026 : ajouts des trois derniers jours préparés par Google (doGet action=archive).
// Ils passent par la même porte /api/sync que l’ancien transfert, signés ici avec un secret jetable.
const ajouts={appliques:0,ignores:0,erreurs:[]};
if(complements){
  const c=JSON.parse(await readFile(complements,'utf8'));
  if(!c.ok||!Array.isArray(c.envois))throw Error('Ajouts Google illisibles');
  const {randomBytes,createHmac,randomUUID}=await import('node:crypto');
  env.JARVIS_BRIDGE_SECRET=randomBytes(32).toString('hex');
  const message=b=>'v1\n'+b.ts+'\n'+b.nonce+'\n'+b.action+'\n'+JSON.stringify(b.payload).replace(/[\u007f-\uffff]/g,ch=>'\\u'+ch.charCodeAt(0).toString(16).padStart(4,'0'));
  const dejaPubliees=new Set(data.editions.map(e=>e.date));
  for(const {action,payload} of c.envois){
    if(!['corpus','edition','report'].includes(action)){ajouts.ignores++;continue;}
    if(action==='edition'&&dejaPubliees.has(payload?.edition?.date)){ajouts.ignores++;continue;}
    const b={version:1,ts:Math.floor(Date.now()/1000),nonce:randomUUID(),action,payload};
    b.signature=createHmac('sha256',env.JARVIS_BRIDGE_SECRET).update(message(b),'utf8').digest('hex');
    const r=await worker.fetch(new Request(origin+'/api/sync',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}),env);
    if(r.ok)ajouts.appliques++;else ajouts.erreurs.push(action+' '+(payload?.date||payload?.edition?.date||'')+' → '+r.status+' '+(await r.text()).slice(0,150));
  }
  delete env.JARVIS_BRIDGE_SECRET;
}
async function save(path,file,{binary=false}={}){const r=await get(path);if(!r.ok)throw Error(path+' → HTTP '+r.status);const buf=Buffer.from(await r.arrayBuffer());await mkdir(dirname(out+'/'+file),{recursive:true});await writeFile(out+'/'+file,buf);return {path,file,bytes:buf.length,type:r.headers.get('content-type')};}
const done=[];
done.push(await save('/','index.html'));
for(const p of ['bootstrap','reports','qa-status'])done.push(await save('/api/'+p,'api/'+p+'.json'));
for(const p of ['favicon.svg','manifest.webmanifest','apple-touch-icon.png','icon-192.png','icon-512.png'])done.push(await save('/'+p,p));
const adaptateur=await readFile(new URL('./pages-adapter.js',import.meta.url),'utf8');
const page=(await readFile(out+'/index.html','utf8'));
if(!page.includes('<head>'))throw Error('En-tête HTML introuvable');
await writeFile(out+'/index.html',page.replace('<head>','<head><script>'+adaptateur.replaceAll('</script','<\\/script')+'</script>'));

// Moteur allégé pour le navigateur du propriétaire : mêmes fonctions de recherche et de signature,
// sans corpus initial, originaux ni page embarqués ; l'accès propriétaire réel est contrôlé par Google.
{
  const src=await readFile(new URL(process.env.JARVIS_MOTEUR||'../dist/server/index.js',import.meta.url),'utf8');
  const couper=(texte,debut,fin,remplacement)=>{const i=texte.indexOf(debut),j=texte.indexOf(fin,i+debut.length);if(i<0||j<0)throw Error('Moteur : repère introuvable '+debut);return texte.slice(0,i)+remplacement+texte.slice(j);};
  let leger=couper(src,'const SEED=','\nconst ORIGINAL_REPORTS=','const SEED={editions:[],corpus:[],sources:[],dailyCorpus:[]};');
  leger=couper(leger,'const ORIGINAL_REPORTS=','\nconst SOURCE_REVIEWS=','const ORIGINAL_REPORTS=[];');
  leger=couper(leger,'const HTML=','\n','const HTML="";');
  const proprio=/const isOwner = [^\n]*\n/;
  if(!proprio.test(leger))throw Error('Moteur : contrôle propriétaire introuvable');
  leger=leger.replace(proprio,"const isOwner = request => request.headers.get('x-jarvis-proprietaire')==='1';\n");
  await writeFile(out+'/proprietaire.js',leger);
  done.push({path:'(moteur navigateur)',file:'proprietaire.js',bytes:Buffer.byteLength(leger)});
}
const reports=JSON.parse(await readFile(out+'/api/reports.json','utf8'));
const list=Array.isArray(reports)?reports:(reports.reports||[]);
let ok=0,missing=[];
for(const r of list){try{await save('/api/report/'+r.date+'/'+r.format,'api/report/'+r.date+'/'+r.format+'.'+r.format,{binary:true});ok++;}catch(e){missing.push(r.date+'/'+r.format+' '+e.message);}}
await writeFile(out+'/.nojekyll','');
const b=JSON.parse(await readFile(out+'/api/bootstrap.json','utf8'));
// 23 décembre 2026 : l'archive complète dépasse 25 Mo. Le site ouvre avec les trois derniers jours (recent.json), puis charge le reste
// par tranches de cinq jours (morceaux/). bootstrap.json reste la base complète relue par la publication suivante.
{
  const dernier=b.corpus.reduce((m,e)=>e.date>m?e.date:m,''),seuil=new Date(Date.parse(dernier+'T12:00:00Z')-2*864e5).toISOString().slice(0,10);
  const recents=b.corpus.filter(e=>!(e.date<seuil)),tranches=new Map();
  for(const e of b.corpus)if(e.date<seuil){const k=e.date.slice(0,7)+'-'+Math.min(6,Math.ceil(Number(e.date.slice(8))/5));if(!tranches.has(k))tranches.set(k,[]);tranches.get(k).push(e);}
  if(recents.length+[...tranches.values()].reduce((s,l)=>s+l.length,0)!==b.corpus.length)throw Error('Découpage de l’archive incomplet');
  await mkdir(out+'/api/morceaux',{recursive:true});const morceaux=[];
  for(const [k,l] of [...tranches].sort((x,y)=>y[0].localeCompare(x[0]))){await writeFile(out+'/api/morceaux/'+k+'.json',JSON.stringify(l));morceaux.push({f:k,n:l.length});}
  await writeFile(out+'/api/recent.json',JSON.stringify({...b,corpus:recents,morceaux}));
}
console.log(JSON.stringify({originauxDepot:originaux,ajoutsGoogle:ajouts,files:done,originaux:ok,manquants:missing.slice(0,5),corpus:b.corpus?.length,editions:b.editions?.length,derniereEdition:b.editions?.[0]?.date,viewer:b.viewer},null,1));
