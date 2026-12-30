// Fil d'actualité, résumés et carnet.
import { fr, iso, nouvelId, plusJours } from '../regles.js';
import { reperer, simple } from '../entreprises.js';
import { Illisible, pourClaude, resumer } from '../resume.js';
import { lienSur } from '../lien.js';
import { $, bouton, boutonIcone, champ, copier, el, etiquette, fenetre, lien, lienIcone, message, pluriel, quand, vide } from '../ui.js';

const PAS = 60, jour = () => iso(new Date());
const FILTRES = [['', 'Tout', () => true], ['cibles', 'Mes cibles', a => a.cibles.length], ['immo', 'Immobilier', a => a.theme === 'immo'], ['ma', 'M&A et PE', a => a.theme === 'ma'], ['macro', 'Marchés', a => a.theme === 'macro'], ['garde', 'Gardés', a => a.garde]];
const dateFr = d => d ? new Date(d).toLocaleDateString('fr', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const copieArticle = a => ({ titre: a.titre, lien: a.lien, source: a.source, date: a.date, theme: a.theme });

function marquer(app, a, champs) {
  const d = app.donnees, vieux = plusJours(jour(), -35);
  // Les articles seulement lus sortent du fil au bout d'un mois : leur marque aussi.
  const reste = d.perso.articles.filter(x => x.id !== a.id && (x.garde || (x.vu || jour()) >= vieux)), m = { ...d.trouver('articles', a.id), id: a.id, vu: jour(), ...champs };
  if (m.garde) Object.assign(m, copieArticle(a)); else for (const k of Object.keys(copieArticle(a))) delete m[k];
  if (m.lu || m.garde) reste.push(m);
  d.remplacer({ ...structuredClone(d.perso), articles: reste });
}
function articles(app) {
  const d = app.donnees, marques = new Map(d.perso.articles.map(x => [x.id, x])), notes = new Set(d.perso.notes.map(n => n.article));
  const cite = reperer([...(d.veille.suivies || []), ...d.perso.contacts.map(c => c.entreprise), ...d.perso.candidatures.map(c => c.entreprise)]);
  const fil = d.veille.articles, connus = new Set(fil.map(a => a.id));
  return [...fil, ...d.perso.articles.filter(a => a.garde && !connus.has(a.id))].filter(a => lienSur(a.lien)).sort((a, b) => b.date.localeCompare(a.date))
    .map(a => ({ ...a, lu: !!marques.get(a.id)?.lu, garde: !!marques.get(a.id)?.garde, note: notes.has(a.id), cibles: cite(a.titre) }));
}

function ligneArticle(app, a) {
  const t = el('a', { href: a.lien, target: '_blank', rel: 'noopener noreferrer', textContent: a.titre });
  t.onclick = t.onauxclick = () => { if (!a.lu) setTimeout(() => marquer(app, a, { lu: true })); };
  const garde = boutonIcone('garder', a.garde ? 'Ne plus garder' : 'Garder', async () => marquer(app, a, { garde: !a.garde }), 'plein'); garde.setAttribute('aria-pressed', a.garde);
  const lu = boutonIcone('lu', a.lu ? 'Marquer comme non lu' : 'Marquer comme lu', async () => marquer(app, a, { lu: !a.lu })); lu.setAttribute('aria-pressed', a.lu);
  return el('article', { className: 'article' + (a.lu ? ' lu' : '') }, el('div', {}, t, el('small', {}, a.cibles.map(c => etiquette(c)), `${a.source}, ${new Date(a.date).toLocaleTimeString('fr', { hour: '2-digit', minute: '2-digit' })}`)),
    el('div', { className: 'actions' }, bouton(a.note ? 'Ma note' : 'Résumer', async () => a.note ? ouvrirNote(app, app.donnees.perso.notes.find(n => n.article === a.id)) : ouvrirResume(app, a), { classe: 'petit' }), garde, lu));
}

export function ouvrirResume(app, a) {
  const f = fenetre(a.titre), d = app.donnees, cle = d.config.cleClaude, erreur = f.erreur;
  const etat = el('p', { className: 'aide', role: 'status' }), colle = champ(['texte', 'Texte de l’article (utile s’il est payant)', 'long'], ''), detail = el('details', {}, el('summary', { textContent: 'Coller le texte de l’article' }), colle);
  const resultat = champ(['resume', 'Résumé, à relire et modifier', 'long'], ''), reflexions = champ(['reflexions', 'Mes réflexions', 'long'], ''), zone = $('textarea', resultat), libre = $('textarea', reflexions);
  zone.rows = 16; libre.rows = 4; $('textarea', colle).rows = 6;
  let lues = [], arrete = false;
  f.d.addEventListener('close', () => { arrete = true; });
  const lancer = bouton(cle ? 'Résumer' : 'Copier la demande pour Claude', async () => {
    const texte = $('textarea', colle).value.trim();
    if (!cle) { await copier(pourClaude(a, texte)); etat.textContent = 'Demande copiée. Colle-la dans l’app Claude, puis colle sa réponse ici.'; montrer(); return; }
    if (zone.value.trim() && !confirm('Remplacer le résumé actuel ?')) return;
    etat.textContent = 'Lecture et résumé en cours, environ 30 secondes…';
    try {
      const r = await resumer({ article: a, texte, cle, modele: d.config.modeleClaude });
      if (arrete) return;
      zone.value = r.texte; lues = r.lues;
      etat.replaceChildren(`Coût estimé : ${r.cout.toLocaleString('fr', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} $. Relis avant de t’en servir en entretien. `, ...lues.filter(u => lienSur(u) && u !== a.lien).map(u => lien('Page lue', u, { classe: '' })));
      montrer(); lancer.lastChild.textContent = 'Refaire';
    } catch (e) { etat.textContent = ''; if (e instanceof Illisible) { detail.open = true; $('textarea', colle).focus(); } throw e; }
  }, { classe: 'principal', erreur });
  const ajouter = bouton('Ajouter au carnet', async () => {
    if (!zone.value.trim() && !libre.value.trim()) throw new Error('La note est vide.');
    // Une même actualité ne fait qu'une note, même ajoutée depuis deux appareils.
    d.poser('notes', { id: 'n-' + a.id, article: a.id, ...copieArticle(a), resume: zone.value.trim(), reflexions: libre.value.trim(), cree: jour(), modifie: jour() });
    marquer(app, a, { lu: true }); f.modifiee = () => false; f.fermer(); message('Ajouté à ton carnet.', 'Ouvrir', () => app.aller('carnet'));
  }, { classe: 'principal', erreur });
  const montrer = () => { resultat.hidden = reflexions.hidden = ajouter.hidden = false; sans.hidden = true; lancer.classList.remove('principal'); };
  resultat.hidden = reflexions.hidden = ajouter.hidden = true;
  f.modifiee = () => !!(zone.value.trim() || libre.value.trim());
  f.corps.append(el('p', { className: 'aide' }, `${a.source}, ${dateFr(a.date)}. `, lien('Lire l’article', a.lien, { classe: '' })), detail, etat, resultat, reflexions);
  if (!cle) f.corps.prepend(el('p', { className: 'aide', textContent: 'Avec une clé API Claude (Réglages), le résumé arrive ici en un appui. Sans clé, passe par l’app Claude.' }));
  const sans = bouton('Écrire sans résumé', async () => { montrer(); libre.focus(); });
  f.pied.append(sans, el('span', { className: 'fin' }), lancer, ajouter);
}

export function ouvrirNote(app, n = {}) {
  const f = fenetre(n.id ? n.titre : 'Nouvelle note'), d = app.donnees;
  const defs = [['titre', 'Titre'], ['resume', 'Résumé', 'long'], ['reflexions', 'Mes réflexions', 'long']], champs = defs.map(c => champ(c, n[c[0]]));
  $('textarea', champs[1]).rows = 14; $('textarea', champs[2]).rows = 6;
  const lire = () => Object.fromEntries(defs.map(([nom], i) => [nom, $('input, textarea', champs[i]).value.trim()]));
  const depart = JSON.stringify(lire());
  f.modifiee = () => JSON.stringify(lire()) !== depart;
  f.corps.append(...[n.lien && el('p', { className: 'aide' }, `${n.source}, ${dateFr(n.date)}. `, lien('Lire l’article', n.lien, { classe: '' })), ...champs].filter(Boolean));
  f.pied.append(...[n.id && bouton('Supprimer', async () => { f.modifiee = () => false; f.fermer(); d.supprimer('notes', n.id); message('Note supprimée.', 'Annuler', () => d.poser('notes', n)); }, { classe: 'danger' }), el('span', { className: 'fin' }),
    bouton('Enregistrer', async () => { const v = lire(); if (!v.titre) throw new Error('Donne un titre à la note.'); d.poser('notes', { id: nouvelId(), cree: jour(), date: jour(), ...n, ...v, modifie: jour() }); f.modifiee = () => false; f.fermer(); }, { classe: 'principal', erreur: f.erreur })].filter(Boolean));
}

const segment = (app, actif) => el('div', { className: 'segment', role: 'group', 'aria-label': 'Fil ou carnet' }, [['veille', 'Fil'], ['carnet', 'Carnet']].map(([id, nom]) => { const b = bouton(nom, async () => app.aller(id)); b.setAttribute('aria-pressed', id === actif); return b; }));

export const veille = {
  titre: 'Veille',
  monter(s, app) {
    this.theme = ''; this.n = PAS;
    this.etat = el('p', { className: 'aide', role: 'status' }); this.onglets = el('div', { className: 'onglets', role: 'group', 'aria-label': 'Thème' }); this.liste = el('div', { className: 'fil' });
    this.resume = el('summary'); this.sources = el('div', { className: 'sources' });
    s.append(segment(app, 'veille'), this.onglets, this.etat, this.liste, el('details', {}, this.resume, this.sources));
  },
  afficher(app) {
    const tout = articles(app), liste = tout.filter(FILTRES.find(f => f[0] === this.theme)[2]), jours = new Map(), e = app.donnees.veille.etat, j = jour();
    this.onglets.replaceChildren(...FILTRES.map(([id, nom, f]) => { const b = bouton(nom + ' ', async () => { this.theme = id; this.n = PAS; this.afficher(app); }); b.append(el('span', { textContent: tout.filter(f).length })); b.setAttribute('aria-pressed', id === this.theme); return b; }));
    for (const a of liste.slice(0, this.n)) { const k = iso(new Date(a.date)); jours.set(k, [...(jours.get(k) || []), a]); }
    const nom = k => k === j ? 'Aujourd’hui' : k === plusJours(j, -1) ? 'Hier' : new Date(k + 'T12:00').toLocaleDateString('fr', { weekday: 'long', day: 'numeric', month: 'long' });
    this.liste.replaceChildren(...(liste.length ? [...jours].flatMap(([k, l]) => [el('h2', { textContent: nom(k) }), el('div', { className: 'carte' }, l.map(a => ligneArticle(app, a)))]) : [el('div', { className: 'carte' }, vide(this.theme === 'garde' ? 'Rien de gardé pour l’instant.' : 'Aucun article. Ils arrivent chaque matin avec la collecte GitHub.'))]));
    if (liste.length > this.n) this.liste.append(el('div', { className: 'suite' }, bouton('Afficher la suite', async () => { this.n += PAS; this.afficher(app); })));
    this.etat.textContent = e.derniere ? 'Flux lus le ' + quand(e.derniere) + '.' : '';
    const src = e.sources || []; this.sources.parentElement.hidden = !src.length;
    this.resume.textContent = `Flux : ${src.filter(x => x.ok).length} sur ${src.length} lus`;
    this.sources.replaceChildren(...src.map(x => el('p', {}, x.nom, x.raison && el('small', { className: 'ko', textContent: x.raison }))));
  },
};

export const carnet = {
  titre: 'Carnet',
  monter(s, app) {
    this.recherche = champ(['texte', 'Rechercher dans le carnet', 'search'], ''); this.recherche.oninput = () => this.afficher(app);
    this.nb = el('p', { className: 'aide', role: 'status' }); this.liste = el('div', { className: 'notes' });
    s.append(segment(app, 'carnet'), el('div', { className: 'raccourcis' }, bouton('Nouvelle note', async () => ouvrirNote(app), { classe: 'principal', ic: 'plus' })), this.recherche, this.nb, this.liste);
  },
  afficher(app) {
    const tout = app.donnees.perso.notes, mots = simple($('input', this.recherche).value).split(/\s+/).filter(Boolean);
    const liste = tout.filter(n => mots.every(m => simple([n.titre, n.source, n.resume, n.reflexions].join(' ')).includes(m))).sort((a, b) => (b.cree || '').localeCompare(a.cree || ''));
    const ouvertes = new Set([...this.liste.querySelectorAll('details[open]')].map(x => x.dataset.id));
    this.nb.textContent = tout.length ? pluriel(liste.length, 'note') : '';
    this.liste.replaceChildren(...(liste.length ? liste.map(n => {
      const x = el('details', { className: 'carte note-carnet', open: ouvertes.has(n.id) }, el('summary', {}, el('b', { textContent: n.titre }), el('small', { textContent: [n.source, n.lien ? dateFr(n.date) : 'noté le ' + fr(n.cree)].filter(Boolean).join(', ') })),
        n.resume && el('p', { className: 'texte', textContent: n.resume }), n.reflexions && [el('h3', { textContent: 'Mes réflexions' }), el('p', { className: 'texte', textContent: n.reflexions })],
        el('div', { className: 'actions' }, bouton('Modifier', async () => ouvrirNote(app, n)), n.lien && lienIcone(n.lien, 'Lire l’article')));
      x.dataset.id = n.id; return x;
    }) : [el('div', { className: 'carte' }, vide(tout.length ? 'Aucune note avec ces mots.' : 'Carnet vide. Dans le fil, appuie sur « Résumer » pour garder les points clés d’une actualité.'))]));
  },
};
