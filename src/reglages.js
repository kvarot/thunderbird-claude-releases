export const MODELES = ['claude-sonnet-5-6', 'claude-opus-5-6', 'claude-haiku-5-5'];
const DEFAUT = { cle: '', modele: MODELES[0], boites: {} };

export async function lireReglages() {
  return { ...DEFAUT, ...(await messenger.storage.local.get(DEFAUT)) };
}

export const ecrireReglages = (valeurs) => messenger.storage.local.set(valeurs);

// Une écriture à la fois : sinon deux changements rapprochés s'effacent l'un l'autre.
let file = Promise.resolve();

export function modifierBoite(id, valeurs) {
  const travail = file.then(async () => {
    const { boites } = await lireReglages();
    boites[id] = { ...boites[id], ...valeurs };
    await ecrireReglages({ boites });
    const relu = (await lireReglages()).boites[id];
    if (Object.entries(valeurs).some(([k, v]) => relu?.[k] !== v)) throw new Error("L'enregistrement a échoué.");
  });
  file = travail.catch(() => {});
  return travail;
}

export const estActive = (reglages, idBoite) => reglages.boites?.[idBoite]?.active === true;

export function exigerActive(reglages, idBoite) {
  if (!estActive(reglages, idBoite)) {
    throw new Error("Cette boîte n'est pas activée pour Claude. Rien n'a été envoyé. Active-la dans les réglages du plugin.");
  }
}
