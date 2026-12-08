// @ts-check

/** Message the popup sends to the service worker. Shared so both sides agree. */
export const SUBMIT_MESSAGE = 'spl:submit';

/**
 * @typedef {Object} SubmitMessage
 * @property {typeof SUBMIT_MESSAGE} type
 * @property {number} tabId
 * @property {string} input
 */

/**
 * @typedef {Object} SubmitResult
 * @property {boolean} ok
 * @property {string} [error]
 */
