/**
 * Compares the journey identified by the request (`requestedJourney`) with
 * `latestPublishedJourney` and returns per-step flags for JourneyStepItem
 * differences.
 *
 * @param {object} params
 * @param {import('./journeyTypes.js').Journey} params.requestedJourney
 * @param {import('./journeyTypes.js').Journey | null} [params.latestPublishedJourney]
 * @returns {import('./journeyTypes.js').JourneyStepChangeRow[]}
 */
export function computeJourneyStepChanges({ requestedJourney, latestPublishedJourney }) {
  const published = latestPublishedJourney ?? { id: null, steps: [] };
  const publishedStepsById = indexStepsById(published.steps);

  const rows = [];

  for (const step of requestedJourney.steps ?? []) {
    const publishedStep = publishedStepsById.get(step.id);
    const row = diffStepAgainstPublished(step, publishedStep);
    rows.push(row);
  }

  return rows;
}

/**
 * @param {import('./journeyTypes.js').JourneyStep[]} steps
 * @returns {Map<string, import('./journeyTypes.js').JourneyStep>}
 */
function indexStepsById(steps) {
  const map = new Map();
  for (const step of steps ?? []) {
    map.set(step.id, step);
  }
  return map;
}

/**
 * @param {import('./journeyTypes.js').JourneyStep} requestedStep
 * @param {import('./journeyTypes.js').JourneyStep | undefined} publishedStep
 * @returns {import('./journeyTypes.js').JourneyStepChangeRow}
 */
function diffStepAgainstPublished(requestedStep, publishedStep) {
  const requestedItems = requestedStep.items ?? [];
  const publishedItems = publishedStep?.items ?? [];

  const publishedById = indexItemsById(publishedItems);

  let hasChange = false;
  let willBeForceReOpened = false;

  if (!publishedStep) {
    hasChange = requestedItems.length > 0;
    willBeForceReOpened = requestedItems.some(item => item.isCompletionRequired === true);
    return {
      stepId: requestedStep.id,
      hasChange,
      willBeForceReOpened,
    };
  }

  const requestedById = indexItemsById(requestedItems);

  for (const requestedItem of requestedItems) {
    const prev = publishedById.get(requestedItem.id);
    if (!prev) {
      hasChange = true;
      if (requestedItem.isCompletionRequired === true) {
        willBeForceReOpened = true;
      }
      continue;
    }
    if (!journeyStepItemsEqual(prev, requestedItem)) {
      hasChange = true;
      if (
        prev.isCompletionRequired !== true &&
        requestedItem.isCompletionRequired === true
      ) {
        willBeForceReOpened = true;
      }
    }
  }

  for (const publishedItem of publishedItems) {
    if (!requestedById.has(publishedItem.id)) {
      hasChange = true;
    }
  }

  return {
    stepId: requestedStep.id,
    hasChange,
    willBeForceReOpened,
  };
}

/**
 * @param {import('./journeyTypes.js').JourneyStepItem[]} items
 * @returns {Map<string, import('./journeyTypes.js').JourneyStepItem>}
 */
function indexItemsById(items) {
  const map = new Map();
  for (const item of items ?? []) {
    map.set(item.id, item);
  }
  return map;
}

/**
 * @param {import('./journeyTypes.js').JourneyStepItem} a
 * @param {import('./journeyTypes.js').JourneyStepItem} b
 */
function journeyStepItemsEqual(a, b) {
  return stableSerialize(a) === stableSerialize(b);
}

/**
 * @param {import('./journeyTypes.js').JourneyStepItem} item
 */
function stableSerialize(item) {
  return JSON.stringify(normalizeStepItemForCompare(item));
}

/**
 * @param {import('./journeyTypes.js').JourneyStepItem} item
 * @returns {Record<string, unknown>}
 */
function normalizeStepItemForCompare(item) {
  const keys = Object.keys(item)
    .filter(k => k !== 'id')
    .sort();
  /** @type {Record<string, unknown>} */
  const out = {};
  for (const k of keys) {
    out[k] = item[k];
  }
  return out;
}
