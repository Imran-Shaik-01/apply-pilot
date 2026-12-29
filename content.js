// Runs on web pages: remembers job descriptions and reports submitted applications.
const SUCCESS = /(application (has been |was |is )?(successfully )?(submitted|sent|received)|thank(s| you) for (applying|your application)|successfully (applied|submitted your application)|you(['’]ve| have) (successfully )?applied|^successfully submitted[.!]?$)/i;

// A job description usually has at least two of these.
const JD_SIGNS = [/responsibilities/i, /qualifications/i, /requirements/i, /job description/i,
  /about (the|this) (role|job|position|team|opportunity)/i, /what you(['’]ll| will) (do|bring|need)/i,
  /who you are|what we(['’]re| are) looking for/i, /(required|preferred|key) skills|skills (required|and experience)/i];

let reported = false;
let lastSent = '';
let timer = null;

function send(message) {
  // After the extension is reloaded, old page scripts lose their connection.
  if (chrome.runtime?.id) chrome.runtime.sendMessage(message).catch(() => {});
}

function readPage() {
  const body = document.body?.innerText ?? '';
  // Structured job data, which many job sites embed for search engines.
  const structured = [...document.querySelectorAll('script[type="application/ld+json"]')]
    .map((s) => s.textContent).filter((t) => t.includes('JobPosting')).join('\n');
  const score = JD_SIGNS.filter((sign) => sign.test(body)).length + (structured ? 5 : 0);
  return {
    url: location.href,
    title: document.title,
    text: `${structured.slice(0, 6000)}\n${body}`.slice(0, 20000),
    score,
    hasForm: document.querySelectorAll('input:not([type=hidden]), textarea').length >= 5,
    isJob: score >= 2 && body.length > 600,
  };
}

function check() {
  timer = null;
  const body = document.body?.innerText ?? '';
  // Only short lines count, so long job descriptions don't trigger it.
  const found = body.split('\n').some((line) => line.trim().length < 150 && SUCCESS.test(line.trim()));
  if (found) {
    if (!reported) send({ type: 'submitted', url: location.href });
  } else {
    const page = readPage();
    if (page.isJob && page.text !== lastSent) {
      lastSent = page.text;
      send({ type: 'jd', page });
    }
  }
  reported = found;
}

// The popup's "Auto-fill from this page" button asks the top frame for its text.
chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message.type === 'read' && window === window.top) reply(readPage());
});

if (window === window.top && performance.getEntriesByType('navigation')[0]?.type === 'reload') {
  send({ type: 'reload' });
}

new MutationObserver(() => {
  timer ??= setTimeout(check, 1000);
}).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true });

check();
