import assert from 'node:assert/strict';
import test from 'node:test';
import { requiredServicePolicy } from '../src/requiredServicePolicy.js';

function makeRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('403 when key missing or wrong', t => {
  const prev = process.env.JOURNEY_INTERNAL_SERVICE_KEY;
  process.env.JOURNEY_INTERNAL_SERVICE_KEY = 'secret';

  t.after(() => {
    if (prev === undefined) {
      delete process.env.JOURNEY_INTERNAL_SERVICE_KEY;
    } else {
      process.env.JOURNEY_INTERNAL_SERVICE_KEY = prev;
    }
  });

  const res = makeRes();
  let nextCalled = false;
  requiredServicePolicy({ get: () => undefined }, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 403);

  const res2 = makeRes();
  nextCalled = false;
  requiredServicePolicy({ get: () => 'wrong' }, res2, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(res2.statusCode, 403);
});

test('503 when env not set', t => {
  const prev = process.env.JOURNEY_INTERNAL_SERVICE_KEY;
  delete process.env.JOURNEY_INTERNAL_SERVICE_KEY;

  t.after(() => {
    if (prev !== undefined) {
      process.env.JOURNEY_INTERNAL_SERVICE_KEY = prev;
    }
  });

  const res = makeRes();
  let nextCalled = false;
  requiredServicePolicy({ get: () => 'x' }, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 503);
});

test('next when key matches', t => {
  const prev = process.env.JOURNEY_INTERNAL_SERVICE_KEY;
  process.env.JOURNEY_INTERNAL_SERVICE_KEY = 'ok';

  t.after(() => {
    if (prev === undefined) {
      delete process.env.JOURNEY_INTERNAL_SERVICE_KEY;
    } else {
      process.env.JOURNEY_INTERNAL_SERVICE_KEY = prev;
    }
  });

  const res = makeRes();
  let nextCalled = false;
  requiredServicePolicy({ get: () => 'ok' }, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.equal(res.statusCode, 200);
});
