// Fiches candidature et contact. L'écran clé : l'annonce, puis les gens à contacter.
import { TYPES, fr, iso, nomContact } from '../regles.js';
import { contactsDe, ecritureConnue, rechercheLinkedin } from '../entreprises.js';
import { lienSur, lireLien, memeLien } from '../lien.js';
import { $, agir, bouton, champ, copier, el, fenetre, lien, message } from '../ui.js';

const CHAMPS = {
  candidatures: [['entreprise', 'Entreprise'], ['poste', 'Poste'], ['statut', 'Statut', 'choix'], ['datePostulee', 'Date postulée', 'date'], ['relance', 'Prochaine relance', 'date'], ['contact', 'Contact possible'], ['cv', 'CV utilisé'], ['infos', 'Infos sur le poste', 'long'], ['notes', 'Notes', 'long']],
  contacts: [['prenom', 'Prénom'], ['nom', 'Nom'], ['entreprise', 'Entreprise'], ['poste', 'Poste'], ['statut', 'Statut', 'choix'], ['dateEnvoi', 'Date d’envoi', 'date'], ['relance', 'Prochaine relance', 'date'], ['notes', 'Notes', 'long']],
};
const jour = () => iso(new Date());
const statuts = (type, s) => !s || TYPES[type].statuts.includes(s) ? TYPES[type].statuts : [s, ...TYPES[type].statuts];

export function selecteurStatut(app, type, x) {
  const s = el('select', { className: 'statut', 'aria-label': 'Statut' }, statuts(type, x.statut).map(v => el('option', { value: v, textContent: v })));
  s.value = x.statut;
  s.onchange = () => agir(s, async () => app.donnees.modifier(type, x.id, { statut: s.value })).then(ok => { if (!ok) s.value = x.statut; });
  return s;
}

export function supprimer(app, type, x, nom) {
  app.donnees.supprimer(type, x.id);
  message(`${nom} supprimé.`, 'Annuler', () => app.donnees.poser(type, x));
}

function base(app, type, item, titre) {
  const d = app.donnees, f = fenetre(titre), form = el('div', { className: 'champs' }), depart = {};
  const lire = nom => $(`[name=${nom}]`, f.corps)?.value.trim() ?? '';
  const ecrire = (nom, v) => { $(`[name=${nom}]`, f.corps).value = v; };
  const poserChamps = champs => champs.map(c => { const v = item[c[0]] ?? (c[0] === 'statut' ? TYPES[type].initial : ''); depart[c[0]] = String(v).trim(); return champ(c, v, c[0] === 'statut' ? statuts(type, v) : []); });
  const noms = ['lien', ...(type === 'contacts' ? ['message'] : []), ...CHAMPS[type].map(c => c[0])];
  // En modification, seuls les champs touchés partent : la relance se recalcule si besoin.
  const changes = () => Object.fromEntries(noms.map(n => [n, lire(n)]).filter(([n, v]) => item.id ? v !== depart[n] : v !== ''));
  let garde = '';
  const figer = () => { garde = JSON.stringify(changes()); };
  f.modifiee = () => JSON.stringify(changes()) !== garde;
  const enregistrer = async (extra = {}) => d.modifier(type, item.id, { ...changes(), ...extra });
  return { d, f, form, lire, ecrire, poserChamps, changes, enregistrer, figer };
}

function pied(app, b, type, item, nom) {
  const ok = bouton('Enregistrer', async () => { await b.enregistrer(); b.f.fermer(); }, { classe: 'principal', erreur: b.f.erreur });
  b.f.pied.append(...[item.id && bouton('Supprimer', async () => { b.f.fermer(); supprimer(app, type, item, nom); }, { classe: 'danger' }), el('span', { className: 'fin' }), ok].filter(Boolean));
}

export function ouvrirCandidature(app, item = {}, envoyee = false) {
  const type = 'candidatures', b = base(app, type, item, item.id ? item.entreprise : 'Nouvelle candidature'), { d, f, form } = b;
  const champLien = b.poserChamps([['lien', 'Lien de l’annonce (LinkedIn ou autre)', 'lien']])[0], indice = el('p', { className: 'aide', role: 'status' });
  const actions = el('div', { className: 'actions' }), gens = el('section', { className: 'gens' });
  form.append(...b.poserChamps(CHAMPS[type]));
  f.corps.append(champLien, indice, actions, el('div', { className: 'champs duo' }, ...[...form.children].slice(0, 2)), gens, form);

  const postuler = bouton('J’ai postulé', async () => {
    const x = await b.enregistrer({ statut: 'Postulé', ...(b.lire('datePostulee') ? {} : { datePostulee: jour() }) });
    f.fermer();
    // La suite naturelle : la même fiche, ouverte sur les gens à contacter.
    ouvrirCandidature(app, x, true);
  }, { classe: 'principal', erreur: f.erreur });

  function majActions() {
    const url = lienSur(b.lire('lien')), l = [];
    if (url) l.push(lien('Ouvrir l’annonce', url, { ic: 'ouvrir' }));
    if (b.lire('statut') === 'À postuler') l.push(postuler);
    if (app.pc) l.push(bouton('Préparer le CV', async () => { const x = await b.enregistrer(); f.fermer(); app.preparerCv({ candidature: x.id, entreprise: x.entreprise, titre: x.poste, url: x.lien }); }, { ic: 'cv', erreur: f.erreur }));
    actions.replaceChildren(...l);
  }
  function majGens() {
    const ent = b.lire('entreprise');
    if (!ent) return gens.replaceChildren(el('h3', { textContent: 'Qui contacter' }), el('p', { className: 'aide', textContent: 'Indique l’entreprise : tes contacts sur place apparaîtront ici.' }));
    const liste = contactsDe(d.perso.contacts, ent);
    gens.replaceChildren(el('h3', { textContent: `Qui contacter chez ${ent}` }),
      ...(liste.length ? liste.map(c => el('div', { className: 'item' }, el('div', {}, el('b', { textContent: nomContact(c) }), el('small', { textContent: [c.poste, c.statut, c.dateEnvoi && 'écrit le ' + fr(c.dateEnvoi)].filter(Boolean).join(', ') })),
        bouton(c.statut === 'À contacter' ? 'Écrire' : 'Voir', async () => ouvrirContact(app, c), { classe: c.statut === 'À contacter' ? 'principal' : '' })))
        : [el('p', { className: 'aide', textContent: 'Personne dans ton réseau pour l’instant. Cherche sur LinkedIn, puis ajoute la personne.' })]),
      el('div', { className: 'actions' }, lien('Anciens HEC', rechercheLinkedin(ent, 'HEC Paris'), { ic: 'offres' }), lien('Recruteurs', rechercheLinkedin(ent, 'talent acquisition'), { ic: 'offres' }),
        b.lire('poste') && lien('Même poste', rechercheLinkedin(ent, b.lire('poste')), { ic: 'offres' }), bouton('Ajouter un contact', async () => ouvrirContact(app, { entreprise: ent }), { ic: 'plus' })));
  }
  const saisieLien = $('input', champLien);
  function lireSaisie() {
    const r = lireLien(saisieLien.value);
    indice.textContent = '';
    if (r) {
      if (r.entreprise) r.entreprise = ecritureConnue(r.entreprise, [...d.perso.contacts, ...d.perso.candidatures].map(x => x.entreprise).concat(d.veille.suivies || []));
      saisieLien.value = r.lien;
      for (const n of ['entreprise', 'poste']) if (r[n] && !b.lire(n)) b.ecrire(n, r[n]);
      const double = d.perso.candidatures.find(c => c.id !== item.id && memeLien(c.lien, r.lien));
      if (double) indice.replaceChildren('Déjà dans tes candidatures. ', bouton('Ouvrir la fiche', async () => { f.fermer(); ouvrirCandidature(app, double); }, { classe: 'lien' }));
      else if (!item.id) indice.textContent = b.lire('entreprise') && b.lire('poste') ? 'Entreprise et poste devinés depuis l’adresse : vérifie-les.' : 'Complète l’entreprise et le poste.';
    }
    majActions(); majGens();
  }
  // Coller garde le texte tel quel un instant : on lit après l'insertion.
  saisieLien.onchange = lireSaisie; saisieLien.onpaste = () => setTimeout(lireSaisie);
  let attente;
  $('[name=entreprise]', f.corps).oninput = () => { clearTimeout(attente); attente = setTimeout(majGens, 250); };
  $('[name=poste]', f.corps).onchange = majGens; $('[name=statut]', f.corps).onchange = majActions;
  const suivre = () => majGens();
  d.addEventListener('change', suivre); f.d.addEventListener('close', () => d.removeEventListener('change', suivre));
  pied(app, b, type, item, 'Candidature');
  if (!item.id && item.lien) lireSaisie(); else { majActions(); majGens(); }
  b.figer();
  if (envoyee) { gens.scrollIntoView({ block: 'start' }); message(`Candidature notée${item.relance ? `, relance le ${fr(item.relance)}` : ''}. Écris maintenant à quelqu’un sur place.`); }
}

export function ouvrirContact(app, item = {}) {
  const type = 'contacts', b = base(app, type, item, item.id ? nomContact(item) : 'Nouveau contact'), { d, f, form } = b;
  form.append(...b.poserChamps(CHAMPS[type]));
  const champLien = b.poserChamps([['lien', 'Profil LinkedIn', 'lien']])[0], champMessage = b.poserChamps([['message', 'Message', 'long']])[0], zone = $('textarea', champMessage), actions = el('div', { className: 'actions' });
  zone.rows = 7;
  const erreur = f.erreur;
  const pret = () => {
    if (!zone.value.trim()) throw new Error('Le message est vide.');
    if (/XXX|YYY/.test(zone.value)) throw new Error('Complète XXX et YYY avant de copier le message.');
    return zone.value;
  };
  function maj() {
    const url = lienSur(b.lire('lien'));
    actions.replaceChildren(...[
      bouton('Message type', async () => {
        const modele = d.reglage('message');
        if (!modele) throw new Error('Écris d’abord ton message type dans Réglages.');
        if (zone.value.trim() && !confirm('Remplacer le message actuel ?')) return;
        zone.value = b.lire('entreprise') ? modele.replaceAll('XXX', b.lire('entreprise')) : modele;
      }, { erreur }),
      bouton('Copier', async () => { await copier(pret()); message('Message copié.'); }, { erreur }),
      url ? lien('Ouvrir le profil', url, { ic: 'ouvrir' }) : lien('Chercher sur LinkedIn', rechercheLinkedin(b.lire('prenom'), b.lire('nom'), b.lire('entreprise')), { ic: 'offres' }),
      b.lire('statut') === 'À contacter' && bouton('Message envoyé', async () => { const x = await b.enregistrer({ statut: 'Prise de contact', ...(b.lire('dateEnvoi') ? {} : { dateEnvoi: jour() }) }); f.fermer(); message(`Noté. Relance prévue le ${fr(x.relance)}.`); }, { classe: 'principal', erreur })].filter(Boolean));
  }
  f.corps.append(el('div', { className: 'champs' }, ...[...form.children].slice(0, 4)), champLien, champMessage, actions, form);
  for (const n of ['prenom', 'nom', 'entreprise', 'statut', 'lien']) $(`[name=${n}]`, f.corps).addEventListener('change', maj);
  pied(app, b, type, item, 'Contact'); maj(); b.figer();
}

