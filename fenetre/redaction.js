import { resumer, rediger } from '../src/assistant.js';
import { anciennesReponses, identitePour, ouvrirReponse, texteMessage } from '../src/boites.js';
import { ouvrirReglages } from '../src/navigation.js';
import { exigerActive, lireReglages } from '../src/reglages.js';
import { adresse, limiter } from '../src/texte.js';

const $ = (id) => document.getElementById(id);
const MAX = 60000;
let message, idBoite, mail, identite;
let exemples = [];

const etat = (texte, erreur = false) => { $('etat').textContent = texte; $('etat').classList.toggle('erreur', erreur); };
const occupe = (oui) => document.querySelectorAll('button:not(#ouvrirReglages)').forEach((b) => { b.disabled = oui; });
const remplir = (liste, textes) => liste.replaceChildren(...textes.map((t) => Object.assign(document.createElement('li'), { textContent: t })));

async function action(libelle, travail) {
  occupe(true);
  etat(libelle);
  try { await travail(); } catch (e) { etat(e.message, true); } finally { occupe(false); }
}

$('ouvrirReglages').addEventListener('click', () => ouvrirReglages().catch((e) => etat(`Réglages impossibles à ouvrir : ${e.message}`, true)));

$('resumer').addEventListener('click', () => action('Claude lit le mail…', async () => {
  const r = await resumer(await lireReglages(), idBoite, mail);
  $('texteResume').textContent = r.resume;
  remplir($('points'), r.points);
  $('resume').hidden = false;
  etat('');
}));

const versions = [];

async function produire(retouche) {
  const brouillon = $('brouillon').value.trim();
  const r = await rediger(await lireReglages(), idBoite, {
    mail,
    identite: { nom: identite?.name ?? '', email: identite?.email ?? '' },
    consigne: $('consigne').value.trim(),
    ton: document.querySelector('input[name=ton]:checked').value,
    exemples: $('joindre').checked ? exemples.map((e) => e.texte) : [],
    ...(retouche ? { brouillon, retouche } : {}),
  });
  if (brouillon) versions.push(brouillon);
  $('annuler').hidden = !versions.length;
  $('brouillon').value = r.reponse;
  remplir($('listeVerifier'), r.a_verifier);
  $('verifier').hidden = !r.a_verifier.length;
  $('proposition').hidden = false;
  $('proposition').scrollIntoView({ behavior: 'smooth' });
  etat('Proposition prête.');
}

const retoucher = (demande) => {
  if (!demande || !$('brouillon').value.trim()) return;
  action('Claude retouche…', () => produire(demande));
};

$('rediger').addEventListener('click', () => action('Claude rédige…', () => produire()));
document.querySelectorAll('.retouche').forEach((b) => b.addEventListener('click', () => retoucher(b.dataset.demande)));
$('appliquer').addEventListener('click', () => retoucher($('autre').value.trim()));
$('autre').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('appliquer').click(); });
$('annuler').addEventListener('click', () => {
  $('brouillon').value = versions.pop();
  $('annuler').hidden = !versions.length;
  etat('Version précédente rétablie.');
});

$('ouvrir').addEventListener('click', () => action('Ouverture de la réponse…', async () => {
  const texte = $('brouillon').value.trim();
  if (!texte) throw new Error('La proposition est vide.');
  await ouvrirReponse(message.id, texte, { identityId: identite?.id, aTous: $('aTous').checked });
  etat('Réponse ouverte. Relis-la avant de l\'envoyer.');
}));

async function chargerExemples() {
  exemples = (await anciennesReponses(idBoite, adresse(message.author))).map((e) => ({ ...e, texte: limiter(e.texte, 4000).texte }));
  if (!exemples.length) return;
  $('titreExemples').textContent = `${exemples.length} ancienne(s) réponse(s) à cette personne`;
  $('exemples').replaceChildren(...exemples.map((e) => Object.assign(document.createElement('p'), { className: 'texte doux', textContent: e.texte })));
  $('blocExemples').hidden = false;
}

async function demarrer() {
  message = await messenger.messages.get(Number(new URLSearchParams(location.search).get('id')));
  $('sujet').textContent = message.subject || '(sans objet)';
  idBoite = message.folder?.accountId;
  if (!idBoite) throw new Error("Ce mail n'est rangé dans aucune boîte.");
  const boite = await messenger.accounts.get(idBoite);
  $('infos').textContent = `De ${message.author}. Boîte : ${boite.name}`;
  const reglages = await lireReglages();
  exigerActive(reglages, idBoite);
  identite = await identitePour(message, idBoite);
  const { texte, coupe } = limiter((await texteMessage(message.id)).trim(), MAX);
  if (!texte) throw new Error('Ce mail ne contient pas de texte lisible.');
  mail = { de: message.author, objet: message.subject, date: new Date(message.date).toISOString(), texte };
  $('sansFiche').hidden = Boolean(reglages.boites[idBoite].fiche);
  await chargerExemples().catch(() => etat('Anciennes réponses illisibles : rédaction possible sans elles.'));
  if (coupe) etat(`Mail très long : seuls les ${MAX} premiers caractères seront envoyés.`);
  occupe(false);
}
demarrer().catch((e) => etat(e.message, true));
