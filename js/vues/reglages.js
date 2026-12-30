import { DEPOT } from '../github.js';
import { MODELES } from '../resume.js';
import { iso } from '../regles.js';
import { $, bouton, champ, el, message, pluriel, quand } from '../ui.js';

const secret = (nom, label, garni) => { const l = champ([nom, label, 'password'], ''); Object.assign($('input', l), { autocomplete: 'off', placeholder: garni ? 'Enregistré, laisse vide pour garder' : '' }); return l; };
const val = (l) => $('input, select, textarea', l).value.trim();

export const reglages = {
  titre: 'Réglages',
  monter(s, app) {
    const d = app.donnees, c = d.config;
    const compte = champ(['compte', 'Nom d’utilisateur GitHub'], c.compte), jeton = secret('jeton', 'Jeton d’accès', c.jeton); Object.assign($('input', compte), { autocapitalize: 'off', spellcheck: false, autocomplete: 'off' });
    this.etat = el('p', { className: 'aide', role: 'status' }); this.lie = el('div', { className: 'actions' },
      bouton('Synchroniser', async () => { await d.synchroniser(); if (d.etat.quoi === 'erreur') throw new Error(d.etat.message); message('Tout est à jour.'); }, { ic: 'actualiser' }),
      bouton('Délier cet appareil', async () => {
        if (!confirm(d.enAttente ? 'Des changements ne sont pas encore sur GitHub et seront PERDUS. Délier quand même ?' : 'Les données seront retirées de cet appareil. Elles restent sur GitHub. Continuer ?')) return;
        d.deconnecter(); location.reload();
      }, { classe: 'danger' }));
    const cle = secret('cle', 'Clé API Claude', c.cleClaude), modele = champ(['modele', 'Modèle', 'choix'], c.modeleClaude || Object.keys(MODELES)[0], Object.entries(MODELES).map(([id, [nom]]) => [id, nom]));
    this.type = champ(['message', 'Message type', 'long'], d.reglage('message')); $('textarea', this.type).rows = 9;
    s.append(
      el('h2', { textContent: 'Synchronisation GitHub' }), el('p', { className: 'aide', textContent: `Dépôt privé « ${DEPOT} ». Le jeton reste dans cet appareil.` }), compte, jeton,
      el('div', { className: 'actions' }, bouton('Enregistrer et tester', async () => {
        const j = val(jeton) || d.config.jeton; if (!val(compte) || !j) throw new Error('Indique ton nom d’utilisateur et ton jeton.');
        await d.connecter(val(compte).replace(/^@/, ''), j); Object.assign($('input', jeton), { value: '', placeholder: 'Enregistré, laisse vide pour garder' }); $('textarea', this.type).value = d.reglage('message'); message('Appareil relié.'); this.afficher(app);
      }, { classe: 'principal' })), this.etat, this.lie,
      el('h2', { textContent: 'Résumés avec Claude' }), el('p', { className: 'aide', textContent: 'Clé créée dans la Console Claude, facturée à l’usage. Elle reste dans cet appareil. Fixe une limite de dépense dans la Console.' }), cle, modele,
      el('div', { className: 'actions' }, bouton('Enregistrer', async () => { d.configurer({ modeleClaude: val(modele), ...(val(cle) ? { cleClaude: val(cle) } : {}) }); $('input', cle).value = ''; $('input', cle).placeholder = 'Enregistré, laisse vide pour garder'; message('Réglage enregistré.'); }, { classe: 'principal' }), bouton('Retirer la clé', async () => { d.configurer({ cleClaude: '' }); $('input', cle).placeholder = ''; message('Clé retirée de cet appareil.'); })),
      el('h2', { textContent: 'Message type' }), el('p', { className: 'aide', textContent: 'XXX est remplacé par l’entreprise. YYY reste à compléter pour chaque personne.' }), this.type,
      el('div', { className: 'actions' }, bouton('Enregistrer', async () => { d.regler('message', $('textarea', this.type).value.trim()); message('Message type enregistré.'); }, { classe: 'principal' })),
      el('h2', { textContent: 'Sauvegarde' }), el('p', { className: 'aide', textContent: 'GitHub garde l’historique de chaque changement. Tu peux aussi télécharger une copie.' }),
      el('div', { className: 'actions' }, bouton('Télécharger une copie', async () => {
        const u = URL.createObjectURL(new Blob([JSON.stringify(d.perso, null, 1)], { type: 'application/json' })), a = el('a', { href: u, download: `candidatures_${iso(new Date())}.json` });
        a.click(); setTimeout(() => URL.revokeObjectURL(u), 10000);
      })));
    if (app.pc) s.append(el('h2', { textContent: 'Import depuis l’ancienne app' }), el('p', { className: 'aide', textContent: 'Reprend les candidatures, contacts et message type du Google Sheet, plus tes articles gardés et offres masquées. Relançable : rien n’est remplacé ni doublé, et le Sheet n’est pas modifié.' }),
      el('div', { className: 'actions' }, bouton('Importer', async () => { const n = await app.importerSheet(); $('textarea', this.type).value = d.reglage('message'); message(n ? pluriel(n, 'élément') + ' importé' + (n > 1 ? 's.' : '.') : 'Rien de nouveau à importer.'); }, { classe: 'principal' })));
  },
  afficher(app) {
    const d = app.donnees; this.lie.hidden = !d.connecte;
    this.etat.textContent = !d.connecte ? 'Pas encore relié.' : d.etat.quoi === 'cours' ? 'Synchronisation…' : d.etat.quoi === 'erreur' ? d.etat.message : d.enAttente ? 'Des changements attendent d’être envoyés.' : d.etat.le ? 'À jour, ' + quand(d.etat.le) + '.' : 'Relié.';
  },
};
