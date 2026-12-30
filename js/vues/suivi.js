// Listes « Candidatures » et « Réseau » : même écran, champs différents.
import { TYPES, fr, iso, nomContact } from '../regles.js';
import { contactsDe, simple } from '../entreprises.js';
import { $, bouton, champ, el, pluriel, vide } from '../ui.js';
import { ouvrirCandidature, ouvrirContact, selecteurStatut } from './fiche.js';

const PAS = 60;
function vue(type, titre, ajout) {
  const contact = type === 'contacts', ouvrir = contact ? ouvrirContact : ouvrirCandidature, t = TYPES[type];
  return {
    titre,
    monter(s, app) {
      this.n = PAS;
      this.filtres = el('div', { className: 'filtres deux-filtres' }, champ(['texte', 'Rechercher', 'search'], ''), champ(['statut', 'Statut', 'choix'], '', [['', 'Tous'], ...t.statuts]));
      this.filtres.oninput = () => { this.n = PAS; this.afficher(app); };
      this.nb = el('p', { className: 'aide', role: 'status' }); this.liste = el('div', { className: 'carte' });
      s.append(el('div', { className: 'raccourcis' }, ...(contact ? [] : [bouton('Coller une offre', () => app.collerOffre(), { classe: 'principal', ic: 'plus' })]), bouton(ajout, async () => ouvrir(app), { classe: contact ? 'principal' : '', ic: contact ? 'plus' : '' })), this.filtres, this.nb, this.liste);
    },
    afficher(app) {
      const p = app.donnees.perso, tout = p[type], mots = simple($('input', this.filtres).value).split(/\s+/).filter(Boolean), statut = $('select', this.filtres).value, j = iso(new Date());
      const liste = tout.filter(x => (!statut || x.statut === statut) && mots.every(m => simple([x.prenom, x.nom, x.entreprise, x.poste, x.notes].join(' ')).includes(m)))
        .sort((a, b) => (a.relance || '9').localeCompare(b.relance || '9') || (b[t.date] || '').localeCompare(a[t.date] || '') || (a.entreprise || '').localeCompare(b.entreprise || '', 'fr'));
      this.nb.textContent = tout.length ? pluriel(liste.length, contact ? 'contact' : 'candidature') : '';
      this.liste.replaceChildren(...(liste.length ? liste.slice(0, this.n).map(x => {
        const gens = contact ? 0 : contactsDe(p.contacts, x.entreprise).length;
        return el('div', { className: 'item' }, el('button', { type: 'button', className: 'nom', onclick: () => ouvrir(app, x) }, el('b', { textContent: contact ? nomContact(x) : x.entreprise }),
          el('small', {}, [contact && x.entreprise, x.poste, x[t.date] && 'envoyé le ' + fr(x[t.date]), gens && pluriel(gens, 'contact')].filter(Boolean).join(', '), x.relance && el('span', { className: x.relance <= j ? 'retard' : '', textContent: 'Relance le ' + fr(x.relance) }))), selecteurStatut(app, type, x));
      }) : [vide(tout.length ? 'Rien avec ces filtres.' : contact ? 'Aucun contact. Ajoute une personne, ou importe ton Sheet depuis le PC.' : 'Aucune candidature. Colle le lien d’une offre pour commencer.')]));
      if (liste.length > this.n) this.liste.append(el('div', { className: 'suite' }, bouton('Afficher la suite', async () => { this.n += PAS; this.afficher(app); })));
    },
  };
}
export const candidatures = vue('candidatures', 'Candidatures', 'Saisir à la main');
export const reseau = vue('contacts', 'Réseau', 'Nouveau contact');
