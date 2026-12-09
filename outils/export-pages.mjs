// Export statique de Jarvis pour GitHub Pages : exécute le Worker existant hors ligne
// à partir d'une archive publique (bootstrap) et écrit les réponses en fichiers.
import {readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {dirname} from 'node:path';
const worker=(await import(new URL(process.env.JARVIS_MOTEUR||'../dist/server/index.js',import.meta.url))).default;
const [,, source='.standalone-data/online-mirror.json', out='site'] = process.argv;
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
async function save(path,file,{binary=false}={}){const r=await get(path);if(!r.ok)throw Error(path+' → HTTP '+r.status);const buf=Buffer.from(await r.arrayBuffer());await mkdir(dirname(out+'/'+file),{recursive:true});await writeFile(out+'/'+file,buf);return {path,file,bytes:buf.length,type:r.headers.get('content-type')};}
const done=[];
done.push(await save('/','index.html'));
for(const p of ['bootstrap','reports','qa-status'])done.push(await save('/api/'+p,'api/'+p+'.json'));
for(const p of ['favicon.svg','manifest.webmanifest'])done.push(await save('/'+p,p));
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
console.log(JSON.stringify({files:done,originaux:ok,manquants:missing.slice(0,5),corpus:b.corpus?.length,editions:b.editions?.length,derniereEdition:b.editions?.[0]?.date,viewer:b.viewer},null,1));
