messenger.messageDisplayAction.onClicked.addListener(async (onglet) => {
  const affiches = await messenger.messageDisplay.getDisplayedMessages(onglet.id);
  const message = affiches.messages[0];
  if (!message) return;
  await messenger.windows.create({
    url: `/fenetre/redaction.html?id=${message.id}`,
    type: 'popup',
    width: 620,
    height: 760,
  });
});
