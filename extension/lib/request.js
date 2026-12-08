// @ts-check

/** @typedef {import('../config.js').ExtensionConfig} ExtensionConfig */

/**
 * Returns the auth headers for the configured auth type.
 * To add a type later (e.g. bearer token or API-key header): add it to the
 * `authType` union in config.js and the enum in schema.json, add any keys it
 * needs (e.g. authToken) to both, and add a case here.
 * @param {ExtensionConfig} config
 * @returns {Record<string, string>}
 */
export function buildAuthHeaders(config) {
  switch (config.authType) {
    case 'none':
      return {};
    default:
      throw new Error(`Unsupported authType "${config.authType}".`);
  }
}

/**
 * Builds the HTTP request for the user's input. This is the one place to change
 * when the real server's request format is known.
 * Placeholder format: JSONPlaceholder's POST /posts, which echoes the body back.
 * @param {string} input
 * @param {ExtensionConfig} config
 * @returns {{ url: string, init: RequestInit }}
 */
export function buildRequest(input, config) {
  return {
    url: config.destinationUrl,
    init: {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...buildAuthHeaders(config),
      },
      body: JSON.stringify({ title: input }),
    },
  };
}

/**
 * Extracts the value to inject from the server's JSON response.
 * @param {unknown} json
 * @param {string} path Dot path such as "title", "data.result" or "items.0.text".
 * @returns {string}
 */
export function parseResponse(json, path) {
  /** @type {unknown} */
  let current = json;
  for (const part of path.split('.')) {
    if (current === null || typeof current !== 'object' || !(part in current)) {
      throw new Error(`Response has no value at "${path}".`);
    }
    current = /** @type {Record<string, unknown>} */ (current)[part];
  }
  if (typeof current === 'string') return current;
  if (typeof current === 'number' || typeof current === 'boolean') return String(current);
  throw new Error(`Value at "${path}" is ${current === null ? 'null' : typeof current}, not text.`);
}

/**
 * Sends the input to the server and returns the parsed JSON and the value to inject.
 * @param {string} input
 * @param {ExtensionConfig} config
 * @returns {Promise<{ json: unknown, value: string }>}
 */
export async function sendRequest(input, config) {
  const { url, init } = buildRequest(input, config);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.requestTimeoutMs);

  const timeoutError = () =>
    new Error(`Server did not respond within ${config.requestTimeoutMs / 1000} s.`);

  /** @type {unknown} */
  let json;
  try {
    /** @type {Response} */
    let response;
    try {
      response = await fetch(url, { ...init, signal: controller.signal });
    } catch {
      if (controller.signal.aborted) throw timeoutError();
      throw new Error(`Network error: could not reach ${new URL(url).host}.`);
    }

    if (!response.ok) {
      throw new Error(`Server returned ${response.status} ${response.statusText}`.trim() + '.');
    }

    try {
      json = await response.json();
    } catch {
      if (controller.signal.aborted) throw timeoutError();
      throw new Error('Server response is not valid JSON.');
    }
  } finally {
    clearTimeout(timer);
  }

  return { json, value: parseResponse(json, config.responseValuePath) };
}
