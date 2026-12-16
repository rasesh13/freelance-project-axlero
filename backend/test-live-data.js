const { spawn } = require('node:child_process');
const path = require('node:path');

// Safety check: never run live-data tests against the production database.
if (process.env.NODE_ENV !== 'test' || !process.env.WORKVERSE_DB_PATH) {
  console.error(
    'Live-data tests require NODE_ENV=test and WORKVERSE_DB_PATH. ' +
    'Run them through the isolated test runner: npm test'
  );
  process.exit(1);
}

const { db } = require('./db');
const { inferAvatarStyle } = require('./avatar');

const port = Number(
  process.env.WORKVERSE_LIVE_TEST_PORT ||
  (Number(process.env.PORT || 5050) + 1)
);

const base = `http://127.0.0.1:${port}/api`;
const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const createdUserIds = [];
const createdProjectIds = [];

let server = null;

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function api(
  pathname,
  {
    token,
    method = 'GET',
    body,
    expected = 200,
  } = {}
) {
  const response = await fetch(`${base}${pathname}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'x-bypass-ratelimit': '1',
      ...(token
        ? { Authorization: `Bearer ${token}` }
        : {}),
    },
    body: body === undefined
      ? undefined
      : JSON.stringify(body),
  });

  const contentType =
    response.headers.get('content-type') || '';

  const data = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  assert(
    response.status === expected,
    `${method} ${pathname}: expected ${expected}, received ${response.status} (${JSON.stringify(data)})`
  );

  return data;
}

// --------------------------------------------------
// Register test user
// --------------------------------------------------

async function register(role, label) {
  const data = await api('/auth/register', {
    method: 'POST',
    expected: 201,
    body: {
      name: `${label} ${stamp}`,
      email: `${label.toLowerCase()}-${stamp}@example.test`,
      password: 'LiveData123!',
      role,
    },
  });

  createdUserIds.push(data.user.id);

  return data;
}

// --------------------------------------------------
// Wait for server readiness
// --------------------------------------------------

async function waitForServer(child) {
  const maxAttempts = 50;
  const interval = 200;

  for (let i = 0; i < maxAttempts; i += 1) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(
        `Live-data server exited before becoming ready. ` +
        `Exit code: ${child.exitCode}, signal: ${child.signalCode}`
      );
    }

    try {
      const response = await fetch(`${base}/health`, {
        signal: AbortSignal.timeout(1500),
      });

      if (response.ok) {
        console.log(`Live-data server is ready on port ${port}`);
        return;
      }
    } catch {
      // Server is not ready yet. Retry.
    }

    await delay(interval);
  }

  throw new Error(
    `Live-data test server did not become ready on port ${port}`
  );
}

// --------------------------------------------------
// Stop child server safely
// --------------------------------------------------

function waitForChildExit(child, timeoutMs) {
  return new Promise((resolve) => {
    if (
      !child ||
      child.exitCode !== null ||
      child.signalCode !== null
    ) {
      resolve(true);
      return;
    }

    let settled = false;

    const finish = (exited) => {
      if (settled) return;

      settled = true;

      clearTimeout(timer);

      child.removeListener('exit', onExit);
      child.removeListener('error', onError);

      resolve(exited);
    };

    const onExit = () => finish(true);
    const onError = () => finish(true);

    const timer = setTimeout(() => {
      finish(false);
    }, timeoutMs);

    child.once('exit', onExit);
    child.once('error', onError);
  });
}

async function stopServer(child) {
  if (!child) return;

  if (
    child.exitCode !== null ||
    child.signalCode !== null
  ) {
    return;
  }

  console.log('Stopping isolated live-data server...');

  const exitPromise = waitForChildExit(child, 5000);

  try {
    child.kill();
  } catch (error) {
    console.warn('Could not send stop signal:', error.message);
  }

  let exited = await exitPromise;

  if (!exited) {
    console.warn(
      'Server did not stop in time. Attempting forced termination...'
    );

    const forceExitPromise = waitForChildExit(child, 3000);

    try {
      child.kill('SIGKILL');
    } catch (error) {
      console.warn('Could not force-stop server:', error.message);
    }

    exited = await forceExitPromise;
  }

  if (!exited) {
    throw new Error(
      'Could not confirm that the live-data server stopped. ' +
      'Database cleanup was not performed.'
    );
  }

  console.log('Isolated live-data server stopped.');
}

// --------------------------------------------------
// Cleanup test records
// --------------------------------------------------

function cleanup() {
  console.log('Cleaning up live-data test records...');

  for (const projectId of createdProjectIds) {
    db.prepare(`
      DELETE FROM disputes
      WHERE contract_id IN (
        SELECT id
        FROM contracts
        WHERE title IN (
          SELECT title
          FROM projects
          WHERE id = ?
        )
      )
    `).run(projectId);

    db.prepare(
      'DELETE FROM files WHERE project_id = ?'
    ).run(projectId);

    db.prepare(
      'DELETE FROM team_members WHERE project_id = ?'
    ).run(projectId);

    db.prepare(
      'DELETE FROM payments WHERE project_id = ?'
    ).run(projectId);

    db.prepare(
      'DELETE FROM proposals WHERE project_id = ?'
    ).run(projectId);

    db.prepare(
      'DELETE FROM kanban_tasks WHERE project_id = ?'
    ).run(projectId);

    db.prepare(
      'DELETE FROM projects WHERE id = ?'
    ).run(projectId);
  }

  for (const userId of createdUserIds) {
    const threads = db.prepare(`
      SELECT id
      FROM message_threads
      WHERE owner_id = ? OR participant_id = ?
    `).all(userId, userId);

    for (const thread of threads) {
      db.prepare(
        'DELETE FROM messages WHERE thread_id = ?'
      ).run(thread.id);
    }

    db.prepare(`
      DELETE FROM message_threads
      WHERE owner_id = ? OR participant_id = ?
    `).run(userId, userId);

    db.prepare(`
      DELETE FROM disputes
      WHERE opened_by = ? OR against_user_id = ?
    `).run(userId, userId);

    db.prepare(
      'DELETE FROM notifications WHERE user_id = ?'
    ).run(userId);

    db.prepare(
      'DELETE FROM wallet_transactions WHERE user_id = ?'
    ).run(userId);

    db.prepare(
      'DELETE FROM demo_payments WHERE user_id = ?'
    ).run(userId);

    db.prepare(
      'DELETE FROM time_logs WHERE user_id = ?'
    ).run(userId);

    db.prepare(
      'DELETE FROM bookmarks WHERE user_id = ?'
    ).run(userId);

    db.prepare(
      'DELETE FROM files WHERE user_id = ?'
    ).run(userId);

    db.prepare(`
      DELETE FROM team_members
      WHERE owner_id = ? OR member_user_id = ?
    `).run(userId, userId);

    db.prepare(`
      DELETE FROM payments
      WHERE client_id = ? OR recipient_id = ?
    `).run(userId, userId);

    db.prepare(`
      DELETE FROM contracts
      WHERE client_id = ? OR freelancer_id = ?
    `).run(userId, userId);

    db.prepare(
      'DELETE FROM proposals WHERE candidate_id = ?'
    ).run(userId);

    db.prepare(
      'DELETE FROM kanban_tasks WHERE user_id = ?'
    ).run(userId);

    db.prepare(
      'DELETE FROM audit_logs WHERE user_id = ?'
    ).run(userId);

    db.prepare(
      'DELETE FROM talents WHERE user_id = ?'
    ).run(userId);

    db.prepare(
      'DELETE FROM users WHERE id = ?'
    ).run(userId);
  }

  console.log('Live-data test records cleaned up.');
}

// --------------------------------------------------
// Main test execution
// --------------------------------------------------

async function main() {
  console.log('\nStarting isolated live-data tests...');
  console.log(`Database: ${process.env.WORKVERSE_DB_PATH}`);
  console.log(`Port: ${port}`);

  const serverPath = path.join(__dirname, 'server.js');

  server = spawn(
    process.execPath,
    [serverPath],
    {
      cwd: __dirname,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        PORT: String(port),
        WORKVERSE_DB_PATH: process.env.WORKVERSE_DB_PATH,
        JWT_SECRET:
          process.env.JWT_SECRET ||
          'live-data-test-secret',
      },
      stdio: 'inherit',
    }
  );

  server.on('error', (error) => {
    console.error('Live-data server spawn error:', error);
  });

  await waitForServer(server);

  // ------------------------------------------------
  // 1. User registration and avatar checks
  // ------------------------------------------------

  console.log('\n[1/8] Checking user registration and avatars...');

  const clientA = await register('client', 'ClientA');
  const clientB = await register('client', 'ClientB');
  const freelancer = await register('freelancer', 'Freelancer');

  assert(
    inferAvatarStyle('Rasesh Varshney') === 'masculine',
    'Rasesh should receive the expected starting avatar'
  );

  assert(
    inferAvatarStyle('Neha Sharma') === 'feminine',
    'Known feminine first name should receive the matching avatar'
  );

  assert(
    inferAvatarStyle('Unknown Name') === 'neutral',
    'Unknown names must use a neutral avatar'
  );

  assert(
    freelancer.user.avatar.startsWith('/api/avatar?'),
    'Registration should create an illustrated avatar'
  );

  const avatarResponse = await fetch(
    `http://127.0.0.1:${port}${freelancer.user.avatar}`
  );

  assert(
    avatarResponse.ok &&
    (avatarResponse.headers.get('content-type') || '')
      .includes('image/svg+xml'),
    'Avatar image endpoint did not render'
  );

  assert(
    (await avatarResponse.text()).includes('prefers-reduced-motion'),
    'Avatar animation must support reduced motion'
  );

  assert(
    clientA.user.wallet_balance === 0 &&
    freelancer.user.wallet_balance === 0,
    'New users must start with real zero balances'
  );

  // ------------------------------------------------
  // 2. Demo billing and subscription checks
  // ------------------------------------------------

  console.log('\n[2/8] Checking demo billing and subscriptions...');

  const billing = await api('/billing/config');

  assert(
    billing.provider === 'demo' &&
    billing.simulation === true,
    'Billing must be labeled as a simulation'
  );

  await api('/subscriptions', {
    token: clientA.token,
    method: 'POST',
    expected: 409,
    body: {
      planId: 'pro',
      billingCycle: 'monthly',
    },
  });

  await api('/billing/checkout', {
    token: clientA.token,
    method: 'POST',
    expected: 400,
    body: {
      planId: 'pro',
      billingCycle: 'monthly',
      paymentMethod: 'real_card',
    },
  });

  const demoCheckout = await api('/billing/checkout', {
    token: clientA.token,
    method: 'POST',
    expected: 201,
    body: {
      planId: 'pro',
      billingCycle: 'yearly',
      paymentMethod: 'demo_card',
      amountCents: 1,
    },
  });

  assert(
    demoCheckout.simulation &&
    demoCheckout.receipt.amountCents === 18000,
    'Demo total must come from the server plan price'
  );

  const repeatedCheckout = await api('/billing/checkout', {
    token: clientA.token,
    method: 'POST',
    expected: 200,
    body: {
      planId: 'pro',
      billingCycle: 'yearly',
      paymentMethod: 'demo_card',
    },
  });

  assert(
    repeatedCheckout.alreadyActive &&
    repeatedCheckout.receipt.id === demoCheckout.receipt.id,
    'Repeating demo checkout created a second receipt'
  );

  const receiptsA = await api('/billing/receipts', {
    token: clientA.token,
  });

  const receiptsB = await api('/billing/receipts', {
    token: clientB.token,
  });

  assert(
    receiptsA.some((item) => item.id === demoCheckout.receipt.id),
    'Owner cannot see demo receipt'
  );

  assert(
    !receiptsB.some((item) => item.id === demoCheckout.receipt.id),
    'Another user can see private demo receipt'
  );

  const afterCheckout = await api('/auth/me', {
    token: clientA.token,
  });

  assert(
    afterCheckout.user.subscription_plan === 'pro' &&
    afterCheckout.user.subscription_status === 'demo_active',
    'Demo plan was not persisted'
  );

  assert(
    afterCheckout.user.wallet_balance === 0,
    'Demo checkout changed wallet balance'
  );

  await api('/subscriptions', {
    token: clientA.token,
    method: 'POST',
    body: {
      planId: 'free',
      billingCycle: 'monthly',
    },
  });

  const afterCancel = await api('/auth/me', {
    token: clientA.token,
  });

  assert(
    afterCancel.user.subscription_plan === 'free',
    'Could not switch back to Free'
  );

  // ------------------------------------------------
  // 3. Profile and avatar persistence checks
  // ------------------------------------------------

  console.log('\n[3/8] Checking profile and avatar persistence...');

  const profile = await api('/auth/profile', {
    token: freelancer.token,
    method: 'PATCH',
    body: {
      title: 'Live Data Engineer',
      hourlyRate: 72,
      skills: ['Node.js', 'SQLite'],
    },
  });

  assert(
    profile.user.title === 'Live Data Engineer',
    'Profile update was not persisted'
  );

  const illustratedProfile = await api('/auth/profile', {
    token: freelancer.token,
    method: 'PATCH',
    body: {
      name: 'Rasesh Test',
      avatarStyle: 'masculine',
    },
  });

  assert(
    illustratedProfile.user.avatar.includes('seed=Rasesh%20Test') &&
    illustratedProfile.user.avatar.includes('style=masculine'),
    'Chosen avatar style was not saved with the current name'
  );

  assert(
    db.prepare(
      'SELECT avatar FROM talents WHERE user_id = ?'
    ).get(freelancer.user.id).avatar === illustratedProfile.user.avatar,
    'Directory avatar did not update'
  );

  const customProfile = await api('/auth/profile', {
    token: freelancer.token,
    method: 'PATCH',
    body: {
      avatar: 'https://example.com/my-photo.png',
    },
  });

  assert(
    customProfile.user.avatar === 'https://example.com/my-photo.png',
    'Custom photo was not preserved'
  );

  await api('/auth/profile', {
    token: freelancer.token,
    method: 'PATCH',
    body: {
      avatarStyle: 'neutral',
    },
  });

  // ------------------------------------------------
  // 4. Avatar upload validation
  // ------------------------------------------------

  console.log('\n[4/8] Checking avatar upload validation...');

  const tinyPng =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==';

  await api('/auth/avatar', {
    token: freelancer.token,
    method: 'PUT',
    expected: 400,
    body: {
      mimeType: 'image/svg+xml',
      contentBase64: tinyPng,
    },
  });

  await api('/auth/avatar', {
    token: freelancer.token,
    method: 'PUT',
    expected: 400,
    body: {
      mimeType: 'image/png',
      contentBase64: Buffer.from('not a photo').toString('base64'),
    },
  });

  const uploadedPhoto = await api('/auth/avatar', {
    token: freelancer.token,
    method: 'PUT',
    body: {
      mimeType: 'image/png',
      contentBase64: tinyPng,
    },
  });

  assert(
    uploadedPhoto.user.avatar.startsWith(
      `/api/avatar/photo/${freelancer.user.id}`
    ),
    'Uploaded photo URL was not saved'
  );

  assert(
    db.prepare(
      'SELECT avatar FROM talents WHERE user_id = ?'
    ).get(freelancer.user.id).avatar === uploadedPhoto.user.avatar,
    'Uploaded photo did not reach public talent profile'
  );

  const photoResponse = await fetch(
    `http://127.0.0.1:${port}${uploadedPhoto.user.avatar}`
  );

  assert(
    photoResponse.ok &&
    (photoResponse.headers.get('content-type') || '')
      .includes('image/png'),
    'Uploaded photo was not served'
  );

  assert(
    Buffer.compare(
      Buffer.from(await photoResponse.arrayBuffer()),
      Buffer.from(tinyPng, 'base64')
    ) === 0,
    'Uploaded photo bytes changed'
  );

  const backToIllustration = await api('/auth/profile', {
    token: freelancer.token,
    method: 'PATCH',
    body: {
      avatarStyle: 'masculine',
    },
  });

  assert(
    backToIllustration.user.avatar.includes('style=masculine'),
    'Illustrated avatar was not restored'
  );

  assert(
    !db.prepare(
      'SELECT user_id FROM profile_photos WHERE user_id = ?'
    ).get(freelancer.user.id),
    'Old photo should be removed when illustration is chosen'
  );

  // ------------------------------------------------
  // 5. Project and proposal isolation
  // ------------------------------------------------

  console.log('\n[5/8] Checking project and proposal isolation...');

  const projectResult = await api('/projects', {
    token: clientA.token,
    method: 'POST',
    expected: 201,
    body: {
      title: `Isolation Project ${stamp}`,
      description: 'Private live workspace test',
      budget: '$2,000',
    },
  });

  const project = projectResult.project;

  createdProjectIds.push(project.id);

  const mineA = await api('/projects?scope=mine', {
    token: clientA.token,
  });

  const mineB = await api('/projects?scope=mine', {
    token: clientB.token,
  });

  assert(
    mineA.some((item) => item.id === project.id),
    'Owner cannot see their project'
  );

  assert(
    !mineB.some((item) => item.id === project.id),
    'Another client can see a private workspace project'
  );

  await api(`/projects/${project.id}`, {
    token: clientB.token,
    method: 'PATCH',
    expected: 403,
    body: {
      status: 'Completed',
    },
  });

  await api('/proposals', {
    token: freelancer.token,
    method: 'POST',
    expected: 400,
    body: {
      project_id: project.id,
      bid_amount: '$0',
      duration: '2 Weeks',
      pitch: 'Invalid bid',
    },
  });

  await api('/proposals', {
    token: freelancer.token,
    method: 'POST',
    expected: 400,
    body: {
      project_id: project.id,
      bid_amount: '$100',
      duration: '2 Weeks',
      pitch: ' ',
    },
  });

  await api('/team', {
    token: clientA.token,
    method: 'POST',
    expected: 400,
    body: {
      projectId: project.id,
      email: 'invalid-address',
    },
  });

  await api('/team', {
    token: clientA.token,
    method: 'POST',
    expected: 201,
    body: {
      projectId: project.id,
      email: freelancer.user.email,
    },
  });

  await api('/team', {
    token: clientA.token,
    method: 'POST',
    expected: 409,
    body: {
      projectId: project.id,
      email: freelancer.user.email,
    },
  });

  await api('/bookmarks/toggle', {
    token: clientA.token,
    method: 'POST',
    expected: 404,
    body: {
      itemType: 'project',
      itemId: 'missing-project',
    },
  });

  const proposal = await api('/proposals', {
    token: freelancer.token,
    method: 'POST',
    expected: 201,
    body: {
      project_id: project.id,
      bid_amount: '$1,900',
      duration: '2 Weeks',
      pitch: 'Live proposal',
    },
  });

  assert(
    proposal.proposal.project_id === project.id,
    'Proposal was not linked to the project'
  );

  const proposalsA = await api('/proposals', {
    token: clientA.token,
  });

  const proposalsB = await api('/proposals', {
    token: clientB.token,
  });

  assert(
    proposalsA.some((item) => item.id === proposal.proposal.id),
    'Project owner cannot see proposal'
  );

  assert(
    !proposalsB.some((item) => item.id === proposal.proposal.id),
    'Unrelated client can see proposal'
  );

  await api(`/proposals/${proposal.proposal.id}/status`, {
    token: clientA.token,
    method: 'PATCH',
    expected: 400,
    body: {
      status: 'Arbitrary Status',
    },
  });

  assert(
    db.prepare('SELECT status FROM proposals WHERE id = ?')
      .get(proposal.proposal.id).status === 'In Review',
    'Invalid status changed the proposal'
  );

  await api(`/proposals/${proposal.proposal.id}/status`, {
    token: clientA.token,
    method: 'PATCH',
    body: {
      status: 'Accepted',
    },
  });

  const contracts = await api('/contracts', {
    token: freelancer.token,
  });

  const acceptedContract = contracts.find(
    (item) => item.title === project.title
  );

  assert(
    acceptedContract,
    'Accepted proposal did not create a live contract'
  );

  assert(
    acceptedContract.progress === 0,
    'New contract should start at zero progress'
  );

  assert(
    acceptedContract.escrowLocked === '$0.00',
    'Unfunded contract claimed held funds'
  );

  assert(
    acceptedContract.deadline === project.deadline,
    'Contract deadline did not match the project'
  );

  await api(`/proposals/${proposal.proposal.id}/status`, {
    token: clientA.token,
    method: 'PATCH',
    body: {
      status: 'Accepted',
    },
  });

  assert(
    db.prepare(
      'SELECT COUNT(*) AS count FROM contracts WHERE project_id = ? AND freelancer_id = ?'
    ).get(project.id, freelancer.user.id).count === 1,
    'Accepting the same proposal twice created duplicate contracts'
  );

  // ------------------------------------------------
  // 6. Contract and payment checks
  // ------------------------------------------------

  console.log('\n[6/8] Checking contracts and payment isolation...');

  await api('/contracts', {
    token: clientA.token,
    method: 'POST',
    expected: 400,
    body: {
      title: 'Invalid budget',
      freelancerId: freelancer.user.id,
      budget: 0,
    },
  });

  const smallOffer = await api('/contracts', {
    token: clientA.token,
    method: 'POST',
    expected: 201,
    body: {
      title: `Precision ${stamp}`,
      freelancerId: freelancer.user.id,
      budget: 0.29,
    },
  });

  assert(
    smallOffer.contract.rate === '$0.29',
    'Valid cent amounts must remain precise'
  );

  await api('/contracts', {
    token: clientB.token,
    method: 'POST',
    expected: 404,
    body: {
      title: 'Foreign project',
      freelancerId: freelancer.user.id,
      budget: 100,
      projectId: project.id,
    },
  });

  const offer = await api('/contracts', {
    token: clientA.token,
    method: 'POST',
    expected: 201,
    body: {
      title: `Offer ${stamp}`,
      freelancerId: freelancer.user.id,
      budget: 125,
    },
  });

  assert(
    offer.message.includes('Funding has not been collected'),
    'New contract incorrectly claims payment was collected'
  );

  const unfunded = db.prepare(`
    SELECT id
    FROM payments
    WHERE client_id = ?
      AND milestone LIKE 'Funding required:%'
    ORDER BY created_at DESC
    LIMIT 1
  `).get(clientA.user.id);

  assert(
    Boolean(unfunded),
    'Funding-required payment record was not created'
  );

  await api(`/payments/${unfunded.id}/release`, {
    token: clientA.token,
    method: 'PATCH',
    expected: 409,
  });

  const paymentId = `release-${stamp}`;

  // Add simulated funds through the real demo-deposit API.
  await api('/wallet/demo-deposit', {
    token: clientA.token,
    method: 'POST',
    expected: 201,
    body: {
      amount: 25,
    },
  });

  // Create a payment that is genuinely awaiting funding.
  db.prepare(`
    INSERT INTO payments (
      id,
      milestone,
      project,
      recipient,
      recipient_id,
      amount,
      status,
      date,
      escrow_protected,
      client_id,
      project_id
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    paymentId,
    'Demo milestone',
    project.title,
    freelancer.user.name,
    freelancer.user.id,
    '$25.00',
    'Pending Funding',
    'Today',
    0,
    clientA.user.id,
    project.id
  );

  const walletBeforeFunding = await api('/wallet', {
    token: clientA.token,
  });

  // An unrelated client must not be able to fund the payment.
  await api(`/payments/${paymentId}/fund`, {
    token: clientB.token,
    method: 'PATCH',
    expected: 403,
  });

  // Fund through the actual escrow-funding endpoint.
  const fundingResult = await api(`/payments/${paymentId}/fund`, {
    token: clientA.token,
    method: 'PATCH',
  });

  // The API returns escrowProtected as a Boolean, not escrow_protected.
  assert(
    fundingResult.payment.status === 'In Escrow' &&
    fundingResult.payment.escrowProtected === true,
    'Payment was not moved into protected escrow'
  );

  // Verify that the protected escrow state was persisted in SQLite.
  const fundedPayment = db.prepare(`
    SELECT status, escrow_protected
    FROM payments
    WHERE id = ?
  `).get(paymentId);

  assert(
    fundedPayment &&
    fundedPayment.status === 'In Escrow' &&
    Number(fundedPayment.escrow_protected) === 1,
    'Database did not persist the protected escrow status'
  );

  const walletAfterFunding = await api('/wallet', {
    token: clientA.token,
  });

  assert(
    Math.abs(
      Number(walletAfterFunding.walletBalance) -
      (Number(walletBeforeFunding.walletBalance) - 25)
    ) < 0.001,
    'Funding did not deduct exactly $25 from the client wallet'
  );

  const walletBeforeRelease = await api('/wallet', {
    token: freelancer.token,
  });

  // Another client must not release this payment.
  await api(`/payments/${paymentId}/release`, {
    token: clientB.token,
    method: 'PATCH',
    expected: 403,
  });

  // The payment owner can release the funded escrow.
  await api(`/payments/${paymentId}/release`, {
    token: clientA.token,
    method: 'PATCH',
  });

  const walletAfterRelease = await api('/wallet', {
    token: freelancer.token,
  });

  assert(
    Math.abs(
      Number(walletAfterRelease.walletBalance) -
      (Number(walletBeforeRelease.walletBalance) + 25)
    ) < 0.001,
    'Escrow release did not credit the freelancer wallet'
  );

  assert(
    walletAfterRelease.transactions.length ===
      walletBeforeRelease.transactions.length + 1,
    'Escrow release did not create exactly one ledger entry'
  );

  // A second release must not credit the wallet again.
  await api(`/payments/${paymentId}/release`, {
    token: clientA.token,
    method: 'PATCH',
    expected: 400,
  });

  const walletAfterRetry = await api('/wallet', {
    token: freelancer.token,
  });

  assert(
    Number(walletAfterRetry.walletBalance) ===
      Number(walletAfterRelease.walletBalance),
    'Repeated escrow release credited the wallet twice'
  );

  // ------------------------------------------------
  // 7. Messaging isolation
  // ------------------------------------------------

  console.log('\n[7/8] Checking private messaging...');

  await api('/messages', {
    token: clientA.token,
    method: 'POST',
    expected: 400,
    body: {
      recipientId: freelancer.user.id,
      text: 42,
    },
  });

  const message = await api('/messages', {
    token: clientA.token,
    method: 'POST',
    expected: 201,
    body: {
      recipientId: freelancer.user.id,
      project: project.title,
      text: 'Private workspace message',
    },
  });

  const followup = await api('/messages', {
    token: clientA.token,
    method: 'POST',
    expected: 201,
    body: {
      thread_id: message.threadId,
      project: 'Forged project',
      text: 'Follow up',
    },
  });

  assert(
    followup.message.project === project.title,
    'Message changed its conversation project'
  );

  const freelancerThreads = await api('/messages', {
    token: freelancer.token,
  });

  const senderThreads = await api('/messages', {
    token: clientA.token,
  });

  assert(
    senderThreads.find((thread) => thread.id === message.threadId).unread === 0,
    'Sender saw their own messages as unread'
  );

  assert(
    freelancerThreads.find((thread) => thread.id === message.threadId).unread === 2,
    'Recipient unread count did not include both messages'
  );

  await api(`/messages/${message.threadId}/read`, {
    token: clientB.token,
    method: 'PATCH',
    expected: 403,
  });

  await api(`/messages/${message.threadId}/read`, {
    token: freelancer.token,
    method: 'PATCH',
  });

  const readThreads = await api('/messages', {
    token: freelancer.token,
  });

  assert(
    readThreads.find((thread) => thread.id === message.threadId).unread === 0,
    'Marking a conversation read did not clear unread count'
  );

  await api('/messages', {
    token: freelancer.token,
    method: 'POST',
    expected: 201,
    body: {
      thread_id: message.threadId,
      text: 'Reply after reading',
    },
  });

  const repliedThreads = await api('/messages', {
    token: clientA.token,
  });

  assert(
    repliedThreads.find((thread) => thread.id === message.threadId).unread === 1,
    'Reply was not unread for the other participant'
  );

  const unrelatedThreads = await api('/messages', {
    token: clientB.token,
  });

  assert(
    freelancerThreads.some((thread) => thread.id === message.threadId),
    'Recipient cannot see live message'
  );

  assert(
    !unrelatedThreads.some((thread) => thread.id === message.threadId),
    'Unrelated user can see private message'
  );

  // ------------------------------------------------
  // 8. File access isolation
  // ------------------------------------------------

  console.log('\n[8/8] Checking file access isolation...');

  await api('/files', {
    token: clientA.token,
    method: 'POST',
    expected: 400,
    body: {
      name: 'invalid.txt',
      projectId: project.id,
      contentBase64: 'not base64!',
    },
  });

  const upload = await api('/files', {
    token: clientA.token,
    method: 'POST',
    expected: 201,
    body: {
      name: 'live-proof.txt',
      size: '0.02 KB',
      mimeType: 'text/plain',
      contentBase64: Buffer.from(
        'live workspace proof'
      ).toString('base64'),
      projectId: project.id,
      project: project.title,
    },
  });

  assert(
    upload.file.size === '0.02 KB',
    'Uploaded file size was not derived from bytes'
  );

  const filesA = await api('/files', {
    token: clientA.token,
  });

  const filesB = await api('/files', {
    token: clientB.token,
  });

  assert(
    filesA.some((file) => file.id === upload.file.id),
    'Uploaded file is missing from owner workspace'
  );

  assert(
    !filesB.some((file) => file.id === upload.file.id),
    'Unrelated user can see uploaded file'
  );

  console.log('\nLive-data isolation and demo billing checks passed.');
}

// --------------------------------------------------
// Execute and cleanup
// --------------------------------------------------

main()
  .catch((error) => {
    console.error('\nLive-data test failed:');
    console.error(error.stack || error);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      // Stop the server before touching the database.
      await stopServer(server);

      // Clean test records only after server shutdown.
      cleanup();
    } catch (error) {
      console.error('\nLive-data cleanup failed:');
      console.error(error.stack || error);
      process.exitCode = 1;
    } finally {
      // Release the parent process database connection.
      try {
        db.close();
      } catch (error) {
        console.error(
          'Database close warning:',
          error.message
        );
        process.exitCode = 1;
      }
    }
  });
