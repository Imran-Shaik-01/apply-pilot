import { renderFields, fillForm, readForm } from './form.js';
import { saveApplication } from './storage.js';
import { showToast } from './utils.js';

const form = document.getElementById('form');
renderFields(document.getElementById('fields'));
fillForm(form);

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const draftKey = `draft:${tab.id}`;
const detectedKey = `detected:${tab.id}`;

const saveDraft = () =>
  chrome.storage.session.set({ [draftKey]: Object.fromEntries(new FormData(form)) });

// Restore this tab's draft, then handle a detected submission.
const stored = await chrome.storage.session.get([draftKey, detectedKey]);
if (stored[draftKey]) fillForm(form, stored[draftKey]);
if (stored[detectedKey]) {
  form.elements.url.value ||= stored[detectedKey];
  await saveDraft();
  await chrome.storage.session.remove(detectedKey);
  showToast('Application sent? Log it here.');
}
await chrome.action.setBadgeText({ tabId: tab.id, text: '' });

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
    await chrome.storage.session.remove(draftKey);
    fillForm(form);
    showToast('Application saved');
  } catch (error) {
    console.error(error);
    showToast('Could not save. Please try again.');
  } finally {
    button.disabled = false;
  }
});

document.getElementById('open').addEventListener('click', () => {
  chrome.tabs.create({ url: chrome.runtime.getURL('dashboard.html') });
});
