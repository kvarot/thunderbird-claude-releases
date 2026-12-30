// Publie la version du manifest : tests, .xpi, version GitHub, puis updates.json en dernier.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DEPOT = 'kvarot/thunderbird-claude-releases';
const cwd = fileURLToPath(new URL('..', import.meta.url));
const lancer = (cmd, args, options = {}) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['pipe', 'pipe', 'inherit'], ...options });
const { version } = JSON.parse(readFileSync(`${cwd}/manifest.json`, 'utf8'));

if (lancer('git', ['status', '--porcelain']).trim()) throw new Error('Des changements ne sont pas enregistrés dans git.');
lancer('git', ['push', 'origin', 'main']);
lancer('node', ['--test', 'tests/plugin.test.mjs']);
lancer('node', ['outils/essai-thunderbird.mjs']);
lancer('node', ['outils/construire.mjs']);
lancer('gh', ['release', 'create', `v${version}`, `dist/rediger-avec-claude-${version}.xpi`, '--repo', DEPOT, '--title', `Version ${version}`, '--notes', `Version ${version}`]);

let sha;
try { sha = lancer('gh', ['api', `repos/${DEPOT}/contents/updates.json`, '--jq', '.sha'], { stdio: ['pipe', 'pipe', 'ignore'] }).trim(); } catch { /* premier envoi */ }
const content = readFileSync(`${cwd}/dist/updates.json`).toString('base64');
// Adresse GitHub masquée : sans elle, l'API met la vraie adresse mail dans le commit public.
const auteur = { name: 'kvarot', email: '17753218+kvarot@users.noreply.github.com' };
lancer('gh', ['api', '-X', 'PUT', `repos/${DEPOT}/contents/updates.json`, '--input', '-'], { input: JSON.stringify({ message: `Version ${version}`, content, author: auteur, committer: auteur, ...(sha ? { sha } : {}) }) });
lancer('git', ['pull', '--ff-only', 'origin', 'main']);
console.log(`Version ${version} publiée.`);
