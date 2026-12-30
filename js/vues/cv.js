// Écran CV, seulement sur le PC : Chrome et Claude Code y fabriquent le PDF.
import { ouvrirCandidature } from './fiche.js';
import { $, agir, bouton, champ, el, lien, message, pluriel } from '../ui.js';

async function api(url, data) {
  let r;
  try { r = await fetch(url, data === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-App': '1' }, body: JSON.stringify(data) }); } catch { throw new Error('Le programme du PC ne répond plus. Ferme l’app et rouvre-la.'); }
  const rep = await r.json().catch(() => ({ error: 'Erreur interne de l’app.' }));
  if (!r.ok) throw new Error(rep.error);
  return rep;
}
let brutes;
async function texteOffre(app, o) {
  if (app.donnees.connecte && o.id) {
    brutes ||= (await app.depot().brut('etat/offres.json').catch(() => null))?.offres;
    if (brutes?.[o.id]?.texte) return brutes[o.id].texte;
  }
  return (await api('/api/offre/texte', { source: o.source || '', url: o.url || '' })).texte;
}

export function brancher(app) {
  app.importerSheet = async () => app.donnees.importer(await api('/api/import', {}));
  app.preparerCv = async o => {
    app.aller('cv'); await new Promise(r => setTimeout(r)); // l'écran se construit
    const connue = o.id ? o : app.donnees.offres.offres.find(x => x.url === o.url) || o;
    cv.remplir({ entreprise: o.entreprise.replace(/ \(.*/, ''), poste: o.titre || '', lien: o.url || '', offre: '', candidature: o.candidature });
    cv.info('Lecture de l’annonce…');
    try { cv.remplir({ offre: await texteOffre(app, connue) }); await cv.analyser(); } catch (e) { await cv.analyser(); cv.info(e.message + ' Ouvre l’offre et colle son texte ici.'); }
  };
}

// Surligne chaque mot absent de la puce d'origine.
function surligner(avant, apres) {
  const mots = t => t.toLowerCase().match(/[\p{L}\p{N}€&%+]+/gu) || [], connus = new Set(mots(avant));
  return apres.split(/(\s+)/).map(m => mots(m).some(x => !connus.has(x)) ? el('mark', { textContent: m }) : m);
}
function carteProposition(p) {
  const c = el('input', { type: 'checkbox', disabled: p.problems.length > 0 }), texte = el('span', { className: 'prop-texte' }, surligner(p.before, p.after));
  const erreur = el('p', { className: 'erreur', textContent: p.problems.length ? 'Refusé : ' + p.problems.join(' ; ') + '. Modifie le texte pour l’utiliser.' : '' }), modif = el('button', { type: 'button', textContent: 'Modifier' });
  const carte = el('div', { className: 'prop' }, el('small', { textContent: `${p.org}, avant : ${p.before}` }), el('label', { className: 'choix' }, c, texte), erreur, modif);
  carte.lire = () => c.checked ? { id: p.id, text: ($('textarea', carte)?.value ?? p.after).trim(), keywords: p.keywords } : null;
  modif.onclick = () => { const zone = el('textarea', { rows: 3, value: p.after, 'aria-label': 'Texte de la puce' }); texte.replaceWith(zone); modif.remove(); erreur.textContent = ''; c.disabled = false; zone.focus(); };
  return carte;
}

export const cv = {
  titre: 'CV',
  monter(s, app) {
    this.textes = {}; this.candidature = '';
    const c = this.c = { offre: champ(['offre', 'Texte de l’offre', 'long'], ''), entreprise: champ(['entreprise', 'Entreprise'], ''), poste: champ(['poste', 'Poste'], ''), lien: champ(['lien', 'Lien de l’offre', 'lien'], ''), variante: champ(['variante', 'Variante', 'choix'], '', [['', 'Automatique'], ['immo', 'Immo'], ['banque', 'Banque']]) };
    this.v = n => $('input, select, textarea', c[n]);
    Object.assign(this.v('offre'), { rows: 12, placeholder: 'Colle ici l’annonce complète' });
    this.etat = el('p', { id: 'cv-info', role: 'status' }); this.mots = el('div'); this.apres = el('div', { className: 'actions' });
    this.props = el('div', { hidden: true }); this.valider = el('div'); this.acceptees = el('div');
    this.apercu = el('iframe', { id: 'apercu', title: 'Aperçu du CV', scrolling: 'no' }); this.apercu.setAttribute('sandbox', '');
    const cadre = el('div', { id: 'cadre' }, this.apercu);
    new ResizeObserver(([x]) => { this.apercu.style.transform = `scale(${x.contentRect.width / 794})`; }).observe(cadre);
    this.v('offre').oninput = this.v('variante').onchange = () => this.oublier();
    this.v('entreprise').oninput = () => { this.candidature = ''; };
    s.append(el('div', { className: 'deux' }, el('div', {}, c.offre, el('div', { className: 'ligne' }, c.entreprise, c.poste), el('div', { className: 'ligne' }, c.lien, c.variante),
      el('div', { className: 'actions' }, bouton('Analyser', () => this.analyser()), bouton('Adapter à l’offre', () => this.adapter(app)), bouton('Générer le PDF', () => this.generer(app), { classe: 'principal' })),
      this.etat, this.props, this.mots, this.apres,
      el('h2', { textContent: 'Formulations proposées' }), el('p', { className: 'aide', textContent: 'Coche seulement ce qui est exact. L’app n’utilise que les formulations cochées.' }), this.valider, this.acceptees), cadre));
    Promise.all([this.chargerBanque(), this.chargerAcceptees(), this.analyser()]).catch(e => this.info(e.message));
  },
  info(t) { this.etat.textContent = t; },
  remplir({ candidature, ...v }) { for (const [k, x] of Object.entries(v)) this.v(k).value = x; if (candidature !== undefined || 'entreprise' in v) this.candidature = candidature || ''; this.v('variante').value = ''; this.apres.replaceChildren(); this.oublier(); },
  oublier() { this.textes = {}; this.props.hidden = true; this.props.replaceChildren(); },
  demande() { return { offer: this.v('offre').value, variant: this.v('variante').value, company: this.v('entreprise').value.trim(), role: this.v('poste').value.trim(), texts: this.textes }; },
  montrerMots(r) {
    const bloc = (titre, mots, classe) => mots.length ? [el('h2', { textContent: titre }), el('div', {}, mots.map(m => el('span', { className: 'mot ' + classe, textContent: m })))] : [];
    this.mots.replaceChildren(...bloc('Dans ton CV', r.covered, ''), ...bloc('Demandés, absents de ton CV', r.missing, 'absent'));
  },
  async analyser() {
    const d = this.demande(), r = await api('/api/cv/analyse', d), v = r.variant === 'immo' ? 'Immo' : 'Banque';
    this.apercu.srcdoc = r.html.replace('<style>', '<style>body{padding:12mm 14mm 10mm 12.5mm!important}');
    this.montrerMots(r);
    this.info(!d.offer.trim() ? 'Aucune offre collée : CV dans son ordre d’origine.' : r.covered.length + r.missing.length ? `Variante ${v}.` : `Aucun mot-clé reconnu dans cette offre : CV dans son ordre d’origine, variante ${v}.`);
  },
  async generer(app) {
    if (!this.v('entreprise').value.trim()) throw new Error('Indique l’entreprise.');
    this.apres.replaceChildren();
    await this.analyser();
    const d = this.demande(), r = await api('/api/cv/pdf', d);
    this.montrerMots(r);
    this.info(`Créé : ${r.name}` + (r.removed ? ` (${pluriel(r.removed, 'puce')} en moins pour tenir sur une page)` : '') + (r.pages > 1 ? '. Attention : il dépasse une page.' : ''));
    const x = this.candidature && app.donnees.trouver('candidatures', this.candidature);
    if (x) app.donnees.modifier('candidatures', x.id, { cv: r.name });
    this.apres.replaceChildren(lien('Ouvrir le PDF', '/api/cv/file/' + encodeURIComponent(r.name), { ic: 'ouvrir' }),
      x ? bouton('Revenir à la candidature', async () => ouvrirCandidature(app, app.donnees.trouver('candidatures', x.id))) : bouton('Ajouter aux candidatures', async () => ouvrirCandidature(app, { entreprise: d.company, poste: d.role, lien: this.v('lien').value.trim(), cv: r.name })));
  },
  async adapter(app) {
    this.oublier();
    const offre = this.v('offre').value;
    this.info('Claude adapte tes puces, cela peut prendre une minute…');
    try {
      const r = await api('/api/cv/adapt', this.demande());
      if (this.v('offre').value !== offre) throw new Error('L’offre a changé pendant l’adaptation. Relance-la.');
      await this.analyser();
      if (!r.proposals.length) return this.info('Rien à adapter : tes puces collent déjà à l’offre, ou ses mots-clés ne correspondent pas à ton expérience.');
      const cartes = r.proposals.map(carteProposition);
      this.props.replaceChildren(el('h2', { textContent: 'Puces adaptées' }), el('p', { className: 'aide', textContent: 'Les mots nouveaux sont surlignés. Coche seulement ce qui est vrai.' }), ...cartes, el('div', { className: 'actions' }, bouton('Créer le PDF avec les puces cochées', async () => {
        const items = cartes.map(c => c.lire()).filter(Boolean);
        if (!this.v('entreprise').value.trim()) throw new Error('Indique l’entreprise.');
        if (!items.length) throw new Error('Coche au moins une puce, ou utilise « Générer le PDF ».');
        await api('/api/cv/accept', { offer: this.v('offre').value, items });
        this.textes = Object.fromEntries(items.map(i => [i.id, i.text]));
        await this.chargerAcceptees(); await this.generer(app);
      }, { classe: 'principal' })));
      this.props.hidden = false; this.info(pluriel(r.proposals.length, 'puce') + ' à relire.');
      this.props.scrollIntoView({ block: 'start' });
    } catch (e) { this.info(''); throw e; }
  },
  async chargerAcceptees() {
    const l = await api('/api/variants');
    this.acceptees.replaceChildren(...(l.length ? [el('h2', { textContent: 'Formulations acceptées' }), el('p', { className: 'aide', textContent: 'Réutilisées quand une offre contient leurs mots-clés.' }), ...l.map(v => el('div', { className: 'item' }, el('div', {}, el('small', { textContent: v.org }), v.text),
      bouton('Supprimer', async () => { await api('/api/variants/delete', { id: v.id, text: v.text }); if (this.textes[v.id] === v.text) delete this.textes[v.id]; await this.chargerAcceptees(); message('Formulation supprimée.'); })))] : []));
  },
  async chargerBanque() {
    const b = await api('/api/bank'), l = [...b.experiences.map(x => [x.org, x.bullets]), ...b.skills.map(s => [s.label, s.items])].flatMap(([org, items]) => items.filter(i => i.proposed).map(i => [org, i]));
    this.valider.replaceChildren(...l.map(([org, i]) => {
      const c = el('input', { type: 'checkbox', checked: i.validated });
      c.onchange = () => agir(c, () => api('/api/bank/validate', { id: i.id, ok: c.checked })).then(ok => { if (!ok) c.checked = !c.checked; });
      return el('label', { className: 'choix' }, c, el('span', {}, el('b', { textContent: org + ' : ' }), i.text));
    }));
  },
};
