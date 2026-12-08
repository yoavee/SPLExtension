// @ts-check

/**
 * @typedef {Object} InjectOptions
 * @property {string} selector
 * @property {'replace' | 'append'} mode
 * @property {number} waitTimeoutMs
 */

/**
 * @typedef {Object} InjectResult
 * @property {boolean} ok
 * @property {string} [error]
 * @property {string} [fieldKind] What kind of field received the value.
 */

/**
 * Runs INSIDE the web page via chrome.scripting.executeScript (isolated world).
 * Chrome serializes this function's source, so it must be fully self-contained:
 * no imports, no references to anything outside its body.
 *
 * @param {string} value          Text to inject.
 * @param {unknown} serverResponse Full server response, logged to the page console.
 * @param {InjectOptions} options
 * @returns {Promise<InjectResult>}
 */
export async function injectValue(value, serverResponse, options) {
  const LOG_PREFIX = '[SPL Extension]';
  console.log(`${LOG_PREFIX} Server response:`, serverResponse);
  console.log(`${LOG_PREFIX} Value to inject:`, value);

  /** @returns {Promise<Element | null>} */
  const waitForElement = () =>
    new Promise((resolve) => {
      const found = document.querySelector(options.selector);
      if (found || options.waitTimeoutMs <= 0) {
        resolve(found);
        return;
      }
      const observer = new MutationObserver(() => {
        const el = document.querySelector(options.selector);
        if (el) {
          observer.disconnect();
          clearTimeout(timer);
          resolve(el);
        }
      });
      const timer = setTimeout(() => {
        observer.disconnect();
        resolve(document.querySelector(options.selector));
      }, options.waitTimeoutMs);
      observer.observe(document.documentElement, { childList: true, subtree: true });
    });

  /** @param {Element} el @param {string} type */
  const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));

  /**
   * Sets .value through the prototype's native setter. Frameworks such as React
   * override `value` on the element instance to track state; going through the
   * prototype setter makes the change visible to them once `input` fires.
   * @param {HTMLInputElement | HTMLTextAreaElement} el
   * @param {string} newValue
   */
  const setNativeValue = (el, newValue) => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(el, newValue);
    else el.value = newValue;
  };

  /** @param {string} error @returns {InjectResult} */
  const fail = (error) => {
    console.warn(`${LOG_PREFIX} ${error}`);
    return { ok: false, error };
  };

  /** @type {Element | null} */
  let el;
  try {
    el = await waitForElement();
  } catch {
    return fail(`Invalid target selector "${options.selector}".`);
  }
  if (!el) return fail(`Target field not found: "${options.selector}".`);

  const NON_TEXT_INPUTS = ['checkbox', 'radio', 'file', 'button', 'submit', 'reset', 'image'];

  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    if (el instanceof HTMLInputElement && NON_TEXT_INPUTS.includes(el.type)) {
      return fail(`Target is an <input type="${el.type}">, which can't receive text.`);
    }
    if (el.disabled || el.readOnly) return fail('Target field is disabled or read-only.');
    const newValue = options.mode === 'append' ? el.value + value : value;
    el.focus();
    setNativeValue(el, newValue);
    fire(el, 'input');
    fire(el, 'change');
    try {
      el.setSelectionRange(newValue.length, newValue.length);
    } catch {
      // Some input types (e.g. email, number) don't support selection ranges.
    }
    return { ok: true, fieldKind: el instanceof HTMLTextAreaElement ? 'textarea' : `input[type=${el.type}]` };
  }

  if (el instanceof HTMLSelectElement) {
    if (el.disabled) return fail('Target field is disabled.');
    const option = Array.from(el.options).find((o) => o.value === value || o.text.trim() === value.trim());
    if (!option) return fail(`No option in the target <select> matches "${value}".`);
    el.focus();
    el.value = option.value;
    fire(el, 'input');
    fire(el, 'change');
    return { ok: true, fieldKind: 'select' };
  }

  if (el instanceof HTMLElement && el.isContentEditable) {
    el.focus();
    // textContent / text nodes only: never innerHTML, so server output can't inject markup.
    if (options.mode === 'append') el.append(document.createTextNode(value));
    else el.textContent = value;
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }));
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(false);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    return { ok: true, fieldKind: 'contenteditable' };
  }

  return fail(`Target <${el.tagName.toLowerCase()}> is not an editable field.`);
}
