// Données de l'app : enregistrées dans l'appareil tout de suite, puis synchronisées avec GitHub.
import { Depot } from './github.js';
import { egal, fusion, vide, verifier } from './fusion.js';
import { appliquer, iso } from './regles.js';

const PREFIXE = 'candidatures.';
const copie = v => structuredClone(v);

export class Donnees extends EventTarget {
  constructor({ stockage = localStorage, creerDepot = c => new Depot(c), delai = 1500 } = {}) {
    super();
    Object.assign(this, { stockage, creerDepot, delai, enCours: null, encore: false, etat: { quoi: 'attente', message: '' } });
    this.recharger();
  }
  lireLocal(nom, defaut) { try { return JSON.parse(this.stockage.getItem(PREFIXE + nom)) ?? defaut; } catch { return defaut; } }
  ecrireLocal(nom, v) {
    try { this.stockage.setItem(PREFIXE + nom, JSON.stringify(v)); } catch { throw new Error('L’appareil n’a plus de place pour enregistrer. Synchronise, puis libère de l’espace.'); }
  }
  recharger() {
    this.perso = verifier(this.lireLocal('perso', vide()));
    this.base = this.lireLocal('base', null);
    this.config = this.lireLocal('config', {});
    this.offres = this.lireLocal('offres.json', { offres: [], etat: { sources: [] }, manuelles: [] });
    this.veille = this.lireLocal('veille.json', { articles: [], etat: { sources: [] } });
  }
  signaler(quoi) { this.dispatchEvent(new CustomEvent('change', { detail: quoi })); }
  get connecte() { return !!(this.config.compte && this.config.jeton); }
  get enAttente() { return !egal(this.perso, this.base ?? vide()); }
  trouver(collection, id) { return this.perso[collection].find(x => x.id === id); }

  /** Enregistre une fiche entière. */
  poser(collection, fiche) {
    const suite = copie(this.perso), i = suite[collection].findIndex(x => x.id === fiche.id);
    if (i < 0) suite[collection].push(fiche); else suite[collection][i] = fiche;
    this.remplacer(suite);
    return fiche;
  }
  /** Modifie une candidature ou un contact en appliquant les règles de relance. */
  modifier(type, id, champs) {
    const ancien = id ? this.trouver(type, id) : null;
    if (id && !ancien) throw new Error('Cette fiche n’existe plus.');
    return this.poser(type, appliquer(type, ancien, champs, iso(new Date())));
  }
  supprimer(collection, id) { this.remplacer({ ...copie(this.perso), [collection]: this.perso[collection].filter(x => x.id !== id) }); }
  remplacer(perso) { this.ecrireLocal('perso', perso); this.perso = perso; this.signaler('donnees'); this.programmer(); }

  reglage(id, defaut = '') { return this.perso.reglages.find(r => r.id === id)?.texte ?? defaut; }
  regler(id, texte) { this.poser('reglages', { id, texte }); }
  configurer(champs) { const c = { ...this.config, ...champs }; this.ecrireLocal('config', c); this.config = c; this.signaler('config'); }

  async connecter(compte, jeton) {
    await this.creerDepot({ compte, jeton }).tester();
    // Un autre compte : ce qui a été synchronisé avec l'ancien ne sert plus de référence.
    if (this.config.compte && this.config.compte !== compte) { this.base = null; this.ecrireLocal('base', null); }
    this.configurer({ compte, jeton, versions: {} });
    await this.synchroniser();
    if (this.etat.quoi === 'erreur') throw new Error(this.etat.message);
  }
  programmer(delai = this.delai) { if (!this.connecte) return; clearTimeout(this.minuterie); this.minuterie = setTimeout(() => this.synchroniser(), delai); }
  changerEtat(quoi, message = '') { this.etat = { quoi, message, le: quoi === 'ok' ? Date.now() : this.etat.le }; this.signaler('etat'); }

  /** Une seule synchro à la fois ; une demande pendant ce temps en relance une. */
  synchroniser() {
    if (!this.connecte) return Promise.resolve();
    if (this.enCours) { this.encore = true; return this.enCours; }
    clearTimeout(this.minuterie);
    this.enCours = (async () => {
      this.changerEtat('cours');
      try {
        const depot = this.creerDepot(this.config);
        do { this.encore = false; await this.envoyer(depot); } while (this.encore);
        await this.recevoir(depot);
        this.changerEtat('ok');
      } catch (e) {
        this.changerEtat('erreur', e.message);
        // Panne passagère : nouvel essai dans une minute. Un jeton refusé attend l'utilisateur.
        if (this.enAttente && e.statut !== 401) this.programmer(60000);
      }
    })().finally(() => { this.enCours = null; if (this.encore) { this.encore = false; this.programmer(); } });
    return this.enCours;
  }
  async envoyer(depot) {
    for (let essai = 0; essai < 5; essai++) {
      const r = await depot.lire('perso.json');
      const depart = copie(this.perso), distant = r ? verifier(r.data) : vide();
      // Fichier absent : rien n'a été « supprimé ailleurs », on renvoie tout.
      const commun = fusion(r && this.base ? this.base : vide(), depart, distant);
      if ((!r || !egal(commun, distant)) && !await depot.ecrire('perso.json', commun, r?.sha)) continue;
      const suite = fusion(depart, this.perso, commun), change = !egal(suite, this.perso);
      this.ecrireLocal('perso', suite); this.ecrireLocal('base', commun);
      this.perso = suite; this.base = commun;
      if (!egal(suite, commun)) this.encore = true;
      if (change) this.signaler('donnees');
      return;
    }
    throw new Error('Un autre appareil enregistre en même temps. Nouvel essai bientôt.');
  }
  async recevoir(depot) {
    const v = await depot.versions(), connues = this.config.versions || {};
    for (const nom of ['offres.json', 'veille.json']) {
      if (!v[nom] || v[nom] === connues[nom]) continue;
      const d = await depot.brut(nom);
      if (!Array.isArray(d[nom === 'offres.json' ? 'offres' : 'articles'])) throw new Error(`Le fichier ${nom} est abîmé.`);
      this.ecrireLocal(nom, d);
      this[nom.replace('.json', '')] = d;
      this.configurer({ versions: { ...this.config.versions, [nom]: v[nom] } });
      this.signaler('donnees');
    }
  }
  /** Ajoute des fiches sans jamais remplacer celles qui existent. */
  importer(d) {
    const suite = copie(this.perso); let n = 0;
    for (const [c, fiches] of Object.entries(verifier({ version: 1, ...d }))) {
      if (!Array.isArray(fiches)) continue;
      const connus = new Set((suite[c] ||= []).map(x => x.id));
      for (const f of fiches) if (!connus.has(f.id)) { suite[c].push(f); connus.add(f.id); n++; }
    }
    this.remplacer(suite);
    return n;
  }
  deconnecter() { this.config = {}; for (const k of ['config', 'base', 'perso', 'offres.json', 'veille.json']) this.stockage.removeItem(PREFIXE + k); this.recharger(); this.signaler('donnees'); }
}
