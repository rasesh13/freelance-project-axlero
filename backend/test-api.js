/**
 * ==============================================================================
 * WORKVERSE PLATFORM — END-TO-END REST API INTEGRATION TEST SUITE
 * ==============================================================================
 * Validates core REST API endpoints, JWT session flows, database sync,
 * project lifecycle, Drag & Drop kanban state, and escrow disbursement logic.
 */

const assert = require('node:assert');

const BASE_URL = process.env.TEST_API_URL || 'http://localhost:5000';

let authToken = null;
let freelancerToken = null;
let clientToken = null;
let currentTestUser = null;
let createdProjectId = null;
let createdKanbanTaskId = null;
let createdFileId = null;

const results = {
  total: 0,
  passed: 0,
  failed: 0,
  failures: [],
};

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

  await test('PATCH /api/auth/profile rejects oversized public text', async () => {
    for (const field of ['title', 'location', 'about']) {
      const limit = field === 'about' ? 5001 : 121;
      const res = await request('/api/auth/profile', { method: 'PATCH', body: JSON.stringify({ [field]: 'x'.repeat(limit) }) });
      assert.strictEqual(res.status, 400);
    }
  });

  await test('PATCH /api/auth/profile rejects malformed skills', async () => {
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

  await test('GET /api/proposals returns submitted client/contractor proposals', async () => {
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
    process.exit(1);
  } else {
    console.log('🎉 ALL INTEGRATION API TESTS PASSED SUCCESSFULLY!\n');
    process.exit(0);
  }
}

runApiTestSuite().catch((err) => {
  console.error('Fatal Test Suite Runner Error:', err);
  process.exit(1);
});
