// @ts-check
import { loadConfig } from './config.js';
import { sendRequest } from './lib/request.js';
import { injectValue } from './lib/inject.js';
import { SUBMIT_MESSAGE } from './lib/messages.js';

/** @typedef {import('./lib/messages.js').SubmitMessage} SubmitMessage */
/** @typedef {import('./lib/messages.js').SubmitResult} SubmitResult */

const LOG_PREFIX = '[SPL Extension]';

// The popup only sends a message; the work happens here so it survives the
// popup closing (a popup's JavaScript stops as soon as it loses focus).
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || message?.type !== SUBMIT_MESSAGE) return false;
  handleSubmit(/** @type {SubmitMessage} */ (message)).then(sendResponse);
  return true; // Keep the channel open for the async response.
});

/**
 * @param {SubmitMessage} message
 * @returns {Promise<SubmitResult>}
 */
async function handleSubmit({ tabId, input }) {
  try {
    const { config } = await loadConfig();

    await assertTabMatchesSite(tabId, config.targetSiteUrlPattern);
    await assertDestinationPermitted(config.destinationUrl);

    const { json, value } = await sendRequest(input, config);
    console.log(`${LOG_PREFIX} Server response:`, json);
    console.log(`${LOG_PREFIX} Value to inject:`, value);

    const [frame] = await chrome.scripting.executeScript({
      target: { tabId },
      func: injectValue,
      args: [value, json, {
        selector: config.targetSelector,
        mode: config.injectMode,
        waitTimeoutMs: config.fieldWaitTimeoutMs,
      }],
    });

    const result = /** @type {import('./lib/inject.js').InjectResult | undefined} */ (frame?.result);
    if (!result) throw new Error('Injection did not return a result.');
    if (!result.ok) throw new Error(result.error ?? 'Injection failed.');

    console.log(`${LOG_PREFIX} Injected into ${result.fieldKind}.`);
    return { ok: true };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error(`${LOG_PREFIX} ${error}`);
    return { ok: false, error };
  }
}

/**
 * @param {number} tabId
 * @param {string} pattern
 */
async function assertTabMatchesSite(tabId, pattern) {
  const tab = await chrome.tabs.get(tabId);
  // With activeTab, tab.url is only readable after the user opened the popup on that tab.
  if (!tab.url) throw new Error('No access to this tab. Open the popup from the target page.');

  /** @type {{ test(url: string): boolean }} */
  let urlPattern;
  try {
    const URLPatternCtor = /** @type {any} */ (globalThis).URLPattern;
    urlPattern = new URLPatternCtor(pattern);
  } catch {
    throw new Error(`Invalid targetSiteUrlPattern "${pattern}".`);
  }
  if (!urlPattern.test(tab.url)) {
    throw new Error(`This page isn't the target site (${pattern}).`);
  }
}

/** @param {string} destinationUrl */
async function assertDestinationPermitted(destinationUrl) {
  /** @type {URL} */
  let url;
  try {
    url = new URL(destinationUrl);
  } catch {
    throw new Error(`Invalid destinationUrl "${destinationUrl}".`);
  }
  const permitted = await chrome.permissions.contains({ origins: [`${url.origin}/*`] });
  if (!permitted) {
    throw new Error(`Destination ${url.origin} is not allowed by the extension manifest (host_permissions).`);
  }
}
