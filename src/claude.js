// Seul fichier qui parle au réseau. Ne journalise ni la clé, ni le contenu.
const API = 'https://api.anthropic.com/v1';

export class ErreurClaude extends Error {}

const entetes = (cle) => ({
  'content-type': 'application/json',
  'x-api-key': cle,
  'anthropic-version': '2026-10-21',
  'anthropic-dangerous-direct-browser-access': 'true',
});

function messageErreur(statut, corps) {
  const detail = String(corps?.error?.message ?? '').slice(0, 200);
  if (/credit balance/i.test(detail)) return 'Plus de crédit API. Recharge dans la console Claude, page Billing.';
  if (statut === 401) return 'Clé API refusée. Vérifie-la dans les réglages du plugin.';
  if (statut === 403) return "Cette clé API n'a pas accès à cette fonction.";
  if (statut === 413) return 'Mail trop long pour être envoyé.';
  if (statut === 429) return 'Limite atteinte (débit ou plafond de dépense). Réessaie plus tard.';
  if (statut >= 500) return 'Claude est indisponible ou surchargé. Réessaie dans un moment.';
  return `Demande refusée par l'API (${statut}). ${detail}`.trim();
}

async function appeler(chemin, options, fetchImpl, delai) {
  let reponse;
  let corps;
  try {
    reponse = await fetchImpl(`${API}${chemin}`, { ...options, signal: AbortSignal.timeout(delai) });
    corps = await reponse.json().catch(() => null);
  } catch (e) {
    if (e?.name === 'TimeoutError') throw new ErreurClaude("Claude n'a pas répondu à temps. Réessaie.");
    throw new ErreurClaude("Connexion à Claude impossible. Vérifie Internet et l'autorisation d'accès dans les réglages du plugin.");
  }
  if (!reponse.ok) throw new ErreurClaude(messageErreur(reponse.status, corps));
  return corps;
}

export async function demander({ cle, modele, systeme, contenu, schema, effort = 'medium' }, fetchImpl = (...a) => fetch(...a)) {
  if (!cle) throw new ErreurClaude('Aucune clé API. Ajoute-la dans les réglages du plugin.');
  const corps = await appeler('/messages', {
    method: 'POST',
    headers: entetes(cle),
    body: JSON.stringify({
      model: modele,
      max_tokens: 16000,
      system: systeme,
      messages: [{ role: 'user', content: contenu }],
      output_config: { effort, format: { type: 'json_schema', schema } },
    }),
  }, fetchImpl, 180000);
  if (corps?.stop_reason === 'refusal') throw new ErreurClaude('Claude a refusé de traiter ce mail.');
  if (corps?.stop_reason === 'max_tokens') throw new ErreurClaude('Réponse de Claude coupée car trop longue. Réessaie avec une consigne plus précise.');
  const texte = corps?.content?.findLast((b) => b.type === 'text')?.text;
  if (corps?.stop_reason !== 'end_turn' || !texte) throw new ErreurClaude('Réponse de Claude inutilisable. Réessaie.');
  try {
    return JSON.parse(texte);
  } catch {
    throw new ErreurClaude('Réponse de Claude illisible. Réessaie.');
  }
}

/** Vérifie la clé avec un appel gratuit, sans envoyer de mail. */
export async function testerCle(cle, fetchImpl = (...a) => fetch(...a)) {
  if (!cle) throw new ErreurClaude('Aucune clé API saisie.');
  await appeler('/models?limit=1', { headers: entetes(cle) }, fetchImpl, 20000);
}
