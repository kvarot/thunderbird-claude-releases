// Nettoyage du texte des mails. Fonctions pures, sans accès à Thunderbird.

const ATTRIBUTION = /^[ \t]*(?:Le|On)\s[^\n]{4,200}(?:\n[^\n]{0,200})?(?:a écrit|wrote)\s*:[ \t]*$/gmu;
const COUPURE = /^[ \t]*(?:-{2,}\s*(?:Message d['’]origine|Message original|Original Message|Message transféré|Forwarded Message)\s*-{2,}|_{10,}|(?:De|From)\s*:[^\n]+\n(?:[^\n]*\n)?[ \t]*(?:Envoyé|Date|Sent|À|To)\s*:)/imu;

/** Garde seulement ce que l'expéditeur a écrit : ni citation, ni signature. */
export function nettoyerReponse(texte, signature = '') {
  let t = String(texte ?? '').replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ');
  t = t.replace(ATTRIBUTION, '');
  const coupure = t.search(COUPURE);
  if (coupure >= 0) t = t.slice(0, coupure);
  t = t.split('\n').filter((ligne) => !/^\s*>/.test(ligne)).join('\n');
  t = t.replace(/^-- ?\n[\s\S]*$/m, '');
  const sig = String(signature ?? '').replace(/\r\n?/g, '\n').trim();
  if (sig && t.trimEnd().endsWith(sig)) t = t.trimEnd().slice(0, -sig.length);
  return t.replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}

/** « Claire Martin <claire@exemple.test> » donne « claire@exemple.test ». */
export function adresse(champ) {
  const s = String(champ ?? '');
  return (s.match(/<([^<>\s]+@[^<>\s]+)>/)?.[1] ?? s.match(/[^\s<>,;"]+@[^\s<>,;"]+/)?.[0] ?? '').toLowerCase();
}

/** Coupe un texte trop long en le signalant, jamais en silence. */
export function limiter(texte, max) {
  return texte.length <= max ? { texte, coupe: false } : { texte: texte.slice(0, max), coupe: true };
}
