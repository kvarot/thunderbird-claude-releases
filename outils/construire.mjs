// Fabrique le .xpi (une archive zip) sans dépendance.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const racine = fileURLToPath(new URL('..', import.meta.url));
const { version, browser_specific_settings: { gecko } } = JSON.parse(readFileSync(`${racine}/manifest.json`, 'utf8'));
const sortie = `dist/rediger-avec-claude-${version}.xpi`;
mkdirSync(`${racine}/dist`, { recursive: true });
rmSync(`${racine}/${sortie}`, { force: true });
const tar = process.platform === 'win32' ? 'C:/Windows/System32/tar.exe' : 'bsdtar';
execFileSync(tar, ['--format', 'zip', '-cf', sortie, 'manifest.json', 'commun.css', 'src', 'fenetre', 'reglages', 'icones'], { cwd: racine, stdio: 'inherit' });
// Fichier lu par Thunderbird pour se mettre à jour. L'empreinte bloque un .xpi modifié.
const empreinte = createHash('sha256').update(readFileSync(`${racine}/${sortie}`)).digest('hex');
writeFileSync(`${racine}/dist/updates.json`, `${JSON.stringify({
  addons: {
    [gecko.id]: {
      updates: [{
        version,
        update_link: `https://github.com/kvarot/thunderbird-claude-releases/releases/download/v${version}/rediger-avec-claude-${version}.xpi`,
        update_hash: `sha256:${empreinte}`,
        applications: { gecko: { strict_min_version: gecko.strict_min_version } },
      }],
    },
  },
}, null, 2)}\n`);
console.log(`${racine}${sortie}`);
