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
  // Archive en deux temps (23 déc. 2026) : les trois derniers jours d'abord, le reste ensuite par tranches ; l'événement
  // « jarvis-archive » prévient l'application quand tout est là. Tout article déjà vu reste gardé, même si la tranche récente avance.
  const connus=new Map();let suite=null,complet=false;
  const retenir=l=>{for(const e of l||[])if(e&&e.id)connus.set(e.id,e);};
  const parDate=l=>l.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
  const chargerSuite=liste=>suite||(suite=(async()=>{const reste=liste.slice(),ratees=[];
    await Promise.all([0,1,2].map(async()=>{while(reste.length){const m=reste.shift();let fait=false;for(let i=0;i<3&&!fait;i++){try{const r=await native('/api/morceaux/'+m.f+'.json',{cache:'no-cache'});if(!r.ok)throw Error('HTTP '+r.status);const d=await enrichir({corpus:await r.json(),editions:[]});retenir(d.corpus.filter(e=>!connus.has(e.id)));fait=true;}catch(_){await new Promise(f=>setTimeout(f,1500*(i+1)));}}if(!fait)ratees.push(m);}}));
    if(ratees.length){suite=null;throw Error('Archives anciennes incomplètes');}
    complet=true;const tout=parDate([...connus.values()]);window.jarvisArchiveTout=tout;dispatchEvent(new CustomEvent('jarvis-archive',{detail:tout}));return tout;})());
  const chargerBase=async signal=>{chargerQualifs();let r=await native('/api/recent.json',{signal,cache:'no-cache'});if(!r.ok)r=await native('/api/bootstrap.json',{signal,cache:'no-cache'});if(!r.ok)throw Error('Archive indisponible (HTTP '+r.status+')');
    const d=await enrichir(await r.json());const m=d.morceaux||[];delete d.morceaux;retenir(d.corpus);
    if(!m.length)complet=true;if(complet)d.corpus=parDate([...connus.values()]);else{d.partiel=true;chargerSuite(m).catch(()=>{});}
    d.__suite=m;return d;};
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
  const oublierSession=()=>{try{localStorage.removeItem(STOCKAGE);Object.keys(sessionStorage).filter(k=>k.startsWith('jarvis-modules-')).forEach(k=>sessionStorage.removeItem(k));}catch(_){}};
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
    history.replaceState(null,'',location.pathname+'#situation');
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
    const lCode=el('label',{},'Mot de passe (ou code d’accès reçu)'),iCode=el('input',{name:'password',type:'password',autocomplete:'current-password',required:true,maxLength:64});iCode.style.cssText=champ;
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
  // 2 ter. Réglages du propriétaire (11 décembre 2026) : la clé Claude est saisie ici, envoyée signée à Google qui la vérifie
  // auprès d'Anthropic et la range dans ses propriétés. Elle n'est ni gardée dans le navigateur ni réaffichée.
  async function signer(s,action,payload){
    const ts=Math.floor(Date.now()/1000),nonce=crypto.randomUUID().replace(/-/g,'');
    const message='v1\n'+ts+'\n'+nonce+'\n'+action+'\n'+JSON.stringify(payload).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(s.cle),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    const signature=[...new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(message)))].map(v=>v.toString(16).padStart(2,'0')).join('');
    return {version:1,ts,nonce,action,payload,session:s.id,signature};
  }
  function fenetreReglages(){
    const s=lireSession();if(!s||s.role==='invite'||document.getElementById('jarvis-reglages'))return;
    const fond=document.createElement('div');fond.id='jarvis-reglages';fond.setAttribute('role','dialog');fond.setAttribute('aria-modal','true');fond.setAttribute('aria-label','Réglages du propriétaire');
    fond.style.cssText='position:fixed;inset:0;z-index:100000;background:rgba(5,10,15,.72);display:flex;align-items:center;justify-content:center;padding:16px';
    const boite=document.createElement('form');boite.style.cssText='width:min(420px,100%);background:#0f1b26;color:#e8eef4;border:1px solid #3b5368;border-radius:12px;padding:20px;font:14px/1.45 system-ui,sans-serif;display:grid;gap:10px';
    const el=(tag,props={},texte)=>{const x=document.createElement(tag);Object.assign(x,props);if(texte)x.textContent=texte;return x;};
    const titre=el('strong',{},'Réglages · clé Claude (Anthropic)');titre.style.fontSize='16px';
    const aide=el('p',{},'Collez la clé créée sur platform.claude.com (elle commence par « sk-ant- »). Jarvis la vérifie auprès d’Anthropic puis la range dans Google ; elle ne sera plus jamais affichée.');aide.style.cssText='margin:0;color:#b8c7d4;font-size:13px';
    const champ=el('input',{type:'password',autocomplete:'off',spellcheck:false,placeholder:'sk-ant-…',maxLength:320});champ.style.cssText='padding:9px 10px;border-radius:8px;border:1px solid #3b5368;background:#14212c;color:#e8eef4;font:14px ui-monospace,monospace';
    const etat=el('div',{role:'status'});etat.style.cssText='min-height:1em;color:#cfe8d0';
    const ok=el('button',{type:'submit'},'Vérifier et enregistrer');ok.style.cssText='padding:9px;border-radius:8px;border:0;background:#3f7cac;color:white;font:600 14px system-ui,sans-serif;cursor:pointer';
    const retirer=el('button',{type:'button'},'Retirer la clé (revenir à Gemini)');retirer.style.cssText='background:none;border:0;color:#9fc3e3;text-decoration:underline;cursor:pointer;font:13px system-ui,sans-serif;padding:0;justify-self:start';
    const fermer=el('button',{type:'button'},'Fermer');fermer.style.cssText='background:none;border:1px solid #3b5368;color:#cfd9e3;border-radius:8px;padding:7px;cursor:pointer';
    boite.append(titre,aide,champ,etat,ok,retirer,fermer);fond.append(boite);document.body.append(fond);champ.focus();
    const quitter=()=>{champ.value='';fond.remove();};fermer.onclick=quitter;fond.addEventListener('keydown',e=>{if(e.key==='Escape')quitter();});
    const envoyer=async payload=>{etat.style.color='#cfe8d0';etat.textContent='Vérification…';ok.disabled=retirer.disabled=true;
      try{const d=await google(await signer(s,'reglage',payload));etat.textContent=d.message||'Enregistré.';champ.value='';}
      catch(x){etat.style.color='#ffb4a8';etat.textContent=x.message;if(/Session propriétaire expirée/.test(x.message)){localStorage.removeItem(STOCKAGE);}}
      finally{ok.disabled=retirer.disabled=false;}};
    boite.onsubmit=e=>{e.preventDefault();if(champ.value.trim())envoyer({nom:'cle-claude',valeur:champ.value.trim()});};
    retirer.onclick=()=>envoyer({nom:'cle-claude',supprimer:true});
  }
  // 2 quater. Mot de passe choisi par l'invité (16 déc. 2026) : envoyé signé à Google, qui n'en garde qu'une empreinte.
  // Le navigateur ou le trousseau du téléphone peuvent ensuite le proposer (champ « nouveau mot de passe »).
  function fenetreMotDePasse(){
    const s=lireSession();if(!s||s.role!=='invite'||document.getElementById('jarvis-mdp'))return;
    const fond=document.createElement('div');fond.id='jarvis-mdp';fond.setAttribute('role','dialog');fond.setAttribute('aria-modal','true');fond.setAttribute('aria-label','Choisir mon mot de passe');
    fond.style.cssText='position:fixed;inset:0;z-index:100000;background:rgba(5,10,15,.72);display:flex;align-items:center;justify-content:center;padding:16px';
    const boite=document.createElement('form');boite.style.cssText='width:min(380px,100%);background:#0f1b26;color:#e8eef4;border:1px solid #3b5368;border-radius:12px;padding:20px;font:14px/1.45 system-ui,sans-serif;display:grid;gap:10px';
    const el=(tag,props={},texte)=>{const x=document.createElement(tag);Object.assign(x,props);if(texte)x.textContent=texte;return x;};
    const champ='padding:9px 10px;border-radius:8px;border:1px solid #3b5368;background:#14212c;color:#e8eef4;font:15px system-ui,sans-serif';
    const titre=el('strong',{},'Choisir mon mot de passe');titre.style.fontSize='16px';
    const aide=el('p',{},'8 caractères au moins. Il remplacera le code pour vous connecter ; le code reçu reste valable en secours.');aide.style.cssText='margin:0;color:#b8c7d4;font-size:13px';
    const nomUtil=el('input',{name:'username',autocomplete:'username',value:s.compte||'',hidden:true});
    const i1=el('input',{name:'new-password',type:'password',autocomplete:'new-password',required:true,minLength:8,maxLength:64,placeholder:'Nouveau mot de passe'}),i2=el('input',{type:'password',autocomplete:'new-password',required:true,minLength:8,maxLength:64,placeholder:'Confirmer'});i1.style.cssText=i2.style.cssText=champ;
    const etat=el('div',{role:'status'});etat.style.cssText='min-height:1em;color:#cfe8d0';
    const ok=el('button',{type:'submit'},'Enregistrer');ok.style.cssText='padding:9px;border-radius:8px;border:0;background:#3f7cac;color:white;font:600 14px system-ui,sans-serif;cursor:pointer';
    const fermer=el('button',{type:'button'},'Fermer');fermer.style.cssText='background:none;border:1px solid #3b5368;color:#cfd9e3;border-radius:8px;padding:7px;cursor:pointer';
    boite.append(titre,aide,nomUtil,i1,i2,etat,ok,fermer);fond.append(boite);document.body.append(fond);i1.focus();
    const quitter=()=>{i1.value=i2.value='';fond.remove();};fermer.onclick=quitter;fond.addEventListener('keydown',e=>{if(e.key==='Escape')quitter();});
    boite.onsubmit=async e=>{e.preventDefault();etat.style.color='#ffb4a8';if(i1.value!==i2.value){etat.textContent='Les deux saisies diffèrent.';return;}
      etat.style.color='#cfe8d0';etat.textContent='Enregistrement…';ok.disabled=true;
      try{const d=await google(await signer(s,'compte-mdp',{nouveau:i1.value}));etat.textContent=d.message||'Enregistré.';i2.value='';}
      catch(x){etat.style.color='#ffb4a8';etat.textContent=x.message;}finally{ok.disabled=false;}};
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
    b.onclick=()=>s?seDeconnecter():fenetreConnexion();
    const place=document.getElementById('compte-slot');
    if(place){b.style.cssText='';b.className='btn';b.textContent=s?(s.role==='invite'?(s.nom||'Invité'):'Propriétaire')+' · déconnexion':'Connexion';place.appendChild(b);}else document.body.appendChild(b);
    if(s&&s.role==='invite'){const m=document.createElement('button');m.type='button';m.textContent='Mot de passe';m.onclick=fenetreMotDePasse;if(place){m.className='btn';place.appendChild(m);}else{m.style.cssText=b.style.cssText.replace('right:14px','right:'+(b.offsetWidth+24)+'px');document.body.appendChild(m);}}
    if(s&&s.role!=='invite'){const r=document.createElement('button');r.type='button';r.textContent='Réglages';r.onclick=fenetreReglages;if(place){r.className='btn';place.appendChild(r);}else{r.style.cssText=b.style.cssText.replace('right:14px','right:'+(b.offsetWidth+24)+'px');document.body.appendChild(r);}}
  });

  // Modules privés (16 déc. 2026) : Google ne les livre qu'aux sessions des comptes autorisés ; le site public n'en contient rien.
  // Copie gardée pour la durée de l'onglet du navigateur (sessionStorage), liée à la session : une déconnexion l'efface.
  async function chargerModulesPrives(){
    const s=lireSession();if(!s||window.__jarvisModules)return;window.__jarvisModules=true;
    const cle='jarvis-modules-1223-'+s.id;let d=null;try{d=JSON.parse(sessionStorage.getItem(cle)||'null');}catch(_){}
    for(let i=0;!d&&i<3;i++){try{d=await google(await signer(s,'module',{}));try{sessionStorage.setItem(cle,JSON.stringify(d));}catch(_){}}catch(e){if(!/traite déjà|répond pas/.test(e.message))return;await new Promise(r=>setTimeout(r,2500));}}
    for(const m of (d&&d.modules)||[]){if(!m||typeof m.js!=='string'||typeof window.enregistrerModule!=='function')continue;const sc=document.createElement('script');sc.textContent=m.js;document.body.appendChild(sc);}
  }
  // Appel signé générique pour les modules privés (carnet partagé, etc.) : sans session valide, Google refuse.
  window.jarvisAppelPrive=async(action,payload)=>{const s=lireSession();if(!s)throw Error('Non connecté');return google(await signer(s,action,payload));};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',chargerModulesPrives);else chargerModulesPrives();

  // 3. Moteur de questions exécuté dans le navigateur du propriétaire ; Google vérifie la signature de session.
  let moteur=null,archive=null;
  const chargerMoteur=()=>moteur||(moteur=import('/proprietaire.js').then(m=>m.default));
  const chargerArchive=()=>archive||(archive=(async()=>{const d=await chargerBase(),m=d.__suite;delete d.__suite;if(d.partiel){d.corpus=(await chargerSuite(m)).slice();delete d.partiel;}return d;})().catch(e=>{archive=null;throw e;}));
  const memoire=new Map();
  const BUCKET={async get(k){return memoire.has(k)?{etag:'m',text:async()=>memoire.get(k),json:async()=>JSON.parse(memoire.get(k))}:null},async head(k){return this.get(k)},async put(k,v){memoire.set(k,String(v));return {etag:'m'}},async list({prefix}){return {objects:[...memoire.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key})),truncated:false}},async delete(k){memoire.delete(k)}};
  async function poserQuestion(corps){
    const s=lireSession();
    if(!s)return reponse({error:'Connexion nécessaire : utilisez « Connexion » dans le menu (Plus sur téléphone).'},403);
    const [w,data]=await Promise.all([chargerMoteur(),chargerArchive()]);
    const env={BUCKET,REPLICA:{data,lastSuccess:null,error:null},JARVIS_BRIDGE_URL:GAS,JARVIS_BRIDGE_SECRET:s.cle,FACTBOOK:code=>Promise.all([native('/api/factbook/'+encodeURIComponent(code)+'.json').then(r=>r.ok?r.json():null),(window.__jarvisActu||(window.__jarvisActu=native('/api/factbook/actualise.json').then(r=>r.ok?r.json():null).catch(()=>null)))]).then(([f,a])=>f&&Object.assign(f,{actuel:a?.pays?.[f.code]||null,actuelLe:a?.genereLe||null})),FACTBOOK_INDEX:()=>native('/api/factbook/index.json').then(r=>r.ok?r.json():{pays:[]}).then(j=>j.pays)};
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
    if(method==='GET'&&u.pathname==='/api/bootstrap')return chargerBase(init.signal).then(async base=>{
      delete base.__suite;const d=await appliquerSante(base);d.replication=null;d.viewer={...(d.viewer||{}),owner:!!lireSession()};
      return new Response(JSON.stringify(d),{status:200,headers:{'content-type':'application/json; charset=utf-8'}});});
    if(method==='GET'&&STATIC[u.pathname])return native(STATIC[u.pathname],{signal:init.signal,cache:'no-cache'});
    const rapport=u.pathname.match(/^\/api\/report\/(\d{4}-\d{2}-\d{2})\/(pdf|docx)$/);
    if(method==='GET'&&rapport)return native(u.pathname+'.'+rapport[2],init);
    if(method==='GET'&&/^\/api\/factbook\/[A-Za-z0-9-]+\.json$/.test(u.pathname))return native(u.pathname,init);
    if(method==='POST'&&u.pathname==='/api/question')return poserQuestion(typeof init.body==='string'?init.body:'{}');
    if(u.pathname==='/api/feed')return reponse({error:'Lecture directe des flux RSS indisponible sur la version publique.'},503);
    return reponse({error:'Fonction pas encore disponible sur la nouvelle adresse (notes et corrections : prochaine étape).'},403);
  };
})();
