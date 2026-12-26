/**
 * ==============================================================================
 * WORKVERSE PLATFORM — END-TO-END REST API INTEGRATION TEST SUITE
 * ==============================================================================
 * Validates core REST API endpoints, JWT session flows, database sync,
 * project lifecycle, Drag & Drop kanban state, and escrow disbursement logic.
 */

const assert = require('node:assert');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { createHash, randomUUID } = require('node:crypto');

const BASE_URL = process.env.TEST_API_URL || 'http://localhost:5000';

let authToken = null;
let freelancerToken = null;
let clientToken = null;
let currentTestUser = null;
let createdProjectId = null;
let createdKanbanTaskId = null;
let createdFileId = null;
let milestoneContractId = null;
let milestoneSubmissionId = null;
let milestoneFileId = null;
let milestoneSubmissionIds = [];
let milestoneSecondContractId = null;
let unrelatedTestUserId = null;
let secondMilestoneClientId = null;

const results = {
  total: 0,
  passed: 0,
  failed: 0,
  failures: [],
};

function cleanupMilestoneTestRecords() {
  const testDbPath = process.env.WORKVERSE_DB_PATH
    ? path.resolve(process.env.WORKVERSE_DB_PATH)
    : path.resolve(__dirname, 'database.sqlite');
  let cleanupDb;
  try {
    cleanupDb = new DatabaseSync(testDbPath);
    cleanupDb.exec('PRAGMA foreign_keys = ON');
    cleanupDb.exec('BEGIN IMMEDIATE');

    const ids = [...new Set(milestoneSubmissionIds.filter((id) => typeof id === 'string'))];
    for (const submissionId of ids) {
      cleanupDb.prepare('DELETE FROM milestone_reviews WHERE submission_id = ?').run(submissionId);
      cleanupDb.prepare('DELETE FROM milestone_submission_files WHERE submission_id = ?').run(submissionId);
      cleanupDb.prepare('DELETE FROM milestone_submissions WHERE id = ?').run(submissionId);
    }

    if (milestoneFileId) {
      cleanupDb.prepare('DELETE FROM milestone_submission_files WHERE file_id = ?').run(milestoneFileId);
      cleanupDb.prepare('DELETE FROM files WHERE id = ?').run(milestoneFileId);
    }
    if (milestoneSecondContractId) {
      cleanupDb.prepare('DELETE FROM contracts WHERE id = ?').run(milestoneSecondContractId);
    }
    for (const userId of [secondMilestoneClientId, unrelatedTestUserId]) {
      if (!userId) continue;
      cleanupDb.prepare("DELETE FROM notifications WHERE user_id = ?").run(userId);
      cleanupDb.prepare("DELETE FROM audit_logs WHERE user_id = ?").run(userId);
      cleanupDb.prepare("DELETE FROM users WHERE id = ?").run(userId);
    }
    cleanupDb.exec('COMMIT');
  } catch (err) {
    if (cleanupDb) {
      try { cleanupDb.exec('ROLLBACK'); } catch {}
    }
    console.error('Milestone test cleanup failed:', err);
  } finally {
    if (cleanupDb) cleanupDb.close();
  }
}

async function test(name, fn) {
  results.total++;
  process.stdout.write(`  • [TEST ${String(results.total).padStart(2, '0')}] ${name.padEnd(58, '.')} `);
  try {
    await fn();
    results.passed++;
    console.log('\x1b[32mPASSED\x1b[0m');
  } catch (err) {
    results.failed++;
    console.log('\x1b[31mFAILED\x1b[0m');
    results.failures.push({ name, error: err });
  }
}

async function request(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (authToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const contentType = response.headers.get('content-type') || '';
  let data = null;
  if (contentType.includes('application/json')) {
    data = await response.json();
  } else {
    data = await response.text();
  }

  return {
    status: response.status,
    headers: response.headers,
    data,
  };
}

async function withTalentPaginationFixtures(run) {
  const testDbPath = process.env.WORKVERSE_DB_PATH
    ? path.resolve(process.env.WORKVERSE_DB_PATH)
    : path.resolve(__dirname, 'database.sqlite');
  const testDb = new DatabaseSync(testDbPath);
  const ids = [];
  const prefix = `talent-pagination-${randomUUID()}`;
  const fixtures = [
    { suffix: 'alpha', name: 'Pagination Fixture Alpha', rating: 4.8, reviews: 10, rate: 25, location: 'New York, United States', available: 1, verified: 1, category: 'Development' },
    { suffix: 'bravo', name: 'Pagination Fixture Bravo', rating: 5, reviews: 20, rate: 35, location: 'London, UK', available: 0, verified: 1, category: 'Design & Creative' },
    { suffix: 'charlie', name: 'Pagination Fixture Charlie', rating: 4.9, reviews: 30, rate: 50, location: 'Munich, Germany', available: 1, verified: 0, category: 'Data & Analytics' },
    { suffix: 'delta', name: 'Pagination Fixture Delta', rating: 4.8, reviews: 40, rate: 51, location: 'Remote', available: 1, verified: 1, category: 'Marketing' },
    { suffix: 'echo', name: 'Pagination Fixture Echo', rating: 4.95, reviews: 50, rate: 34, location: 'Canada', available: 0, verified: 1, category: 'Development' },
    { suffix: 'foxtrot', name: 'Pagination Fixture Foxtrot', rating: 4.6, reviews: 60, rate: 70, location: 'United States Remote', available: 1, verified: 0, category: 'Design & Creative' },
    { suffix: 'golf', name: 'Pagination Fixture Golf', rating: 4.9, reviews: 70, rate: 45, location: 'Berlin, Germany Remote', available: 0, verified: 1, category: 'Data & Analytics' },
    { suffix: 'hotel', name: 'Pagination Fixture Hotel', rating: 4.2, reviews: 80, rate: 60, location: 'India', available: 1, verified: 1, category: 'Marketing' },
  ];

  try {
    const freelancer = testDb.prepare("SELECT id FROM users WHERE role = 'freelancer' LIMIT 1").get();
    assert(freelancer, 'A freelancer account is required for talent pagination tests');
    const insert = testDb.prepare(`
      INSERT INTO talents (
        id, user_id, name, title, verified, available, rating, reviews_count,
        hourly_rate, location, category, experience_level, skills, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    fixtures.forEach((fixture, index) => {
      const id = `${prefix}-${fixture.suffix}`;
      ids.push(id);
      insert.run(
        id,
        freelancer.id,
        fixture.name,
        `Pagination Directory ${fixture.suffix}`,
        fixture.verified,
        fixture.available,
        fixture.rating,
        fixture.reviews,
        fixture.rate,
        fixture.location,
        fixture.category,
        'Pagination Test',
        JSON.stringify([`${prefix}-skill-${fixture.suffix}`, 'Shared Fixture Skill']),
        `2026-01-01 00:00:${String(index).padStart(2, '0')}`
      );
    });
    return await run({ testDb, prefix, fixtures, ids });
  } finally {
    for (const id of ids) testDb.prepare('DELETE FROM talents WHERE id = ?').run(id);
    testDb.close();
  }
}

function requestPaginatedTalents(filters = {}) {
  const params = new URLSearchParams({ paginate: 'true', ...filters });
  return request(`/api/talents?${params}`);
}

async function runApiTestSuite() {
  console.log('\n======================================================================');
  console.log('🚀 WORKVERSE REST API INTEGRATION SUITE');
  console.log(`🌐 Target Base URL: ${BASE_URL}`);
  console.log(`⏰ Timestamp: ${new Date().toISOString()}`);
  console.log('======================================================================\n');

  // -------------------------------------------------------------------------
  // 1. HEALTH & CORE METADATA
  // -------------------------------------------------------------------------
  console.log('\x1b[36m--- Section 1: Healthcheck & Metadata Endpoints ---\x1b[0m');

  await test('GET /api/health returns 200 and SQLite WAL status', async () => {
    const res = await request('/api/health');
    assert.strictEqual(res.status, 200, `Expected 200, got ${res.status}`);
    assert.strictEqual(res.data.status, 'ok');
    assert(res.data.database.includes('SQLite'), 'Database status should mention SQLite');
    assert.strictEqual(typeof res.data.uptimeSeconds, 'number');
  });

  await test('GET /api/system/metrics returns memory, process & database telemetry', async () => {
    const res = await request('/api/system/metrics');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.status, 'ok');
    assert(res.data.memory.heapUsedMB > 0, 'Heap used should be positive');
    assert.strictEqual(res.data.database.healthy, true);
  });

  await test('GET /api returns service metadata and openapi link', async () => {
    const res = await request('/api');
    assert.strictEqual(res.status, 200);
    assert(res.data.service.includes('Workverse'));
    assert(res.data.openApiUrl.includes('openapi.json'));
  });

  await test('GET / returns 200 and Workverse root welcome payload', async () => {
    const res = await request('/');
    assert.strictEqual(res.status, 200);
    assert(res.data.service.includes('Workverse'));
  });

  await test('GET /api/talents rejects malformed and oversized filters', async () => {
    for (const query of ['search=one&search=two', `search=${'x'.repeat(101)}`, `category=${'x'.repeat(101)}`]) {
      const res = await request(`/api/talents?${query}`);
      assert.strictEqual(res.status, 400, `Expected invalid filter ${query} to be rejected`);
    }
    assert.strictEqual((await request('/api/talents?search=developer')).status, 200);
  });

  await test('GET /api/talents searches skills and tolerates malformed skills JSON', async () => {
    const testDbPath = process.env.WORKVERSE_DB_PATH
      ? path.resolve(process.env.WORKVERSE_DB_PATH)
      : path.resolve(__dirname, 'database.sqlite');
    const testDb = new DatabaseSync(testDbPath);
    const talent = testDb.prepare('SELECT id, skills FROM talents LIMIT 1').get();
    try {
      assert(talent, 'A talent record is required for the malformed-skills test');
      const search = `skills-json-guard-${Date.now()}`;
      testDb.prepare('UPDATE talents SET skills = ? WHERE id = ?').run(JSON.stringify([`${search}-skill`]), talent.id);
      const matching = await request(`/api/talents?search=${encodeURIComponent(search)}`);
      assert.strictEqual(matching.status, 200);
      assert(matching.data.some((row) => row.id === talent.id), 'Valid JSON skills should be searchable');

      testDb.prepare('UPDATE talents SET skills = ? WHERE id = ?').run('{malformed', talent.id);
      const res = await request(`/api/talents?search=${encodeURIComponent(`${search}-malformed`)}`);
      assert.strictEqual(res.status, 200, 'Malformed stored skills must not fail directory searches');
      assert(Array.isArray(res.data));
      assert(!res.data.some((row) => row.id === talent.id), 'Malformed skills should not produce a skill match');
    } finally {
      if (talent) testDb.prepare('UPDATE talents SET skills = ? WHERE id = ?').run(talent.skills, talent.id);
      testDb.close();
    }
  });

  await test('GET /api/talents retains the legacy plain-array response', async () => {
    const res = await request('/api/talents');
    assert.strictEqual(res.status, 200);
    assert(Array.isArray(res.data));
  });

  await test('GET /api/talents paginates with default page size and global metadata', async () => {
    await withTalentPaginationFixtures(async ({ testDb, ids }) => {
      const first = await requestPaginatedTalents({ experience: 'Pagination Test' });
      assert.strictEqual(first.status, 200);
      assert.deepStrictEqual(Object.keys(first.data).sort(), ['categoryCounts', 'pagination', 'stats', 'talents']);
      assert.strictEqual(first.data.pagination.page, 1);
      assert.strictEqual(first.data.pagination.limit, 6);
      assert.strictEqual(first.data.pagination.total, ids.length);
      assert.strictEqual(first.data.pagination.totalPages, 2);
      assert.strictEqual(first.data.pagination.hasNext, true);
      assert.strictEqual(first.data.pagination.hasPrev, false);
      assert.strictEqual(first.data.talents.length, 6);

      const expectedGlobalStats = testDb.prepare(`
        SELECT
          COUNT(*) AS registered,
          SUM(CASE WHEN t.verified THEN 1 ELSE 0 END) AS verified,
          SUM(CASE WHEN t.reviews_count > 0 THEN t.reviews_count ELSE 0 END) AS reviews,
          AVG(CASE WHEN t.reviews_count > 0 THEN t.rating END) AS average_rating
        FROM talents t JOIN users u ON u.id = t.user_id AND u.role = 'freelancer'
      `).get();
      assert.strictEqual(first.data.stats.registeredTalentCount, expectedGlobalStats.registered);
      assert.strictEqual(first.data.stats.verifiedTalentCount, expectedGlobalStats.verified);
      assert.strictEqual(first.data.stats.totalVerifiedReviews, expectedGlobalStats.reviews);
      assert.strictEqual(first.data.stats.averageTalentRating, expectedGlobalStats.average_rating);
      assert(Number.isInteger(first.data.stats.skillSpecializationCount));
      assert.strictEqual(first.data.categoryCounts['All Categories'], expectedGlobalStats.registered);
      assert.strictEqual(first.data.categoryCounts.Development, testDb.prepare(`
        SELECT COUNT(*) AS count FROM talents t JOIN users u ON u.id = t.user_id AND u.role = 'freelancer'
        WHERE t.category = 'Development'
      `).get().count);

      const second = await requestPaginatedTalents({ experience: 'Pagination Test', page: '2' });
      assert.strictEqual(second.data.pagination.page, 2);
      assert.strictEqual(second.data.pagination.limit, 6);
      assert.strictEqual(second.data.pagination.total, ids.length);
      assert.strictEqual(second.data.pagination.totalPages, 2);
      assert.strictEqual(second.data.pagination.hasNext, false);
      assert.strictEqual(second.data.pagination.hasPrev, true);
      assert.strictEqual(second.data.talents.length, 2);
      const firstIds = new Set(first.data.talents.map((talent) => talent.id));
      assert(second.data.talents.every((talent) => !firstIds.has(talent.id)), 'Page 2 must not repeat page 1 records');
    });
  });

  await test('GET /api/talents applies search, category, and experience filters before pagination', async () => {
    await withTalentPaginationFixtures(async ({ prefix, ids }) => {
      const res = await requestPaginatedTalents({
        search: prefix,
        category: 'Development',
        experience: 'Pagination Test',
        limit: '100',
      });
      assert.strictEqual(res.status, 200);
      assert.deepStrictEqual(res.data.talents.map((talent) => talent.id).sort(), [ids[0], ids[4]].sort());
      assert.strictEqual(res.data.pagination.total, 2);
    });
  });

  await test('GET /api/talents applies rate, location, availability, verification, and rating filters', async () => {
    await withTalentPaginationFixtures(async ({ ids }) => {
      const cases = [
        [{ rateRange: '< $35' }, [ids[0], ids[4]]],
        [{ rateRange: '$35 - $50' }, [ids[1], ids[2], ids[6]]],
        [{ rateRange: '> $50' }, [ids[3], ids[5], ids[7]]],
        [{ location: 'United States' }, [ids[0], ids[5]]],
        [{ location: 'Europe' }, [ids[1], ids[2], ids[6]]],
        [{ location: 'Global (Remote)' }, [ids[3], ids[5], ids[6]]],
        [{ availableOnly: 'true' }, [ids[0], ids[2], ids[3], ids[5], ids[7]]],
        [{ verifiedOnly: 'true' }, [ids[0], ids[1], ids[3], ids[4], ids[6], ids[7]]],
        [{ topRatedOnly: 'true' }, [ids[1], ids[2], ids[4], ids[6]]],
      ];
      for (const [filters, expectedIds] of cases) {
        const res = await requestPaginatedTalents({ experience: 'Pagination Test', ...filters });
        assert.strictEqual(res.status, 200);
        assert.deepStrictEqual(res.data.talents.map((talent) => talent.id).sort(), expectedIds.sort());
        assert.strictEqual(res.data.pagination.total, expectedIds.length);
      }
    });
  });

  await test('GET /api/talents supports all four server-side sort modes', async () => {
    await withTalentPaginationFixtures(async ({ ids }) => {
      const cases = [
        ['Top Rated', [ids[1], ids[4], ids[6], ids[2], ids[3], ids[0], ids[5], ids[7]]],
        ['Most Reviews', [ids[7], ids[6], ids[5], ids[4], ids[3], ids[2], ids[1], ids[0]]],
        ['Rate: Low to High', [ids[0], ids[4], ids[1], ids[6], ids[2], ids[3], ids[7], ids[5]]],
        ['Rate: High to Low', [ids[5], ids[7], ids[3], ids[2], ids[6], ids[1], ids[4], ids[0]]],
      ];
      for (const [sortBy, expectedIds] of cases) {
        const res = await requestPaginatedTalents({
          experience: 'Pagination Test',
          sortBy,
          limit: '100',
        });
        assert.strictEqual(res.status, 200);
        assert.deepStrictEqual(res.data.talents.map((talent) => talent.id), expectedIds);
      }
    });
  });

  await test('GET /api/talents rejects malformed, duplicate, and unsupported pagination filters', async () => {
    const invalidQueries = [
      'page=0',
      'page=-1',
      'page=1.5',
      'page=not-a-number',
      'page=9007199254740992',
      'limit=0',
      'limit=101',
      'limit=2.5',
      'availableOnly=yes',
      'verifiedOnly=1',
      'topRatedOnly=TRUE',
      'paginate=1',
      'rateRange=invalid',
      'location=Asia',
      'sortBy=rating-desc',
      'page=1&page=2',
      'rateRange=All&rateRange=All',
      'unsupported=value',
    ];
    for (const query of invalidQueries) {
      const res = await request(`/api/talents?paginate=true&${query}`);
      assert.strictEqual(res.status, 400, `Expected invalid filter ${query} to be rejected`);
    }
  });

  // -------------------------------------------------------------------------
  // 2. AUTHENTICATION & JWT SECURITY
  // -------------------------------------------------------------------------
  console.log('\n\x1b[36m--- Section 2: Authentication & JWT Security ---\x1b[0m');

  await test('POST /api/auth/login rejects invalid credentials with 401', async () => {
    const res = await request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'arjun@workverse.io', password: 'wrongpassword' }),
    });
    assert.strictEqual(res.status, 401);
    assert(res.data.error, 'Should return error description');
  });

  await test('POST /api/auth/login succeeds for seed user and issues JWT', async () => {
    const res = await request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'arjun@workverse.io', password: 'password123' }),
    });
    assert.strictEqual(res.status, 200);
    assert(res.data.token, 'Response must include JWT token');
    assert.strictEqual(res.data.user.email, 'arjun@workverse.io');
    authToken = res.data.token;
    freelancerToken = res.data.token;
    currentTestUser = res.data.user;
  });

  await test('GET /api/auth/me authenticates Bearer token', async () => {
    const res = await request('/api/auth/me');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.user.email, 'arjun@workverse.io');
    assert.strictEqual(res.data.user.id, currentTestUser.id);
  });

  await test('OAuth routes expose provider availability and reject invalid handoffs', async () => {
    const config = await request('/api/auth/oauth/config');
    assert.strictEqual(config.status, 200);
    assert.strictEqual(typeof config.data.google, 'boolean');
    assert.strictEqual(typeof config.data.github, 'boolean');
    const invalidCode = await request('/api/auth/oauth/session', {
      method: 'POST', body: JSON.stringify({ code: 'invalid' }),
    });
    assert.strictEqual(invalidCode.status, 400);
    const invalidCallback = await request('/api/auth/oauth/google/callback?state=wrong&code=unused', { redirect: 'manual' });
    assert.strictEqual(invalidCallback.status, 302);
    assert.match(invalidCallback.headers.get('location'), /oauth_error=invalid_state/);
  });

  await test('OAuth one-time session code cannot be replayed', async () => {
    const oneTimeCode = Buffer.alloc(32, 7).toString('base64url');
    const codeHash = createHash('sha256').update(oneTimeCode).digest('hex');
    const database = new DatabaseSync(path.resolve(process.env.WORKVERSE_DB_PATH || path.join(__dirname, 'database.sqlite')));
    database.prepare('INSERT INTO oauth_sessions (code_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(codeHash, currentTestUser.id, Date.now() + 60000);
    database.close();
    const first = await request('/api/auth/oauth/session', {
      method: 'POST', body: JSON.stringify({ code: oneTimeCode }),
    });
    assert.strictEqual(first.status, 200);
    assert.strictEqual(first.data.user.id, currentTestUser.id);
    assert.strictEqual(typeof first.data.token, 'string');
    const replay = await request('/api/auth/oauth/session', {
      method: 'POST', body: JSON.stringify({ code: oneTimeCode }),
    });
    assert.strictEqual(replay.status, 401);
  });

  await test('PATCH /api/auth/profile rejects oversized public text', async () => {
    const avatarResponse = await request('/api/auth/profile', { method: 'PATCH', body: JSON.stringify({ avatar: `https://example.com/${'a'.repeat(2050)}` }) });
    assert.strictEqual(avatarResponse.status, 400);
    for (const avatar of ['https://', 'https://user:secret@example.com/photo.png', '/api/avatars/fake']) {
      const res = await request('/api/auth/profile', { method: 'PATCH', body: JSON.stringify({ avatar }) });
      assert.strictEqual(res.status, 400);
    }
    for (const field of ['title', 'location', 'about']) {
      const limit = field === 'about' ? 5001 : 121;
      const res = await request('/api/auth/profile', { method: 'PATCH', body: JSON.stringify({ [field]: 'x'.repeat(limit) }) });
      assert.strictEqual(res.status, 400);
    }
  });

  await test('PATCH /api/auth/profile rejects malformed skills', async () => {
    for (const hourlyRate of [null, true, [], '', 'Infinity']) {
      const res = await request('/api/auth/profile', { method: 'PATCH', body: JSON.stringify({ hourlyRate }) });
      assert.strictEqual(res.status, 400);
    }
    for (const skills of [{ node: true }, ['Node.js', { name: 'SQLite' }], Array(31).fill('Node.js')]) {
      const res = await request('/api/auth/profile', { method: 'PATCH', body: JSON.stringify({ skills }) });
      assert.strictEqual(res.status, 400);
    }
  });

  await test('PATCH /api/auth/profile rejects ambiguous availability', async () => {
    for (const available of ['false', 0, null]) {
      const res = await request('/api/auth/profile', { method: 'PATCH', body: JSON.stringify({ available }) });
      assert.strictEqual(res.status, 400);
    }
  });

  await test('PUT /api/settings rejects nonboolean switches', async () => {
    for (const body of [{ autoEscrowRelease: 'false' }, { twoFactorAuth: 1 }]) {
      const res = await request('/api/settings', { method: 'PUT', body: JSON.stringify(body) });
      assert.strictEqual(res.status, 400);
    }
  });

  await test('PUT /api/settings rejects unsupported digest schedules', async () => {
    const rejected = await request('/api/settings', { method: 'PUT', body: JSON.stringify({ emailDigest: 'Hourly' }) });
    assert.strictEqual(rejected.status, 400);
    const accepted = await request('/api/settings', { method: 'PUT', body: JSON.stringify({ emailDigest: 'Weekly' }) });
    assert.strictEqual(accepted.status, 200);
  });

  await test('POST /api/auth/login authenticates client workspace owner', async () => {
    const res = await request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'sarah@cloudscale.ai', password: 'password123', role: 'client' }),
    });
    assert.strictEqual(res.status, 200);
    clientToken = res.data.token;
    authToken = clientToken;
  });

  // -------------------------------------------------------------------------
  // 3. PROJECTS LIFECYCLE & HYDRATION
  // -------------------------------------------------------------------------
  console.log('\n\x1b[36m--- Section 3: Projects Hub & Workspace CRUD ---\x1b[0m');

  await test('GET /api/projects returns populated projects array', async () => {
    const res = await request('/api/projects');
    assert.strictEqual(res.status, 200);
    assert(Array.isArray(res.data), 'Expected array response');
    assert(res.data.length > 0, 'Seed projects should be present');
  });

  await test('GET /api/projects rejects malformed filters', async () => {
    for (const query of ['search=one&search=two', `category=${'x'.repeat(101)}`]) {
      const res = await request(`/api/projects?${query}`);
      assert.strictEqual(res.status, 400);
    }
    assert.strictEqual((await request('/api/projects?search=design')).status, 200);
  });

  await test('GET /api/projects with page and limit returns structured pagination metadata', async () => {
    const res = await request('/api/projects?page=1&limit=3&sortBy=title&sortOrder=asc');
    assert.strictEqual(res.status, 200);
    assert(res.data.projects && Array.isArray(res.data.projects), 'Expected projects array');
    assert.strictEqual(res.data.projects.length, Math.min(3, res.data.pagination.total), 'Should respect limit of 3');
    assert(res.data.pagination && typeof res.data.pagination === 'object');
    assert.strictEqual(res.data.pagination.page, 1);
    assert.strictEqual(res.data.pagination.limit, 3);
    assert(res.data.pagination.total >= 1);
  });

  await test('GET /api/projects rejects invalid page and limit values', async () => {
    for (const query of ['page=-1', 'page=0', 'page=1abc', 'page=10001', 'limit=0', 'limit=101', 'limit=2abc', 'paginate=yes']) {
      const res = await request(`/api/projects?${query}`);
      assert.strictEqual(res.status, 400, `Expected ${query} to be rejected`);
    }
  });

  await test('POST /api/projects creates a new project with valid budget', async () => {
    const newProj = {
      title: 'E2E Automated Sprint Initiative',
      category: 'Web Development',
      description: 'End-to-end integration and smoke verification project.',
      budget: '$4,500',
      budgetType: 'Fixed Price',
      duration: '3 Weeks',
      deadline: '2026-12-15',
      milestones: [{ name: 'Design', percent: 40 }, { name: 'Delivery', percent: 60 }],
    };
    const res = await request('/api/projects', {
      method: 'POST',
      body: JSON.stringify(newProj),
    });
    assert.strictEqual(res.status, 201);
    assert(res.data.project && res.data.project.id);
    assert.strictEqual(res.data.project.title, newProj.title);
    assert.strictEqual(res.data.project.progress, 0);
    assert.deepStrictEqual(res.data.project.milestones, newProj.milestones);
    assert.strictEqual(res.data.project.clientRating, 0);
    createdProjectId = res.data.project.id;
  });

  await test('POST /api/projects rejects invalid creation values', async () => {
    for (const payload of [
      { title: { text: 'Wrong type' }, budget: '$500' },
      { title: 'No budget' },
      { title: 'Bad budget', budget: 'free' },
      { title: 'Negative budget', budget: '-$500' },
      { title: 'Bad deadline', budget: '$500', deadline: 'not-a-date' },
      { title: 'Impossible deadline', budget: '$500', deadline: '2027-02-30' },
      { title: 'Bad skills', budget: '$500', skills: 'React' },
      { title: 'x'.repeat(161), budget: '$500' },
      { title: 'Bad description', budget: '$500', description: { html: 'bad' } },
      { title: 'Bad duration', budget: '$500', duration: 'x'.repeat(101) },
      { title: 'Bad skill item', budget: '$500', skills: [{ name: 'React' }] },
      { title: 'Too many skills', budget: '$500', skills: Array(31).fill('React') },
      { title: 'Bad team member', budget: '$500', team: [{ avatar: '/api/avatar' }] },
      { title: 'Too many team members', budget: '$500', team: Array(21).fill({ name: 'Member' }) },
      { title: 'Bad milestones', budget: '$500', milestones: [{ name: 'Design', percent: 90 }] },
    ]) {
      const res = await request('/api/projects', { method: 'POST', body: JSON.stringify(payload) });
      assert.strictEqual(res.status, 400, `Rejected ${JSON.stringify(payload)}`);
    }
  });

  await test('POST /api/team rejects non-text member names and roles', async () => {
    const email = 'new-member@example.test';
    for (const payload of [
      { email, name: { first: 'Wrong' }, role: 'Engineer' },
      { email, name: 'New Member', role: { title: 'Engineer' } },
      { email, name: 'New Member', role: ' ' },
    ]) {
      const res = await request('/api/team', {
        method: 'POST', body: JSON.stringify({ ...payload, projectId: createdProjectId }),
      });
      assert.strictEqual(res.status, 400);
    }
  });

  await test('GET /api/projects/:id retrieves newly created project', async () => {
    assert(createdProjectId, 'Need createdProjectId');
    const res = await request(`/api/projects/${createdProjectId}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.id, createdProjectId);
    assert.strictEqual(res.data.title, 'E2E Automated Sprint Initiative');
  });

  await test('POST /api/contracts rejects malformed references', async () => {
    for (const refs of [{ freelancerId: { id: currentTestUser.id } }, { freelancerId: currentTestUser.id, projectId: { id: createdProjectId } }]) {
      const res = await request('/api/contracts', { method: 'POST', body: JSON.stringify({ title: 'Contract', budget: 100, ...refs }) });
      assert.strictEqual(res.status, 400);
    }
  });

  await test('POST /api/contracts rejects impossible deadlines', async () => {
    const res = await request('/api/contracts', { method: 'POST', body: JSON.stringify({ title: 'Contract', freelancerId: currentTestUser.id, budget: 100, deadline: '2027-02-30' }) });
    assert.strictEqual(res.status, 400);
  });

    // -------------------------------------------------------------------------
  // PROJECT UPDATE API VALIDATION
  // -------------------------------------------------------------------------

  await test('PATCH /api/projects/:id rejects progress above 100', async () => {
    const res = await request(`/api/projects/${createdProjectId}`, {
      method: 'PATCH',
      body: JSON.stringify({ progress: 150 }),
    });

    assert.strictEqual(res.status, 400);
  });

  await test('PATCH /api/projects/:id rejects negative progress', async () => {
    const res = await request(`/api/projects/${createdProjectId}`, {
      method: 'PATCH',
      body: JSON.stringify({ progress: -20 }),
    });

    assert.strictEqual(res.status, 400);
  });

  await test('PATCH /api/projects/:id rejects invalid status', async () => {
    const unsupported = await request(`/api/projects/${createdProjectId}`, {
      method: 'PATCH', body: JSON.stringify({ progress: 20, ownerId: 'other-user' }),
    });
    assert.strictEqual(unsupported.status, 400);
    const res = await request(`/api/projects/${createdProjectId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'Archived' }),
    });

    assert.strictEqual(res.status, 400);
  });

  await test('PATCH /api/projects/:id rejects invalid budget', async () => {
    const res = await request(`/api/projects/${createdProjectId}`, {
      method: 'PATCH',
      body: JSON.stringify({ budget: '-500' }),
    });

    assert.strictEqual(res.status, 400);
  });

  await test('PATCH /api/projects/:id rejects invalid deadline', async () => {
    const res = await request(`/api/projects/${createdProjectId}`, {
      method: 'PATCH',
      body: JSON.stringify({ deadline: 'not-a-date' }),
    });

    assert.strictEqual(res.status, 400);
  });

  await test('PATCH /api/projects/:id rejects impossible calendar dates', async () => {
    const res = await request(`/api/projects/${createdProjectId}`, { method: 'PATCH', body: JSON.stringify({ deadline: '2027-02-30' }) });
    assert.strictEqual(res.status, 400);
  });

  await test('PATCH /api/projects/:id updates project with valid data', async () => {
    const payload = {
      status: 'In Review',
      progress: 35,
      deadline: '2026-12-20',
      budget: '$5,000',
    };

    const res = await request(`/api/projects/${createdProjectId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.success, true);
    assert.strictEqual(res.data.project.status, payload.status);
    assert.strictEqual(res.data.project.progress, payload.progress);
    assert.strictEqual(res.data.project.deadline, payload.deadline);
    assert.strictEqual(res.data.project.budget, payload.budget);
  });

  await test('PATCH /api/projects/:id revises only valid milestone plans', async () => {
    const path = `/api/projects/${createdProjectId}`;
    const rejected = await request(path, { method: 'PATCH', body: JSON.stringify({ milestones: [{ name: 'Delivery', percent: 80 }] }) });
    assert.strictEqual(rejected.status, 400);
    const milestones = [{ name: 'Build', percent: 75 }, { name: 'Review', percent: 25 }];
    const updated = await request(path, { method: 'PATCH', body: JSON.stringify({ milestones }) });
    assert.strictEqual(updated.status, 200);
    assert.deepStrictEqual((await request(path)).data.milestones, milestones);
  });

  // -------------------------------------------------------------------------
  // 4. KANBAN MILESTONES & DRAG AND DROP SYNC
  // -------------------------------------------------------------------------
  console.log('\n\x1b[36m--- Section 4: Kanban Sprint & DND Synchronization ---\x1b[0m');

  await test('GET /api/kanban returns sprint milestone tasks', async () => {
    const res = await request('/api/kanban');
    assert.strictEqual(res.status, 200);
    assert(Array.isArray(res.data), 'Expected tasks array');
    assert(res.data.length > 0, 'Expected seeded kanban cards');
  });

  await test('POST /api/kanban creates deliverable card with checklist', async () => {
    const taskPayload = {
      title: 'E2E API Test Verification Card',
      project: 'E2E Automated Sprint Initiative',
      projectId: createdProjectId,
      column: 'backlog',
      priority: 'High',
      estimate: '6 hrs',
      subtasks: '0/3 items',
      assigneeName: 'Arjun Mehta',
      assigneeRole: 'Frontend Lead',
      assignee: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80',
    };
    const res = await request('/api/kanban', {
      method: 'POST',
      body: JSON.stringify(taskPayload),
    });
    assert.strictEqual(res.status, 201);
    assert(res.data.task && res.data.task.id);
    assert.strictEqual(res.data.task.title, taskPayload.title);
    assert.strictEqual(res.data.task.subtasks, taskPayload.subtasks, 'Checklist progress should match the submitted task');
    createdKanbanTaskId = res.data.task.id;
  });

  await test('POST /api/kanban rejects invalid task fields', async () => {
    const badColumn = await request('/api/kanban', {
      method: 'POST',
      body: JSON.stringify({ title: 'Invalid column', projectId: createdProjectId, column: 'unknown' }),
    });
    assert.strictEqual(badColumn.status, 400);

    const badChecklist = await request('/api/kanban', {
      method: 'POST',
      body: JSON.stringify({ title: 'Invalid checklist', projectId: createdProjectId, subtasks: { done: 1 } }),
    });
    assert.strictEqual(badChecklist.status, 400);

    const badAssignee = await request('/api/kanban', {
      method: 'POST',
      body: JSON.stringify({ title: 'Invalid assignee', projectId: createdProjectId, assigneeName: { name: 'Wrong' } }),
    });
    assert.strictEqual(badAssignee.status, 400);
  });

  await test('PATCH /api/kanban/:id/column transitions card to review column', async () => {
    assert(createdKanbanTaskId, 'Need createdKanbanTaskId');
    const res = await request(`/api/kanban/${createdKanbanTaskId}/column`, {
      method: 'PATCH',
      body: JSON.stringify({ column: 'review' }),
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.task.column, 'review');
  });

  // -------------------------------------------------------------------------
  // 5. PROJECT DELIVERABLES & DRIVE STORAGE
  // -------------------------------------------------------------------------
  console.log('\n\x1b[36m--- Section 5: Project Deliverables & Files Drive ---\x1b[0m');

  await test('GET /api/files returns uploaded workspace deliverables', async () => {
    const res = await request('/api/files');
    assert.strictEqual(res.status, 200);
    assert(Array.isArray(res.data), 'Expected files array');
  });

  await test('POST /api/files rejects path and control characters in names', async () => {
    for (const name of ['../report.pdf', 'folder\\report.pdf', 'report\n.pdf']) {
      const res = await request('/api/files', {
        method: 'POST',
        body: JSON.stringify({ name, projectId: createdProjectId, contentBase64: 'dGVzdA==' }),
      });
      assert.strictEqual(res.status, 400, `Expected invalid name ${JSON.stringify(name)} to be rejected`);
    }
  });

  await test('POST /api/files rejects malformed project references', async () => {
    for (const mimeType of ['text/plain; charset=utf-8', `application/${'x'.repeat(130)}`, true]) {
      const invalidType = await request('/api/files', {
        method: 'POST',
        body: JSON.stringify({ name: 'bad-type.txt', projectId: createdProjectId, mimeType, contentBase64: 'dGVzdA==' }),
      });
      assert.strictEqual(invalidType.status, 400);
    }
    const res = await request('/api/files', {
      method: 'POST', body: JSON.stringify({ name: 'report.pdf', projectId: { id: createdProjectId }, contentBase64: 'dGVzdA==' }),
    });
    assert.strictEqual(res.status, 400);
  });

  await test('POST /api/files rejects oversized content before decoding', async () => {
    const contentBase64 = 'A'.repeat(Math.ceil(10 * 1024 * 1024 / 3) * 4 + 4);
    const res = await request('/api/files', { method: 'POST', body: JSON.stringify({ name: 'too-large.bin', projectId: createdProjectId, contentBase64 }) });
    assert.strictEqual(res.status, 413);
  });

  await test('POST /api/files stores new deliverable metadata', async () => {
    const filePayload = {
      name: 'E2E_Test_Audit_Report.pdf',
      size: '6.4 MB',
      project: 'E2E Automated Sprint Initiative',
      projectId: createdProjectId,
      mimeType: 'application/pdf',
      contentBase64: Buffer.from('E2E file content').toString('base64'),
    };
    const res = await request('/api/files', {
      method: 'POST',
      body: JSON.stringify(filePayload),
    });
    assert.strictEqual(res.status, 201);
    assert(res.data.file && res.data.file.id);
    assert.strictEqual(res.data.file.name, filePayload.name);
    createdFileId = res.data.file.id;
  });

  await test('GET /api/files/:id/download sends safe attachment headers', async () => {
    const res = await request(`/api/files/${createdFileId}/download`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get('x-content-type-options'), 'nosniff');
    assert(res.headers.get('content-disposition').startsWith('attachment;'));
    assert.strictEqual(res.data, 'E2E file content');
  });

  // -------------------------------------------------------------------------
  // 6. WALLET, TIME LOGGING & ESCROW DISBURSEMENT
  // -------------------------------------------------------------------------
  console.log('\n\x1b[36m--- Section 6: Wallet, Time Sessions & Escrow ---\x1b[0m');
  authToken = freelancerToken;

  await test('GET /api/wallet retrieves balances and transaction ledger', async () => {
    const res = await request('/api/wallet');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(typeof res.data.walletBalance, 'number');
    assert.strictEqual(typeof res.data.escrowBalance, 'number');
    assert(Array.isArray(res.data.transactions));
  });

  await test('POST /api/time/log submits session without crediting wallet', async () => {
  const initialWallet = await request('/api/wallet');
  const initialBal = initialWallet.data.walletBalance;
  const initialTransactions = initialWallet.data.transactions.length;

  const res = await request('/api/time/log', {
    method: 'POST',
    body: JSON.stringify({
      seconds: 3600,
      hourly_rate: 99999,
      project_title: 'SaaS Dashboard Development',
      formatted_time: '99:99:99',
    }),
  });

  assert.strictEqual(res.status, 201);
  assert.strictEqual(res.data.success, true);
  assert.strictEqual(res.data.paymentStatus, 'Pending Approval');
  assert.strictEqual(typeof res.data.logId, 'string');
  const savedLogs = await request('/api/time/logs');
  assert.strictEqual(savedLogs.status, 200);
  assert.strictEqual(savedLogs.data.find((log) => log.id === res.data.logId)?.formatted_time, '01:00:00', 'Stored time should come from seconds, not client text');

  const updatedWallet = await request('/api/wallet');

  assert.strictEqual(
    updatedWallet.data.walletBalance,
    initialBal,
    'Wallet balance must not increase before client approval'
  );

  assert.strictEqual(
    updatedWallet.data.transactions.length,
    initialTransactions,
    'No completed wallet transaction should be created before approval'
  );
});

  await test('POST /api/wallet/withdraw rejects unconfigured payouts', async () => {
    const res = await request('/api/wallet/withdraw', {
      method: 'POST',
      body: JSON.stringify({
        amount: 5,
        method: 'stripe',
      }),
    });
    assert.strictEqual(res.status, 503);
    assert.match(res.data.error, /not configured/);
  });

  await test('GET /api/payments returns escrow milestone records', async () => {
    const res = await request('/api/payments');
    assert.strictEqual(res.status, 200);
    assert(Array.isArray(res.data));
  });

  await test('POST /api/wallet/demo-deposit rejects coerced amounts', async () => {
    for (const amount of ['1', true, 0.001]) {
      const res = await request('/api/wallet/demo-deposit', { method: 'POST', body: JSON.stringify({ amount }) });
      assert.strictEqual(res.status, 400);
    }
  });

  await test('POST /api/subscriptions rejects malformed plan IDs', async () => {
    const res = await request('/api/subscriptions', { method: 'POST', body: JSON.stringify({ planId: { id: 'free' } }) });
    assert.strictEqual(res.status, 400);
  });

  // -------------------------------------------------------------------------
  // 7. CONTRACTS, PROPOSALS & MESSAGES
  // -------------------------------------------------------------------------
  console.log('\n\x1b[36m--- Section 7: Collaboration, Proposals & Telemetry ---\x1b[0m');

  await test('GET /api/contracts returns active engagement contracts', async () => {
    const res = await request('/api/contracts');
    assert.strictEqual(res.status, 200);
    assert(Array.isArray(res.data));
  });

  await test('GET /api/contracts/:id and PATCH /api/contracts/:id lifecycle', async () => {
    const contractsRes = await request('/api/contracts');
    assert.strictEqual(contractsRes.status, 200);
    if (contractsRes.data.length > 0) {
      const contract = contractsRes.data[0];
      const singleRes = await request(`/api/contracts/${contract.id}`);
      assert.strictEqual(singleRes.status, 200);
      assert.strictEqual(singleRes.data.id, contract.id);

      // Rejects invalid progress > 100
      const invalidProgRes = await request(`/api/contracts/${contract.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ progress: 150 }),
      });
      assert.strictEqual(invalidProgRes.status, 400);

      for (const invalidProgress of [null, '', false]) {
        const invalidTypeRes = await request(`/api/contracts/${contract.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ progress: invalidProgress }),
        });
        assert.strictEqual(invalidTypeRes.status, 400, `Rejected invalid progress: ${JSON.stringify(invalidProgress)}`);
      }

      for (const invalidPatch of [{}, { unknown: 'ignored' }, { currentMilestone: {} }, { deadline: 'not-a-date' }, { deadline: '2027-02-30' }]) {
        const invalidPatchRes = await request(`/api/contracts/${contract.id}`, {
          method: 'PATCH',
          body: JSON.stringify(invalidPatch),
        });
        assert.strictEqual(invalidPatchRes.status, 400, `Rejected invalid patch: ${JSON.stringify(invalidPatch)}`);
      }

      // Rejects invalid status
      const invalidStatusRes = await request(`/api/contracts/${contract.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'SuperDone' }),
      });
      assert.strictEqual(invalidStatusRes.status, 400);

      // Updates valid progress
      const updateRes = await request(`/api/contracts/${contract.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ progress: 75, status: 'In Review' }),
      });
      assert.strictEqual(updateRes.status, 200);
      assert.strictEqual(updateRes.data.progress, 75);
      assert.strictEqual(updateRes.data.status, 'In Review');
    }
  });

  await test('Milestone submission workflow supports freelancer submit and client review', async () => {
    authToken = freelancerToken;
    const contractsRes = await request('/api/contracts');
    assert.strictEqual(contractsRes.status, 200);
    const contract = contractsRes.data.find((item) => item.freelancer_id === 'usr-freelancer-1');
    assert(contract, 'Seed freelancer contract is required');
    milestoneContractId = contract.id;

    assert.strictEqual((await request(`/api/contracts/${contract.id}`, {
      method: 'PATCH', body: JSON.stringify({ status: 'Paused' }),
    })).status, 200);
    const pausedSubmit = await request(`/api/contracts/${contract.id}/milestones/current/submissions`, {
      method: 'POST', body: JSON.stringify({ description: 'Should not submit while paused.' }),
    });
    assert.strictEqual(pausedSubmit.status, 409);
    assert.strictEqual((await request(`/api/contracts/${contract.id}`, {
      method: 'PATCH', body: JSON.stringify({ status: 'In Progress' }),
    })).status, 200);

    for (const fileIds of ['f-1', [42], [''], ['x'.repeat(101)]]) {
      const malformedFiles = await request(`/api/contracts/${contract.id}/milestones/current/submissions`, {
        method: 'POST', body: JSON.stringify({ description: 'Invalid attachment list.', fileIds }),
      });
      assert.strictEqual(malformedFiles.status, 400);
    }

    const invalidFileRes = await request(`/api/contracts/${contract.id}/milestones/current/submissions`, {
      method: 'POST',
      body: JSON.stringify({ description: 'Testing invalid file validation.', fileIds: ['f-not-found'] }),
    });
    assert.strictEqual(invalidFileRes.status, 400);

    const projectId = contract.project_id || 'proj-1';
    const uploadRes = await request('/api/files', {
      method: 'POST',
      body: JSON.stringify({
        name: 'milestone-deliverable.txt',
        projectId,
        project: contract.title,
        mimeType: 'text/plain',
        contentBase64: Buffer.from('milestone deliverable').toString('base64'),
      }),
    });
    assert.strictEqual(uploadRes.status, 201);
    milestoneFileId = uploadRes.data.file.id;

    const submitResponses = await Promise.all([1, 2].map(() => request(`/api/contracts/${contract.id}/milestones/current/submissions`, {
      method: 'POST',
      body: JSON.stringify({
        description: 'Implemented the milestone deliverable and added verification notes.',
        fileIds: [milestoneFileId],
      }),
    })));
    const successfulSubmits = submitResponses.filter((item) => item.status === 201);
    assert.strictEqual(successfulSubmits.length, 1);
    const submitRes = successfulSubmits[0];
    assert(submitResponses.every((item) => [201, 409].includes(item.status)));
    assert.strictEqual(submitRes.data.submission.version, 1);
    assert.strictEqual(submitRes.data.submission.status, 'Submitted');
    milestoneSubmissionId = submitRes.data.submission.id;
    milestoneSubmissionIds.push(milestoneSubmissionId);

    const duplicateRes = await request(`/api/contracts/${contract.id}/milestones/current/submissions`, {
      method: 'POST',
      body: JSON.stringify({ description: 'Duplicate submission attempt.' }),
    });
    assert.strictEqual(duplicateRes.status, 409);

    authToken = clientToken;
    const historyRes = await request(`/api/contracts/${contract.id}/milestones/current/submissions`);
    assert.strictEqual(historyRes.status, 200);
    assert(historyRes.data.submissions.some((item) => item.id === milestoneSubmissionId));

    assert.strictEqual((await request(`/api/contracts/${contract.id}`, {
      method: 'PATCH', body: JSON.stringify({ status: 'Paused' }),
    })).status, 200);
    const pausedReview = await request(`/api/milestone-submissions/${milestoneSubmissionId}/reviews`, {
      method: 'POST', body: JSON.stringify({ decision: 'Approved', comment: 'Not while paused.' }),
    });
    assert.strictEqual(pausedReview.status, 409);
    assert.strictEqual((await request(`/api/contracts/${contract.id}`, {
      method: 'PATCH', body: JSON.stringify({ status: 'In Progress' }),
    })).status, 200);

    const missingCommentRes = await request(`/api/milestone-submissions/${milestoneSubmissionId}/reviews`, {
      method: 'POST',
      body: JSON.stringify({ decision: 'Revision Requested', comment: '' }),
    });
    assert.strictEqual(missingCommentRes.status, 400);
    const malformedCommentRes = await request(`/api/milestone-submissions/${milestoneSubmissionId}/reviews`, {
      method: 'POST', body: JSON.stringify({ decision: 'Approved', comment: { text: 'invalid' } }),
    });
    assert.strictEqual(malformedCommentRes.status, 400);

    const revisionRes = await request(`/api/milestone-submissions/${milestoneSubmissionId}/reviews`, {
      method: 'POST',
      body: JSON.stringify({ decision: 'Revision Requested', comment: 'Please add final test evidence and verify edge cases.' }),
    });
    assert.strictEqual(revisionRes.status, 200);
    assert.strictEqual(revisionRes.data.submission.status, 'Revision Requested');
  });

  await test('Freelancer can resubmit a revision and client approval closes review', async () => {
    assert(milestoneContractId && milestoneSubmissionId);
    authToken = freelancerToken;
    const resubmitRes = await request(`/api/contracts/${milestoneContractId}/milestones/current/submissions`, {
      method: 'POST',
      body: JSON.stringify({ description: 'Added the requested test evidence and addressed the review notes.', fileIds: milestoneFileId ? [milestoneFileId] : [] }),
    });
    assert.strictEqual(resubmitRes.status, 201);
    assert.strictEqual(resubmitRes.data.submission.version, 2);
    milestoneSubmissionIds.push(resubmitRes.data.submission.id);

    const historyRes = await request(`/api/contracts/${milestoneContractId}/milestones/current/submissions`);
    assert.strictEqual(historyRes.status, 200);
    assert(historyRes.data.submissions.length >= 2);
    assert(historyRes.data.submissions.some((item) => item.status === 'Revision Requested'));

    authToken = clientToken;
    const reviewResponses = await Promise.all([
      request(`/api/milestone-submissions/${resubmitRes.data.submission.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ decision: 'Approved', comment: 'Looks complete.' }),
      }),
      request(`/api/milestone-submissions/${resubmitRes.data.submission.id}/reviews`, {
        method: 'POST',
        body: JSON.stringify({ decision: 'Revision Requested', comment: 'Conflicting duplicate review.' }),
      }),
    ]);
    const approveRes = reviewResponses.find((item) => item.status === 200);
    assert(approveRes);
    assert.strictEqual(approveRes.status, 200);
    assert.strictEqual(approveRes.data.submission.status, 'Approved');
    assert(reviewResponses.every((item) => [200, 409].includes(item.status)));
    assert.strictEqual(reviewResponses.filter((item) => item.status === 409).length, 1);

    const repeatReviewRes = await request(`/api/milestone-submissions/${resubmitRes.data.submission.id}/reviews`, {
      method: 'POST',
      body: JSON.stringify({ decision: 'Revision Requested', comment: 'This should be rejected.' }),
    });
    assert.strictEqual(repeatReviewRes.status, 409);
  });

  await test('Milestone roles and invalid file references are enforced', async () => {
    authToken = clientToken;
    const submitAsClientRes = await request(`/api/contracts/${milestoneContractId}/milestones/current/submissions`, {
      method: 'POST',
      body: JSON.stringify({ description: 'Client role cannot submit.' }),
    });
    assert.strictEqual(submitAsClientRes.status, 403);

    authToken = clientToken;
    const unauthorizedDetailRes = await request('/api/milestone-submissions/fake-submission-id');
    assert([403, 404].includes(unauthorizedDetailRes.status));

    if (milestoneFileId) {
      authToken = freelancerToken;
      const freelancerDownload = await request(`/api/files/${milestoneFileId}/download`);
      assert.strictEqual(freelancerDownload.status, 200);

      authToken = clientToken;
      const clientDownload = await request(`/api/files/${milestoneFileId}/download`);
      assert.strictEqual(clientDownload.status, 200);

      const secondClientRegister = await request('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Milestone Review Second Client',
          email: 'milestone-second-client@example.com',
          password: 'password123',
          role: 'client',
        }),
      });
      assert([200, 201].includes(secondClientRegister.status), `Second contract client registration failed: ${JSON.stringify(secondClientRegister.data)}`);
      const secondClientToken = secondClientRegister.data?.token;
      const secondClientId = secondClientRegister.data?.user?.id;
      assert(typeof secondClientToken === 'string' && secondClientToken.length > 0, 'Second contract client did not produce a valid token');
      assert(typeof secondClientId === 'string' && secondClientId.length > 0, 'Second contract client ID missing');
      secondMilestoneClientId = secondClientId;

      const suffix = `${process.pid}-${Date.now()}`;
      milestoneSecondContractId = `cnt-milestone-test-${suffix}`;
      const secondSubmissionId = `msub-milestone-test-${suffix}`;
      milestoneSubmissionIds.push(secondSubmissionId);
      const testDbPath = process.env.WORKVERSE_DB_PATH
        ? path.resolve(process.env.WORKVERSE_DB_PATH)
        : path.resolve(__dirname, 'database.sqlite');
      const directDb = new DatabaseSync(testDbPath);
      try {
        directDb.exec('PRAGMA foreign_keys = ON');
        directDb.exec('BEGIN IMMEDIATE');
        directDb.prepare(`
          INSERT INTO contracts (id, title, client_name, freelancer_id, client_id, status)
          VALUES (?, ?, ?, ?, ?, 'In Progress')
        `).run(milestoneSecondContractId, 'Second Milestone Contract', 'Milestone Review Second Client', 'usr-freelancer-1', secondClientId);
        directDb.prepare(`
          INSERT INTO milestone_submissions
            (id, contract_id, milestone_id, milestone_name, submitted_by, description, version, status)
          VALUES (?, ?, ?, ?, ?, ?, 1, 'Submitted')
        `).run(secondSubmissionId, milestoneSecondContractId, 'ms-second-test', 'Second Test Milestone', 'usr-freelancer-1', 'Second contract attachment regression.');
        directDb.prepare(`
          INSERT OR IGNORE INTO milestone_submission_files (submission_id, file_id)
          VALUES (?, ?)
        `).run(secondSubmissionId, milestoneFileId);
        directDb.exec('COMMIT');
      } catch (directErr) {
        try { directDb.exec('ROLLBACK'); } catch {}
        throw directErr;
      } finally {
        directDb.close();
      }

      authToken = secondClientToken;
      const secondClientDownload = await request(`/api/files/${milestoneFileId}/download`);
      assert.strictEqual(secondClientDownload.status, 200);

      const unrelatedRegister = await request('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: 'Milestone Review Unrelated',
          email: 'milestone-unrelated@example.com',
          password: 'password123',
          role: 'client',
        }),
      });
      assert([200, 201].includes(unrelatedRegister.status), `Unrelated test account registration failed: ${JSON.stringify(unrelatedRegister.data)}`);
      let unrelatedToken = unrelatedRegister.data?.token;
      assert(typeof unrelatedToken === 'string' && unrelatedToken.length > 0, 'Unrelated test account did not produce a valid token');
      unrelatedTestUserId = unrelatedRegister.data?.user?.id || null;
      assert(typeof unrelatedTestUserId === 'string' && unrelatedTestUserId.length > 0, 'Unrelated test account ID missing');
      authToken = unrelatedToken;
      const unrelatedDownload = await request(`/api/files/${milestoneFileId}/download`);
      assert.strictEqual(unrelatedDownload.status, 403);
    }
  });

  await test('GET /api/proposals returns submitted client/contractor proposals', async () => {
    authToken = freelancerToken;
    const res = await request('/api/proposals');
    assert.strictEqual(res.status, 200);
    assert(Array.isArray(res.data));
  });

  await test('POST /api/proposals rejects malformed project IDs', async () => {
    const res = await request('/api/proposals', { method: 'POST', body: JSON.stringify({ project_id: { id: createdProjectId }, duration: '2 weeks', pitch: 'Ready to help', bid_amount: 100 }) });
    assert.strictEqual(res.status, 400);
  });

  await test('POST /api/proposals rejects invalid cover letters', async () => {
    for (const cover_letter of [{ text: 'Invalid' }, 'x'.repeat(5001)]) {
      const res = await request('/api/proposals', { method: 'POST', body: JSON.stringify({ project_id: createdProjectId, duration: '2 weeks', pitch: 'Ready to help', bid_amount: 100, cover_letter }) });
      assert.strictEqual(res.status, 400);
    }
  });

  await test('POST /api/disputes rejects malformed or oversized explanations', async () => {
    const invalidReason = await request('/api/disputes', {
      method: 'POST', body: JSON.stringify({ reason: { text: 'not a reason' } }),
    });
    assert.strictEqual(invalidReason.status, 400);
    const oversizedNotes = await request('/api/disputes', {
      method: 'POST', body: JSON.stringify({ reason: 'Scope issue', notes: 'x'.repeat(5001) }),
    });
    assert.strictEqual(oversizedNotes.status, 400);
  });

  await test('POST /api/disputes rejects malformed contract references', async () => {
    for (const reference of [{ contractId: { id: 'bad' } }, { contractTitle: { title: 'bad' } }]) {
      const res = await request('/api/disputes', { method: 'POST', body: JSON.stringify({ reason: 'Scope issue', ...reference }) });
      assert.strictEqual(res.status, 400);
    }
  });

  await test('GET /api/messages returns team conversation threads', async () => {
    const res = await request('/api/messages');
    assert.strictEqual(res.status, 200);
    assert(Array.isArray(res.data));
  });

  await test('POST /api/messages rejects malformed conversation metadata', async () => {
    for (const extra of [{ thread_id: { id: 'bad' } }, { project: { name: 'bad' } }, { recipientName: 'x'.repeat(201) }]) {
      const res = await request('/api/messages', { method: 'POST', body: JSON.stringify({ text: 'Hello', ...extra }) });
      assert.strictEqual(res.status, 400);
    }
  });

  await test('GET /api/stats returns live aggregated dashboard KPIs', async () => {
    const res = await request('/api/stats');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.status, 'ok');
    assert(res.data.counts && typeof res.data.counts === 'object');
    assert.strictEqual(typeof res.data.counts.projects, 'number');
    assert.strictEqual(typeof res.data.counts.users, 'number');
  });

  await test('GET /api/search?q=saas queries full-text search', async () => {
    const res = await request('/api/search?q=saas');
    assert.strictEqual(res.status, 200);
    assert(res.data && Array.isArray(res.data.projects));
    assert(res.data.projects.length > 0);
  });

  await test('GET /api/search rejects repeated or oversized queries', async () => {
    assert.strictEqual((await request('/api/search?q=one&q=two')).status, 400);
    assert.strictEqual((await request(`/api/search?q=${'x'.repeat(101)}`)).status, 400);
    assert.strictEqual((await request('/api/search?q=')).status, 200);
  });

  await test('GET /api/bookmarks validates type filters', async () => {
    assert.strictEqual((await request('/api/bookmarks?type=invalid')).status, 400);
    assert.strictEqual((await request('/api/bookmarks?type=project')).status, 200);
  });

  await test('POST /api/bookmarks/toggle rejects oversized identifiers', async () => {
    const res = await request('/api/bookmarks/toggle', {
      method: 'POST', body: JSON.stringify({ itemType: 'project', itemId: 'x'.repeat(101) }),
    });
    assert.strictEqual(res.status, 400);
  });

  await test('POST /api/newsletter rejects oversized email addresses', async () => {
    const res = await request('/api/newsletter', {
      method: 'POST',
      body: JSON.stringify({ email: `${'a'.repeat(250)}@example.com` }),
    });
    assert.strictEqual(res.status, 400);
  });

  await test('GET /api/workspace/export returns complete structured workspace JSON snapshot', async () => {
    const res = await request('/api/workspace/export');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.platform, 'Workverse');
    assert(Array.isArray(res.data.data.projects), 'Projects should be array');
    assert(Array.isArray(res.data.data.kanbanTasks), 'Kanban tasks should be array');
    assert(res.data.summary.projectsCount >= 0);
  });

  await test('GET /api/audit-logs returns compliance audit telemetry records', async () => {
    const res = await request('/api/audit-logs?limit=10');
    assert.strictEqual(res.status, 200);
    assert(Array.isArray(res.data), 'Audit logs should return array');
    assert(res.data.length > 0, 'Audit logs should contain recorded events');
    const first = res.data[0];
    assert(first.action && first.entity_type, 'Audit entry must have action and entity_type');
  });

  await test('GET /api/audit-logs rejects unlimited and malformed limits', async () => {
    for (const limit of ['-1', '201', 'abc']) {
      const res = await request(`/api/audit-logs?limit=${limit}`);
      assert.strictEqual(res.status, 400);
    }
    const limited = await request('/api/audit-logs?limit=2');
    assert.strictEqual(limited.status, 200);
    assert(limited.data.length <= 2);
  });

  await test('GET /api/audit-logs rejects malformed action filters', async () => {
    assert.strictEqual((await request('/api/audit-logs?action=one&action=two')).status, 400);
    assert.strictEqual((await request(`/api/audit-logs?entity_type=${'x'.repeat(101)}`)).status, 400);
  });

  await test('POST /api/audit-logs records custom security telemetry event', async () => {
    const res = await request('/api/audit-logs', {
      method: 'POST',
      body: JSON.stringify({
        action: 'security.check',
        entity_type: 'device',
        details: 'Integrity check verified during automated test run',
      }),
    });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.data.success, true);
    assert(res.data.id && res.data.id.startsWith('audit-'));
  });

  await test('POST /api/audit-logs rejects oversized event fields', async () => {
    for (const extra of [{ action: 'x'.repeat(61) }, { entity_type: 'x'.repeat(61) }, { details: 'x'.repeat(1001) }, { entity_id: { id: 'bad' } }]) {
      const res = await request('/api/audit-logs', {
        method: 'POST', body: JSON.stringify({ action: 'security.check', entity_type: 'device', ...extra }),
      });
      assert.strictEqual(res.status, 400);
    }
  });

  await test('GET /api/finances/export generates standard CSV financial ledger', async () => {
    const res = await request('/api/finances/export');
    assert.strictEqual(res.status, 200);
    const contentType = res.headers.get('content-type') || '';
    assert(contentType.includes('text/csv'), 'Content-Type should be text/csv');
    assert(typeof res.data === 'string', 'Data should be raw CSV string');
    assert(res.data.includes('Wallet Transaction') || res.data.includes('Escrow Payment'), 'CSV must contain ledger records');
  });

   // -------------------------------------------------------------------------
  // 8. TEARDOWN & CLEANUP
  // -------------------------------------------------------------------------
  console.log('\n\x1b[36m--- Section 8: Teardown & Resource Cleanup ---\x1b[0m');

  authToken = clientToken;

  if (createdKanbanTaskId) {
    await test(`DELETE /api/kanban/${createdKanbanTaskId} removes test task`, async () => {
      const res = await request(`/api/kanban/${createdKanbanTaskId}`, {
        method: 'DELETE'
      });

      assert.strictEqual(
        res.status,
        200,
        `Kanban deletion failed: ${JSON.stringify(res.data)}`
      );
    });
  }

  if (createdFileId) {
    await test(`DELETE /api/files/${createdFileId} removes test file`, async () => {
      const res = await request(`/api/files/${createdFileId}`, {
        method: 'DELETE'
      });

      assert.strictEqual(
        res.status,
        200,
        `File deletion failed: ${JSON.stringify(res.data)}`
      );
    });
  }

  if (createdProjectId) {
    await test(`DELETE /api/projects/${createdProjectId} removes test project`, async () => {
      const res = await request(`/api/projects/${createdProjectId}`, {
        method: 'DELETE'
      });

      assert.strictEqual(
        res.status,
        200,
        `Project deletion failed. Status: ${res.status}. Response: ${JSON.stringify(res.data)}`
      );

      assert.strictEqual(res.data.success, true);
      assert.strictEqual(res.data.deletedId, createdProjectId);

      // Verify that the project no longer exists.
      const verifyRes = await request(`/api/projects/${createdProjectId}`);

      assert.strictEqual(
        verifyRes.status,
        404,
        `Deleted project should return 404, got ${verifyRes.status}`
      );
    });
  }

  // -------------------------------------------------------------------------
  // TEST SUITE REPORT SUMMARY
  // -------------------------------------------------------------------------
  console.log('\n======================================================================');
  console.log('📊 TEST EXECUTION SUMMARY:');
  console.log(`   Total Tests:  ${results.total}`);
  console.log(`   \x1b[32mPassed:\x1b[0m        ${results.passed}`);
  console.log(`   \x1b[31mFailed:\x1b[0m        ${results.failed}`);
  console.log('======================================================================\n');

  if (results.failed > 0) {
    console.error('❌ Failures encountered:');
    results.failures.forEach((f, idx) => {
      console.error(`  ${idx + 1}. ${f.name}`);
      console.error(`     Error: ${f.error.message}\n`);
    });
    return 1;
  } else {
    console.log('🎉 ALL INTEGRATION API TESTS PASSED SUCCESSFULLY!\n');
    return 0;
  }
}

async function runWithMilestoneCleanup() {
  let exitCode = 1;
  try {
    exitCode = await runApiTestSuite();
  } catch (err) {
    console.error('Fatal Test Suite Runner Error:', err);
  } finally {
    cleanupMilestoneTestRecords();
  }
  process.exit(exitCode);
}

runWithMilestoneCleanup();
