const assert = require('node:assert/strict');

const BASE_URL = process.env.TEST_API_URL || 'http://localhost:5000';

async function request(path, token, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${BASE_URL}${path}`, { ...options, headers });
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : await response.text();
  return { status: response.status, data };
}

async function login(email, role) {
  const response = await request('/api/auth/login', null, {
    method: 'POST',
    body: JSON.stringify({ email, password: 'password123', role }),
  });
  assert.equal(response.status, 200);
  return response.data;
}

async function run() {
  console.log('\n--- Productivity Suite API Integration ---');
  assert.equal((await request('/api/productivity/workspace')).status, 401, 'Workspace endpoints require authentication');

  const client = await login('sarah@cloudscale.ai', 'client');
  const freelancer = await login('arjun@workverse.io', 'freelancer');
  const clientToken = client.token;
  const freelancerToken = freelancer.token;
  const observer = await request('/api/auth/register', null, {
    method: 'POST',
    body: JSON.stringify({
      name: 'Productivity Observer',
      email: 'productivity-observer@example.test',
      password: 'test-password-123',
      role: 'client',
    }),
  });
  assert.equal(observer.status, 201);

  const projectResponse = await request('/api/projects', clientToken, {
    method: 'POST',
    body: JSON.stringify({
      title: 'Productivity suite integration project',
      description: 'Build and validate a secure client project workflow.',
      budget: '$2,000',
      deadline: '2027-01-15',
    }),
  });
  assert.equal(projectResponse.status, 201);
  const projectId = projectResponse.data.project.id;

  const contractResponse = await request('/api/contracts', clientToken, {
    method: 'POST',
    body: JSON.stringify({
      title: 'Productivity suite contract',
      freelancerId: freelancer.user.id,
      budget: 1200,
      type: 'Fixed Price',
      deadline: '2027-01-15',
      projectId,
    }),
  });
  assert.equal(contractResponse.status, 201, JSON.stringify(contractResponse.data));
  const contractId = contractResponse.data.contract.id;
  assert.equal((await request(`/api/contracts/${contractId}`, clientToken, {
    method: 'PATCH', body: JSON.stringify({ status: 'Completed', progress: 50 }),
  })).status, 400, 'Completed contracts cannot retain partial progress');
  const observerWorkspace = await request('/api/productivity/workspace', observer.data.token);
  assert.equal(observerWorkspace.status, 200);
  assert(!observerWorkspace.data.projects.some((project) => project.id === projectId), 'Private projects are hidden from unrelated users');
  assert.equal((await request(`/api/productivity/budgets/${projectId}`, observer.data.token)).status, 404);

  const taskResponse = await request('/api/kanban', clientToken, {
    method: 'POST',
    body: JSON.stringify({ title: 'Test task deadline', projectId }),
  });
  assert.equal(taskResponse.status, 201, JSON.stringify(taskResponse.data));
  const taskId = taskResponse.data.task.id;
  for (const body of [{}, { dueAt: '2027-02-30T12:00:00Z' }]) {
    const invalidDeadline = await request(`/api/productivity/tasks/${taskId}/deadline`, clientToken, {
      method: 'PATCH', body: JSON.stringify(body),
    });
    assert.equal(invalidDeadline.status, 400);
  }
  const taskDeadline = await request(`/api/productivity/tasks/${taskId}/deadline`, clientToken, {
    method: 'PATCH',
    body: JSON.stringify({ dueAt: '2027-01-10T12:00:00.000Z' }),
  });
  assert.equal(taskDeadline.status, 200);
  const calendar = await request(`/api/productivity/calendar?projectId=${projectId}`, clientToken);
  assert.equal(calendar.status, 200);
  assert(calendar.data.events.some((event) => event.type === 'task' && event.id === `task-${taskId}`));
  const reversedCalendar = await request('/api/productivity/calendar?from=2027-01-16&to=2027-01-15', clientToken);
  assert.equal(reversedCalendar.status, 400);
  const impossibleCalendar = await request('/api/productivity/calendar?from=2027-02-30', clientToken);
  assert.equal(impossibleCalendar.status, 400, 'Impossible calendar dates must be rejected');
  assert.equal((await request('/api/productivity/calendar?from=January%2010,%202027', clientToken)).status,
    400, 'Calendar filters must use ISO dates');
  const sameDayCalendar = await request('/api/productivity/calendar?from=2027-01-10T12:00:00Z&to=2027-01-10', clientToken);
  assert.equal(sameDayCalendar.status, 200, 'An end date includes the whole selected day');
  const endDayCalendar = await request(`/api/productivity/calendar?projectId=${projectId}&to=2027-01-10`, clientToken);
  assert(endDayCalendar.data.events.some((event) => event.id === `task-${taskId}`),
    'Date-only end filter should include tasks later on that day');
  assert.equal((await request(`/api/kanban/${taskId}/column`, clientToken, {
    method: 'PATCH', body: JSON.stringify({ column: 'done' }),
  })).status, 200);
  const doneTaskCalendar = await request(`/api/productivity/calendar?projectId=${projectId}`, clientToken);
  assert(!doneTaskCalendar.data.events.some((event) => event.id === `task-${taskId}`),
    'Completed tasks should leave the upcoming calendar');

  const reminder = await request('/api/productivity/reminders', clientToken, {
    method: 'POST',
    body: JSON.stringify({ title: 'Follow up with freelancer', dueAt: '2027-01-11T12:00:00.000Z', projectId }),
  });
  assert.equal(reminder.status, 201);
  const otherProject = await request('/api/projects', clientToken, {
    method: 'POST',
    body: JSON.stringify({ title: 'Other reminder project', description: 'Keep tasks linked to the right project.', budget: '$500', deadline: '2027-01-20' }),
  });
  assert.equal(otherProject.status, 201);
  const otherProjectTask = await request('/api/kanban', clientToken, {
    method: 'POST', body: JSON.stringify({ title: 'Other project follow-up', projectId: otherProject.data.project.id }),
  });
  assert.equal(otherProjectTask.status, 201);
  const mismatchedReminder = await request('/api/productivity/reminders', clientToken, {
    method: 'POST',
    body: JSON.stringify({ title: 'Invalid project link', dueAt: '2027-01-11T12:00:00Z', projectId, taskId: otherProjectTask.data.task.id }),
  });
  assert.equal(mismatchedReminder.status, 400, 'Task reminders cannot claim another project');
  const otherUserReminder = await request(`/api/productivity/reminders/${reminder.data.reminder.id}`, freelancerToken, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'completed' }),
  });
  assert.equal(otherUserReminder.status, 404, 'Reminder ownership is enforced');
  const observerReminders = await request('/api/productivity/reminders', observer.data.token);
  assert(!observerReminders.data.reminders.some((entry) => entry.id === reminder.data.reminder.id), 'Reminders are private to their owner');
  assert.equal((await request('/api/productivity/reminders', clientToken, {
    method: 'POST',
    body: JSON.stringify({ title: 'Bad date', dueAt: 'not-a-date', projectId }),
  })).status, 400, 'Invalid reminder dates are rejected');
  assert.equal((await request('/api/productivity/reminders', clientToken, {
    method: 'POST',
    body: JSON.stringify({ title: 'Impossible date', dueAt: '2027-02-30T12:00:00Z', projectId }),
  })).status, 400, 'Impossible reminder dates are rejected');
  const completedReminder = await request(`/api/productivity/reminders/${reminder.data.reminder.id}`, clientToken, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'completed' }),
  });
  assert.equal(completedReminder.status, 200);

  const budget = await request(`/api/productivity/budgets/${projectId}`, clientToken, {
    method: 'PUT',
    body: JSON.stringify({ amount: 2500 }),
  });
  assert.equal(budget.status, 200);
  const transaction = await request(`/api/productivity/budgets/${projectId}/transactions`, clientToken, {
    method: 'POST',
    body: JSON.stringify({ type: 'expense', amount: 125.5, description: 'Integration test expense' }),
  });
  assert.equal(transaction.status, 201);
  assert.equal(transaction.data.budget.remaining, 2374.5);
  const paymentRecord = await request(`/api/productivity/budgets/${projectId}/transactions`, clientToken, {
    method: 'POST',
    body: JSON.stringify({ type: 'payment', amount: 300, description: 'Integration test payment record' }),
  });
  assert.equal(paymentRecord.status, 201);
  assert.equal(paymentRecord.data.budget.spent, 125.5, 'Payment records remain in history but do not increase expenses');
  assert.equal(paymentRecord.data.budget.remaining, 2374.5);
  const freelancerBudget = await request(`/api/productivity/budgets/${projectId}`, freelancerToken);
  assert.equal(freelancerBudget.status, 200, 'A contracted freelancer can read project financial details');
  assert.equal((await request(`/api/productivity/budgets/${projectId}`, freelancerToken, {
    method: 'PUT',
    body: JSON.stringify({ amount: 5000 }),
  })).status, 403, 'Only the project owner can edit the budget');

  assert.equal((await request(`/api/projects/${projectId}`, clientToken, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'Completed', progress: 50 }),
  })).status, 400, 'Completed projects cannot retain partial progress');
  const completedProject = await request(`/api/projects/${projectId}`, clientToken, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'Completed' }),
  });
  assert.equal(completedProject.status, 200);
  assert.equal(completedProject.data.project.progress, 100);
  const completedCalendar = await request(`/api/productivity/calendar?projectId=${projectId}`, clientToken);
  assert.equal(completedCalendar.status, 200);
  assert(!completedCalendar.data.events.some((event) => event.type === 'project' && event.projectId === projectId),
    'Completed project deadline still appears on the calendar');
  const talentBeforeReview = (await request('/api/talents')).data.find((entry) => entry.userId === freelancer.user.id);
  const review = await request('/api/productivity/feedback', clientToken, {
    method: 'POST',
    body: JSON.stringify({ projectId, rating: 5, feedback: 'Clear communication and excellent delivery.' }),
  });
  assert.equal(review.status, 201, JSON.stringify(review.data));
  assert.equal((await request('/api/productivity/feedback', clientToken, {
    method: 'POST',
    body: JSON.stringify({ projectId, rating: 4, feedback: 'A second review should be rejected.' }),
  })).status, 409);
  const freelancerReviews = await request(`/api/productivity/feedback?freelancerId=${freelancer.user.id}`, freelancerToken);
  assert(freelancerReviews.data.reviews.some((entry) => entry.feedback === 'Clear communication and excellent delivery.'));
  const talentDirectory = await request('/api/talents');
  const reviewedTalent = talentDirectory.data.find((entry) => entry.userId === freelancer.user.id);
  assert.equal(reviewedTalent.reviewsCount, talentBeforeReview.reviewsCount + 1,
    'A duplicate review must not update the talent rating count twice');
  assert(reviewedTalent?.reviews.some((entry) => entry.text === 'Clear communication and excellent delivery.'), 'Saved reviews appear on the freelancer profile');

  assert.equal((await request(`/api/contracts/${contractId}`, clientToken, {
    method: 'PATCH', body: JSON.stringify({ status: 'Paused' }),
  })).status, 200);
  assert.equal((await request('/api/productivity/time/start', freelancerToken, {
    method: 'POST', body: JSON.stringify({ contractId }),
  })).status, 409, 'Paused contracts cannot start time tracking');
  assert.equal((await request(`/api/contracts/${contractId}`, clientToken, {
    method: 'PATCH', body: JSON.stringify({ status: 'In Progress' }),
  })).status, 200);
  const timer = await request('/api/productivity/time/start', freelancerToken, {
    method: 'POST',
    body: JSON.stringify({ contractId }),
  });
  assert.equal(timer.status, 201, JSON.stringify(timer.data));
  const duplicateTimer = await request('/api/productivity/time/start', freelancerToken, {
    method: 'POST',
    body: JSON.stringify({ contractId }),
  });
  assert.equal(duplicateTimer.status, 409, 'Only one timer may be open for a user');
  const pausedTimer = await request(`/api/productivity/time/${timer.data.timer.id}/pause`, freelancerToken, { method: 'PATCH' });
  assert.equal(pausedTimer.status, 200);
  assert.equal((await request(`/api/contracts/${contractId}`, clientToken, {
    method: 'PATCH', body: JSON.stringify({ status: 'Paused' }),
  })).status, 200);
  assert.equal((await request(`/api/productivity/time/${timer.data.timer.id}/resume`, freelancerToken, { method: 'PATCH' })).status,
    409, 'Paused contracts cannot resume time tracking');
  assert.equal((await request(`/api/contracts/${contractId}`, clientToken, {
    method: 'PATCH', body: JSON.stringify({ status: 'In Progress' }),
  })).status, 200);
  const resumedTimer = await request(`/api/productivity/time/${timer.data.timer.id}/resume`, freelancerToken, { method: 'PATCH' });
  assert.equal(resumedTimer.status, 200);
  const stoppedTimer = await request(`/api/productivity/time/${timer.data.timer.id}/stop`, freelancerToken, { method: 'PATCH' });
  assert.equal(stoppedTimer.status, 200);
  const timeSummary = await request('/api/productivity/time', freelancerToken);
  assert(timeSummary.data.entries.some((entry) => entry.id === timer.data.timer.id && entry.state === 'stopped'));
  assert.equal(typeof timeSummary.data.summary.week, 'number');
  assert.equal((await request('/api/productivity/time', clientToken)).status, 403, 'Time entries are freelancer-only');
  const completedContract = await request(`/api/contracts/${contractId}`, clientToken, {
    method: 'PATCH', body: JSON.stringify({ status: 'Completed' }),
  });
  assert.equal(completedContract.status, 200);
  assert.equal(completedContract.data.progress, 100);

  const draft = await request('/api/productivity/proposal-draft', freelancerToken, {
    method: 'POST',
    body: JSON.stringify({ projectId: 'proj-2', timeline: 'Three weeks', pricing: '$1,500 fixed' }),
  });
  assert.equal(draft.status, 200, JSON.stringify(draft.data));
  assert.equal(draft.data.source, 'template');
  for (const section of ['introduction', 'understanding', 'approach', 'timeline', 'pricing']) {
    assert.equal(typeof draft.data.draft[section], 'string');
    assert(draft.data.draft[section].length > 0);
  }
  assert.equal((await request('/api/productivity/proposal-draft', clientToken, {
    method: 'POST',
    body: JSON.stringify({ projectId: 'proj-2' }),
  })).status, 403, 'Proposal drafting is freelancer-only');

  console.log('Productivity suite: deadlines, reminders, budget, feedback, timer lifecycle, authorization, and proposal drafts passed.');
}

run().catch((error) => {
  console.error('Productivity suite integration failed:', error);
  process.exitCode = 1;
});
