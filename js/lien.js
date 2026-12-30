// Lecture d'une adresse collée. Aucune page n'est ouverte : tout vient du texte de l'adresse.
const PISTAGE = /^(utm_\w+|trk\w*|refId|trackingId|gh_src|src|source|ref|fbclid|gclid|lipi|midToken|midSig|eBP|originalSubdomain)$/i;
const SITES_EMPLOI = /(linkedin|lnkd|welcometothejungle|indeed|glassdoor|hellowork|apec|efinancialcareers|jobteaser|google|myworkdayjobs|greenhouse|lever|smartrecruiters|ashbyhq|teamtailor|recruitee|workable|icims|oraclecloud|taleo|avature|successfactors)\./i;
const titre = s => s.replace(/[-_+]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/(^|\s)\p{L}/gu, m => m.toUpperCase());

export function lireLien(texte) {
  const brut = (/https?:\/\/[^\s<>"]+/i.exec(texte || '') || [])[0]?.replace(/[).,;]+$/, '');
  let u;
  try { u = new URL(brut); } catch { return null; }
  const r = { lien: '', entreprise: '', poste: '', linkedin: /(^|\.)(linkedin\.com|lnkd\.in)$/i.test(u.hostname) };
  if (/(^|\.)linkedin\.com$/i.test(u.hostname)) {
    const n = /(\d{8,})\/?$/.exec(u.pathname)?.[1] || u.searchParams.get('currentJobId');
    if (n && /^\d+$/.test(n) && /\/jobs\b/.test(u.pathname)) {
      r.lien = `https://www.linkedin.com/jobs/view/${n}/`;
      let slug = ''; try { slug = decodeURIComponent(/\/jobs\/view\/(.+?)-?\d{8,}\/?$/.exec(u.pathname)?.[1] || ''); } catch { /* adresse mal formée */ }
      const m = /^(.+)-(?:at|chez)-(.+)$/.exec(slug);
      if (m) { r.poste = titre(m[1]); r.entreprise = titre(m[2]); }
      return r;
    }
  }
  for (const k of [...u.searchParams.keys()]) if (PISTAGE.test(k)) u.searchParams.delete(k);
  u.hash = u.hash.length > 2 && /[/!]/.test(u.hash) ? u.hash : '';
  r.lien = u.href;
  const wd = /^([\w-]+)\.wd\d+\.myworkdayjobs\.com$/i.exec(u.hostname);
  if (wd) r.entreprise = titre(wd[1]);
  else if (/(greenhouse\.io|lever\.co|ashbyhq\.com|smartrecruiters\.com)$/i.test(u.hostname)) r.entreprise = titre(u.pathname.split('/')[1] || '');
  else if (!SITES_EMPLOI.test(u.hostname + '.')) r.entreprise = titre(u.hostname.split('.').slice(-2)[0]);
  return r;
}

/** Même offre, quelle que soit la forme de l'adresse. */
export const memeLien = (a, b) => { const n = v => (lireLien(v)?.lien || v || '').replace(/\/$/, '').toLowerCase(); return !!a && !!b && n(a) === n(b); };
export const lienSur = v => /^https?:\/\//i.test(v || '') ? v : '';
