// @ts-check
import { loadConfig } from '../config.js';
import { SUBMIT_MESSAGE } from '../lib/messages.js';

/** @typedef {import('../lib/messages.js').SubmitResult} SubmitResult */

const CLOSE_DELAY_MS = 1000;

const form = /** @type {HTMLFormElement} */ (document.getElementById('form'));
const input = /** @type {HTMLTextAreaElement} */ (document.getElementById('input'));
const button = /** @type {HTMLButtonElement} */ (document.getElementById('submit'));
const status = /** @type {HTMLParagraphElement} */ (document.getElementById('status'));
const configSource = /** @type {HTMLSpanElement} */ (document.getElementById('config-source'));

let busy = false;

/**
 * @param {string} text
 * @param {'error' | 'success' | ''} [kind]
 */
function showStatus(text, kind = '') {
  status.textContent = text;
  status.className = `status ${kind}`.trim();
}

/** @param {boolean} loading */
function setLoading(loading) {
  busy = loading;
  input.disabled = loading;
  button.disabled = loading;
  button.classList.toggle('loading', loading);
}

async function submit() {
  if (busy) return;
  const text = input.value;
  if (text.trim() === '') {
    showStatus('Please enter some text.', 'error');
    input.focus();
    return;
  }

  setLoading(true);
  showStatus('');
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab?.id === undefined) throw new Error('No active tab.');

    /** @type {SubmitResult} */
    const result = await chrome.runtime.sendMessage({ type: SUBMIT_MESSAGE, tabId: tab.id, input: text });
    if (!result?.ok) throw new Error(result?.error ?? 'Something went wrong.');

    showStatus('Injected ✓', 'success');
    setTimeout(() => window.close(), CLOSE_DELAY_MS);
  } catch (err) {
    showStatus(err instanceof Error ? err.message : String(err), 'error');
    setLoading(false);
    input.focus();
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  submit();
});

input.addEventListener('keydown', (event) => {
  // Enter sends; Shift+Enter adds a new line; Enter while an IME is composing confirms the candidate.
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    submit();
  }
});

input.addEventListener('input', () => {
  if (status.classList.contains('error')) showStatus('');
});

loadConfig().then(({ source, managedKeys }) => {
  configSource.textContent = source === 'managed' ? `Config: managed (${managedKeys.length})` : 'Config: defaults';
  configSource.title = source === 'managed' ? `From policy: ${managedKeys.join(', ')}` : 'Using config.js defaults';
});
