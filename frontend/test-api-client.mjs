
import assert from 'node:assert/strict';
import {
  clearApiCache,
  fetchPricingPlans,
  fetchResources,
  resolveApiBase,
} from './src/api/client.js';

// API base URL tests
assert.equal(resolveApiBase(), '/api');
assert.equal(
  resolveApiBase('  http://localhost:5000/api/  '),
  'http://localhost:5000/api'
);

// Mock API requests
const calls = [];
let pricingFailuresRemaining = 0;

globalThis.fetch = async (url, options) => {
  assert.equal(options.cache, undefined);

  calls.push(url);

  if (url === '/api/pricing' && pricingFailuresRemaining > 0) {
    pricingFailuresRemaining--;

    return {
      ok: false,
      status: 503,
      headers: { get: () => 'application/json' },
      json: async () => ({ error: 'Temporary service unavailable' }),
    };
  }

  return {
    ok: true,
    headers: { get: () => 'application/json' },
    json: async () => [{ id: calls.length }],
  };
};

// Check API caching
clearApiCache();

const firstPricing = await fetchPricingPlans();
const cachedPricing = await fetchPricingPlans();

assert.deepEqual(cachedPricing, firstPricing);
assert.equal(calls.length, 1);

// Check resources API
const resources = await fetchResources();

assert.deepEqual(resources, [{ id: 2 }]);
assert.equal(calls.length, 2);

// Check cache clearing
clearApiCache();

const refreshedPricing = await fetchPricingPlans();

assert.deepEqual(refreshedPricing, [{ id: 3 }]);
assert.equal(calls.length, 3);

// Check failed requests and retry behaviour
clearApiCache();
pricingFailuresRemaining = 3;

await assert.rejects(
  fetchPricingPlans(),
  /Temporary service unavailable/
);

assert.equal(calls.length, 6, 'Failed request should retry twice');

const recoveredPricing = await fetchPricingPlans();

assert.deepEqual(recoveredPricing, [{ id: 7 }]);
assert.equal(
  calls.length,
  7,
  'Failed response should not be cached'
);

console.log('Frontend API cache, refresh and retry tests passed');
