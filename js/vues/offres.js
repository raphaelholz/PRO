import { fr, iso, plusJours } from '../regles.js';
import { simple } from '../entreprises.js';
import { memeLien } from '../lien.js';
import { $, bouton, boutonIcone, champ, el, etiquette, lienIcone, message, pluriel, quand, vide } from '../ui.js';
import { ouvrirCandidature } from './fiche.js';

const PAS = 40;
const entreprise = o => o.entreprise.replace(/ \(.*/, '');

/** Offres en ligne, non masquées, pas encore dans les candidatures. */
export function offresUtiles(app, { tout = false } = {}) {
  const p = app.donnees.perso, masquees = new Set(p.offres.filter(o => o.masquee).map(o => o.id)), neuf = plusJours(iso(new Date()), -2), liens = p.candidatures.map(c => c.lien).filter(Boolean);
  return app.donnees.offres.offres.map(o => ({ ...o, raisons: o.raisons || [], neuve: o.vue_le >= neuf, masquee: masquees.has(o.id), suivie: liens.some(l => l === o.url || memeLien(l, o.url)) }))
    .filter(o => tout || (!o.masquee && !o.suivie));
}
export const candidater = (app, o) => ouvrirCandidature(app, { entreprise: entreprise(o), poste: o.titre, lien: o.url, infos: [o.lieu, o.limite && 'Date limite : ' + fr(o.limite)].filter(Boolean).join('. ') });

function masquer(app, o, oui) {
  if (oui) app.donnees.poser('offres', { id: o.id, masquee: true }); else app.donnees.supprimer('offres', o.id);
  message(oui ? 'Offre masquée.' : 'Offre affichée de nouveau.', 'Annuler', () => masquer(app, o, !oui));
}
export function ligneOffre(app, o) {
  return el('article', { className: 'offre' }, el('div', { className: 'note' + (o.bonne ? '' : ' basse') }, el('b', { textContent: o.note, title: 'Proximité avec ton profil, sur 100' })),
    el('div', {}, el('h3', { textContent: o.titre }),
      el('small', {}, o.suivie && etiquette('Dans tes candidatures'), o.neuve && etiquette('Nouvelle'), o.limite && etiquette('Avant le ' + fr(o.limite), 'attente'), [o.entreprise, o.lieu, o.publie ? 'publiée le ' + fr(o.publie) : 'vue le ' + fr(o.vue_le)].filter(Boolean).join(', ')),
      el('ul', { className: 'raisons', 'aria-label': 'Raisons de la note' }, o.raisons.filter(r => r.points).map(r => el('li', { className: r.points < 0 ? 'moins' : '' }, el('b', { textContent: (r.points > 0 ? '+' : '−') + Math.abs(r.points) }), ' ' + r.texte)))),
    el('div', { className: 'actions' }, !o.suivie && bouton('Candidater', async () => candidater(app, o)), app.pc && boutonIcone('cv', 'Préparer le CV', async () => app.preparerCv(o)), lienIcone(o.url, 'Ouvrir l’offre'),
      boutonIcone(o.masquee ? 'voir' : 'masquer', o.masquee ? 'Afficher de nouveau' : 'Masquer', async () => masquer(app, o, !o.masquee))));
}

const VUES = [['toutes', 'Toutes', () => true], ['neuves', 'Nouvelles (3 jours)', o => o.neuve], ['bonnes', 'Proches de ton profil', o => o.bonne], ['masquees', 'Masquées', () => true]];
function remplir(select, valeurs, tous) {
  const v = select.value, liste = [...new Set(valeurs.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
  select.replaceChildren(el('option', { value: '', textContent: tous }), ...liste.map(x => el('option', { value: x, textContent: x })));
  select.value = liste.includes(v) ? v : '';
}

export const offres = {
  titre: 'Offres',
  monter(s, app) {
    this.n = PAS;
    this.etat = el('p', { className: 'aide', role: 'status' });
    this.filtres = el('div', { className: 'filtres' }, champ(['texte', 'Rechercher', 'search'], ''), champ(['entreprise', 'Entreprise', 'choix'], ''), champ(['ville', 'Lieu', 'choix'], ''), champ(['vue', 'Afficher', 'choix'], 'toutes', VUES.map(v => v.slice(0, 2))));
    $('input', this.filtres).placeholder = 'Poste, entreprise, lieu';
    this.filtres.oninput = () => { this.n = PAS; this.afficher(app); };
    this.nb = el('p', { className: 'aide', role: 'status' }); this.liste = el('div', { className: 'carte' });
    this.resume = el('summary'); this.sources = el('div', { className: 'sources' });
    s.append(el('div', { className: 'raccourcis' }, bouton('Coller une offre', () => app.collerOffre(), { classe: 'principal', ic: 'plus' }), bouton('Chercher maintenant', () => app.lancerCollecte(), { ic: 'actualiser' })),
      this.etat, this.filtres, this.nb, this.liste, el('details', {}, this.resume, this.sources));
  },
  afficher(app) {
    const { etat, manuelles } = app.donnees.offres, tout = offresUtiles(app, { tout: true }), v = n => $(`[name=${n}]`, this.filtres).value;
    remplir($('[name=entreprise]', this.filtres), tout.map(o => o.entreprise), 'Toutes'); remplir($('[name=ville]', this.filtres), tout.map(o => o.ville), 'Tous');
    const vue = v('vue'), mots = simple(v('texte')).split(/\s+/).filter(Boolean), garder = VUES.find(x => x[0] === vue)[2];
    const liste = tout.filter(o => o.masquee === (vue === 'masquees') && garder(o) && (!v('entreprise') || o.entreprise === v('entreprise')) && (!v('ville') || o.ville === v('ville')) && mots.every(m => simple([o.titre, o.entreprise, o.lieu].join(' ')).includes(m)));
    this.nb.textContent = tout.length ? pluriel(liste.length, 'offre') + ', la plus proche de ton profil d’abord' : '';
    this.liste.replaceChildren(...(liste.length ? liste.slice(0, this.n).map(o => ligneOffre(app, o)) : [vide(tout.length ? 'Aucune offre avec ces filtres.' : 'Aucune offre pour l’instant. Elles arrivent après la première collecte sur GitHub.')]));
    if (liste.length > this.n) this.liste.append(el('div', { className: 'suite' }, bouton('Afficher la suite', async () => { this.n += PAS; this.afficher(app); })));
    this.etat.textContent = etat.derniere ? 'Dernière collecte le ' + quand(etat.derniere) + '.' : '';
    const src = etat.sources || [];
    this.resume.textContent = `Sources : ${src.filter(x => x.ok).length} sur ${src.length} lues, ${manuelles.length} à consulter à la main`;
    this.sources.parentElement.hidden = !src.length && !manuelles.length;
    const ligne = (x, texte, ko) => el('p', {}, el('a', { href: x.lien, target: '_blank', rel: 'noopener noreferrer', textContent: x.nom }), el('small', { className: ko ? 'ko' : '', textContent: texte }));
    this.sources.replaceChildren(...src.map(x => ligne(x, [pluriel(x.trouvees || 0, 'offre') + ' dans tes villes', x.raison].filter(Boolean).join('. '), !x.ok)), el('h2', { textContent: 'À consulter à la main' }), ...manuelles.map(x => ligne(x, x.raison)));
  },
  compteur: app => offresUtiles(app).filter(o => o.neuve && o.bonne).length,
};
