// Stores each tab's job description, and runs auto-fill when an application is sent.
import { extractJob } from './gemini.js';

const session = chrome.storage.session;
const JD_LIFETIME = 3 * 60 * 60 * 1000;

const getSettings = async () => (await chrome.storage.local.get('settings')).settings ?? {};
const read = async (key) => (await session.get(key))[key];

async function rememberJob(tabId, page) {
  if (!(await getSettings()).enabled) return;
  const old = await read(`jd:${tabId}`);
  // An application form that mentions "requirements" must not replace a better description.
  if (old && page.hasForm && page.score < old.score) return;
  await session.set({ [`jd:${tabId}`]: { ...page, savedAt: Date.now() } });
}

/** Writes progress to autofill:<tabId>; the popup watches that key. */
async function autofill(tabId, page, force = false) {
  const key = `autofill:${tabId}`;
  const base = { sourceUrl: page.url, force, startedAt: Date.now() };
  await session.set({ [key]: { ...base, state: 'loading' } });
  try {
    const { apiKey } = await getSettings();
    if (!apiKey) throw new Error('Add your Gemini API key in Auto-fill settings.');
    const data = await extractJob(page, apiKey);
    await session.set({ [key]: { ...base, state: 'done', data } });
  } catch (error) {
    console.warn(error);
    await session.set({ [key]: { ...base, state: 'error', error: error.message } });
  }
}

async function handleSubmission(tab, url) {
  const seenKey = `seen:${url}`;
  if (await read(seenKey)) return; // prompt once per page
  await session.set({ [seenKey]: true, [`detected:${tab.id}`]: url });

  const { enabled } = await getSettings();
  const job = await read(`jd:${tab.id}`);
  const fill = enabled && job && Date.now() - job.savedAt < JD_LIFETIME ? autofill(tab.id, job) : null;

  try {
    if (!tab.active) throw new Error('Tab is in the background');
    await chrome.action.openPopup({ windowId: tab.windowId });
  } catch {
    await chrome.action.setBadgeText({ tabId: tab.id, text: '!' });
  }
  await fill;
}

/** Manual button: use this page, or the remembered description if this page isn't one. */
async function fillFromTab(tabId) {
  const current = await chrome.tabs.sendMessage(tabId, { type: 'read' }, { frameId: 0 }).catch(() => null);
  const stored = await read(`jd:${tabId}`);
  const page = current?.isJob ? current : stored ?? current;
  if (page) return autofill(tabId, page, true);
  await session.set({ [`autofill:${tabId}`]: { state: 'error', startedAt: Date.now(), error: "Can't read this page. Refresh it and try again." } });
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message.type === 'fill') fillFromTab(message.tabId);
  if (!sender.tab) return;
  const { id } = sender.tab;
  if (message.type === 'jd') rememberJob(id, { ...message.page, url: sender.tab.url ?? message.page.url });
  if (message.type === 'submitted') handleSubmission(sender.tab, message.url);
  if (message.type === 'reload') session.remove([`draft:${id}`, `source:${id}`, `detected:${id}`, `autofill:${id}`]);
});

// "Apply" often opens a new tab: carry the job description across.
chrome.tabs.onCreated.addListener(async (tab) => {
  if (!tab.openerTabId) return;
  const job = await read(`jd:${tab.openerTabId}`);
  if (job) await session.set({ [`jd:${tab.id}`]: job });
});

chrome.tabs.onRemoved.addListener((id) =>
  session.remove([`jd:${id}`, `draft:${id}`, `source:${id}`, `detected:${id}`, `autofill:${id}`]));
