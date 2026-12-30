import { Donnees } from './donnees.js';
import { Depot } from './github.js';
import { lireLien } from './lien.js';
import { $, agir, alerte, el, message } from './ui.js';
import { jour } from './vues/jour.js';
import { offres } from './vues/offres.js';
import { candidatures, reseau } from './vues/suivi.js';
import { carnet, veille } from './vues/veille.js';
import { reglages } from './vues/reglages.js';
import { ouvrirCandidature } from './vues/fiche.js';

const ECRANS = { jour, offres, candidatures, reseau, veille, carnet, reglages };
const LOCAL = ['127.0.0.1', 'localhost'].includes(location.hostname);
let actif = '';

const app = {
  donnees: new Donnees(), pc: false,
  depot() { return new Depot(this.donnees.config); },
  aller(id) { if (location.hash.slice(1) === id) montrer(id); else location.hash = id; },
  async collerOffre() {
    let texte = '';
    try { texte = await navigator.clipboard.readText(); } catch { /* lecture refusée : la fiche s'ouvre vide */ }
    ouvrirCandidature(this, lireLien(texte) ? { lien: texte } : {});
  },
  async lancerCollecte() {
    if (!this.donnees.connecte) throw new Error('Relie d’abord l’app à GitHub dans Réglages.');
    await this.depot().lancerCollecte();
    message('Collecte lancée sur GitHub. Les résultats arrivent dans quelques minutes.');
    let n = 0; const t = setInterval(() => { if (++n > 10) clearInterval(t); else this.donnees.synchroniser(); }, 90000);
  },
};

function montrer(id) {
  if (!ECRANS[id]) id = 'jour';
  const v = ECRANS[id], change = actif !== id; actif = id;
  for (const s of $('#ecrans').children) s.hidden = s.id !== 'e-' + id;
  let s = $('#e-' + id);
  if (!s) { s = el('section', { id: 'e-' + id, className: id === 'reglages' ? 'reglage' : id === 'cv' ? 'large' : '' }); $('#ecrans').append(s); v.monter(s, app); }
  // Sur téléphone, le carnet vit dans l'onglet Veille.
  for (const b of document.querySelectorAll('nav [data-ecran]')) b.dataset.ecran === id || (id === 'carnet' && b.dataset.ecran === 'veille' && !matchMedia('(min-width: 860px)').matches) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  $('#titre').textContent = v.titre; $('#sous-titre').textContent = v.sousTitre?.() || '';
  document.title = v.titre === 'Aujourd’hui' ? 'Candidatures' : v.titre + ', Candidatures';
  if (change) { alerte(); scrollTo(0, 0); }
  afficher();
}
function afficher() {
  // Un seul écran est dessiné ; les autres le seront à l'ouverture.
  ECRANS[actif]?.afficher?.(app);
  for (const [id, v] of Object.entries(ECRANS)) if (v.compteur) { const n = $(`nav [data-ecran=${id}] .nb`); n.textContent = v.compteur(app) || ''; }
}
function etatSynchro() {
  const d = app.donnees, b = $('#synchro'), { quoi, message: m } = d.etat;
  b.hidden = !d.connecte; b.className = quoi === 'erreur' ? 'ko' : ''; b.title = m || '';
  b.textContent = quoi === 'cours' ? 'Synchro…' : quoi === 'erreur' ? (navigator.onLine ? 'Synchro en échec' : 'Hors connexion') : d.enAttente ? 'À envoyer' : 'À jour';
  if (actif === 'reglages') reglages.afficher(app);
}

document.addEventListener('click', e => { const b = e.target.closest('[data-ecran]'); if (b) app.aller(b.dataset.ecran); });
$('#synchro').onclick = () => app.donnees.etat.quoi === 'erreur' ? agir($('#synchro'), async () => { await app.donnees.synchroniser(); if (app.donnees.etat.quoi === 'erreur') throw new Error(app.donnees.etat.message); }) : app.donnees.synchroniser();
addEventListener('hashchange', () => montrer(location.hash.slice(1)));
app.donnees.addEventListener('change', e => { if (e.detail === 'donnees') afficher(); etatSynchro(); });
addEventListener('online', () => app.donnees.synchroniser());
// Autre fenêtre de l'app sur le même appareil : reprendre ce qu'elle a enregistré.
addEventListener('storage', e => { if (e.key?.startsWith('candidatures.')) { app.donnees.recharger(); afficher(); etatSynchro(); } });
let jourVu = new Date().toDateString();
document.addEventListener('visibilitychange', () => {
  app.donnees.synchroniser();
  if (!document.hidden && jourVu !== new Date().toDateString()) { jourVu = new Date().toDateString(); montrer(actif); }
});

if (LOCAL) {
  try {
    const r = await fetch('/api/ping'), p = r.ok && await r.json();
    if (p?.app === 'candidatures') { const m = await import('./vues/cv.js'); ECRANS.cv = m.cv; app.pc = true; m.brancher(app); $('nav [data-ecran=cv]').hidden = false; }
  } catch { /* pas de serveur PC : app web seule */ }
} else if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
navigator.storage?.persist?.();
montrer(location.hash.slice(1)); etatSynchro(); app.donnees.synchroniser();
