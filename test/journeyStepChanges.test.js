import assert from 'node:assert/strict';
import test from 'node:test';
import { computeJourneyStepChanges } from '../src/journeyStepChanges.js';

test('no latest published: new step with required item → hasChange and willBeForceReOpened', () => {
  const requestedJourney = {
    id: 'j-req',
    steps: [
      {
        id: 's1',
        items: [{ id: 'i1', isCompletionRequired: true }],
      },
    ],
  };

  const rows = computeJourneyStepChanges({
    requestedJourney,
    latestPublishedJourney: null,
  });

  assert.deepEqual(rows, [
    { stepId: 's1', hasChange: true, willBeForceReOpened: true },
  ]);
});

test('no latest published: new step with only optional items → hasChange, no force reopen', () => {
  const requestedJourney = {
    id: 'j-req',
    steps: [
      {
        id: 's1',
        items: [{ id: 'i1', isCompletionRequired: false }],
      },
    ],
  };

  const rows = computeJourneyStepChanges({
    requestedJourney,
    latestPublishedJourney: null,
  });

  assert.deepEqual(rows, [
    { stepId: 's1', hasChange: true, willBeForceReOpened: false },
  ]);
});

test('published exists: new required item → hasChange and willBeForceReOpened', () => {
  const latestPublishedJourney = {
    id: 'j-pub',
    steps: [{ id: 's1', items: [{ id: 'i1', isCompletionRequired: false }] }],
  };
  const requestedJourney = {
    id: 'j-req',
    steps: [
      {
        id: 's1',
        items: [
          { id: 'i1', isCompletionRequired: false },
          { id: 'i2', isCompletionRequired: true },
        ],
      },
    ],
  };

  const rows = computeJourneyStepChanges({
    requestedJourney,
    latestPublishedJourney,
  });

  assert.deepEqual(rows, [
    { stepId: 's1', hasChange: true, willBeForceReOpened: true },
  ]);
});

test('published exists: optional new item only → hasChange, no force reopen', () => {
  const latestPublishedJourney = {
    id: 'j-pub',
    steps: [{ id: 's1', items: [{ id: 'i1' }] }],
  };
  const requestedJourney = {
    id: 'j-req',
    steps: [
      {
        id: 's1',
        items: [{ id: 'i1' }, { id: 'i2', isCompletionRequired: false }],
      },
    ],
  };

  const rows = computeJourneyStepChanges({
    requestedJourney,
    latestPublishedJourney,
  });

  assert.deepEqual(rows, [
    { stepId: 's1', hasChange: true, willBeForceReOpened: false },
  ]);
});

test('item becomes completion required → hasChange and willBeForceReOpened', () => {
  const latestPublishedJourney = {
    id: 'j-pub',
    steps: [{ id: 's1', items: [{ id: 'i1', isCompletionRequired: false }] }],
  };
  const requestedJourney = {
    id: 'j-req',
    steps: [{ id: 's1', items: [{ id: 'i1', isCompletionRequired: true }] }],
  };

  const rows = computeJourneyStepChanges({
    requestedJourney,
    latestPublishedJourney,
  });

  assert.deepEqual(rows, [
    { stepId: 's1', hasChange: true, willBeForceReOpened: true },
  ]);
});

test('removed item → hasChange, no force reopen from removal alone', () => {
  const latestPublishedJourney = {
    id: 'j-pub',
    steps: [
      {
        id: 's1',
        items: [
          { id: 'i1', isCompletionRequired: true },
          { id: 'i2', isCompletionRequired: false },
        ],
      },
    ],
  };
  const requestedJourney = {
    id: 'j-req',
    steps: [{ id: 's1', items: [{ id: 'i1', isCompletionRequired: true }] }],
  };

  const rows = computeJourneyStepChanges({
    requestedJourney,
    latestPublishedJourney,
  });

  assert.deepEqual(rows, [
    { stepId: 's1', hasChange: true, willBeForceReOpened: false },
  ]);
});

test('identical items → no change', () => {
  const latestPublishedJourney = {
    id: 'j-pub',
    steps: [
      {
        id: 's1',
        items: [{ id: 'i1', isCompletionRequired: true, label: 'a' }],
      },
    ],
  };
  const requestedJourney = {
    id: 'j-req',
    steps: [
      {
        id: 's1',
        items: [{ id: 'i1', isCompletionRequired: true, label: 'a' }],
      },
    ],
  };

  const rows = computeJourneyStepChanges({
    requestedJourney,
    latestPublishedJourney,
  });

  assert.deepEqual(rows, [
    { stepId: 's1', hasChange: false, willBeForceReOpened: false },
  ]);
});
