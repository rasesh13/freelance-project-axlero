const express = require('express');
const { randomUUID } = require('node:crypto');

function createProductivityRouter({ db, authenticateToken, requireRole }) {
  const router = express.Router();
  router.use(authenticateToken);

  function hasProjectAccess(user, projectId) {
    if (!projectId) return false;
    return Boolean(db.prepare(`
      SELECT p.id
      FROM projects p
      WHERE p.id = ?
        AND (
          p.client_id = ?
          OR EXISTS (
            SELECT 1 FROM contracts c
            WHERE c.project_id = p.id AND c.freelancer_id = ?
          )
          OR EXISTS (
            SELECT 1 FROM proposals pr
            WHERE pr.project_id = p.id AND pr.candidate_id = ? AND pr.status = 'Accepted'
          )
          OR EXISTS (
            SELECT 1 FROM team_members tm
            WHERE tm.project_id = p.id AND tm.member_user_id = ?
          )
        )
    `).get(projectId, user.id, user.id, user.id, user.id));
  }

  function getProjectForUser(user, projectId) {
    if (!hasProjectAccess(user, projectId)) return null;
    return db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId);
  }

  function canViewProjectFinancials(user, project) {
    if (!project) return false;
    if (project.client_id === user.id) return true;
    return Boolean(db.prepare(`
      SELECT id FROM contracts
      WHERE project_id = ? AND freelancer_id = ? AND client_id = ?
      LIMIT 1
    `).get(project.id, user.id, project.client_id));
  }

  function secondsForEntry(entry, now = Date.now()) {
    const accumulated = Number(entry.accumulated_seconds) || 0;
    if (entry.state !== 'running') return accumulated;
    const started = Date.parse(entry.last_started_at);
    return accumulated + (Number.isFinite(started) ? Math.max(0, Math.floor((now - started) / 1000)) : 0);
  }

  function isValidDueAt(value) {
    if (typeof value !== 'string' || !value.trim() || Number.isNaN(Date.parse(value))) return false;
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}(?:T[0-9]{2}:[0-9]{2}(?::[0-9]{2}(?:\.[0-9]{1,3})?)?(?:Z|[+-][0-9]{2}:[0-9]{2})?)?$/.test(value.trim())) return false;
    const match = /^([0-9]{4})-([0-9]{2})-([0-9]{2})(?:T|$)/.exec(value.trim());
    if (!match) return true;
    const calendarDate = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    return calendarDate.getUTCFullYear() === Number(match[1]) &&
      calendarDate.getUTCMonth() + 1 === Number(match[2]) && calendarDate.getUTCDate() === Number(match[3]);
  }

  function formatTimer(entry) {
    if (!entry) return null;
    return {
      id: entry.id,
      projectId: entry.project_id,
      contractId: entry.contract_id,
      projectTitle: entry.project_title,
      startedAt: entry.started_at,
      lastStartedAt: entry.last_started_at,
      state: entry.state,
      seconds: secondsForEntry(entry),
    };
  }

  function getBudgetSummary(project) {
    const budget = db.prepare('SELECT amount, updated_at FROM project_budgets WHERE project_id = ?').get(project.id);
    const amount = budget
      ? Number(budget.amount)
      : Number(project.budget_max || project.budget_min || 0);
    const transactions = db.prepare(`
      SELECT id, type, amount, description, recorded_by, created_at
      FROM project_transactions
      WHERE project_id = ?
      ORDER BY created_at DESC
    `).all(project.id);
    const spent = transactions
      .filter((item) => item.type === 'expense')
      .reduce((sum, item) => sum + Number(item.amount), 0);
    return {
      projectId: project.id,
      projectTitle: project.title,
      budget: amount,
      spent,
      remaining: amount - spent,
      transactions,
      updatedAt: budget?.updated_at || null,
    };
  }

  router.get('/workspace', (req, res) => {
    try {
      const projects = db.prepare(`
        SELECT DISTINCT p.*
        FROM projects p
        LEFT JOIN contracts c ON c.project_id = p.id
        LEFT JOIN proposals pr ON pr.project_id = p.id AND pr.status = 'Accepted'
        LEFT JOIN team_members tm ON tm.project_id = p.id
        WHERE p.client_id = ?
          OR c.freelancer_id = ?
          OR pr.candidate_id = ?
          OR tm.member_user_id = ?
        ORDER BY p.created_at DESC
      `).all(req.user.id, req.user.id, req.user.id, req.user.id);
      const projectIds = projects.map((project) => project.id);
      const placeholders = projectIds.length ? projectIds.map(() => '?').join(',') : 'NULL';
      const tasks = db.prepare(`
        SELECT * FROM kanban_tasks
        WHERE project_id IN (${placeholders}) OR (project_id IS NULL AND user_id = ?)
        ORDER BY created_at DESC
      `).all(...projectIds, req.user.id);
      const contracts = db.prepare(`
        SELECT id, title, project_id, deadline, status, client_id, freelancer_id
        FROM contracts
        WHERE client_id = ? OR freelancer_id = ?
        ORDER BY created_at DESC
      `).all(req.user.id, req.user.id);
      const reviews = db.prepare(`
        SELECT r.*, p.title AS project_title, u.name AS freelancer_name
        FROM project_reviews r
        JOIN projects p ON p.id = r.project_id
        JOIN users u ON u.id = r.freelancer_id
        WHERE r.client_id = ? OR r.freelancer_id = ?
        ORDER BY r.created_at DESC
      `).all(req.user.id, req.user.id);
      const budgets = projects
        .filter((project) => canViewProjectFinancials(req.user, project))
        .map(getBudgetSummary);
      const opportunities = req.user.role === 'freelancer'
        ? db.prepare(`
            SELECT id, title, description, deadline, budget, budget_min, budget_max, budget_type, status
            FROM projects
            WHERE client_id != ? AND status != 'Completed'
            ORDER BY created_at DESC
          `).all(req.user.id)
        : [];
      const activeTimer = db.prepare(`
        SELECT * FROM productivity_time_entries
        WHERE user_id = ? AND state IN ('running', 'paused')
        LIMIT 1
      `).get(req.user.id);

      res.json({
        projects,
        tasks,
        contracts,
        reviews,
        budgets,
        opportunities,
        activeTimer: formatTimer(activeTimer),
      });
    } catch (err) {
      console.error('Fetch productivity workspace error:', err);
      res.status(500).json({ error: 'Failed to load productivity workspace' });
    }
  });

  router.get('/calendar', (req, res) => {
    try {
      const { projectId, from, to } = req.query;
      if ([projectId, from, to].some((value) => value !== undefined && (typeof value !== 'string' || value.length > 100))) {
        return res.status(400).json({ error: 'Calendar filters must be text values' });
      }
      if ((from && !isValidDueAt(from)) || (to && !isValidDueAt(to))) {
        return res.status(400).json({ error: 'Enter valid calendar date filters' });
      }
      const toIsDay = typeof to === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(to);
      if (from && to && Date.parse(from) >= Date.parse(to) + (toIsDay ? 24 * 60 * 60 * 1000 : 1)) {
        return res.status(400).json({ error: 'Calendar start must be on or before the end date' });
      }
      const projects = db.prepare(`
        SELECT DISTINCT p.id, p.title, p.deadline, p.status
        FROM projects p
        LEFT JOIN contracts c ON c.project_id = p.id
        LEFT JOIN proposals pr ON pr.project_id = p.id AND pr.status = 'Accepted'
        LEFT JOIN team_members tm ON tm.project_id = p.id
        WHERE p.client_id = ? OR c.freelancer_id = ? OR pr.candidate_id = ? OR tm.member_user_id = ?
      `).all(req.user.id, req.user.id, req.user.id, req.user.id);
      const projectIds = projects.map((project) => project.id);
      const allowedPlaceholders = projectIds.length ? projectIds.map(() => '?').join(',') : 'NULL';
      let tasks = db.prepare(`
        SELECT id, project_id, project, title, due_at, column AS status
        FROM kanban_tasks
        WHERE (project_id IN (${allowedPlaceholders}) OR (project_id IS NULL AND user_id = ?))
          AND due_at IS NOT NULL AND due_at != '' AND column != 'done'
      `).all(...projectIds, req.user.id);
      const reminders = db.prepare(`
        SELECT id, project_id, task_id, title, due_at, status
        FROM productivity_reminders
        WHERE user_id = ? AND status = 'open'
      `).all(req.user.id);

      let events = [
        ...projects.filter((project) => project.deadline && project.status !== 'Completed')
          .map((project) => ({ id: `project-${project.id}`, type: 'project', title: project.title, projectId: project.id, dueAt: project.deadline, status: project.status })),
        ...tasks.map((task) => ({ id: `task-${task.id}`, type: 'task', title: task.title, projectId: task.project_id, projectTitle: task.project, dueAt: task.due_at, status: task.status })),
        ...reminders.map((reminder) => ({ id: `reminder-${reminder.id}`, type: 'reminder', reminderId: reminder.id, title: reminder.title, projectId: reminder.project_id, dueAt: reminder.due_at, status: reminder.status })),
      ];
      if (projectId) {
        if (!hasProjectAccess(req.user, projectId)) return res.status(404).json({ error: 'Project not found in your workspace' });
        events = events.filter((event) => event.projectId === projectId);
      }
      if (from) events = events.filter((event) => Date.parse(event.dueAt) >= Date.parse(from));
      if (to) {
        const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(to);
        const end = Date.parse(to) + (dateOnly ? 24 * 60 * 60 * 1000 : 0);
        events = events.filter((event) => dateOnly ? Date.parse(event.dueAt) < end : Date.parse(event.dueAt) <= end);
      }
      events.sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
      res.json({ events });
    } catch (err) {
      console.error('Fetch productivity calendar error:', err);
      res.status(500).json({ error: 'Failed to load calendar deadlines' });
    }
  });

  router.get('/reminders', (req, res) => {
    try {
      const reminders = db.prepare(`
        SELECT r.*, p.title AS project_title
        FROM productivity_reminders r
        LEFT JOIN projects p ON p.id = r.project_id
        WHERE r.user_id = ?
        ORDER BY CASE r.status WHEN 'open' THEN 0 ELSE 1 END, r.due_at
      `).all(req.user.id);
      res.json({ reminders });
    } catch (err) {
      console.error('Fetch reminders error:', err);
      res.status(500).json({ error: 'Failed to load reminders' });
    }
  });

  router.post('/reminders', (req, res) => {
    try {
      const { title, dueAt, projectId = null, taskId = null } = req.body || {};
      if (typeof title !== 'string' || !title.trim() || title.trim().length > 180) {
        return res.status(400).json({ error: 'Reminder title must be 1 to 180 characters' });
      }
      if (!isValidDueAt(dueAt)) {
        return res.status(400).json({ error: 'Enter a valid reminder date and time' });
      }
      if (projectId !== null && (typeof projectId !== 'string' || projectId.length > 100)) {
        return res.status(400).json({ error: 'Invalid project ID' });
      }
      let linkedProjectId = projectId;
      if (taskId !== null) {
        if (typeof taskId !== 'string' || taskId.length > 100) return res.status(400).json({ error: 'Invalid task ID' });
        const task = db.prepare('SELECT id, project_id, user_id FROM kanban_tasks WHERE id = ?').get(taskId);
        if (!task || (task.project_id
          ? !hasProjectAccess(req.user, task.project_id)
          : task.user_id !== req.user.id)) {
          return res.status(404).json({ error: 'Task not found in your workspace' });
        }
        if (projectId && projectId !== task.project_id) {
          return res.status(400).json({ error: 'Reminder project must match the selected task' });
        }
        linkedProjectId = linkedProjectId || task.project_id;
      }
      if (linkedProjectId && !hasProjectAccess(req.user, linkedProjectId)) {
        return res.status(404).json({ error: 'Project not found in your workspace' });
      }
      const id = `rem-${randomUUID()}`;
      db.prepare(`
        INSERT INTO productivity_reminders (id, user_id, project_id, task_id, title, due_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(id, req.user.id, linkedProjectId, taskId, title.trim(), new Date(dueAt).toISOString());
      res.status(201).json({ reminder: db.prepare('SELECT * FROM productivity_reminders WHERE id = ?').get(id) });
    } catch (err) {
      console.error('Create reminder error:', err);
      res.status(500).json({ error: 'Failed to create reminder' });
    }
  });

  router.patch('/reminders/:id', (req, res) => {
    try {
      const { status } = req.body || {};
      if (!['open', 'completed', 'dismissed'].includes(status)) {
        return res.status(400).json({ error: 'Reminder status must be open, completed, or dismissed' });
      }
      const result = db.prepare(`
        UPDATE productivity_reminders SET status = ?, updated_at = datetime('now')
        WHERE id = ? AND user_id = ?
      `).run(status, req.params.id, req.user.id);
      if (!result.changes) return res.status(404).json({ error: 'Reminder not found' });
      res.json({ reminder: db.prepare('SELECT * FROM productivity_reminders WHERE id = ?').get(req.params.id) });
    } catch (err) {
      console.error('Update reminder error:', err);
      res.status(500).json({ error: 'Failed to update reminder' });
    }
  });

  router.patch('/tasks/:id/deadline', (req, res) => {
    try {
      const { dueAt } = req.body || {};
      const task = db.prepare('SELECT * FROM kanban_tasks WHERE id = ?').get(req.params.id);
      if (!task || (task.project_id
        ? !hasProjectAccess(req.user, task.project_id)
        : task.user_id !== req.user.id)) {
        return res.status(404).json({ error: 'Task not found in your workspace' });
      }
      if (dueAt !== null && !isValidDueAt(dueAt)) {
        return res.status(400).json({ error: 'Enter a valid task deadline or null to clear it' });
      }
      const normalized = dueAt === null ? null : new Date(dueAt).toISOString();
      db.prepare('UPDATE kanban_tasks SET due_at = ? WHERE id = ?').run(normalized, task.id);
      res.json({ task: db.prepare('SELECT id, project_id, title, due_at FROM kanban_tasks WHERE id = ?').get(task.id) });
    } catch (err) {
      console.error('Update task deadline error:', err);
      res.status(500).json({ error: 'Failed to update task deadline' });
    }
  });

  router.get('/time', requireRole('freelancer'), (req, res) => {
    try {
      const entries = db.prepare(`
        SELECT * FROM productivity_time_entries
        WHERE user_id = ?
        ORDER BY started_at DESC LIMIT 50
      `).all(req.user.id);
      const now = Date.now();
      const today = new Date(now);
      today.setUTCHours(0, 0, 0, 0);
      const weekStart = new Date(today);
      weekStart.setUTCDate(weekStart.getUTCDate() - 6);
      const entriesWithDuration = entries.map((entry) => ({
        ...formatTimer(entry),
        stoppedAt: entry.stopped_at,
      }));
      const totals = entries.reduce((result, entry) => {
        const duration = secondsForEntry(entry, now);
        const startedAt = Date.parse(entry.started_at);
        if (Number.isFinite(startedAt) && startedAt >= today.getTime()) result.today += duration;
        if (Number.isFinite(startedAt) && startedAt >= weekStart.getTime()) {
          result.week += duration;
          const projectKey = entry.project_id || `contract:${entry.contract_id}`;
          const projectTotal = result.byProject[projectKey] || {
            projectKey,
            projectId: entry.project_id,
            projectTitle: entry.project_title,
            seconds: 0,
          };
          projectTotal.seconds += duration;
          result.byProject[projectKey] = projectTotal;
        }
        return result;
      }, { today: 0, week: 0, byProject: {} });
      res.json({
        activeTimer: formatTimer(entries.find((entry) => ['running', 'paused'].includes(entry.state))),
        entries: entriesWithDuration,
        summary: totals,
      });
    } catch (err) {
      console.error('Fetch time tracker error:', err);
      res.status(500).json({ error: 'Failed to load time tracking data' });
    }
  });

  router.post('/time/start', requireRole('freelancer'), (req, res) => {
    try {
      const { projectId = null, contractId = null } = req.body || {};
      if ((projectId !== null && (typeof projectId !== 'string' || projectId.length > 100)) ||
          (contractId !== null && (typeof contractId !== 'string' || contractId.length > 100))) {
        return res.status(400).json({ error: 'Choose a valid project or contract' });
      }
      if (!projectId && !contractId) return res.status(400).json({ error: 'Choose a project or contract to track' });
      let project = projectId ? getProjectForUser(req.user, projectId) : null;
      let contract = null;
      if (contractId) {
        contract = db.prepare(`
          SELECT * FROM contracts WHERE id = ? AND freelancer_id = ?
        `).get(contractId, req.user.id);
        if (!contract) return res.status(404).json({ error: 'Contract not found in your workspace' });
        if (!['In Progress', 'In Review'].includes(contract.status)) {
          return res.status(409).json({ error: 'Time can only be tracked on an active contract' });
        }
        if (projectId && contract.project_id && contract.project_id !== projectId) {
          return res.status(400).json({ error: 'The selected contract does not belong to this project' });
        }
        if (!project && contract.project_id) project = getProjectForUser(req.user, contract.project_id);
      }
      if (projectId && !project) return res.status(404).json({ error: 'Project not found in your workspace' });
      if (projectId && contract && !contract.project_id) return res.status(400).json({ error: 'The selected contract is not linked to this project' });
      const title = project?.title || contract?.title;
      const now = new Date().toISOString();
      const id = `time-${randomUUID()}`;
      if (db.prepare(`
        SELECT id FROM productivity_time_entries WHERE user_id = ? AND state IN ('running', 'paused')
      `).get(req.user.id)) {
        return res.status(409).json({ error: 'Stop or resume your current timer before starting another' });
      }
      db.prepare(`
        INSERT INTO productivity_time_entries
          (id, user_id, project_id, contract_id, project_title, started_at, last_started_at, state)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'running')
      `).run(id, req.user.id, project?.id || contract?.project_id || null, contract?.id || null, title, now, now);
      res.status(201).json({ timer: formatTimer(db.prepare('SELECT * FROM productivity_time_entries WHERE id = ?').get(id)) });
    } catch (err) {
      if (String(err.message).includes('idx_productivity_one_open_timer')) {
        return res.status(409).json({ error: 'Stop or resume your current timer before starting another' });
      }
      console.error('Start time tracker error:', err);
      res.status(500).json({ error: 'Failed to start timer' });
    }
  });

  router.patch('/time/:id/:action', requireRole('freelancer'), (req, res) => {
    try {
      const { action } = req.params;
      if (!['pause', 'resume', 'stop'].includes(action)) return res.status(400).json({ error: 'Choose pause, resume, or stop' });
      const entry = db.prepare('SELECT * FROM productivity_time_entries WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
      if (!entry) return res.status(404).json({ error: 'Time entry not found' });
      if ((action === 'pause' && entry.state !== 'running') ||
          (action === 'resume' && entry.state !== 'paused') ||
          (action === 'stop' && !['running', 'paused'].includes(entry.state))) {
        return res.status(409).json({ error: `Cannot ${action} a ${entry.state} timer` });
      }
      if (action === 'resume' && entry.contract_id) {
        const contract = db.prepare('SELECT status FROM contracts WHERE id = ?').get(entry.contract_id);
        if (!contract || !['In Progress', 'In Review'].includes(contract.status)) {
          return res.status(409).json({ error: 'Time can only be tracked on an active contract' });
        }
      }
      const now = new Date();
      let accumulated = Number(entry.accumulated_seconds) || 0;
      let state = entry.state;
      let lastStartedAt = entry.last_started_at;
      let stoppedAt = entry.stopped_at;
      if (entry.state === 'running') {
        const started = Date.parse(entry.last_started_at);
        if (Number.isFinite(started)) accumulated += Math.max(0, Math.floor((now.getTime() - started) / 1000));
      }
      if (action === 'pause') state = 'paused';
      if (action === 'resume') {
        state = 'running';
        lastStartedAt = now.toISOString();
      }
      if (action === 'stop') {
        state = 'stopped';
        stoppedAt = now.toISOString();
      }
      db.prepare(`
        UPDATE productivity_time_entries
        SET state = ?, accumulated_seconds = ?, last_started_at = ?, stopped_at = ?
        WHERE id = ? AND user_id = ?
      `).run(state, accumulated, lastStartedAt, stoppedAt, entry.id, req.user.id);
      const updated = db.prepare('SELECT * FROM productivity_time_entries WHERE id = ?').get(entry.id);
      res.json({ timer: formatTimer(updated) });
    } catch (err) {
      console.error('Update time tracker error:', err);
      res.status(500).json({ error: 'Failed to update timer' });
    }
  });

  router.get('/budgets/:projectId', (req, res) => {
    try {
      const project = getProjectForUser(req.user, req.params.projectId);
      if (!canViewProjectFinancials(req.user, project)) return res.status(404).json({ error: 'Project not found in your workspace' });
      res.json({ budget: getBudgetSummary(project) });
    } catch (err) {
      console.error('Fetch project budget error:', err);
      res.status(500).json({ error: 'Failed to load project budget' });
    }
  });

  router.put('/budgets/:projectId', requireRole('client'), (req, res) => {
    try {
      const project = getProjectForUser(req.user, req.params.projectId);
      if (!project || project.client_id !== req.user.id) return res.status(404).json({ error: 'Project not found in your workspace' });
      const amount = req.body?.amount;
      if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || amount > 10000000 || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.000001) {
        return res.status(400).json({ error: 'Budget must be between 0 and 10,000,000 with at most two decimal places' });
      }
      db.prepare(`
        INSERT INTO project_budgets (project_id, amount, updated_by, updated_at)
        VALUES (?, ?, ?, datetime('now'))
        ON CONFLICT(project_id) DO UPDATE SET amount = excluded.amount, updated_by = excluded.updated_by, updated_at = datetime('now')
      `).run(project.id, amount, req.user.id);
      res.json({ budget: getBudgetSummary(project) });
    } catch (err) {
      console.error('Update project budget error:', err);
      res.status(500).json({ error: 'Failed to update project budget' });
    }
  });

  router.post('/budgets/:projectId/transactions', requireRole('client'), (req, res) => {
    try {
      const project = getProjectForUser(req.user, req.params.projectId);
      if (!project || project.client_id !== req.user.id) return res.status(404).json({ error: 'Project not found in your workspace' });
      const { type, description } = req.body || {};
      const amount = req.body?.amount;
      if (!['payment', 'expense'].includes(type)) return res.status(400).json({ error: 'Transaction type must be payment or expense' });
      if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || amount > 10000000 || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.000001) {
        return res.status(400).json({ error: 'Transaction amount must be positive and have at most two decimal places' });
      }
      if (typeof description !== 'string' || !description.trim() || description.trim().length > 240) {
        return res.status(400).json({ error: 'Transaction description must be 1 to 240 characters' });
      }
      const id = `txn-${randomUUID()}`;
      db.prepare(`
        INSERT INTO project_transactions (id, project_id, type, amount, description, recorded_by)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(id, project.id, type, amount, description.trim(), req.user.id);
      res.status(201).json({ budget: getBudgetSummary(project) });
    } catch (err) {
      console.error('Create project transaction error:', err);
      res.status(500).json({ error: 'Failed to record project transaction' });
    }
  });

  router.get('/feedback', (req, res) => {
    try {
      const freelancerId = req.query.freelancerId;
      if (freelancerId !== undefined && (typeof freelancerId !== 'string' || freelancerId.length > 100)) {
        return res.status(400).json({ error: 'Invalid freelancer ID' });
      }
      const reviews = freelancerId
        ? db.prepare(`
            SELECT r.rating, r.feedback, r.created_at, p.title AS project_title, u.name AS client_name
            FROM project_reviews r
            JOIN projects p ON p.id = r.project_id
            JOIN users u ON u.id = r.client_id
            WHERE r.freelancer_id = ? ORDER BY r.created_at DESC
          `).all(freelancerId)
        : db.prepare(`
            SELECT r.*, p.title AS project_title, u.name AS freelancer_name
            FROM project_reviews r
            JOIN projects p ON p.id = r.project_id
            JOIN users u ON u.id = r.freelancer_id
            WHERE r.client_id = ? OR r.freelancer_id = ?
            ORDER BY r.created_at DESC
          `).all(req.user.id, req.user.id);
      res.json({ reviews });
    } catch (err) {
      console.error('Fetch client feedback error:', err);
      res.status(500).json({ error: 'Failed to load project feedback' });
    }
  });

  router.post('/feedback', requireRole('client'), (req, res) => {
    try {
      const { projectId, rating, feedback } = req.body || {};
      if (typeof projectId !== 'string' || !projectId.trim()) return res.status(400).json({ error: 'Project ID is required' });
      const project = getProjectForUser(req.user, projectId);
      if (!project || project.client_id !== req.user.id) return res.status(404).json({ error: 'Project not found in your workspace' });
      if (project.status !== 'Completed') return res.status(400).json({ error: 'Feedback is available after project completion' });
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ error: 'Rating must be a whole number from 1 to 5' });
      if (typeof feedback !== 'string' || feedback.trim().length < 3 || feedback.trim().length > 2000) {
        return res.status(400).json({ error: 'Feedback must be 3 to 2,000 characters' });
      }
      const contract = db.prepare(`
        SELECT c.freelancer_id
        FROM contracts c
        JOIN users u ON u.id = c.freelancer_id AND u.role = 'freelancer'
        WHERE c.project_id = ? AND c.client_id = ?
        ORDER BY c.created_at DESC LIMIT 1
      `).get(project.id, req.user.id);
      if (!contract) return res.status(400).json({ error: 'A completed project contract is required before leaving feedback' });
      const existing = db.prepare('SELECT id FROM project_reviews WHERE project_id = ?').get(project.id);
      if (existing) return res.status(409).json({ error: 'This project already has a review' });

      const id = `review-${randomUUID()}`;
      db.exec('BEGIN IMMEDIATE');
      try {
      db.prepare(`
        INSERT INTO project_reviews (id, project_id, client_id, freelancer_id, rating, feedback)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(id, project.id, req.user.id, contract.freelancer_id, rating, feedback.trim());
      const talent = db.prepare('SELECT rating, reviews_count FROM talents WHERE user_id = ?').get(contract.freelancer_id);
      if (talent) {
        const count = Number(talent.reviews_count) || 0;
        const average = ((Number(talent.rating) * count) + rating) / (count + 1);
        db.prepare('UPDATE talents SET rating = ?, reviews_count = ? WHERE user_id = ?')
          .run(Number(average.toFixed(2)), count + 1, contract.freelancer_id);
      }
      db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      res.status(201).json({
        review: db.prepare(`
          SELECT r.*, p.title AS project_title, u.name AS freelancer_name
          FROM project_reviews r
          JOIN projects p ON p.id = r.project_id
          JOIN users u ON u.id = r.freelancer_id
          WHERE r.id = ?
        `).get(id),
      });
    } catch (err) {
      if (String(err.message).includes('UNIQUE constraint failed: project_reviews.project_id')) {
        return res.status(409).json({ error: 'This project already has a review' });
      }
      console.error('Create project review error:', err);
      res.status(500).json({ error: 'Failed to save project feedback' });
    }
  });

  router.post('/proposal-draft', requireRole('freelancer'), (req, res) => {
    try {
      const { projectId, timeline = '', pricing = '' } = req.body || {};
      if (typeof projectId !== 'string' || !projectId.trim()) return res.status(400).json({ error: 'Choose a project to draft a proposal' });
      const project = db.prepare(`
        SELECT id, title, description, client_id, status
        FROM projects WHERE id = ?
      `).get(projectId);
      if (!project || project.client_id === req.user.id || project.status === 'Completed') {
        return res.status(404).json({ error: 'Project opportunity not found' });
      }
      if (typeof timeline !== 'string' || timeline.length > 100 || typeof pricing !== 'string' || pricing.length > 100) {
        return res.status(400).json({ error: 'Timeline and pricing must each be 100 characters or fewer' });
      }
      const description = String(project.description || '').trim();
      const draft = {
        introduction: `Hello, I'm ${req.user.name}, a ${req.user.title || 'freelance professional'}. I would be glad to help with ${project.title}.`,
        understanding: description
          ? `I understand that you need: ${description}`
          : `I understand you are looking for support with ${project.title}.`,
        approach: 'I will confirm the key requirements with you, break the work into clear milestones, share progress regularly, and review the final deliverables against your goals.',
        timeline: timeline.trim() || 'I will confirm a realistic schedule with you after reviewing the scope and milestones.',
        pricing: pricing.trim() || 'I would be happy to discuss a fair fixed-price or hourly estimate once the scope is confirmed.',
      };
      res.json({
        source: 'template',
        draft,
        suggestions: [
          'Add one relevant example of similar work and its outcome.',
          'Replace general process language with concrete milestones and deliverables.',
          'Confirm the timeline and pricing match the project scope before sending.',
        ],
      });
    } catch (err) {
      console.error('Generate proposal draft error:', err);
      res.status(500).json({ error: 'Failed to generate proposal draft' });
    }
  });

  return router;
}

module.exports = { createProductivityRouter };
