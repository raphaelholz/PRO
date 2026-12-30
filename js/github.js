// Lecture et écriture dans le dépôt privé de données, par l'API GitHub.
export const DEPOT = 'prodonnees';
export class ErreurGithub extends Error { constructor(m, statut) { super(m); this.statut = statut; } }

const enBase64 = t => { const o = new TextEncoder().encode(t); let s = ''; for (let i = 0; i < o.length; i += 8192) s += String.fromCharCode(...o.subarray(i, i + 8192)); return btoa(s); };
const deBase64 = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, '')), c => c.charCodeAt(0)));

export class Depot {
  constructor({ compte, jeton, appel = (...a) => fetch(...a), api = globalThis.API_GITHUB || 'https://api.github.com' }) {
    Object.assign(this, { jeton, appel, racine: `${api}/repos/${encodeURIComponent(compte)}/${DEPOT}` });
  }
  async requete(chemin, { accept = 'application/vnd.github+json', ...options } = {}) {
    let r;
    try {
      r = await this.appel(this.racine + chemin, { cache: 'no-store', signal: AbortSignal.timeout(30000), ...options, headers: { Accept: accept, Authorization: 'Bearer ' + this.jeton, 'X-GitHub-Api-Version': '2022-11-28' } });
    } catch { throw new ErreurGithub('Pas de connexion. Tes changements restent dans l’appareil et partiront plus tard.', 0); }
    if (r.ok || r.status === 404 || r.status === 409 || r.status === 422) return r;
    if (r.status === 401) throw new ErreurGithub('Le jeton GitHub est refusé ou a expiré. Crée-en un nouveau, puis remplace-le dans Réglages.', 401);
    if (r.status === 403 || r.status === 429) throw new ErreurGithub('GitHub refuse la demande : droits du jeton insuffisants, ou trop de demandes. Réessaie dans quelques minutes.', r.status);
    throw new ErreurGithub(`GitHub répond par une erreur (${r.status}).`, r.status);
  }
  /** Vérifie l'accès. Un dépôt public est refusé : il exposerait les contacts. */
  async tester() {
    const r = await this.requete('');
    if (!r.ok) throw new ErreurGithub(`Dépôt « ${DEPOT} » introuvable. Vérifie ton nom d’utilisateur et que le jeton donne accès à ce dépôt.`, 404);
    if ((await r.json()).private !== true) throw new ErreurGithub(`Le dépôt « ${DEPOT} » est public. Rends-le privé sur GitHub avant de continuer.`);
  }
  /** Nom de fichier -> version, en une demande. */
  async versions() {
    const r = await this.requete('/contents/');
    if (r.status === 404) return {};
    return Object.fromEntries((await r.json()).filter(f => f.type === 'file').map(f => [f.name, f.sha]));
  }
  async brut(nom) {
    const r = await this.requete('/contents/' + nom, { accept: 'application/vnd.github.raw+json' });
    if (!r.ok) throw new ErreurGithub(`Fichier ${nom} introuvable.`, r.status);
    return JSON.parse(await r.text());
  }
  async lire(nom) {
    const r = await this.requete('/contents/' + nom);
    if (r.status === 404) return null;
    const f = await r.json();
    let data;
    try { data = f.content ? JSON.parse(deBase64(f.content)) : await this.brut(nom); } catch (e) { if (e instanceof ErreurGithub) throw e; throw new Error(`Le fichier ${nom} du dépôt est illisible. Rien n’a été écrasé.`); }
    return { sha: f.sha, data };
  }
  /** Renvoie false si le fichier a changé entre-temps. */
  async ecrire(nom, data, sha) {
    const r = await this.requete('/contents/' + nom, { method: 'PUT', body: JSON.stringify({ message: 'Mise à jour depuis l’app', content: enBase64(JSON.stringify(data, null, 1)), ...(sha ? { sha } : {}) }) });
    if (r.status === 404) throw new ErreurGithub('Le jeton ne permet pas d’écrire. Donne-lui « Contents : Read and write ».', 404);
    return r.ok;
  }
  async lancerCollecte() {
    const r = await this.requete('/actions/workflows/collecte.yml/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main' }) });
    if (!r.ok) throw new ErreurGithub('Lancement refusé. Le jeton doit avoir « Actions : Read and write », et le fichier de collecte doit être dans le dépôt.', r.status);
  }
}
