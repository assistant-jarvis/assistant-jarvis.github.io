/* Adaptateur GitHub Pages : la version publique est statique.
   Lectures /api/... → fichiers JSON générés.
   Propriétaire : connexion par lien unique envoyé par Google Jarvis à sa seule boîte ; invités : identifiant + code d'accès (11 déc. 2026),
   puis questions IA signées avec la clé de session (jamais transmise en clair à Google après l'ouverture). */
(()=>{
  const native=window.fetch.bind(window);
  const GAS='https://script.google.com/macros/s/AKfycbxb9XF3dPBB28E-mU3kHOplPy0MNMB_keeNxJQuCRDWt30AfLh-rqMIPhOybh9Va6Cv/exec';
  const STOCKAGE='jarvis-proprietaire-v1';
  const STATIC={'/api/bootstrap':'/api/bootstrap.json','/api/reports':'/api/reports.json','/api/qa-status':'/api/qa-status.json'};
  const urlCle=u=>String(u||'').replace(/#.*$/,'').replace(/\/$/,'');
  let qualifs=null;
  const chargerQualifs=()=>qualifs||(qualifs=native('/api/qualification.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(d=>{const m=new Map();for(const q of (d&&d.items)||[])if(q&&q.url)m.set(urlCle(q.url),q);return m;}).catch(()=>new Map()));
  const LANGUES={ar:'de l’arabe',ru:'du russe',uk:'de l’ukrainien',id:'de l’indonésien',et:'de l’estonien',pt:'du portugais',ja:'du japonais',zh:'du chinois',tr:'du turc',es:'de l’espagnol',de:'de l’allemand',it:'de l’italien',fa:'du persan',ko:'du coréen',pl:'du polonais',nl:'du néerlandais'};
  const traduitDe=l=>'traduit '+(LANGUES[l]||'('+l+')');
  const enrichir=async d=>{const m=await chargerQualifs();if(!m.size)return d;
    // Les articles du bulletin (éditions) reçoivent aussi le tri Gemini : sans cela ils retombaient sur le tri par mots-clés (10 décembre 2026). Leur titre, déjà rédigé en français par le bulletin, est gardé.
    const bulletin=new Set();for(const ed of d.editions||[])for(const e of ed.events||[])bulletin.add(e);
    for(const e of [...(d.corpus||[]),...bulletin]){const q=m.get(urlCle(e.url));if(!q)continue;e.qualification={v:q.v||1,pertinent:q.pertinent,cellules:q.cellules,stade:q.stade,typeSource:q.typeSource,evenement:q.evenement,resume:q.resume,motif:q.motif,preuveDate:q.preuveDate,modele:q.modele,elements:q.elements||null};if(!e.factDate&&q.dateFait)e.factDate=q.dateFait;if(!bulletin.has(e)&&q.titre&&q.langue&&!/^(fr|en)$/.test(q.langue)){e.titreOriginal=e.title;e.langueOriginale=q.langue;e.title=q.titre+' · '+traduitDe(q.langue);if(q.resume)e.summary=q.resume;}if((q.v||1)>=4&&Array.isArray(q.etiquettes)&&!Array.isArray(e.manualTopics)){e.topics=q.etiquettes.slice();e.topicsOrigin='Étiquettes choisies par Jarvis (Gemini)';}}return d;};
  // Santé des flux (mesure quotidienne de Google Jarvis) : remplace la liste figée du 26 novembre.
  const appliquerSante=async d=>{try{const r=await native('/api/sources-sante.json',{cache:'no-cache'});if(!r.ok)return d;const s=await r.json();if(!s||!Array.isArray(s.flux)||!s.flux.length)return d;d.sources=s.flux.map((x,i)=>({id:'flux-'+i,name:x.nom,url:x.url,zones:[x.zone],type:'Flux éditeur',active:!/mort|panne/.test(x.statut),sante:x}));d.sourcesSante={at:s.at,jour:s.jour,total:s.total,compte:s.compte||{}};}catch(_){}return d;};
  const reponse=(obj,status=200)=>Promise.resolve(new Response(JSON.stringify(obj),{status,headers:{'content-type':'application/json; charset=utf-8'}}));
  const lireSession=()=>{try{const s=JSON.parse(localStorage.getItem(STOCKAGE)||'null');return s&&/^[a-f0-9]{32}$/.test(s.id)&&/^[a-f0-9]{64}$/.test(s.cle)&&s.exp>Date.now()?s:null;}catch(_){return null;}};
  const oublierSession=()=>{try{localStorage.removeItem(STOCKAGE);}catch(_){}};
  const google=async body=>{const r=await native(GAS,{method:'POST',headers:{'content-type':'text/plain;charset=utf-8'},body:JSON.stringify(body)});let d;try{d=await r.json();}catch(_){throw Error('Google Jarvis ne répond pas correctement.');}if(!d.ok)throw Error(d.error||'Refus de Google Jarvis.');return d;};

  function message(texte,duree=8000){
    const el=document.createElement('div');el.setAttribute('role','status');el.textContent=texte;
    el.style.cssText='position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99999;max-width:min(560px,92vw);padding:12px 16px;border-radius:10px;background:#0f1b26;color:#e8eef4;border:1px solid #3b5368;font:14px/1.45 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.35)';
    const poser=()=>{document.body.appendChild(el);setTimeout(()=>el.remove(),duree);};
    document.body?poser():addEventListener('DOMContentLoaded',poser);
  }

  // 1. Retour depuis le lien du courriel : on retire le jeton de l'adresse avant tout, puis on ouvre la session.
  function traiterLien(){
    const lien=location.hash.match(/^#proprietaire=([a-f0-9]{64})$/);
    if(!lien)return;
    history.replaceState(null,'',location.pathname+'#synthesis');
    google({action:'connexion-valider',jeton:lien[1]})
      .then(d=>{localStorage.setItem(STOCKAGE,JSON.stringify(d.session));sessionStorage.setItem('jarvis-bienvenue','1');location.reload();})
      .catch(e=>message('Connexion impossible : '+e.message,12000));
  }
  traiterLien();addEventListener('hashchange',traiterLien,true);
  {const b=sessionStorage.getItem('jarvis-bienvenue');if(b){sessionStorage.removeItem('jarvis-bienvenue');message(b==='1'?'Connecté en propriétaire sur ce navigateur pour 30 jours.':'Connecté ('+b+') sur ce navigateur pour 30 jours.');}}

  // 2. Demande d'un lien (remplace l'ancienne connexion du site OpenAI).
  async function demanderLien(){
    if(!confirm('Recevoir un lien de connexion propriétaire ?\n\nIl sera envoyé uniquement à l’adresse du propriétaire configurée dans Google Jarvis, et restera valable 15 minutes.'))return;
    try{await google({action:'connexion-demande'});message('Lien envoyé à la boîte du propriétaire. Ouvrez-le sur cet appareil dans les 15 minutes.',12000);}
    catch(e){message('Envoi impossible : '+e.message,12000);}
  }
  // 2 bis. Comptes invités (11 décembre 2026) : identifiant + code d'accès. Fenêtre construite sans HTML injecté.
  function fenetreConnexion(){
    if(document.getElementById('jarvis-connexion'))return;
    const fond=document.createElement('div');fond.id='jarvis-connexion';fond.setAttribute('role','dialog');fond.setAttribute('aria-modal','true');fond.setAttribute('aria-label','Connexion à Jarvis');
    fond.style.cssText='position:fixed;inset:0;z-index:100000;background:rgba(5,10,15,.72);display:flex;align-items:center;justify-content:center;padding:16px';
    const boite=document.createElement('form');boite.style.cssText='width:min(380px,100%);background:#0f1b26;color:#e8eef4;border:1px solid #3b5368;border-radius:12px;padding:20px;font:14px/1.45 system-ui,sans-serif;display:grid;gap:10px';
    const el=(tag,props={},texte)=>{const x=document.createElement(tag);Object.assign(x,props);if(texte)x.textContent=texte;return x;};
    const champ='padding:9px 10px;border-radius:8px;border:1px solid #3b5368;background:#14212c;color:#e8eef4;font:15px system-ui,sans-serif';
    const titre=el('strong',{},'Se connecter à Jarvis');titre.style.fontSize='16px';
    const lId=el('label',{},'Identifiant'),iId=el('input',{name:'username',autocomplete:'username',required:true,maxLength:40,autocapitalize:'none',spellcheck:false});iId.style.cssText=champ;
    const lCode=el('label',{},'Code d’accès'),iCode=el('input',{name:'password',type:'password',autocomplete:'current-password',required:true,maxLength:40,placeholder:'XXXX-XXXX-XXXX-XXXX'});iCode.style.cssText=champ;
    const erreur=el('div',{role:'alert'});erreur.style.cssText='color:#ffb4a8;min-height:1em';
    const ok=el('button',{type:'submit'},'Se connecter');ok.style.cssText='padding:9px;border-radius:8px;border:0;background:#3f7cac;color:white;font:600 14px system-ui,sans-serif;cursor:pointer';
    const lien=el('button',{type:'button'},'Propriétaire : recevoir un lien par courriel');lien.style.cssText='background:none;border:0;color:#9fc3e3;text-decoration:underline;cursor:pointer;font:13px system-ui,sans-serif;padding:0;justify-self:start';
    const fermer=el('button',{type:'button'},'Annuler');fermer.style.cssText='background:none;border:1px solid #3b5368;color:#cfd9e3;border-radius:8px;padding:7px;cursor:pointer';
    boite.append(titre,lId,iId,lCode,iCode,erreur,ok,lien,fermer);fond.append(boite);document.body.append(fond);iId.focus();
    const quitter=()=>fond.remove();fermer.onclick=quitter;fond.addEventListener('click',e=>{if(e.target===fond)quitter();});fond.addEventListener('keydown',e=>{if(e.key==='Escape')quitter();});
    lien.onclick=()=>{quitter();demanderLien();};
    boite.onsubmit=async e=>{e.preventDefault();erreur.textContent='';ok.disabled=true;ok.textContent='Vérification…';
      try{const d=await google({action:'connexion-code',identifiant:iId.value,code:iCode.value});localStorage.setItem(STOCKAGE,JSON.stringify(d.session));sessionStorage.setItem('jarvis-bienvenue',d.session.nom||'1');location.reload();}
      catch(x){erreur.textContent=x.message;ok.disabled=false;ok.textContent='Se connecter';iCode.value='';iCode.focus();}};
  }
  async function seDeconnecter(){
    const s=lireSession();oublierSession();
    if(s){try{const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(s.cle),{name:'HMAC',hash:'SHA-256'},false,['sign']);const sig=[...new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode('fin\n'+s.id)))].map(v=>v.toString(16).padStart(2,'0')).join('');await google({action:'connexion-fin',session:s.id,preuve:sig});}catch(_){}}
    location.reload();
  }
  document.addEventListener('click',e=>{
    const a=e.target.closest&&e.target.closest('a');
    if(!a)return;
    const href=a.getAttribute('href')||'';
    if(href.startsWith('/signin-with-chatgpt')||href==='#connexion-proprietaire'){e.preventDefault();e.stopPropagation();lireSession()?message('Vous êtes déjà connecté.'):fenetreConnexion();return;}
    if(/^\/api\/report\/\d{4}-\d{2}-\d{2}\/(pdf|docx)$/.test(href))a.setAttribute('href',href+'.'+href.split('/').pop());
  },true);
  addEventListener('DOMContentLoaded',()=>{
    const b=document.createElement('button');const s=lireSession();
    b.textContent=s?(s.role==='invite'?(s.nom||'Invité'):'Propriétaire')+' · se déconnecter':'Connexion';b.type='button';
    b.style.cssText='position:fixed;right:14px;bottom:14px;z-index:9999;padding:7px 11px;border-radius:8px;font:12px system-ui,sans-serif;cursor:pointer;opacity:.85;background:#14212c;color:#cfd9e3;border:1px solid #3b5368';
    b.onclick=()=>s?seDeconnecter():fenetreConnexion();document.body.appendChild(b);
  });

  // 3. Moteur de questions exécuté dans le navigateur du propriétaire ; Google vérifie la signature de session.
  let moteur=null,archive=null;
  const chargerMoteur=()=>moteur||(moteur=import('/proprietaire.js').then(m=>m.default));
  const chargerArchive=()=>archive||(archive=native('/api/bootstrap.json',{cache:'no-cache'}).then(r=>r.json()).then(enrichir));
  const memoire=new Map();
  const BUCKET={async get(k){return memoire.has(k)?{etag:'m',text:async()=>memoire.get(k),json:async()=>JSON.parse(memoire.get(k))}:null},async head(k){return this.get(k)},async put(k,v){memoire.set(k,String(v));return {etag:'m'}},async list({prefix}){return {objects:[...memoire.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key})),truncated:false}},async delete(k){memoire.delete(k)}};
  async function poserQuestion(corps){
    const s=lireSession();
    if(!s)return reponse({error:'Connexion nécessaire : utilisez « Connexion » en bas à droite.'},403);
    const [w,data]=await Promise.all([chargerMoteur(),chargerArchive()]);
    const env={BUCKET,REPLICA:{data,lastSuccess:null,error:null},JARVIS_BRIDGE_URL:GAS,JARVIS_BRIDGE_SECRET:s.cle};
    return w.fetch(new Request(location.origin+'/api/question',{method:'POST',headers:{'content-type':'application/json','x-jarvis-proprietaire':'1'},body:corps}),env);
  }

  window.fetch=(input,init={})=>{
    const url=typeof input==='string'?input:(input&&input.url)||'';
    // Appel du moteur vers Google : ajout de l'identifiant de session, format accepté par Google sans prévol.
    if(url===GAS&&init.body&&typeof init.body==='string'){
      const s=lireSession();let b;try{b=JSON.parse(init.body);}catch(_){}
      if(s&&b&&b.signature){b.session=s.id;return native(GAS,{method:'POST',headers:{'content-type':'text/plain;charset=utf-8'},body:JSON.stringify(b),signal:init.signal}).then(async r=>{const t=await r.clone().text();if(/Session propriétaire expirée/.test(t))oublierSession();return r;});}
    }
    let u;try{u=new URL(url,location.href);}catch(_){return native(input,init);}
    if(u.origin!==location.origin||!u.pathname.startsWith('/api/'))return native(input,init);
    const method=String(init.method||(input&&input.method)||'GET').toUpperCase();
    if(method==='GET'&&u.pathname==='/api/qa-status'&&lireSession())return reponse({available:true,mode:'cloud',owner:true});
    if(method==='GET'&&u.pathname==='/api/bootstrap')return native(STATIC[u.pathname],{signal:init.signal,cache:'no-cache'}).then(async r=>{
      if(!r.ok)return r;const d=await appliquerSante(await enrichir(await r.json()));d.replication=null;d.viewer={...(d.viewer||{}),owner:!!lireSession()};
      return new Response(JSON.stringify(d),{status:200,headers:{'content-type':'application/json; charset=utf-8'}});});
    if(method==='GET'&&STATIC[u.pathname])return native(STATIC[u.pathname],{signal:init.signal,cache:'no-cache'});
    const rapport=u.pathname.match(/^\/api\/report\/(\d{4}-\d{2}-\d{2})\/(pdf|docx)$/);
    if(method==='GET'&&rapport)return native(u.pathname+'.'+rapport[2],init);
    if(method==='POST'&&u.pathname==='/api/question')return poserQuestion(typeof init.body==='string'?init.body:'{}');
    if(u.pathname==='/api/feed')return reponse({error:'Lecture directe des flux RSS indisponible sur la version publique.'},503);
    return reponse({error:'Fonction pas encore disponible sur la nouvelle adresse (notes et corrections : prochaine étape).'},403);
  };
})();
