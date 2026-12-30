// Règles de suivi : statuts, relances, enregistrement. Sans page ni réseau.
export const TYPES = {
  candidatures: { statuts: ['À postuler', 'Postulé', 'Relancé', 'Entretien', 'Offre', 'Refus'], initial: 'À postuler', envoye: 'Postulé', date: 'datePostulee', delai: 10, fins: ['Relancé', 'Offre', 'Refus'] },
  contacts: { statuts: ['À contacter', 'Prise de contact', 'Relancé', 'Accepté', 'Recontactable', 'Non accepté'], initial: 'À contacter', envoye: 'Prise de contact', date: 'dateEnvoi', delai: 7, fins: ['Relancé', 'Non accepté'] },
};

const deux = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
export function plusJours(jour, n) { const [a, m, j] = jour.split('-').map(Number); return new Date(Date.UTC(a, m - 1, j + n)).toISOString().slice(0, 10); }
export const dateValide = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') && !Number.isNaN(Date.parse(v)) && plusJours(v, 0) === v;
export const fr = v => dateValide(v) ? v.split('-').reverse().join('/') : '';
export const nouvelId = () => 'x' + crypto.randomUUID();
export const nomContact = c => [c.prenom, c.nom].filter(Boolean).join(' ') || c.entreprise || 'Sans nom';

export function relanceAuto(type, statut, date) {
  const t = TYPES[type];
  return statut === t.envoye && dateValide(date) ? plusJours(date, t.delai) : '';
}

/** Renvoie la fiche mise à jour. `v` ne contient que les champs changés. */
export function appliquer(type, ancien, v, jour) {
  const t = TYPES[type], o = { ...(ancien || { id: nouvelId(), statut: t.initial, cree: jour }) };
  for (const [champ, valeur] of Object.entries(v)) if (champ !== 'id') o[champ] = String(valeur ?? '').trim();
  o.statut ||= t.initial;
  // Un statut ancien ou écrit à la main reste accepté tant qu'on n'y touche pas.
  if (!t.statuts.includes(o.statut) && o.statut !== ancien?.statut) throw new Error('Statut inconnu.');
  if (o.lien && !/^https?:\/\//i.test(o.lien)) throw new Error('Le lien doit commencer par http.');
  for (const c of [t.date, 'relance']) if (o[c] && !dateValide(o[c])) throw new Error('Date invalide.');
  if (type === 'candidatures' && !o.entreprise) throw new Error('Indique l’entreprise.');
  if (type === 'contacts' && !(o.prenom || o.nom || o.entreprise)) throw new Error('Indique un nom.');

  // Saisir une date d'envoi vaut envoi.
  if (o[t.date] && o.statut === t.initial && v.statut === undefined) o.statut = t.envoye;
  const statutChange = !ancien || ancien.statut !== o.statut;
  if (statutChange && o.statut === t.envoye && !o[t.date]) o[t.date] = jour;
  const dateChange = !ancien || (ancien[t.date] || '') !== (o[t.date] || '');
  if (v.relance === undefined && (statutChange || dateChange)) {
    // Une relance choisie à la main n'est effacée que par un statut qui clôt le suivi.
    const auto = !ancien?.relance || ancien.relance === relanceAuto(type, ancien.statut, ancien[t.date]);
    if (auto || (statutChange && t.fins.includes(o.statut))) o.relance = relanceAuto(type, o.statut, o[t.date]);
  }
  o.modifie = jour;
  return o;
}

/** Relances dues, la plus ancienne d'abord. */
export function dues(perso, jour) {
  return Object.keys(TYPES).flatMap(type => (perso[type] || []).filter(x => x.relance && x.relance <= jour).map(x => ({ type, x })))
    .sort((a, b) => a.x.relance.localeCompare(b.x.relance));
}
export const sansDate = perso => Object.keys(TYPES).flatMap(type => (perso[type] || [])
  .filter(x => x.statut === TYPES[type].envoye && !x[TYPES[type].date] && !x.relance).map(x => ({ type, x })));
