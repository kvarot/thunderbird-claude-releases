// Point de passage obligé : une boîte non activée ne déclenche aucun appel.
import { demander } from './claude.js';
import { demandeResume, demandeRedaction, demandeFiche } from './prompts.js';
import { exigerActive } from './reglages.js';

const lancer = (reglages, idBoite, demande, envoyer) => {
  exigerActive(reglages, idBoite);
  return envoyer({ cle: reglages.cle, modele: reglages.modele, ...demande });
};

export const resumer = async (reglages, idBoite, mail, envoyer = demander) =>
  lancer(reglages, idBoite, demandeResume(mail), envoyer);

export const rediger = async (reglages, idBoite, elements, envoyer = demander) =>
  lancer(reglages, idBoite, demandeRedaction({ ...elements, fiche: reglages.boites?.[idBoite]?.fiche }), envoyer);

export const creerFiche = async (reglages, idBoite, elements, envoyer = demander) =>
  lancer(reglages, idBoite, demandeFiche(elements), envoyer);
