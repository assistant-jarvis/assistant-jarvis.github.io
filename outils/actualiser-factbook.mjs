// Actualise le Factbook de Jarvis avec des sources ouvertes plus récentes que la dernière édition CIA (2026) :
// - Wikidata : chefs d'État et de gouvernement en fonction (déclarations sans date de fin) ;
// - Banque mondiale : population, PIB, PIB par habitant, croissance, inflation ; dépenses militaires (données SIPRI)
//   et effectifs armés (données IISS) via les indicateurs MS.MIL.* ;
// - FMI (World Economic Outlook, DataMapper) : croissance, inflation et dette publique de l'année en cours et prévision.
// Aucun secret, aucune clé : API publiques. Exécuté chaque semaine par GitHub (« Actualiser le Factbook »).
// Usage : node actualiser-factbook.mjs <dossier factbook>   → écrit <dossier>/actualise.json
import {readFile,writeFile} from 'node:fs/promises';

const dossier=process.argv[2]||'outils/factbook';
const UA={'user-agent':'JarvisVeille/1.0 (https://assistant-jarvis.github.io ; mail.jarvis.assistant@gmail.com)'};
const index=JSON.parse(await readFile(dossier+'/index.json','utf8')).pays;
const VERS_ISO={SAH:'ESH',SDS:'SSD',KOS:'XKX',PSX:'PSE'};
const iso=c=>VERS_ISO[c]||(/^[A-Z]{3}$/.test(c)?c:null);
const codes=new Map(index.map(p=>[iso(p.code),p.code]).filter(([i])=>i));
const pays={},journal=[];
const fiche=code=>pays[code]||(pays[code]={dirigeants:[],chiffres:{},previsions:{}});
async function json(url,opts={}){for(let i=0;i<3;i++){try{const r=await fetch(url,{...opts,headers:{...UA,...(opts.headers||{})},signal:AbortSignal.timeout(60000)});if(r.ok)return await r.json();journal.push(url.slice(0,90)+' → '+r.status);}catch(e){journal.push(url.slice(0,90)+' → '+e.message);}await new Promise(r=>setTimeout(r,3000*(i+1)));}return null;}

// 1. Wikidata : dirigeants actuels.
for(const [prop,role] of [['P35','Chef de l’État'],['P6','Chef du gouvernement']]){
  const q=`SELECT ?iso ?personLabel ?debut WHERE { ?pays wdt:P298 ?iso ; p:${prop} ?st . ?st ps:${prop} ?person ; wikibase:rank ?rang . FILTER(?rang != wikibase:DeprecatedRank) FILTER NOT EXISTS { ?st pq:P582 ?fin } OPTIONAL { ?st pq:P580 ?debut } FILTER NOT EXISTS { ?pays wdt:P576 ?dissous } SERVICE wikibase:label { bd:serviceParam wikibase:language "fr,en". } }`;
  const r=await json('https://query.wikidata.org/sparql?format=json&query='+encodeURIComponent(q),{headers:{accept:'application/sparql-results+json'}});
  for(const b of r?.results?.bindings||[]){const code=codes.get(b.iso.value);if(!code)continue;const nom=b.personLabel.value;if(/^Q\d+$/.test(nom))continue;const f=fiche(code);if(f.dirigeants.some(d=>d.role===role&&d.nom===nom))continue;f.dirigeants.push({role,nom,depuis:b.debut?.value?.slice(0,10)||null,source:'Wikidata'});}
}

// 2. Banque mondiale (dont SIPRI et IISS) : dernière valeur disponible par pays.
const BM=[['SP.POP.TOTL','Population','nombre'],['NY.GDP.MKTP.CD','PIB (US$ courants)','usd'],['NY.GDP.PCAP.CD','PIB / habitant (US$)','usd'],['NY.GDP.MKTP.KD.ZG','Croissance du PIB','pct'],['FP.CPI.TOTL.ZG','Inflation','pct'],['MS.MIL.XPND.GD.ZS','Dépenses militaires / PIB (SIPRI)','pct'],['MS.MIL.XPND.CD','Dépenses militaires (SIPRI, US$)','usd'],['MS.MIL.TOTL.P1','Effectifs armés (IISS)','nombre']];
for(const [ind,label,unite] of BM){
  const r=await json(`https://api.worldbank.org/v2/country/all/indicator/${ind}?format=json&mrnev=1&per_page=500`);
  for(const v of (Array.isArray(r)&&r[1])||[]){const code=codes.get(v.countryiso3code);if(!code||v.value==null)continue;fiche(code).chiffres[label]={valeur:v.value,unite,annee:v.date,source:ind.startsWith('MS.MIL.XPND')?'SIPRI via Banque mondiale':ind==='MS.MIL.TOTL.P1'?'IISS via Banque mondiale':'Banque mondiale'};}
}

// 3. FMI : année en cours et suivante (estimations et prévisions du World Economic Outlook).
const an=new Date().getUTCFullYear();
const FMI_ISO={XKX:'UVK',PSE:'WBG'};
for(const [ind,label] of [['NGDP_RPCH','Croissance du PIB'],['PCPIPCH','Inflation'],['GGXWDG_NGDP','Dette publique / PIB']]){
  const r=await json(`https://www.imf.org/external/datamapper/api/v1/${ind}?periods=${an},${an+1}`);
  const valeurs=r?.values?.[ind]||{};
  for(const [i,code] of codes){const v=valeurs[FMI_ISO[i]||i];if(!v)continue;for(const y of [an,an+1])if(v[y]!=null)fiche(code).previsions[label+' '+y]={valeur:v[y],unite:'pct',annee:String(y),source:'FMI, World Economic Outlook'};}
}

const sortie={genereLe:new Date().toISOString(),sources:[
  {nom:'Wikidata',url:'https://www.wikidata.org',objet:'dirigeants en fonction (à recouper avec l’actualité)'},
  {nom:'Banque mondiale — World Development Indicators',url:'https://data.worldbank.org',objet:'population, PIB, croissance, inflation'},
  {nom:'SIPRI Military Expenditure Database (via Banque mondiale)',url:'https://www.sipri.org/databases/milex',objet:'dépenses militaires'},
  {nom:'IISS The Military Balance (via Banque mondiale)',url:'https://data.worldbank.org/indicator/MS.MIL.TOTL.P1',objet:'effectifs armés'},
  {nom:'FMI — World Economic Outlook (DataMapper)',url:'https://www.imf.org/external/datamapper',objet:'estimations et prévisions'}],
  journal,pays};
const n=Object.keys(pays).length,d=Object.values(pays).filter(p=>p.dirigeants.length).length;
console.log(JSON.stringify({pays:n,avecDirigeants:d,erreurs:journal.length,exemple:pays.FRA}));
if(n<150||d<120)throw Error('Actualisation incomplète : fichier précédent conservé');
await writeFile(dossier+'/actualise.json',JSON.stringify(sortie));
