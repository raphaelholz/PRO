// Rapproche les noms d'une même entreprise : « BNPPAM » et « BNP Paribas AM », « Savills France » et « Savills ».
export const simple = t => (t || '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
const VIDES = new Set('real estate immobilier reim am im gi ib cib rei asset management investment investments investors managers partners group groupe capital france paris europe international global sa sas llp ltd inc plc the and et de la le les of co company'.split(' '));
const ALIAS = { bnppam: 'bnp paribas', bnppre: 'bnp paribas', urw: 'unibail rodamco westfield', gs: 'goldman sachs', jpm: 'jp morgan', jpmorgan: 'jp morgan', cacib: 'credit agricole', cwk: 'cushman wakefield', kf: 'knight frank' };

export function racine(nom) {
  const mots = simple(nom).replace(/\(.*?\)/g, ' ').split(/[^\p{L}\p{N}]+/u).filter(Boolean).flatMap(m => (ALIAS[m] || m).split(' '));
  const utiles = mots.filter(m => !VIDES.has(m));
  return utiles.length ? utiles : mots;
}
export function memeEntreprise(a, b) {
  const [x, y] = [racine(a), racine(b)].sort((p, q) => p.length - q.length);
  return x.length > 0 && x.every(m => y.includes(m));
}
export const contactsDe = (contacts, entreprise) => entreprise?.trim() ? contacts.filter(c => memeEntreprise(c.entreprise, entreprise)) : [];

/** Écriture habituelle d'un nom déjà connu : « Jll » -> « JLL ». */
export const ecritureConnue = (nom, connus) => connus.find(c => c && racine(c).join(' ') === racine(nom).join(' ')) || nom;

/** Renvoie une fonction titre -> entreprises citées. Majuscules respectées : « Bain » la société, pas « le bain ». */
export function reperer(noms) {
  const motifs = [...new Set(noms.map(n => (n || '').replace(/\s*\(.*/, '').trim()))].filter(n => n.length > 2)
    .map(n => [n, new RegExp(`(?<![\\p{L}\\p{N}])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u')]);
  return titre => motifs.filter(([, m]) => m.test(titre)).map(([n]) => n);
}
export const rechercheLinkedin = (...mots) => 'https://www.linkedin.com/search/results/people/?keywords=' + encodeURIComponent(mots.filter(Boolean).join(' '));
