// Essai complet dans un Thunderbird sans fenêtre : profil jetable, mails inventés, faux serveur Claude.
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TB = process.env.THUNDERBIRD ?? 'C:/Program Files/Mozilla Thunderbird/thunderbird.exe';
const racine = fileURLToPath(new URL('..', import.meta.url));
const dossier = mkdtempSync(join(tmpdir(), 'essai-tb-'));
const profil = join(dossier, 'profil');
const ext = join(dossier, 'ext');
const courrier = join(profil, 'Mail', 'test.invalid');
const demandes = [];
let finir;
const fini = new Promise((r) => { finir = r; });

const serveur = createServer((req, res) => {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-headers', '*, x-api-key, content-type, anthropic-version, anthropic-dangerous-direct-browser-access');
  if (req.method === 'OPTIONS') return res.end();
  let corps = '';
  req.on('data', (d) => { corps += d; });
  req.on('end', () => {
    const recu = JSON.parse(corps || '{}');
    if (req.url === '/resultat') { res.end('{}'); return finir(recu); }
    demandes.push(recu);
    const champs = recu.output_config.format.schema.properties;
    const sortie = champs.fiche ? { fiche: 'Fiche inventée' }
      : champs.resume ? { resume: 'Résumé inventé', points: ['Point 1'] }
        : { reponse: 'Bonjour Claire,\n\nC\'est <b>corrigé</b>.\nÀ bientôt,\nKévin', a_verifier: ['Vérifier la correction'] };
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(sortie) }] }));
  });
});
await new Promise((r) => serveur.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${serveur.address().port}`;

const jour = (n) => new Date(Date.now() - n * 864e5).toUTCString().replace('GMT', '+0000');
const mail = (de, a, sujet, n, type, corps) => `From - Thu Jan 01 00:00:00 2026\nX-Mozilla-Status: 0001\nX-Mozilla-Status2: 00000000\nMessage-ID: <${Math.random()}@test.invalid>\nDate: ${jour(n)}\nFrom: ${de}\nTo: ${a}\nSubject: ${sujet}\nMIME-Version: 1.0\nContent-Type: ${type}; charset=UTF-8\nContent-Transfer-Encoding: 8bit\n\n${corps}\n\n`;
const claire = 'Claire Martin <claire@exemple.test>';
const moi = 'Kevin <kevin@test.invalid>';
mkdirSync(courrier, { recursive: true });
writeFileSync(join(courrier, 'Inbox'), mail(claire, moi, 'Export', 1, 'text/plain', 'Bonjour, mon export est bloqué. Pouvez-vous regarder ?'));
let envoyes = mail(moi, claire, 'Re: Trop vieux', 500, 'text/plain', 'Bonjour Claire, ce mail a plus d\'un an et ne doit pas servir.');
for (let i = 0; i < 120; i++) {
  envoyes += i % 2
    ? mail(moi, claire, `Re: Sujet ${i}`, 2 + i, 'text/plain', `Bonjour Claire,\n\nVotre demande numéro ${i} est bien prise en compte.\n\nBien à vous\n\nLe 1 mars 2026 à 10:00, Claire Martin a écrit :\n> SECRET CITÉ`)
    : mail(moi, `Paul <paul${i}@exemple.test>`, `Re: Sujet ${i}`, 2 + i, 'text/html', `<html><body><div class="moz-cite-prefix">Le 1 mars, Paul a écrit :</div><blockquote type="cite">SECRET CITÉ</blockquote><p>Bonjour Paul,</p><p>Vous trouverez la réponse ${i} dans votre espace.</p><p>Bien à vous</p></body></html>`);
}
writeFileSync(join(courrier, 'Sent'), envoyes);

const prefs = {
  'mail.accountmanager.accounts': 'account1', 'mail.accountmanager.defaultaccount': 'account1',
  'mail.account.account1.server': 'server1', 'mail.account.account1.identities': 'id1',
  'mail.server.server1.type': 'pop3', 'mail.server.server1.hostname': 'test.invalid', 'mail.server.server1.userName': 'kevin', 'mail.server.server1.name': 'Boîte essai',
  'mail.server.server1.directory': courrier, 'mail.server.server1.login_at_startup': false, 'mail.server.server1.check_new_mail': false,
  'mail.identity.id1.fullName': 'Kevin', 'mail.identity.id1.useremail': 'kevin@test.invalid', 'mail.identity.id1.valid': true,
  'mail.identity.id1.fcc_folder': 'mailbox://kevin@test.invalid/Sent', 'mail.identity.id1.htmlSigText': 'SIGNATURE TEST', 'mail.identity.id1.reply_on_top': 1,
  'extensions.autoDisableScopes': 0, 'extensions.startupScanScopes': 15, 'xpinstall.signatures.required': false,
  'app.update.enabled': false, 'extensions.background.idle.timeout': 120000, 'extensions.logging.enabled': true, 'browser.dom.window.dump.enabled': true, 'devtools.console.stdout.chrome': true, 'devtools.console.stdout.content': true, 'datareporting.policy.dataSubmissionEnabled': false, 'mailnews.start_page.enabled': false, 'mail.provider.suppress_dialog_on_startup': true, 'mail.spotlight.firstRunDone': true, 'mail.shell.checkDefaultClient': false,
};
writeFileSync(join(profil, 'user.js'), Object.entries(prefs).map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join('\n'));

mkdirSync(ext);
for (const f of ['commun.css', 'src', 'fenetre', 'reglages', 'icones']) cpSync(join(racine, f), join(ext, f), { recursive: true });
const manifeste = JSON.parse(readFileSync(join(racine, 'manifest.json'), 'utf8'));
manifeste.background.scripts = ['src/fond.js', 'essai.js'];
manifeste.host_permissions = ['http://127.0.0.1/*'];
manifeste.content_security_policy.extension_pages = manifeste.content_security_policy.extension_pages.replace('https://api.anthropic.com', url);
writeFileSync(join(ext, 'manifest.json'), JSON.stringify(manifeste));
const claude = join(ext, 'src', 'claude.js');
writeFileSync(claude, readFileSync(claude, 'utf8').replace('https://api.anthropic.com/v1', url));
writeFileSync(join(ext, 'essai.js'), `
import { listerBoites } from './src/boites.js';
import { modifierBoite, ecrireReglages, lireReglages } from './src/reglages.js';
const R = { etapes: [] };
const attendre = async (nom, f, ms = 15000) => { const fin = Date.now() + ms; for (;;) { let v; try { v = await f(); } catch (e) { R.derniere = String(e); } if (v) { R.etapes.push(nom); return v; } if (Date.now() > fin) throw new Error('Attente dépassée : ' + nom); await new Promise((r) => setTimeout(r, 100)); } };
const vue = (page) => messenger.extension.getViews().find((v) => v.location.pathname.endsWith(page));
(async () => {
  try {
    const boite = await attendre('boite', async () => (await listerBoites())[0]);
    R.boites = (await listerBoites()).map((b) => b.name);
    const indexer = async (usage) => { // afficher un dossier force Thunderbird à l'indexer
      const [d] = await attendre('dossier ' + usage, async () => { const l = await messenger.folders.query({ accountId: boite.id, specialUse: [usage] }); return l.length && l; });
      const [onglet] = await attendre('onglet mail', async () => { const l = await messenger.mailTabs.query({}); return l.length && l; });
      await attendre('affichage ' + usage, async () => { await messenger.mailTabs.update(onglet.id ?? onglet.tabId, { displayedFolderId: d.id }); return true; });
    };
    await indexer('inbox');
    const msg = await attendre('mail', async () => { const [d] = await messenger.folders.query({ accountId: boite.id, specialUse: ['inbox'] }); return (await messenger.messages.list(d.id)).messages[0]; });
    await indexer('sent');
    await attendre('envoyes', async () => { const [d] = await messenger.folders.query({ accountId: boite.id, specialUse: ['sent'] }); return (await messenger.messages.list(d.id)).messages.length > 50; });
    await ecrireReglages({ cle: 'cle-essai' });
    const ouvrir = () => messenger.windows.create({ url: '/fenetre/redaction.html?id=' + msg.id, type: 'popup' });
    const w1 = await ouvrir();
    await attendre('blocage', () => /pas activée/.test(vue('redaction.html')?.document.getElementById('etat').textContent));
    R.boutonBloque = vue('redaction.html').document.getElementById('rediger').disabled;
    const pagesReglages = async () => (await messenger.tabs.query({})).filter((t) => t.url?.includes('reglages.html'));
    const principale = (await messenger.windows.getAll({ windowTypes: ['normal'] }))[0].id;
    const devant = async () => (await pagesReglages())[0]?.active && (await messenger.windows.get(principale)).focused;
    const cliquer = () => vue('redaction.html').document.getElementById('ouvrirReglages').click();
    cliquer();
    await attendre('bouton reglages', devant);
    await messenger.windows.update(w1.id, { focused: true });
    await attendre('petite fenetre devant', async () => !(await messenger.windows.get(principale)).focused);
    cliquer();
    await attendre('bouton reglages, page deja ouverte', devant);
    R.boutonReglages = (await pagesReglages()).length === 1;
    await messenger.tabs.remove((await pagesReglages())[0].id);
    await attendre('page fermee', () => !vue('reglages.html'));
    await messenger.windows.remove(w1.id);
    await modifierBoite(boite.id, { active: true });
    await messenger.tabs.create({ url: '/reglages/reglages.html' });
    const bouton = await attendre('reglages', () => [...(vue('reglages.html')?.document.querySelectorAll('#boites button') ?? [])].find((b) => b.textContent === 'Apprendre mon style'));
    const S = vue('reglages.html').document;
    bouton.click();
    await attendre('lecture du style', () => !S.getElementById('choix').hidden, 30000);
    R.etatStyle = S.getElementById('etatStyle').textContent; R.stats = S.getElementById('stats').textContent;
    R.echantillon = S.querySelectorAll('#echantillon input').length;
    S.querySelector('#echantillon input').click();
    S.getElementById('envoyerStyle').click();
    await attendre('fiche', () => S.getElementById('fiche').value === 'Fiche inventée');
    const enregistree = async () => (await lireReglages()).boites[boite.id].fiche;
    await attendre('fiche gardee sans clic', async () => (await enregistree()) === 'Fiche inventée');
    await attendre('message de creation', () => /créée et enregistrée/.test(S.getElementById('etatFiche').textContent));
    S.getElementById('fiche').value = 'Fiche corrigée';
    S.getElementById('fiche').dispatchEvent(new (S.defaultView.Event)('input'));
    await attendre('correction gardee seule', async () => (await enregistree()) === 'Fiche corrigée');
    S.getElementById('fiche').value = 'Fiche corrigée 2';
    S.getElementById('enregistrerFiche').click();
    await attendre('message visible', () => /Fiche enregistrée à/.test(S.getElementById('etatFiche').textContent));
    R.fiche = await enregistree();
    await Promise.all([modifierBoite(boite.id, { essaiA: 1 }), modifierBoite(boite.id, { essaiB: 2 })]);
    const apres = (await lireReglages()).boites[boite.id];
    R.simultane = apres.essaiA === 1 && apres.essaiB === 2 && apres.fiche === 'Fiche corrigée 2';
    await ouvrir();
    await attendre('fenetre prete', () => vue('redaction.html')?.document.getElementById('rediger').disabled === false);
    const D = vue('redaction.html').document;
    D.getElementById('resumer').click();
    await attendre('resume', () => D.getElementById('texteResume').textContent === 'Résumé inventé' && !D.getElementById('rediger').disabled);
    D.getElementById('consigne').value = 'corrigé';
    D.getElementById('rediger').click();
    await attendre('proposition', () => D.getElementById('brouillon').value.startsWith('Bonjour Claire') && !D.getElementById('ouvrir').disabled);
    D.getElementById('brouillon').value += ' Ajout main';
    D.querySelector('.retouche').click();
    await attendre('retouche', () => D.getElementById('annuler').hidden === false && !D.getElementById('annuler').disabled);
    D.getElementById('annuler').click();
    R.annule = D.getElementById('brouillon').value.endsWith('Ajout main');
    D.getElementById('ouvrir').click();
    await attendre('redaction', () => /Réponse ouverte/.test(D.getElementById('etat').textContent) || (D.getElementById('etat').classList.contains('erreur') && (() => { throw new Error(D.getElementById('etat').textContent); })()));
    R.verifier = D.getElementById('listeVerifier').textContent;
    const t = (await messenger.tabs.query({})).find((x) => x.type === 'messageCompose');
    const c = await messenger.compose.getComposeDetails(t.id);
    R.reponse = { a: c.to, objet: c.subject, identite: c.identityId, texte: c.isPlainText ? c.plainTextBody : c.body, brut: c.isPlainText };
  } catch (e) { R.erreur = String(e) + ' ' + (e.stack ?? ''); }
  await fetch('${url}/resultat', { method: 'POST', body: JSON.stringify(R) });
})();
`);
mkdirSync(join(profil, 'extensions'));
execFileSync('C:/Windows/System32/tar.exe', ['--format', 'zip', '-cf', join(profil, 'extensions', `${manifeste.browser_specific_settings.gecko.id}.xpi`), '-C', ext, 'manifest.json', 'essai.js', 'commun.css', 'src', 'fenetre', 'reglages', 'icones']);

const tb = spawn(TB, ['--headless', '--no-remote', '--wait-for-browser', '--profile', profil], { stdio: ['ignore', 'pipe', 'pipe'] });
let journal = '';
tb.stdout.on('data', (d) => { journal += d; });
tb.stderr.on('data', (d) => { journal += d; });
const resultat = await Promise.race([fini, new Promise((r) => setTimeout(() => r({ erreur: 'Aucun résultat en 45 s' }), 45000))]);
try { execFileSync('taskkill', ['/PID', String(tb.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* déjà fermé */ }
serveur.close();
serveur.closeAllConnections();
let etatExtension = 'extensions.json absent';
try { etatExtension = JSON.parse(readFileSync(join(profil, 'extensions.json'), 'utf8')).addons.filter((a) => a.id === manifeste.browser_specific_settings.gecko.id).map((a) => ({ active: a.active, userDisabled: a.userDisabled, appDisabled: a.appDisabled })); } catch { /* diagnostic seulement */ }
const envoye = JSON.stringify(demandes);
const fiche = demandes.find((d) => d.output_config.format.schema.properties.fiche);
const redaction = demandes.find((d) => d.output_config.format.schema.properties.reponse);
const controles = {
  'parcours complet': !resultat.erreur,
  'bouton Réglages : page au premier plan, sans doublon': resultat.boutonReglages === true,
  'boîte non activée bloquée': resultat.boutonBloque === true,
  '4 appels au total': demandes.length === 4,
  'fiche enregistrée, message affiché': resultat.fiche === 'Fiche corrigée 2',
  'deux enregistrements simultanés gardés': resultat.simultane === true,
  'retouche transmise avec le brouillon corrigé': (() => { const c = JSON.parse(demandes.at(-1)?.messages[0].content ?? '{}'); return c.retouche === 'Plus court.' && c.brouillon?.endsWith('Ajout main'); })(),
  'retour à la version précédente': resultat.annule === true && /Ajout main/.test(resultat.reponse?.texte),
  '120 réponses lues, vieux mail exclu': /^120 .* sur 120/.test(resultat.etatStyle ?? '') && !envoye.includes('plus d\'un an'),
  '60 proposés, 59 envoyés après décochage': resultat.echantillon === 60 && JSON.parse(fiche?.messages[0].content ?? '{}').mails_envoyes?.length === 59,
  'aucune citation envoyée': !envoye.includes('SECRET'),
  'fiche, consigne et 3 anciennes réponses transmises': (() => { const c = JSON.parse(redaction?.messages[0].content ?? '{}'); return c.fiche_style === 'Fiche corrigée 2' && c.consigne === 'corrigé' && c.anciennes_reponses?.length === 3; })(),
  'réponse au bon destinataire': /claire@exemple\.test/.test(JSON.stringify(resultat.reponse?.a)),
  'texte inséré sans HTML actif': /corrigé/.test(resultat.reponse?.texte) && !/<b>corrigé/.test(resultat.reponse?.texte),
  'citation et signature gardées': /export est bloqué/.test(resultat.reponse?.texte) && /SIGNATURE TEST/.test(resultat.reponse?.texte),
};
for (const [nom, ok] of Object.entries(controles)) console.log(ok ? 'OK    ' : 'ECHEC ', nom);
const echec = Object.values(controles).includes(false);
if (echec || process.argv.includes('--detail')) console.log(JSON.stringify(resultat, null, 1), '\nExtension :', etatExtension, '\n', [...new Set(journal.split('\n'))].join('\n').slice(-2500));
await new Promise((r) => setTimeout(r, 1000));
try { rmSync(dossier, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }); } catch { console.log('Dossier temporaire à supprimer :', dossier); }
process.exit(echec ? 1 : 0);
