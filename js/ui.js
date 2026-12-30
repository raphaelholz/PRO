// Outils d'affichage. Les textes venus de l'extérieur passent toujours par textContent.
export const $ = (s, racine = document) => racine.querySelector(s);
export function el(tag, props = {}, ...enfants) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) if (k.includes('-') || k === 'for') n.setAttribute(k, v); else n[k] = v;
  n.append(...enfants.flat().filter(e => e !== null && e !== undefined && e !== false));
  return n;
}
export function icone(nom) {
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), u = document.createElementNS(ns, 'use');
  u.setAttribute('href', '#i-' + nom); s.setAttribute('aria-hidden', 'true'); s.append(u);
  return s;
}
export function alerte(texte = '') { const a = $('#alerte'); a.textContent = texte; a.hidden = !texte; if (texte) a.scrollIntoView({ block: 'nearest' }); }

/** Bloque le bouton pendant l'action et montre l'erreur éventuelle. */
export async function agir(b, action, erreur = alerte) {
  b.disabled = true; erreur('');
  try { await action(); return true; } catch (e) { erreur(e.message); return false; } finally { b.disabled = false; }
}
export function bouton(texte, action, { classe = '', ic = '', erreur } = {}) {
  const b = el('button', { type: 'button', className: classe }, ic && icone(ic), texte);
  b.onclick = () => agir(b, action, erreur);
  return b;
}
export function boutonIcone(ic, titre, action, classe = '') {
  const b = bouton('', action, { classe: 'icone ' + classe, ic });
  b.title = titre; b.setAttribute('aria-label', titre);
  return b;
}
export const lien = (texte, href, { classe = 'bouton', ic = '' } = {}) => el('a', { className: classe, href, target: '_blank', rel: 'noopener noreferrer' }, ic && icone(ic), texte);
export function lienIcone(href, titre) { const a = lien('', href, { classe: 'bouton icone', ic: 'ouvrir' }); a.title = titre; a.setAttribute('aria-label', titre); return a; }
export const etiquette = (texte, classe = '') => el('span', { className: 'etiquette ' + classe, textContent: texte });
export const vide = (texte, ...actions) => el('div', { className: 'aide bloc-vide' }, el('p', { textContent: texte }), ...actions);
export const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
export const quand = ms => new Date(ms).toLocaleString('fr', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

let minuterie;
export function message(texte, action = '', faire) {
  const m = $('#message'), b = $('button', m), fermer = () => { m.hidden = true; };
  // Une fenêtre ouverte passe devant tout : le message doit y entrer pour être vu.
  ([...document.querySelectorAll('dialog[open]')].at(-1) || document.body).append(m);
  clearTimeout(minuterie);
  $('span', m).textContent = texte; b.textContent = action; b.hidden = !action;
  b.onclick = () => { fermer(); faire(); };
  m.hidden = false;
  const programmer = () => { minuterie = setTimeout(() => m.matches(':hover, :focus-within') ? programmer() : fermer(), action ? 8000 : 4000); };
  programmer();
}

/** Fenêtre qui se retire de la page une fois fermée. */
export function fenetre(titre, { classe = '', fermeture } = {}) {
  const h = el('h2', { textContent: titre, id: 't' + crypto.randomUUID() }), corps = el('div', { className: 'corps' }), erreur = el('p', { className: 'erreur' }), pied = el('div', { className: 'pied' });
  erreur.setAttribute('role', 'alert');
  const d = el('dialog', { className: classe, 'aria-labelledby': h.id });
  const f = { d, h, corps, pied, erreur: t => { erreur.textContent = t; }, fermer: () => d.close(), modifiee: () => false };
  const quitter = () => { if (!f.modifiee() || confirm('Fermer sans enregistrer ?')) d.close(); };
  d.append(el('div', { className: 'tete' }, h, boutonIcone('fermer', 'Fermer', quitter)), corps, el('div', { className: 'bas' }, erreur, pied));
  d.addEventListener('cancel', e => { if (e.target === d) { e.preventDefault(); quitter(); } });
  d.addEventListener('close', () => { if ($('#message', d)) document.body.append($('#message')); d.remove(); fermeture?.(); });
  document.body.append(d); d.showModal();
  return f;
}

/** Champ de formulaire : [nom, libellé, type]. */
export function champ([nom, label, type = 'text'], valeur, options = []) {
  let c;
  if (type === 'choix') c = el('select', {}, options.map(v => Array.isArray(v) ? el('option', { value: v[0], textContent: v[1] }) : el('option', { value: v, textContent: v })));
  else if (type === 'long') c = el('textarea', { rows: 3 });
  else c = el('input', type === 'lien' ? { type: 'text', inputMode: 'url', autocapitalize: 'off', spellcheck: false, placeholder: 'https://' } : { type });
  c.name = nom; c.value = valeur ?? '';
  return el('label', { className: type === 'long' || type === 'lien' ? 'large' : '' }, label, c);
}
export async function copier(texte) {
  try { await navigator.clipboard.writeText(texte); } catch { throw new Error('La copie est bloquée. Sélectionne le texte et copie-le à la main.'); }
}
