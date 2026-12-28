// The only module that touches persistence. Swap this out to add a backend.
const KEY = 'applications';

export async function getApplications() {
  const data = await chrome.storage.local.get(KEY);
  return data[KEY] ?? [];
}

const write = (apps) => chrome.storage.local.set({ [KEY]: apps });

export async function saveApplication(fields) {
  const app = { ...fields, id: crypto.randomUUID(), createdAt: Date.now() };
  await write([...(await getApplications()), app]);
  return app;
}

export async function updateApplication(id, changes) {
  const apps = await getApplications();
  await write(apps.map((a) => (a.id === id ? { ...a, ...changes, id, updatedAt: Date.now() } : a)));
}

export async function deleteApplication(id) {
  await write((await getApplications()).filter((a) => a.id !== id));
}

export function onApplicationsChanged(callback) {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[KEY]) callback();
  });
}
