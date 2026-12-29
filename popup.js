import { renderFields, fillForm, readForm } from './form.js';
import { saveApplication } from './storage.js';
import { showToast } from './utils.js';

const $ = (id) => document.getElementById(id);
const form = $('form');
renderFields($('fields'));
fillForm(form);

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const keys = Object.fromEntries(['draft', 'source', 'detected', 'autofill'].map((k) => [k, `${k}:${tab.id}`]));
const session = chrome.storage.session;

const saveDraft = () => session.set({ [keys.draft]: Object.fromEntries(new FormData(form)) });

function setStatus(message, isError = false) {
  $('status').textContent = message;
  $('status').classList.toggle('error', isError);
  $('status').hidden = !message;
}

/** Puts auto-fill progress and results into the form. */
async function applyAutofill(job) {
  if (!job) return;
  const source = (await session.get(keys.source))[keys.source];
  // A different job than the one in the draft: start clean.
  if (job.sourceUrl && source && source !== job.sourceUrl) fillForm(form);
  if (job.sourceUrl) {
    form.elements.url.value = job.sourceUrl;
    await session.set({ [keys.source]: job.sourceUrl });
  }

  const stale = job.state === 'loading' && Date.now() - job.startedAt > 40000;
  $('fill').disabled = job.state === 'loading' && !stale;

  if (job.state === 'loading' && !stale) {
    setStatus('Reading the job description…');
  } else if (job.state === 'done') {
    for (const [name, value] of Object.entries(job.data)) {
      const input = form.elements[name];
      // What you typed wins, unless you pressed the auto-fill button.
      if (job.force || !input.value) input.value = value;
    }
    const found = Object.keys(job.data).length;
    setStatus(found ? 'Filled from the job page. Check the details, then save.' : 'No job details found on that page.');
    await session.remove(keys.autofill);
  } else {
    setStatus(stale ? 'Auto-fill timed out. Try again.' : job.error, true);
    await session.remove(keys.autofill);
  }
  await saveDraft();
}

// Restore this tab's draft, then apply anything that arrived while closed.
const stored = await session.get(Object.values(keys));
if (stored[keys.draft]) fillForm(form, stored[keys.draft]);
await applyAutofill(stored[keys.autofill]);
if (stored[keys.detected]) {
  form.elements.url.value ||= stored[keys.detected];
  await saveDraft();
  await session.remove(keys.detected);
  showToast('Application sent? Log it here.');
}
await chrome.action.setBadgeText({ tabId: tab.id, text: '' });

// Results can also arrive while the popup is open.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'session') applyAutofill(changes[keys.autofill]?.newValue);
});

form.addEventListener('input', saveDraft);
form.addEventListener('change', saveDraft);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const values = readForm(form);
  if (!values) return;
  const button = form.querySelector('[type=submit]');
  button.disabled = true; // prevents double saves
  try {
    await saveApplication(values);
    await session.remove([keys.draft, keys.source]);
    fillForm(form);
    setStatus('');
    showToast('Application saved');
  } catch (error) {
    console.error(error);
    showToast('Could not save. Please try again.');
  } finally {
    button.disabled = false;
  }
});

// Settings are saved as soon as they change.
const { settings = {} } = await chrome.storage.local.get('settings');
$('enabled').checked = Boolean(settings.enabled);
$('key').value = settings.apiKey ?? '';
$('settings').open = !settings.apiKey;
const saveSettings = () =>
  chrome.storage.local.set({ settings: { enabled: $('enabled').checked, apiKey: $('key').value.trim() } });
$('enabled').addEventListener('change', saveSettings);
$('key').addEventListener('input', saveSettings);

$('fill').addEventListener('click', async () => {
  await saveSettings();
  chrome.runtime.sendMessage({ type: 'fill', tabId: tab.id });
});

$('open').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
});
