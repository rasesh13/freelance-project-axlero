
import assert from 'node:assert/strict';
import {
  authLogout,
  clearApiCache,
  completeOAuthSignIn,
  downloadFile,
  exportFinancialsCsv,
  fetchBackendStats,
  fetchOAuthConfig,
  fetchPricingPlans,
  fetchResources,
  getAuthToken,
  getOAuthStartUrl,
  getStoredUser,
  resolveApiBase,
  subscribeNewsletter,
} from './src/api/client.js';
import { compareFiniteNumbers, normalizeProject, normalizeTalent } from './src/utils/marketplaceRecords.js';
import { isPositiveFiniteNumber, isValidEmail, isValidProposalBid } from './src/utils/validation.js';

// API base URL tests
assert.equal(resolveApiBase(), '/api');
assert.equal(
  resolveApiBase('  http://localhost:5000/api/  '),
  'http://localhost:5000/api'
);

// Mock API requests
const calls = [];
let pricingFailuresRemaining = 0;
let nextResponse;

globalThis.fetch = async (url, options) => {
  assert.equal(options.cache, undefined);

  calls.push(url);

  if (url === '/api/pricing' && pricingFailuresRemaining > 0) {
    pricingFailuresRemaining--;

    return {
      ok: false,
      status: 503,
      headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({ error: 'Temporary service unavailable' }),
    };
  }

  if (nextResponse) {
    const response = nextResponse;
    nextResponse = null;
    return response;
  }

  return {
    ok: true,
    headers: { get: () => 'application/json' },
    text: async () => JSON.stringify([{ id: calls.length }]),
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

// Empty response bodies are valid and can be cached.
clearApiCache();
nextResponse = {
  ok: true,
  headers: { get: () => 'application/json' },
  text: async () => '',
};
assert.equal(await fetchPricingPlans(), null);
assert.equal(await fetchPricingPlans(), null);
assert.equal(calls.length, 8, 'An empty cached response should not trigger another request');

// Invalid JSON and non-JSON errors remain understandable.
nextResponse = {
  ok: true,
  headers: { get: () => 'application/json' },
  text: async () => '{invalid json',
};
await assert.rejects(fetchBackendStats(), /invalid JSON response/i);

nextResponse = {
  ok: false,
  status: 400,
  headers: { get: () => 'text/plain' },
  text: async () => 'Gateway is restarting',
};
await assert.rejects(fetchBackendStats(), /Gateway is restarting/);

nextResponse = {
  ok: false,
  status: 400,
  headers: { get: () => 'text/plain' },
  text: async () => 'Download service is unavailable',
};
await assert.rejects(downloadFile('file-id'), /Download service is unavailable/);

nextResponse = {
  ok: false,
  status: 400,
  headers: { get: () => 'application/json' },
  text: async () => JSON.stringify({ message: 'Financial export is unavailable' }),
};
await assert.rejects(exportFinancialsCsv(), /Financial export is unavailable/);

// Mutating requests are not retried automatically.
nextResponse = {
  ok: false,
  status: 503,
  headers: { get: () => 'text/plain' },
  text: async () => 'Write temporarily unavailable',
};
const beforeMutation = calls.length;
await assert.rejects(subscribeNewsletter('person@example.com'), /Write temporarily unavailable/);
assert.equal(calls.length, beforeMutation + 1, 'A failed POST must not be retried');

// Cached endpoints do not reuse data across authenticated sessions.
globalThis.localStorage = {
  getItem: (key) => key === 'wv_auth_token' ? 'test-token' : null,
  setItem: () => {},
  removeItem: () => {},
};
clearApiCache();
const beforeAuthenticatedCache = calls.length;
await fetchPricingPlans();
await fetchPricingPlans();
assert.equal(calls.length, beforeAuthenticatedCache + 2, 'Authenticated GET responses should not be cached');
delete globalThis.localStorage;

assert.equal(getOAuthStartUrl('google', 'freelancer'), '/api/auth/oauth/google/start?role=freelancer');
assert.throws(() => getOAuthStartUrl('unknown'), /valid sign-in provider/);
const socialConfig = await fetchOAuthConfig();
assert(Array.isArray(socialConfig));
const socialStorage = new Map();
globalThis.localStorage = {
  getItem: (key) => socialStorage.get(key) || null,
  setItem: (key, value) => socialStorage.set(key, value),
  removeItem: (key) => socialStorage.delete(key),
};
nextResponse = {
  ok: true,
  headers: { get: () => 'application/json' },
  text: async () => JSON.stringify({ token: 'social-jwt', user: { id: 'social-user', role: 'freelancer' } }),
};
await completeOAuthSignIn('one-time-code');
assert.equal(getAuthToken(), 'social-jwt');
assert.equal(getStoredUser().id, 'social-user');
authLogout();
delete globalThis.localStorage;

// A new visitor after logout should receive fresh public marketplace data.
clearApiCache();
const beforeLogout = calls.length;
await fetchPricingPlans();
authLogout();
await fetchPricingPlans();
assert.equal(calls.length, beforeLogout + 2, 'Logout should invalidate the public API cache');

// Incomplete marketplace records are safe to search and render.
assert.deepEqual(normalizeTalent({ skills: [' React ', null, 2], hourlyRate: 'not-a-rate' }), {
  skills: ['React'],
  hourlyRate: null,
  name: 'Freelancer',
  title: 'Independent Professional',
  location: 'Location not specified',
  rating: null,
  reviewsCount: 0,
  category: '',
  experienceLevel: '',
  experience: '',
  avatar: '',
  portfolio: [],
  workHistory: [],
  reviews: [],
  badges: [],
  verified: false,
  available: false,
});
assert.equal(normalizeTalent(null), null);
assert.equal(normalizeTalent({ rating: 6 }).rating, null);
assert.equal(normalizeTalent({ rating: -1 }).rating, null);
assert.equal(normalizeTalent({ rating: 4.5 }).rating, 4.5);
assert.equal(normalizeTalent({ hourlyRate: -20 }).hourlyRate, null);
assert.equal(normalizeTalent({ hourlyRate: 0 }).hourlyRate, 0);
assert.deepEqual(normalizeTalent({ skills: ['React', ' react ', 'SQL'] }).skills, ['React', 'SQL']);
assert.deepEqual(normalizeProject({ skills: ['Design', 'design'] }).skills, ['Design']);
assert.equal(normalizeProject({ budgetMin: -100 }).budgetMin, null);
assert.equal(normalizeProject({ budgetMin: 0 }).budgetMin, 0);
assert.equal(normalizeProject({ budgetMax: -50 }).budgetMax, null);
assert.equal(normalizeProject({ budgetMax: 500 }).budgetMax, 500);
assert.equal(normalizeProject({ budgetMin: 500, budgetMax: 100 }).budgetMax, null);
assert.equal(normalizeProject({ budgetMin: 100, budgetMax: 500 }).budgetMax, 500);
assert.equal(normalizeProject({ clientRating: 7 }).clientRating, null);
assert.equal(normalizeProject({ clientRating: 4.8 }).clientRating, 4.8);
assert.equal(normalizeProject({ budget: '  ' }).budget, 'Budget not specified');
assert.equal(normalizeProject({ budgetType: '  ' }).budgetType, 'Not specified');
assert.equal(normalizeProject({ client: '  ' }).client, 'Client not specified');
const falseTalentFlags = normalizeTalent({ verified: 'false', available: ' FALSE ' });
assert.equal(falseTalentFlags.verified, false);
assert.equal(falseTalentFlags.available, false);
const trueTalentFlags = normalizeTalent({ verified: ' TRUE ', available: true });
assert.equal(trueTalentFlags.verified, true);
assert.equal(trueTalentFlags.available, true);
assert.equal(normalizeTalent({ verified: 'unknown' }).verified, false);
assert.equal(normalizeTalent({ available: 'yes' }).available, false);
assert.equal(normalizeTalent({ verified: 1, available: 0 }).verified, true);
assert.equal(normalizeTalent({ verified: 1, available: 0 }).available, false);
assert.equal(normalizeTalent({ verified: false, available: true }).verified, false);
assert.equal(normalizeTalent({ verified: false, available: true }).available, true);
assert.equal(normalizeTalent({ verified: '1', available: '0' }).verified, true);
assert.equal(normalizeTalent({ verified: '1', available: '0' }).available, false);
assert.equal(normalizeTalent({ reviewsCount: -1 }).reviewsCount, 0);
assert.equal(normalizeTalent({ reviewsCount: 'invalid' }).reviewsCount, 0);
assert.equal(normalizeTalent({ reviewsCount: 'Infinity' }).reviewsCount, 0);
assert.equal(normalizeTalent({ reviewsCount: '2.5' }).reviewsCount, 2);
assert.equal(normalizeTalent({ reviewsCount: '1e30' }).reviewsCount, 0);

const sortTalents = [
  normalizeTalent({ id: 'missing', rating: null, hourlyRate: 'not-a-rate' }),
  normalizeTalent({ id: 'low', rating: 4.1, hourlyRate: 20 }),
  normalizeTalent({ id: 'high', rating: 4.9, hourlyRate: 80 }),
];
assert.deepEqual(
  [...sortTalents].sort((a, b) => compareFiniteNumbers(a.rating, b.rating, 'desc')).map(({ id }) => id),
  ['high', 'low', 'missing'],
);
assert.deepEqual(
  [...sortTalents].sort((a, b) => compareFiniteNumbers(a.hourlyRate, b.hourlyRate)).map(({ id }) => id),
  ['low', 'high', 'missing'],
);
assert.deepEqual(
  [...sortTalents].sort((a, b) => compareFiniteNumbers(a.hourlyRate, b.hourlyRate, 'desc')).map(({ id }) => id),
  ['high', 'low', 'missing'],
);
assert.deepEqual(normalizeProject({ skills: [' TypeScript ', {}], budgetMin: 'bad' }), {
  skills: ['TypeScript'],
  budgetMin: null,
  title: 'Untitled project',
  description: '',
  budget: 'Budget not specified',
  budgetMax: null,
  budgetType: 'Not specified',
  duration: '',
  client: 'Client not specified',
  clientRating: null,
  clientId: '',
  category: '',
  type: '',
  createdAt: '',
  status: '',
});
assert.equal(normalizeProject([]), null);

// Submission validation rejects malformed values while accepting normal inputs.
assert.equal(isValidEmail('  person@example.com  '), false);
assert.equal(isValidEmail('person@example.com'), true);
assert.equal(isValidEmail('person@localhost'), false);
assert.equal(isPositiveFiniteNumber('0'), false);
assert.equal(isPositiveFiniteNumber('Infinity'), false);
assert.equal(isPositiveFiniteNumber('125.50'), true);
assert.equal(isValidProposalBid('125.50'), true);
assert.equal(isValidProposalBid('125.5'), true);
assert.equal(isValidProposalBid('125.555'), false);
assert.equal(isValidProposalBid('0'), false);

console.log('Frontend API cache, refresh and retry tests passed');
