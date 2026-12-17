// Collecte complémentaire de Jarvis sur GitHub (17 décembre 2026).
// Lit les sources de la liste chiffrée (flux, plans de site, pages de rubrique), garde les articles nouveaux
// et pertinents, puis les remet à la passerelle Google de Jarvis (envoi signé). Google les range avec le corpus du jour :
// le site et le tri Gemini les voient comme les autres articles.
// Ce dépôt est public : la liste des sources est chiffrée et le journal n'affiche que des nombres.
// Authentification : sur GitHub, jeton d'identité OIDC du workflow (aucun secret stocké chez GitHub) ; Google le vérifie
// et donne la clé de la liste. En local, JARVIS_APPORT_SECRET (signature) et JARVIS_COLLECTE_CLE (clé) peuvent servir.
// Autres variables : JARVIS_PASSERELLE (adresse), JARVIS_ETAT (adresses déjà vues), JARVIS_ESSAI=1 pour ne rien envoyer.
import fs from 'node:fs';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { regles } from './filtre.mjs';
import { propre, dateOk, cleUrl, articlesDuFlux, articlesDuPlan, liensDeRubrique, lirePage, enParallele } from './lecture.mjs';

const ENV = process.env;
const ICI = new URL('.', import.meta.url).pathname;
const ETAT = ENV.JARVIS_ETAT || '.collecte/vus.json';
const ESSAI = ENV.JARVIS_ESSAI === '1';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const H = 3600000, MAINTENANT = Date.now(), FENETRE = 72 * H;
const stats = { sources: 0, lues: 0, echecs: 0, relais: 0, vus: 0, candidats: 0, gardes: 0, enrichis: 0, envoyes: 0, ajoutes: 0, prives: 0 };

function dechiffrer(fichier, cle) {
  const b = fs.readFileSync(fichier), k = Buffer.from(cle, 'base64');
  const d = crypto.createDecipheriv('aes-256-gcm', k, b.subarray(0, 12));
  d.setAuthTag(b.subarray(b.length - 16));
  return JSON.parse(zlib.gunzipSync(Buffer.concat([d.update(b.subarray(12, b.length - 16)), d.final()])).toString('utf8'));
}
const hmac = s => crypto.createHmac('sha256', ENV.JARVIS_APPORT_SECRET).update(s).digest('hex');
const OIDC = !!(ENV.ACTIONS_ID_TOKEN_REQUEST_URL && ENV.ACTIONS_ID_TOKEN_REQUEST_TOKEN);
let jetonCache = null;
async function jeton() {
  if (jetonCache && Date.now() - jetonCache.t < 3 * 60000) return jetonCache.v;
  const r = await fetch(ENV.ACTIONS_ID_TOKEN_REQUEST_URL + '&audience=jarvis-passerelle', { headers: { Authorization: 'bearer ' + ENV.ACTIONS_ID_TOKEN_REQUEST_TOKEN } });
  const j = await r.json(); if (!j.value) throw Error('Jeton GitHub indisponible');
  jetonCache = { t: Date.now(), v: j.value }; return j.value;
}
async function passerelle(corps, ms = 120000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(ENV.JARVIS_PASSERELLE, { method: 'POST', redirect: 'follow', signal: c.signal, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(corps) }); return JSON.parse(await r.text()); }
  finally { clearTimeout(t); }
}
export async function lire(url, ms = 20000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { signal: c.signal, redirect: 'follow', headers: { 'User-Agent': UA, 'Accept': 'application/rss+xml, application/atom+xml, application/xml, text/xml, text/html;q=0.9, */*;q=0.5', 'Accept-Language': 'fr,en;q=0.8,*;q=0.7' } });
    const t2 = await r.text();
    return { http: r.status, texte: r.ok ? t2 : '', url: r.url };
  } catch { return { http: 0, texte: '' }; } finally { clearTimeout(t); }
}
// Relais : la passerelle Google lit la page à notre place (sites qui refusent les serveurs de GitHub)
async function lireParGoogle(url) {
  stats.relais++;
  try {
    let j;
    if (OIDC) j = await passerelle({ action: 'collecte-relais', jeton: await jeton(), url }, 60000);
    else { const ts = String(Date.now()), sig = hmac('relais|' + url + '|' + ts); const r = await lire(ENV.JARVIS_PASSERELLE + '?action=relais&url=' + encodeURIComponent(url) + '&ts=' + ts + '&sig=' + sig, 60000); j = JSON.parse(r.texte); }
    return j.ok ? { http: j.code, texte: j.code === 200 ? j.texte : '' } : { http: 0, texte: '' };
  } catch { return { http: 0, texte: '' }; }
}
const dateDeLAdresse = u => { const m = String(u).match(/(20\d\d)[\/-]?(0[1-9]|1[0-2])[\/-]?(0[1-9]|[12]\d|3[01])(?!\d)/); return m ? Date.parse(`${m[1]}-${m[2]}-${m[3]}T12:00:00Z`) : null; };
const lireSource = (s, url) => s.relais ? lireParGoogle(url) : lire(url);

// ------------------------------------------------------------------------------------------------
let cleListe = ENV.JARVIS_COLLECTE_CLE;
if (!cleListe && OIDC) { const r = await passerelle({ action: 'collecte-cle', jeton: await jeton() }); if (!r.ok) { console.log('Passerelle : clé refusée (' + String(r.error || '').slice(0, 80) + ')'); process.exit(1); } cleListe = r.cle; }
const paquet = dechiffrer(ICI + 'sources.bin', cleListe), sources = paquet.sources, R = regles(paquet.filtre);
let vus = {}; try { vus = JSON.parse(fs.readFileSync(ETAT, 'utf8')); } catch { }
for (const [u, t] of Object.entries(vus)) if (MAINTENANT - t > 12 * 24 * H) delete vus[u];
stats.sources = sources.length;
const candidats = [];
await enParallele(sources, 8, async s => {
  const r = await lireSource(s, s.url);
  if (r.http !== 200 || !r.texte) { stats.echecs++; return; }
  stats.lues++;
  let arts = s.mode === 'plan' ? articlesDuPlan(r.texte) : s.mode === 'rubrique' ? liensDeRubrique(r.texte, r.url || s.url) : articlesDuFlux(r.texte);
  // Les adresses déjà vues sont rafraîchies à chaque passage (elles ne ressortent pas tant qu'elles restent sur la page).
  arts = arts.filter(a => { const k = cleUrl(a.url); if (vus[k]) { vus[k] = MAINTENANT; stats.vus++; return false; } return true; });
  for (const a of arts) if (!a.date) a.date = dateDeLAdresse(a.url);
  // Premier passage sur une source : les articles sans date sont pris comme référence, pas envoyés (sinon toute la page partirait).
  const init = '@' + s.url;
  if (!vus[init]) { for (const a of arts) if (!a.date) vus[cleUrl(a.url)] = MAINTENANT; arts = arts.filter(a => a.date); vus[init] = MAINTENANT; }
  else vus[init] = MAINTENANT;
  arts = arts.filter(a => !a.date || (a.date > MAINTENANT - FENETRE && a.date < MAINTENANT + 2 * H)).map(a => ({ ...a, nouveauSansDate: !a.date }));
  // Sans date (rubriques, certains flux), la page de l'article dira si elle est récente.
  for (const a of arts.slice(0, s.mode === 'flux' ? 60 : 25)) candidats.push({ ...a, s });
});
stats.candidats = candidats.length;
// Lecture des pages : obligatoire pour les rubriques et les articles sans date ou sans titre, utile quand le résumé est court.
const gardes = [];
await enParallele(candidats, 10, async a => {
  const s = a.s;
  const besoin = s.mode !== 'flux' || !a.date || !a.titre || (a.resume || '').length < 400;
  if (besoin && stats.enrichis < 400) {
    const p = await lireSource(s, a.url);
    if (p.http === 200 && p.texte) {
      stats.enrichis++;
      const l = lirePage(p.texte);
      a.date = a.date || l.date; a.titre = a.titre || l.titre;
      if ((l.texte || '').length > (a.resume || '').length) a.resume = l.texte;
    }
  }
  // Lien apparu depuis le dernier passage et page sans date : il est récent par construction.
  if (!a.date && a.nouveauSansDate) a.date = MAINTENANT;
  if (!a.titre || !a.date || a.date < MAINTENANT - FENETRE) return;
  const objet = { title: a.titre, text: a.resume || '' };
  const zone = R.marque(objet), pert = R.pertinent(objet);
  if (!pert && !R.retenu(objet, s)) { vus[cleUrl(a.url)] = MAINTENANT; return; }
  gardes.push({
    url: a.url, title: a.titre.slice(0, 500), text: (a.resume || '').slice(0, 1500), publisher: s.nom, zone: s.zone,
    published: new Date(a.date).toISOString(), langue: s.langue, prudence: s.prudence || null, prive: !!s.prive,
    retenu: true, origine: 'github', mode: s.mode, ...(R.champ ? { [R.champ]: zone } : {})
  });
});
// Au plus 500 articles par passage, le suivi prioritaire puis les plus récents ; le reste part au passage suivant.
gardes.sort((x, y) => (y[R.champ] ? 1 : 0) - (x[R.champ] ? 1 : 0) || y.published.localeCompare(x.published));
stats.reportes = Math.max(0, gardes.length - 500); gardes.splice(500);
if (ENV.JARVIS_SORTIE) fs.writeFileSync(ENV.JARVIS_SORTIE, JSON.stringify(gardes));
stats.gardes = gardes.length; stats.prives = gardes.filter(g => g.prive).length;

// Remise à Google par lots signés (taille de requête limitée à 400 000 caractères côté Google)
if (!ESSAI && gardes.length) {
  const lots = []; let lot = [], taille = 0;
  for (const g of gardes) { const n = JSON.stringify(g).length; if (lot.length && taille + n > 250000) { lots.push(lot); lot = []; taille = 0; } lot.push(g); taille += n; }
  if (lot.length) lots.push(lot);
  for (const l of lots) {
    const corps = JSON.stringify(l);
    let ok = false;
    for (let essai = 0; essai < 4 && !ok; essai++) {
      try {
        const ts = String(Date.now());
        const j = OIDC ? await passerelle({ action: 'collecte-apport', jeton: await jeton(), lot: corps }) : await passerelle({ action: 'apport', ts, sig: hmac('apport|' + ts + '|' + crypto.createHash('sha256').update(corps).digest('hex')), lot: corps });
        if (j.ok) { ok = true; stats.envoyes += l.length; stats.ajoutes += j.ajoutes || 0; for (const g of l) vus[cleUrl(g.url)] = MAINTENANT; }
        else { console.log('Refus de la passerelle :', String(j.error || '').slice(0, 120)); await new Promise(r => setTimeout(r, 8000)); }
      } catch (e) { console.log('Passerelle injoignable, nouvel essai'); await new Promise(r => setTimeout(r, 8000)); }
    }
  }
}
fs.mkdirSync(ETAT.replace(/\/[^/]+$/, ''), { recursive: true });
fs.writeFileSync(ETAT, JSON.stringify(vus));
console.log(JSON.stringify({ essai: ESSAI, ...stats }));
if (!ESSAI && stats.gardes && !stats.envoyes) process.exit(1);
