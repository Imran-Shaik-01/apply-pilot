// Opens the popup on detected submissions and cleans up per-tab drafts.
const clearTab = (tabId) => chrome.storage.session.remove([`draft:${tabId}`, `detected:${tabId}`]);

async function handleSubmission(tab, url) {
  const seenKey = `seen:${url}`;
  if ((await chrome.storage.session.get(seenKey))[seenKey]) return; // prompt once per page
  await chrome.storage.session.set({ [seenKey]: true, [`detected:${tab.id}`]: url });

  try {
    if (!tab.active) throw new Error('Tab is in the background');
    await chrome.action.openPopup({ windowId: tab.windowId });
  } catch {
    await chrome.action.setBadgeText({ tabId: tab.id, text: '!' });
  }
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (!sender.tab) return;
  if (message.type === 'reload') clearTab(sender.tab.id);
  if (message.type === 'submitted') handleSubmission(sender.tab, message.url);
});

chrome.tabs.onRemoved.addListener(clearTab);
