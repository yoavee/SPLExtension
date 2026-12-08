// @ts-check

/**
 * Every value that may change lives here. Managed policy (chrome.storage.managed,
 * pushed by IT or set locally with scripts/set-dev-policy.ps1) overrides these
 * defaults key by key. Keep this list in sync with schema.json.
 *
 * @typedef {Object} ExtensionConfig
 * @property {string} destinationUrl       Server endpoint the input is POSTed to.
 * @property {string} targetSiteUrlPattern URLPattern the active tab must match.
 * @property {string} targetSelector       CSS selector of the field to inject into.
 * @property {string} responseValuePath    Dot path to the value in the JSON response.
 * @property {'replace' | 'append'} injectMode
 * @property {number} requestTimeoutMs
 * @property {number} fieldWaitTimeoutMs
 * @property {'none'} authType             Add new types here and in lib/request.js.
 */

/** @type {Readonly<ExtensionConfig>} */
export const DEFAULTS = Object.freeze({
  destinationUrl: 'https://jsonplaceholder.typicode.com/posts',
  targetSiteUrlPattern: 'http://localhost:8080/*',
  targetSelector: '#target',
  responseValuePath: 'title',
  injectMode: 'replace',
  requestTimeoutMs: 5000,
  fieldWaitTimeoutMs: 2000,
  authType: 'none',
});

/**
 * @typedef {Object} LoadedConfig
 * @property {ExtensionConfig} config
 * @property {'managed' | 'defaults'} source  'managed' if at least one key came from policy.
 * @property {string[]} managedKeys           Keys whose value came from policy.
 */

/**
 * Reads managed policy and merges it over DEFAULTS. Policy values whose type
 * doesn't match the default's type are ignored with a warning.
 * @returns {Promise<LoadedConfig>}
 */
export async function loadConfig() {
  /** @type {Record<string, unknown>} */
  let managed = {};
  try {
    managed = await chrome.storage.managed.get(null);
  } catch (err) {
    console.warn('[SPL Extension] Could not read managed storage, using defaults.', err);
  }

  /** @type {Record<string, unknown>} */
  const config = { ...DEFAULTS };
  /** @type {string[]} */
  const managedKeys = [];

  for (const [key, value] of Object.entries(managed)) {
    if (!(key in DEFAULTS)) continue;
    const expected = typeof DEFAULTS[/** @type {keyof ExtensionConfig} */ (key)];
    if (typeof value !== expected) {
      console.warn(`[SPL Extension] Ignoring managed "${key}": expected ${expected}, got ${typeof value}.`);
      continue;
    }
    config[key] = value;
    managedKeys.push(key);
  }

  return {
    config: /** @type {ExtensionConfig} */ (config),
    source: managedKeys.length > 0 ? 'managed' : 'defaults',
    managedKeys,
  };
}
