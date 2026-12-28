import { getApplications, updateApplication, deleteApplication, onApplicationsChanged } from './storage.js';
import { renderFields, fillForm, readForm } from './form.js';
import { STATUSES, getStats, formatDate, safeUrl, showToast } from './utils.js';

const $ = (id) => document.getElementById(id);
let apps = [];
let editingId = null;

/** Small DOM builder. Uses text nodes, so saved values are never parsed as HTML. */
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(Boolean));
  return node;
}

function renderCard(app) {
  const status = el('select', { ariaLabel: 'Change status' }, ...STATUSES.map((s) => new Option(s)));
  status.value = app.status;
  status.onchange = async () => {
    await updateApplication(app.id, { status: status.value });
    showToast('Status updated');
  };

  const edit = el('button', { textContent: 'Edit' });
  edit.onclick = () => {
    editingId = app.id;
    fillForm($('form'), app);
    $('dialog').showModal();
  };

  const remove = el('button', { textContent: 'Delete', className: 'danger' });
  remove.onclick = async () => {
    if (!confirm(`Delete ${app.role} at ${app.company}?`)) return;
    await deleteApplication(app.id);
    showToast('Application deleted');
  };

  const url = safeUrl(app.url);
  const details = [app.location, app.jobType, app.jobMode, app.salary, `Applied ${formatDate(app.dateApplied)}`];

  return el('li', { className: `card ${app.status.toLowerCase()}` },
    el('div', {},
      el('h2', { textContent: app.role }),
      el('strong', { textContent: app.company }),
      el('div', { className: 'details' }, ...details.filter(Boolean).map((d) => el('span', { textContent: d }))),
      url && el('a', { href: url, target: '_blank', rel: 'noopener noreferrer', textContent: 'Open job link' })),
    el('div', { className: 'actions' }, status, edit, remove));
}

function render() {
  $('stats').replaceChildren(...Object.entries(getStats(apps)).map(([label, count]) =>
    el('div', {}, el('b', { textContent: count }), el('span', { textContent: label }))));

  const query = $('search').value.trim().toLowerCase();
  const wanted = $('filter').value;
  const visible = apps
    .filter((a) => !wanted || a.status === wanted)
    .filter((a) => `${a.role} ${a.company} ${a.location}`.toLowerCase().includes(query))
    .sort((a, b) => b.dateApplied.localeCompare(a.dateApplied) || b.createdAt - a.createdAt);

  $('list').replaceChildren(...visible.map(renderCard));
  $('empty').hidden = visible.length > 0;
  $('empty').textContent = apps.length
    ? 'No applications match your search or filter.'
    : 'No applications yet. Click the Apply Pilot icon in your toolbar to log your first one.';
}

async function load() {
  apps = await getApplications();
  render();
}

renderFields($('fields'));
$('filter').append(...STATUSES.map((s) => new Option(s)));
$('search').oninput = render;
$('filter').onchange = render;
$('cancel').onclick = () => $('dialog').close();
$('form').onsubmit = async (event) => {
  event.preventDefault();
  const values = readForm($('form'));
  if (!values) return;
  await updateApplication(editingId, values);
  $('dialog').close();
  showToast('Changes saved');
};
onApplicationsChanged(load);
load();
