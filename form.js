// One field definition shared by the popup and the dashboard's edit dialog.
import { JOB_TYPES, JOB_MODES, STATUSES, toISODate, safeUrl } from './utils.js';

const FIELDS = [
  { name: 'role', label: 'Role', required: true },
  { name: 'company', label: 'Company name', required: true },
  { name: 'location', label: 'Location' },
  { name: 'url', label: 'Job portal or status link', type: 'url' },
  { name: 'jobType', label: 'Job type', options: ['', ...JOB_TYPES], half: true },
  { name: 'jobMode', label: 'Job mode', options: ['', ...JOB_MODES], half: true },
  { name: 'salary', label: 'Salary', placeholder: '8-10 LPA or $100k', half: true },
  { name: 'status', label: 'Status', options: STATUSES, half: true },
  { name: 'dateApplied', label: 'Date applied', type: 'date', required: true },
];

export function renderFields(container) {
  for (const f of FIELDS) {
    const label = document.createElement('label');
    label.textContent = f.label + (f.required ? ' *' : '');
    if (f.half) label.className = 'half';
    const input = document.createElement(f.options ? 'select' : 'input');
    input.name = f.name;
    input.required = Boolean(f.required);
    if (f.options) input.append(...f.options.map((o) => new Option(o || 'Not specified', o)));
    else input.type = f.type ?? 'text';
    if (f.placeholder) input.placeholder = f.placeholder;
    label.append(input);
    container.append(label);
  }
}

/** Fills the form from an application, or with defaults when none is given. */
export function fillForm(form, app) {
  form.reset();
  if (!app) {
    form.elements.dateApplied.value = toISODate();
    return;
  }
  for (const { name } of FIELDS) form.elements[name].value = app[name] ?? '';
}

/** Returns trimmed values, or null after showing the browser's validation message. */
export function readForm(form) {
  const values = {};
  for (const { name } of FIELDS) {
    const input = form.elements[name];
    input.value = input.value.trim();
    input.setCustomValidity('');
    if (name === 'url' && input.value && !safeUrl(input.value)) {
      input.setCustomValidity('Enter a link starting with http:// or https://');
    }
    values[name] = input.value;
  }
  return form.reportValidity() ? values : null;
}
