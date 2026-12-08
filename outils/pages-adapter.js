/* Adaptateur GitHub Pages : la version publique est statique.
   Les lectures /api/... sont servies par des fichiers JSON générés ;
   les fonctions réservées au propriétaire (questions IA, notes, corrections)
   renvoient un message clair tant qu'elles ne sont pas raccordées à Google. */
(()=>{
  const native=window.fetch.bind(window);
  const STATIC={'/api/bootstrap':'/api/bootstrap.json','/api/reports':'/api/reports.json','/api/qa-status':'/api/qa-status.json'};
  const reponse=(obj,status=200)=>Promise.resolve(new Response(JSON.stringify(obj),{status,headers:{'content-type':'application/json; charset=utf-8'}}));
  window.fetch=(input,init={})=>{
    const url=typeof input==='string'?input:(input&&input.url)||'';
    let u;try{u=new URL(url,location.href);}catch(_){return native(input,init);}
    if(u.origin!==location.origin||!u.pathname.startsWith('/api/'))return native(input,init);
    const method=String(init.method||(input&&input.method)||'GET').toUpperCase();
    if(method==='GET'&&STATIC[u.pathname])return native(STATIC[u.pathname],{signal:init.signal,cache:'no-cache'});
    const rapport=u.pathname.match(/^\/api\/report\/(\d{4}-\d{2}-\d{2})\/(pdf|docx)$/);
    if(method==='GET'&&rapport)return native(u.pathname+'.'+rapport[2],init);
    if(u.pathname==='/api/feed')return reponse({error:'Lecture directe des flux RSS indisponible sur la version publique.'},503);
    return reponse({error:'Fonction réservée au propriétaire, pas encore raccordée sur cette version publique.'},403);
  };
  document.addEventListener('click',e=>{
    const a=e.target.closest&&e.target.closest('a[href^="/api/report/"]');
    if(a&&/\/(pdf|docx)$/.test(a.getAttribute('href')))a.setAttribute('href',a.getAttribute('href')+'.'+a.getAttribute('href').split('/').pop());
  },true);
})();
