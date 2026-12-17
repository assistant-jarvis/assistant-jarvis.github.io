// Règles de tri de la collecte. Aucune règle n'est écrite ici : elles arrivent avec la liste chiffrée.
// Texte comparé sans accents et en minuscules.
const net = o => (String(o.title || '') + ' ' + String(o.text || '').slice(0, 6000)).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function regles(d) {
  if (!d || !d.pertinence) throw Error('Règles de tri absentes');
  const T = new RegExp(d.pertinence), X = new RegExp(d.exclusTitre);
  const pertinent = o => !X.test(String(o.title || '').toLowerCase()) && T.test(net(o));
  const Z = new RegExp(d.zone), P = new RegExp(d.politique), Y = new RegExp(d.pays, 'i');
  const L = (d.lieux || []).map(r => [new RegExp(r.titre, 'i'), new RegExp(r.texte, 'i'), r.et ? new RegExp(r.et, 'i') : null]);
  const brut = o => String(o.title || '') + ' ' + String(o.text || '').slice(0, 3000);
  const large = o => L.some(([t, x, e]) => t.test(String(o.title || '')) && x.test(brut(o)) && (!e || e.test(brut(o))));
  const marque = o => Z.test(net(o)) || large(o);
  return { pertinent, champ: d.champ, marque, retenu: (o, s) => large(o) || ((Y.test(String(s.pays || '')) || Z.test(net(o))) && P.test(net(o))) };
}
