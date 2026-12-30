import { TYPES, dues, fr, iso, nomContact, plusJours, sansDate } from '../regles.js';
import { bouton, el, etiquette, lienIcone, message, vide } from '../ui.js';
import { ligneOffre, offresUtiles } from './offres.js';
import { ouvrirCandidature, ouvrirContact } from './fiche.js';

const nom = ({ type, x }) => type === 'contacts' ? nomContact(x) : x.entreprise;
export const ouvrirFiche = (app, type, x) => (type === 'contacts' ? ouvrirContact : ouvrirCandidature)(app, x);

function ligneDue(app, r) {
  const { type, x } = r, d = app.donnees, avant = structuredClone(x);
  const annuler = texte => message(texte, 'Annuler', () => d.poser(type, avant));
  return el('div', { className: 'item' },
    el('button', { type: 'button', className: 'nom', onclick: () => ouvrirFiche(app, type, x) }, el('b', { textContent: nom(r) }), el('small', { textContent: [type === 'contacts' ? x.entreprise : x.poste, 'prévu le ' + fr(x.relance)].filter(Boolean).join(', ') })),
    el('div', { className: 'actions' }, bouton('+3 jours', async () => { d.modifier(type, x.id, { relance: plusJours(iso(new Date()), 3) }); annuler('Relance reportée de 3 jours.'); }),
      bouton('Relancé', async () => { d.modifier(type, x.id, { statut: 'Relancé' }); annuler(`${nom(r)} : relance faite.`); }, { classe: 'principal' })));
}
function ligneSansDate(app, r) {
  const { type, x } = r, t = TYPES[type], date = el('input', { type: 'date', max: iso(new Date()), 'aria-label': 'Date d’envoi pour ' + nom(r) });
  return el('div', { className: 'item' }, el('button', { type: 'button', className: 'nom', onclick: () => ouvrirFiche(app, type, x) }, el('b', { textContent: nom(r) }), el('small', { textContent: x.entreprise })),
    el('div', { className: 'actions' }, date, bouton('Enregistrer', async () => { if (!date.value) throw new Error('Choisis une date.'); app.donnees.modifier(type, x.id, { [t.date]: date.value }); })));
}
const bloc = (titre, lignes, note) => lignes.length ? [el('h2', { textContent: titre }), note && el('p', { className: 'aide', textContent: note }), el('div', { className: 'carte' }, lignes)] : [];

export const jour = {
  titre: 'Aujourd’hui',
  monter(s) { this.s = el('div'); s.append(this.s); },
  afficher(app) {
    const d = app.donnees, j = iso(new Date()), aFaire = dues(d.perso, j), incomplets = sansDate(d.perso), offres = offresUtiles(app);
    const aPostuler = d.perso.candidatures.filter(c => c.statut === 'À postuler');
    const neuves = offres.filter(o => o.neuve && o.bonne).slice(0, 5);
    const limites = offres.filter(o => o.limite && o.limite >= j && o.limite <= plusJours(j, 30) && o.note >= 40).sort((a, b) => a.limite.localeCompare(b.limite)).slice(0, 8);
    this.s.replaceChildren(...[
      !d.connecte && el('div', { className: 'carte accueil' }, el('div', {}, el('b', { textContent: 'Tes données sont seulement dans cet appareil.' }), el('p', { className: 'aide', textContent: 'Relie l’app à GitHub pour les sauvegarder, les retrouver ailleurs et recevoir offres et actualités.' })), bouton('Relier', async () => app.aller('reglages'), { classe: 'principal' })),
      el('div', { className: 'raccourcis' }, bouton('Coller une offre', () => app.collerOffre(), { classe: 'principal', ic: 'plus' }), bouton('Nouveau contact', async () => ouvrirContact(app), { ic: 'reseau' })),
      el('h2', { textContent: 'Relances à faire' }), el('div', { className: 'carte' }, aFaire.length ? aFaire.map(r => ligneDue(app, r)) : vide('Aucune relance à faire. La prochaine apparaîtra ici le jour prévu.')),
      bloc('À postuler', aPostuler.map(c => el('div', { className: 'item' }, el('button', { type: 'button', className: 'nom', onclick: () => ouvrirCandidature(app, c) }, el('b', { textContent: c.entreprise }), el('small', { textContent: c.poste || 'Poste à préciser' })), c.lien && lienIcone(c.lien, 'Ouvrir l’annonce')))),
      bloc('Dates limites', limites.map(o => el('div', { className: 'item' }, el('div', {}, el('b', { textContent: o.titre }), el('small', { textContent: [o.entreprise, o.lieu].filter(Boolean).join(', ') })), etiquette('Avant le ' + fr(o.limite), 'attente'), lienIcone(o.url, 'Ouvrir l’offre')))),
      bloc('Nouvelles offres proches de ton profil', neuves.map(o => ligneOffre(app, o))),
      bloc('Date à compléter', incomplets.map(r => ligneSansDate(app, r)), 'Envois sans date : indique-la pour programmer la relance.'),
    ].flat().filter(Boolean));
  },
  compteur: app => dues(app.donnees.perso, iso(new Date())).length,
  sousTitre: () => new Date().toLocaleDateString('fr', { weekday: 'long', day: 'numeric', month: 'long' }),
};
