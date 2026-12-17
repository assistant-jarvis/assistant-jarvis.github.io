// Fonctions de lecture de la collecte GitHub (flux, plans de site, rubriques, pages d'articles).
export const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', laquo: '«', raquo: '»', hellip: '…', ndash: '–', mdash: '—', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', ocirc: 'ô', ecirc: 'ê' };
export const propre = x => String(x || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m).replace(/\s+/g, ' ').trim();
export const balise = (b, n) => { const m = b.match(new RegExp('<' + n + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + n + '>', 'i')); return m ? m[1] : ''; };
export const dateOk = d => { const t = Date.parse(d); return isNaN(t) ? null : t; };
export const cleUrl = u => String(u || '').replace(/#.*$/, '').replace(/[?&]utm_[^&]+/g, '').replace(/\/$/, '');

export function articlesDuFlux(x) {
  const out = [];
  for (const b of (x.match(/<(item|entry)[\s>][\s\S]*?<\/(item|entry)>/gi) || []).slice(0, 80)) {
    let lien = propre(balise(b, 'link')) || (b.match(/<link[^>]*href=["']([^"']+)["']/i) || [])[1] || propre(balise(b, 'guid'));
    if (!/^https?:/.test(lien || '')) continue;
    const d = dateOk(propre(balise(b, 'pubDate') || balise(b, 'published') || balise(b, 'updated') || balise(b, 'dc:date')));
    out.push({ url: lien.replace(/&amp;/g, '&'), titre: propre(balise(b, 'title')), resume: propre(balise(b, 'content:encoded') || balise(b, 'description') || balise(b, 'summary') || balise(b, 'content')).slice(0, 6000), date: d });
  }
  return out;
}
export function articlesDuPlan(x) {
  return (x.match(/<url>[\s\S]*?<\/url>/gi) || []).slice(0, 400).map(b => ({ url: propre(balise(b, 'loc')), titre: propre(balise(b, 'news:title')), resume: '', date: dateOk(propre(balise(b, 'news:publication_date') || balise(b, 'lastmod'))) })).filter(a => /^https?:/.test(a.url));
}
export function liensDeRubrique(html, base) {
  const hote = new URL(base).hostname.replace(/^www\./, ''), vus = new Set(), out = [];
  for (const m of html.matchAll(/<a\s[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let u; try { u = new URL(m[1].replace(/&amp;/g, '&'), base); } catch { continue; }
    if (u.hostname.replace(/^www\./, '') !== hote) continue;
    const p = u.pathname;
    if (/\/(tag|tags|category|categorie|categories|author|auteur|page|search|recherche|login|contact|about|a-propos|newsletter|abonnement|subscribe|video|videos|podcast|feed|rss)(\/|$)/i.test(p)) continue;
    if (/\.(jpg|png|pdf|mp3|mp4|css|js)$/i.test(p)) continue;
    const segs = p.split('/').filter(Boolean), dernier = segs[segs.length - 1] || '';
    if (!(dernier.split('-').length >= 4 || /\d{4,}/.test(p) || segs.length >= 3)) continue;
    const titre = propre(m[2]);
    const k = cleUrl(u.href); if (vus.has(k)) continue; vus.add(k);
    out.push({ url: u.href, titre: titre.length > 25 ? titre : '', resume: '', date: null });
  }
  return out.slice(0, 30);
}
export function lirePage(html) {
  const meta = n => (html.match(new RegExp('<meta[^>]+(?:property|name|itemprop)=["\']' + n + '["\'][^>]*content=["\']([^"\']+)["\']', 'i')) || html.match(new RegExp('<meta[^>]+content=["\']([^"\']+)["\'][^>]*(?:property|name|itemprop)=["\']' + n + '["\']', 'i')) || [])[1];
  const ld = (html.match(/"datePublished"\s*:\s*"([^"]+)"/) || [])[1];
  const t = (html.match(/<time[^>]+datetime=["']([^"']+)["']/i) || [])[1];
  const date = dateOk(meta('article:published_time') || ld || meta('date') || meta('DC.date.issued') || t);
  const titre = propre(meta('og:title') || balise(html, 'title'));
  const corps = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<nav[\s\S]*?<\/nav>|<footer[\s\S]*?<\/footer>/gi, ' ');
  const texte = (corps.match(/<p[\s>][\s\S]*?<\/p>/gi) || []).map(propre).filter(x => x.length > 50).join('\n').slice(0, 6000);
  return { date, titre, texte: texte || propre(meta('og:description') || meta('description')) };
}
export async function enParallele(liste, n, f) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < liste.length) { const x = liste[i++]; await f(x); } })); }

