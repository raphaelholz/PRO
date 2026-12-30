// Fusion à trois versions : base (dernière synchro), local (cet appareil), distant (GitHub).
export const COLLECTIONS = ['candidatures', 'contacts', 'notes', 'articles', 'offres', 'reglages'];
export const vide = () => ({ version: 1, ...Object.fromEntries(COLLECTIONS.map(c => [c, []])) });

const ranger = v => Array.isArray(v) ? v.map(ranger) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, ranger(v[k])])) : v;
export const egal = (a, b) => JSON.stringify(ranger(a)) === JSON.stringify(ranger(b));

/** Un fichier inattendu ne doit jamais être pris pour un fichier vide : ce serait tout effacer. */
export function verifier(d) {
  if (!d || typeof d !== 'object' || d.version !== 1) throw new Error('Le fichier de données est illisible ou vient d’une version plus récente de l’app.');
  for (const c of COLLECTIONS) if (d[c] !== undefined && !(Array.isArray(d[c]) && d[c].every(x => x && typeof x.id === 'string'))) throw new Error('Le fichier de données est abîmé.');
  return { ...vide(), ...d };
}

function fusionnerFiche(b = {}, l, d) {
  const r = { ...d };
  for (const k of new Set([...Object.keys(b), ...Object.keys(l)])) if (!egal(l[k], b[k])) { if (l[k] === undefined) delete r[k]; else r[k] = l[k]; }
  return r;
}

export function fusion(base, local, distant) {
  const res = { ...distant, version: 1 };
  for (const c of new Set([...COLLECTIONS, ...Object.keys(distant).filter(k => Array.isArray(distant[k]))])) {
    const [B, L, D] = [base, local, distant].map(v => new Map((v?.[c] || []).map(x => [x.id, x])));
    res[c] = [];
    for (const id of new Set([...D.keys(), ...L.keys()])) {
      const b = B.get(id), l = L.get(id), d = D.get(id);
      if (l && d) res[c].push(fusionnerFiche(b, l, d));
      else if (d) { if (!b || !egal(b, d)) res[c].push(d); }        // supprimée ici, sauf si modifiée ailleurs
      else if (!b || !egal(b, l)) res[c].push(l);                   // supprimée ailleurs, sauf si modifiée ici
    }
  }
  return res;
}
