// Vérifie la mise à jour automatique : une vieille version doit se remplacer seule et garder ses réglages.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TB = process.env.THUNDERBIRD ?? 'C:/Program Files/Mozilla Thunderbird/thunderbird.exe';
const racine = fileURLToPath(new URL('..', import.meta.url));
const dossier = mkdtempSync(join(tmpdir(), 'essai-tb-'));
const profil = join(dossier, 'profil');
mkdirSync(join(profil, 'extensions'), { recursive: true });
const base = JSON.parse(readFileSync(join(racine, 'manifest.json'), 'utf8'));
const { id } = base.browser_specific_settings.gecko;
let finir;
let xpi;
const fini = new Promise((r) => { finir = r; });
const vus = [];
const serveur = createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  vus.push(u.pathname + u.search);
  res.setHeader('access-control-allow-origin', '*');
  if (u.pathname === '/updates.json') {
    res.setHeader('content-type', 'application/json');
    return res.end(JSON.stringify({ addons: { [id]: { updates: [{ version: '9.0.0', update_link: `${url}/n.xpi`, update_hash: `sha256:${createHash('sha256').update(xpi).digest('hex')}` }] } } }));
  }
  if (u.pathname === '/n.xpi') { res.setHeader('content-type', 'application/x-xpinstall'); return res.end(xpi); }
  res.end();
  if (u.pathname === '/lance' && u.searchParams.get('v') === '9.0.0') finir(u.searchParams.get('garde'));
});
await new Promise((r) => serveur.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${serveur.address().port}`;

function fabriquer(version, sortie) {
  const ext = join(dossier, `ext-${version}`);
  mkdirSync(ext);
  for (const f of ['commun.css', 'src', 'fenetre', 'reglages', 'icones']) cpSync(join(racine, f), join(ext, f), { recursive: true });
  const m = structuredClone(base);
  m.version = version;
  m.browser_specific_settings.gecko.update_url = `${url}/updates.json`;
  m.background.scripts = ['src/fond.js', 'essai.js'];
  m.content_security_policy.extension_pages = m.content_security_policy.extension_pages.replace('https://api.anthropic.com', url);
  writeFileSync(join(ext, 'manifest.json'), JSON.stringify(m));
  writeFileSync(join(ext, 'essai.js'), `(async () => {
    const v = messenger.runtime.getManifest().version;
    if (v !== '9.0.0') await messenger.storage.local.set({ garde: 'oui' });
    const { garde } = await messenger.storage.local.get('garde');
    await fetch('${url}/lance?v=' + v + '&garde=' + garde);
  })();`);
  execFileSync('C:/Windows/System32/tar.exe', ['--format', 'zip', '-cf', sortie, '-C', ext, 'manifest.json', 'essai.js', 'commun.css', 'src', 'fenetre', 'reglages', 'icones']);
}
fabriquer('0.0.1', join(profil, 'extensions', `${id}.xpi`));
fabriquer('9.0.0', join(dossier, 'n.xpi'));
xpi = readFileSync(join(dossier, 'n.xpi'));

const prefs = {
  'extensions.autoDisableScopes': 0, 'extensions.startupScanScopes': 15, 'xpinstall.signatures.required': false,
  'extensions.checkUpdateSecurity': false, 'extensions.install.requireSecureOrigin': false,
  'extensions.update.enabled': true, 'extensions.update.autoUpdateDefault': true, 'extensions.update.interval': 5,
  'app.update.timerFirstInterval': 5000, 'app.update.timerMinimumDelay': 5, 'app.update.enabled': false,
  'datareporting.policy.dataSubmissionEnabled': false, 'mailnews.start_page.enabled': false, 'mail.provider.suppress_dialog_on_startup': true, 'mail.shell.checkDefaultClient': false,
};
writeFileSync(join(profil, 'user.js'), Object.entries(prefs).map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join('\n'));
const tb = spawn(TB, ['--headless', '--no-remote', '--profile', profil], { stdio: 'ignore' });
const garde = await Promise.race([fini, new Promise((r) => setTimeout(() => r(null), 55000))]);
try { execFileSync('taskkill', ['/PID', String(tb.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* déjà fermé */ }
serveur.close();
serveur.closeAllConnections();
console.log(garde === 'oui' ? 'OK     mise à jour installée seule, réglages gardés' : `ECHEC  mise à jour. Requêtes vues : ${JSON.stringify(vus)}`);
await new Promise((r) => setTimeout(r, 1000));
try { rmSync(dossier, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }); } catch { console.log('Dossier temporaire à supprimer :', dossier); }
process.exit(garde === 'oui' ? 0 : 1);
