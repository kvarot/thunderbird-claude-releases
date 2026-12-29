import { creerFiche } from '../src/assistant.js';
import { listerBoites, reponsesEnvoyees } from '../src/boites.js';
import { testerCle } from '../src/claude.js';
import { MODELES, ecrireReglages, estActive, exigerActive, lireReglages, modifierBoite } from '../src/reglages.js';
import { echantillon, statistiques } from '../src/style.js';
import { limiter } from '../src/texte.js';

const $ = (id) => document.getElementById(id);
const creer = (balise, props = {}, ...enfants) => { const e = Object.assign(document.createElement(balise), props); e.append(...enfants); return e; };
const dire = (id, texte, erreur = false) => { $(id).textContent = texte; $(id).classList.toggle('erreur', erreur); };
let courante = null; // { boite, stats, mails, arret }

$('modele').append(...MODELES.map((m) => creer('option', { value: m, textContent: m })));

$('enregistrer').addEventListener('click', async () => {
  // La demande d'autorisation doit suivre directement le clic.
  const accord = messenger.permissions.request({ origins: ['https://api.anthropic.com/*'] });
  try {
    if (!(await accord)) throw new Error("Accès à api.anthropic.com refusé : le plugin ne peut pas fonctionner.");
    const cle = $('cle').value.trim();
    await ecrireReglages({ cle, modele: $('modele').value });
    dire('etatCle', 'Test en cours…');
    await testerCle(cle);
    dire('etatCle', 'Clé valide, réglages enregistrés.');
  } catch (e) { dire('etatCle', e.message, true); }
});

async function afficherBoites() {
  const reglages = await lireReglages();
  $('boites').replaceChildren(...(await listerBoites()).map((boite) => {
    const active = estActive(reglages, boite.id);
    const { fiche, ficheDate } = reglages.boites[boite.id] ?? {};
    const coche = creer('input', { type: 'checkbox', checked: active });
    coche.addEventListener('change', async () => {
      try { await modifierBoite(boite.id, { active: coche.checked }); dire('etatBoites', ''); } catch (e) { dire('etatBoites', e.message, true); }
      await afficherBoites();
    });
    const apprendre = creer('button', { textContent: fiche ? 'Refaire ma fiche' : 'Apprendre mon style', disabled: !active });
    apprendre.addEventListener('click', () => lireStyle(boite));
    const voir = creer('button', { textContent: 'Voir la fiche', hidden: !fiche });
    voir.addEventListener('click', () => { ouvrir(boite); montrerFiche(); });
    return creer('div', { className: 'boite' }, creer('label', {}, coche, ` ${boite.name}`),
      creer('span', { className: 'doux', textContent: fiche ? `Fiche${ficheDate ? ` du ${new Date(ficheDate).toLocaleDateString('fr-FR')}` : ' prête'}` : 'Pas de fiche' }), apprendre, voir);
  }));
}

function ouvrir(boite) {
  if (minuteur) enregistrerFiche();
  if (courante) courante.arret = true;
  courante = { boite, arret: false };
  $('apprentissage').hidden = false;
  $('choix').hidden = true;
  $('blocFiche').hidden = true;
  $('arreter').hidden = true;
  $('titreApprentissage').textContent = `Style : ${boite.name}`;
  dire('etatStyle', '');
  $('apprentissage').scrollIntoView();
  return courante;
}

async function montrerFiche() {
  const { fiche = '', fichePrecedente } = (await lireReglages()).boites[courante.boite.id] ?? {};
  $('fiche').value = fiche;
  $('fichePrecedente').hidden = !fichePrecedente;
  $('blocFiche').hidden = false;
  dire('etatFiche', '');
  $('blocFiche').scrollIntoView();
}

let minuteur = null;
async function enregistrerFiche() {
  clearTimeout(minuteur);
  minuteur = null;
  const { id } = courante.boite;
  const fiche = $('fiche').value.trim();
  dire('etatFiche', 'Enregistrement…');
  try {
    await modifierBoite(id, { fiche, ficheDate: new Date().toISOString() });
    if (courante.boite.id === id) dire('etatFiche', `Fiche enregistrée à ${new Date().toLocaleTimeString('fr-FR')}. Elle servira à la prochaine rédaction.`);
    await afficherBoites();
  } catch (e) { dire('etatFiche', `Fiche non enregistrée : ${e.message}`, true); }
}

const formules = (l) => l.map((f) => `${f.texte} (${f.nb})`).join(' ; ') || 'aucune formule régulière';
const cochees = () => [...document.querySelectorAll('#echantillon input:checked')];
const majEnvoi = () => { const n = cochees().length; $('envoyerStyle').textContent = `Envoyer ${n} mail(s) à Claude`; $('envoyerStyle').disabled = !n; };

async function lireStyle(boite) {
  const session = ouvrir(boite);
  $('arreter').hidden = false;
  dire('etatStyle', 'Recherche des mails envoyés depuis un an…');
  try {
    exigerActive(await lireReglages(), boite.id);
    const { lus, echecs, total } = await reponsesEnvoyees(boite.id, {
      suivi: (fait, sur) => { if (session === courante) dire('etatStyle', `Lecture sur ce PC : ${fait} / ${sur}`); },
      arret: () => session.arret,
    });
    if (session !== courante) return;
    if (!lus.length) throw new Error('Aucune réponse envoyée lisible sur les 12 derniers mois.');
    session.stats = statistiques(lus.map((m) => m.texte));
    session.mails = echantillon(lus);
    const s = session.stats;
    dire('etatStyle', `${lus.length} réponse(s) analysée(s) sur ${total}.${echecs ? ` ${echecs} illisible(s).` : ''} Rien n'est encore parti.`);
    $('stats').textContent = `Ouvertures : ${formules(s.ouvertures)}\nClôtures : ${formules(s.clotures)}\nLongueur médiane : ${s.motsMediane} mots\nTutoiement : ${s.tutoiement} mail(s), vouvoiement : ${s.vouvoiement} mail(s)`;
    $('echantillon').replaceChildren(...session.mails.map((m, i) => {
      const coche = creer('input', { type: 'checkbox', checked: true, value: String(i) });
      coche.addEventListener('change', majEnvoi);
      return creer('div', { className: 'mail' },
        creer('label', {}, coche, ` ${new Date(m.date).toLocaleDateString('fr-FR')}, ${m.destinataire} : ${m.sujet}`),
        creer('details', {}, creer('summary', { textContent: `${m.texte.slice(0, 90)}…` }), creer('p', { className: 'texte doux', textContent: m.texte })));
    }));
    majEnvoi();
    $('choix').hidden = false;
  } catch (e) { if (session === courante) dire('etatStyle', e.message, true); } finally { if (session === courante) $('arreter').hidden = true; }
}

$('arreter').addEventListener('click', () => { courante.arret = true; });
const cocherTout = (oui) => { document.querySelectorAll('#echantillon input').forEach((c) => { c.checked = oui; }); majEnvoi(); };
$('toutCocher').addEventListener('click', () => cocherTout(true));
$('toutDecocher').addEventListener('click', () => cocherTout(false));

$('envoyerStyle').addEventListener('click', async () => {
  const session = courante;
  $('envoyerStyle').disabled = true;
  dire('etatStyle', 'Claude prépare la fiche de style…');
  try {
    const textes = cochees().map((c) => limiter(session.mails[Number(c.value)].texte, 4000).texte);
    const { fiche } = await creerFiche(await lireReglages(), session.boite.id, { stats: session.stats, textes });
    // Enregistrée tout de suite : le résultat payé n'est jamais perdu.
    const ancienne = (await lireReglages()).boites[session.boite.id]?.fiche;
    await modifierBoite(session.boite.id, { fiche, ficheDate: new Date().toISOString(), ...(ancienne ? { fichePrecedente: ancienne } : {}) });
    if (session !== courante) return;
    $('choix').hidden = true;
    dire('etatStyle', '');
    await montrerFiche();
    await afficherBoites();
    dire('etatFiche', 'Fiche créée et enregistrée. Relis-la et corrige-la si besoin.');
  } catch (e) { if (session === courante) { dire('etatStyle', e.message, true); majEnvoi(); } }
});

$('enregistrerFiche').addEventListener('click', enregistrerFiche);
$('fiche').addEventListener('input', () => {
  dire('etatFiche', 'Modification en cours…');
  clearTimeout(minuteur);
  minuteur = setTimeout(enregistrerFiche, 800);
});
$('fichePrecedente').addEventListener('click', async () => {
  try {
    const { fiche, fichePrecedente } = (await lireReglages()).boites[courante.boite.id];
    await modifierBoite(courante.boite.id, { fiche: fichePrecedente, fichePrecedente: fiche });
    await montrerFiche();
    dire('etatFiche', 'Fiche précédente rétablie et enregistrée.');
  } catch (e) { dire('etatFiche', e.message, true); }
});

$('version').textContent = `Version ${messenger.runtime.getManifest().version}`;
const initiaux = await lireReglages();
$('cle').value = initiaux.cle;
$('modele').value = initiaux.modele;
await afficherBoites().catch((e) => dire('etatBoites', `Boîtes illisibles : ${e.message}`, true));
