// Accès aux boîtes Thunderbird : lecture, et ouverture d'une réponse. N'envoie jamais de mail.
import { adresse, nettoyerReponse } from './texte.js';

const HORS_MAIL = new Set(['none', 'local', 'rss', 'nntp', 'im']);
const SUFFIXE_CITATIONS = 'blockquote[type="cite"], .moz-cite-prefix, .moz-signature, .moz-forward-container, .gmail_quote, .gmail_signature';

export async function listerBoites() {
  return (await messenger.accounts.list()).filter((c) => !HORS_MAIL.has(c.type));
}

function avecDelai(promesse, ms = 30000) {
  let minuteur;
  const limite = new Promise((_, non) => { minuteur = setTimeout(() => non(new Error('Lecture du mail trop longue.')), ms); });
  return Promise.race([promesse, limite]).finally(() => clearTimeout(minuteur));
}

/** Texte d'un mail. Avec sansCitations, retire citations et signature du HTML. */
export async function texteMessage(id, { sansCitations = false } = {}) {
  const parties = await avecDelai(messenger.messages.listInlineTextParts(id));
  const html = parties.filter((p) => p.contentType === 'text/html');
  const brut = parties.filter((p) => p.contentType === 'text/plain');
  const enTexte = async (p) => {
    let contenu = p.content;
    if (sansCitations) {
      const doc = new DOMParser().parseFromString(contenu, 'text/html');
      doc.querySelectorAll(SUFFIXE_CITATIONS).forEach((e) => e.remove());
      contenu = doc.documentElement.outerHTML;
    }
    return messenger.messengerUtilities.convertToPlainText(contenu);
  };
  if (html.length && (sansCitations || !brut.length)) return (await Promise.all(html.map(enTexte))).join('\n');
  return brut.map((p) => p.content).join('\n');
}

async function chercher(requete) {
  const trouves = [];
  let page = await messenger.messages.query(requete);
  trouves.push(...page.messages);
  while (page.id) {
    page = await messenger.messages.continueList(page.id);
    trouves.push(...page.messages);
  }
  return trouves;
}

async function dossiersEnvoyes(idBoite) {
  const dossiers = await messenger.folders.query({ accountId: idBoite, specialUse: ['sent'] });
  if (!dossiers.length) throw new Error("Dossier « Envoyés » introuvable pour cette boîte.");
  return dossiers.map((d) => d.id);
}

export function ilYAUnAn(maintenant = new Date()) {
  const d = new Date(maintenant);
  d.setFullYear(d.getFullYear() - 1);
  return d;
}

async function lireEnvoye(m, signatures) {
  let texte = await texteMessage(m.id, { sansCitations: true });
  for (const s of signatures) texte = nettoyerReponse(texte, s);
  return { id: m.id, date: m.date, sujet: m.subject, destinataire: adresse(m.recipients?.[0]), texte: nettoyerReponse(texte) };
}

async function signaturesTexte(idBoite) {
  const identites = await messenger.identities.list(idBoite);
  return identites.filter((i) => i.signature && i.signatureIsPlainText).map((i) => i.signature);
}

/** Réponses envoyées depuis un an. suivi(fait, total) ; arret() à vrai pour stopper. */
export async function reponsesEnvoyees(idBoite, { suivi = () => {}, arret = () => false } = {}) {
  const folderId = await dossiersEnvoyes(idBoite);
  const tous = (await chercher({ folderId, fromDate: ilYAUnAn() })).filter((m) => !/^\s*(?:tr|fwd?)\s*:/i.test(m.subject ?? ''));
  const reponses = tous.filter((m) => /^\s*r[eé]\s*:/i.test(m.subject ?? ''));
  const aLire = reponses.length >= 10 ? reponses : tous;
  const signatures = await signaturesTexte(idBoite);
  const lus = [];
  let echecs = 0;
  let suivant = 0;
  const ouvrier = async () => {
    while (suivant < aLire.length && !arret()) {
      const m = aLire[suivant++];
      try {
        const lu = await lireEnvoye(m, signatures);
        if (lu.texte) lus.push(lu);
      } catch { echecs++; }
      suivi(suivant, aLire.length);
    }
  };
  await Promise.all(Array.from({ length: 4 }, ouvrier));
  return { lus, echecs, total: aLire.length };
}

export async function anciennesReponses(idBoite, destinataire, max = 3) {
  if (!destinataire) return [];
  const folderId = await dossiersEnvoyes(idBoite);
  const trouves = await chercher({ folderId, recipients: destinataire, fromDate: ilYAUnAn() });
  trouves.sort((a, b) => new Date(b.date) - new Date(a.date));
  const signatures = await signaturesTexte(idBoite);
  const lus = [];
  for (const m of trouves.slice(0, max * 3)) {
    if (lus.length >= max) break;
    const lu = await lireEnvoye(m, signatures).catch(() => null);
    if (lu?.texte) lus.push(lu);
  }
  return lus;
}

/** Identité à laquelle le mail était adressé, sinon celle par défaut de la boîte. */
export async function identitePour(message, idBoite) {
  const cibles = [...(message.recipients ?? []), ...(message.ccList ?? [])].map(adresse);
  const identites = await messenger.identities.list(idBoite);
  return identites.find((i) => cibles.includes(i.email.toLowerCase())) ?? await messenger.identities.getDefault(idBoite);
}

/** Place le texte en tête du corps HTML, sans toucher à la citation ni à la signature. */
export function insererHtml(html, texte) {
  const doc = new DOMParser().parseFromString(html || '<!DOCTYPE html><html><body></body></html>', 'text/html');
  const bloc = doc.createDocumentFragment();
  for (const paragraphe of texte.trim().split(/\n{2,}/)) {
    const p = doc.createElement('p');
    paragraphe.split('\n').forEach((ligne, i) => {
      if (i) p.append(doc.createElement('br'));
      p.append(ligne);
    });
    bloc.append(p);
  }
  doc.body.prepend(bloc);
  return doc.documentElement.outerHTML;
}

export async function ouvrirReponse(idMessage, texte, { identityId, aTous = false }) {
  const onglet = await messenger.compose.beginReply(idMessage, aTous ? 'replyToAll' : 'replyToSender', { identityId });
  const details = await messenger.compose.getComposeDetails(onglet.id);
  await messenger.compose.setComposeDetails(onglet.id, details.isPlainText
    ? { plainTextBody: `${texte.trim()}\n\n${details.plainTextBody ?? ''}` }
    : { body: insererHtml(details.body, texte) });
  return onglet.id;
}
