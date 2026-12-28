import { renderFields, fillForm, readForm } from './form.js';
import { saveApplication } from './storage.js';
import { showToast } from './utils.js';

const form = document.getElementById('form');
renderFields(document.getElementById('fields'));
fillForm(form);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const values = readForm(form);
  if (!values) return;
  const button = event.submitter ?? form.querySelector('[type=submit]');
  button.disabled = true; // prevents double saves
  try {
    await saveApplication(values);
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
