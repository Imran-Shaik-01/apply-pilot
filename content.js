// Runs on web pages: reports refreshes and "application submitted" messages.
const SUCCESS = /(application (has been |was |is )?(successfully )?(submitted|sent|received)|thank(s| you) for (applying|your application)|successfully (applied|submitted your application)|you(['’]ve| have) (successfully )?applied|^successfully submitted[.!]?$)/i;

let reported = false;
let timer = null;

function send(message) {
  // After the extension is reloaded, old page scripts lose their connection.
  if (chrome.runtime?.id) chrome.runtime.sendMessage(message).catch(() => {});
}

function check() {
  timer = null;
  // Only short visible lines count, so long job descriptions don't trigger it.
  const found = (document.body?.innerText ?? '')
    .split('\n')
    .some((line) => line.trim().length < 150 && SUCCESS.test(line.trim()));
  if (found && !reported) send({ type: 'submitted', url: location.href });
  reported = found;
}

if (window === window.top && performance.getEntriesByType('navigation')[0]?.type === 'reload') {
  send({ type: 'reload' });
}

new MutationObserver(() => {
  timer ??= setTimeout(check, 1000);
}).observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true });

check();
