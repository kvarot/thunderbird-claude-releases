// Statistiques de style et choix de l'échantillon. Tout est calculé sur le PC.

const VOUS = /(?<!\p{L})(?:vous|votre|vos)(?!\p{L})/giu;
const TU = /(?<!\p{L})(?:tu|te|toi|ton|ta|tes)(?!\p{L})/giu;

const lignes = (t) => t.split('\n').map((l) => l.trim()).filter(Boolean);
const compter = (t, re) => (t.match(re) ?? []).length;

/** « Bonjour Claire, » donne « Bonjour [nom], » pour regrouper les formules. */
function formule(ligne) {
  if (!ligne || ligne.length > 60) return null;
  const [premier, ...reste] = ligne.split(' ');
  return [premier, ...reste].join(' ').replace(/(?<=\s)\p{Lu}[\p{L}'’-]+(?:\s\p{Lu}[\p{L}'’-]+)*/gu, '[nom]');
}

function classement(valeurs, max = 6) {
  const nb = new Map();
  for (const v of valeurs) if (v) nb.set(v, (nb.get(v) ?? 0) + 1);
  return [...nb].map(([texte, n]) => ({ texte, nb: n })).sort((a, b) => b.nb - a.nb).slice(0, max);
}

export function statistiques(textes) {
  const longueurs = textes.map((t) => t.split(/\s+/).filter(Boolean).length).sort((a, b) => a - b);
  let tutoiement = 0;
  let vouvoiement = 0;
  for (const t of textes) {
    const tu = compter(t, TU);
    const vous = compter(t, VOUS);
    if (tu > vous) tutoiement++;
    else if (vous > tu) vouvoiement++;
  }
  return {
    total: textes.length,
    motsMediane: longueurs.length ? longueurs[Math.floor(longueurs.length / 2)] : 0,
    ouvertures: classement(textes.map((t) => formule(lignes(t)[0]))),
    clotures: classement(textes.map((t) => { const l = lignes(t); return l.length > 1 ? formule(l.at(-1)) : null; })),
    tutoiement,
    vouvoiement,
  };
}

/** Répartit le choix sur les mois, puis sur les correspondants les moins vus. */
export function echantillon(messages, max = 60) {
  const mois = new Map();
  for (const m of messages) {
    if (m.texte.length < 40) continue;
    const cle = new Date(m.date).toISOString().slice(0, 7);
    if (!mois.has(cle)) mois.set(cle, []);
    mois.get(cle).push(m);
  }
  const piles = [...mois.keys()].sort().reverse().map((k) => mois.get(k));
  const vus = new Map();
  const choisis = [];
  while (choisis.length < max && piles.some((p) => p.length)) {
    for (const pile of piles) {
      if (!pile.length || choisis.length >= max) continue;
      let meilleur = 0;
      pile.forEach((m, i) => {
        if ((vus.get(m.destinataire) ?? 0) < (vus.get(pile[meilleur].destinataire) ?? 0)) meilleur = i;
      });
      const [m] = pile.splice(meilleur, 1);
      vus.set(m.destinataire, (vus.get(m.destinataire) ?? 0) + 1);
      choisis.push(m);
    }
  }
  return choisis;
}
