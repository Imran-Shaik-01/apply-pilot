export const JOB_TYPES = ['Full-time', 'Part-time', 'Internship', 'Contract', 'Freelance'];
export const JOB_MODES = ['On-site', 'Remote', 'Hybrid'];
export const STATUSES = ['Applied', 'Interview', 'Offer', 'Rejected'];

/** Local date as YYYY-MM-DD (toISOString would use UTC and can be a day off). */
export function toISODate(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function formatDate(iso) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Counts by date applied. Weeks start Monday; future dates are not counted. */
export function getStats(apps) {
  const now = new Date();
  const today = toISODate(now);
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const since = (start) => apps.filter((a) => a.dateApplied >= start && a.dateApplied <= today).length;
  return {
    Today: since(today),
    'This week': since(toISODate(monday)),
    'This month': since(`${today.slice(0, 7)}-01`),
    'This year': since(`${today.slice(0, 4)}-01-01`),
  };
}

/** Returns the URL only if it is http(s), so links can't run scripts. */
export function safeUrl(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

export function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('show'), 2500);
}
