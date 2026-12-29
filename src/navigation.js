// runtime.openOptionsPage ouvre l'onglet sans amener la fenêtre principale au premier plan :
// depuis une petite fenêtre, la page reste cachée derrière.
export async function ouvrirReglages() {
  const url = messenger.runtime.getURL('reglages/reglages.html');
  const existant = (await messenger.tabs.query({})).find((t) => t.url?.startsWith(url));
  let onglet;
  if (existant) {
    onglet = await messenger.tabs.update(existant.id, { active: true });
  } else {
    const [principale] = await messenger.windows.getAll({ windowTypes: ['normal'] });
    if (!principale) return messenger.windows.create({ url, type: 'popup', width: 940, height: 860 });
    onglet = await messenger.tabs.create({ url, windowId: principale.id, active: true });
  }
  return messenger.windows.update((onglet ?? existant).windowId, { focused: true });
}
