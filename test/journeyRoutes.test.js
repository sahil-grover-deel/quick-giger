import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import request from 'supertest';
import { createJourneyRouter } from '../src/journeyRoutes.js';

function withServiceKey() {
  const prev = process.env.JOURNEY_INTERNAL_SERVICE_KEY;
  process.env.JOURNEY_INTERNAL_SERVICE_KEY = 'test-key';
  return () => {
    if (prev === undefined) {
      delete process.env.JOURNEY_INTERNAL_SERVICE_KEY;
    } else {
      process.env.JOURNEY_INTERNAL_SERVICE_KEY = prev;
    }
  };
}

test('GET journeyStepChanges returns 200 with steps when authorized', async t => {
  const restore = withServiceKey();
  t.after(restore);

  const requested = {
    id: 'j-compare',
    steps: [
      {
        id: 'step-a',
        items: [{ id: 'it-1' }, { id: 'it-2', isCompletionRequired: true }],
      },
    ],
  };
  const latestPublished = {
    id: 'j-published',
    steps: [{ id: 'step-a', items: [{ id: 'it-1' }] }],
  };

  const store = {
    async getJourneyById(id) {
      return id === 'j-compare' ? requested : null;
    },
    async getLatestPublishedJourneyForJourney() {
      return latestPublished;
    },
  };

  const app = express();
  app.use(createJourneyRouter(store));

  const res = await request(app)
    .get('/journey/j-compare/journeyStepChanges')
    .set('x-service-key', 'test-key');

  assert.equal(res.status, 200);
  assert.equal(res.body.journeyId, 'j-compare');
  assert.equal(res.body.latestPublishedJourneyId, 'j-published');
  assert.deepEqual(res.body.steps, [
    { stepId: 'step-a', hasChange: true, willBeForceReOpened: true },
  ]);
});

test('GET journeyStepChanges 404 when journey missing', async t => {
  const restore = withServiceKey();
  t.after(restore);

  const store = {
    async getJourneyById() {
      return null;
    },
    async getLatestPublishedJourneyForJourney() {
      return null;
    },
  };

  const app = express();
  app.use(createJourneyRouter(store));

  const res = await request(app)
    .get('/journey/missing/journeyStepChanges')
    .set('x-service-key', 'test-key');

  assert.equal(res.status, 404);
});

test('GET journeyStepChanges 403 without service key', async t => {
  const restore = withServiceKey();
  t.after(restore);

  const store = {
    async getJourneyById() {
      return { id: 'x', steps: [] };
    },
    async getLatestPublishedJourneyForJourney() {
      return null;
    },
  };

  const app = express();
  app.use(createJourneyRouter(store));

  const res = await request(app).get('/journey/x/journeyStepChanges');

  assert.equal(res.status, 403);
});
