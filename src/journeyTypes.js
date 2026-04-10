/**
 * @typedef {object} JourneyStepItem
 * @property {string} id
 * @property {boolean} [isCompletionRequired]
 * @property {Record<string, unknown>} [extra] - Additional fields are supported on the object; comparison uses all enumerable own keys except `id`.
 */

/**
 * @typedef {object} JourneyStep
 * @property {string} id
 * @property {JourneyStepItem[]} [items]
 */

/**
 * @typedef {object} Journey
 * @property {string} id
 * @property {JourneyStep[]} [steps]
 */

/**
 * @typedef {object} JourneyStepChangeRow
 * @property {string} stepId
 * @property {boolean} hasChange
 * @property {boolean} willBeForceReOpened
 */

export {};
