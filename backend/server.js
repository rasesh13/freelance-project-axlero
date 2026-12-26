require('dotenv').config();
const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { randomUUID, randomBytes, createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { db, logAuditEvent } = require('./db');
const { renderDashboardHtml, renderDocsHtml } = require('./dashboard');
const { getOpenApiSpec } = require('./openapi');
const { avatarUrl, decodeProfilePhoto, generatedAvatarStyle, inferAvatarStyle, renderAvatarSvg } = require('./avatar');
const { createProductivityRouter } = require('./productivity');
const { createOAuthRouter } = require('./oauth');

const app = express();
const PORT = process.env.PORT || 5000;
// Behind a reverse proxy set TRUST_PROXY=true (or a hop count) so req.ip and rate limits use the real client IP.
if (process.env.TRUST_PROXY) {
  const tp = process.env.TRUST_PROXY;
  app.set('trust proxy', tp === 'true' ? 1 : Number.isInteger(Number(tp)) ? Number(tp) : tp);
}
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be configured in production');
}
const JWT_SECRET = process.env.JWT_SECRET || randomBytes(32).toString('hex');
if (!process.env.JWT_SECRET) {
  console.warn('[WARN] JWT_SECRET is not set. A temporary secret is used, so every restart invalidates all sessions.');
}
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173').split(',').map((origin) => origin.trim());

// ==========================================
// GLOBAL MIDDLEWARE
// ==========================================
app.use(cors({
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '16mb' }));

// Security Headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Request logger
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url} -> ${res.statusCode} (${ms}ms)`);
  });
  next();
});

// Serve the built frontend (Docker / production) when frontend/dist exists.
const FRONTEND_DIST = path.resolve(__dirname, '../frontend/dist');
const HAS_FRONTEND_BUILD = fs.existsSync(path.join(FRONTEND_DIST, 'index.html'));
if (HAS_FRONTEND_BUILD) {
  app.use(express.static(FRONTEND_DIST, { index: false }));
}

// ==========================================
// IN-MEMORY SLIDING WINDOW RATE LIMITER
// ==========================================
const rateLimitStore = new Map();

// Drop idle entries so the map cannot grow forever.
const rateLimitCleanup = setInterval(() => {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [key, record] of rateLimitStore) {
    const last = record.timestamps[record.timestamps.length - 1];
    if (!last || last < cutoff) rateLimitStore.delete(key);
  }
}, 5 * 60 * 1000);
rateLimitCleanup.unref();

function createRateLimiter({ windowMs = 60 * 1000, max = 120, message = 'Too many requests, please try again later.' } = {}) {
  return (req, res, next) => {
    if (process.env.NODE_ENV === 'test') {
      return next();
    }

    const ip = req.ip || req.socket.remoteAddress || '127.0.0.1';
    const key = `${req.baseUrl || ''}${req.path}:${ip}`;
    const now = Date.now();

    const record = rateLimitStore.get(key) || { timestamps: [] };
    const windowStart = now - windowMs;
    const recent = record.timestamps.filter((t) => t > windowStart);

    if (recent.length >= max) {
      const oldest = recent[0];
      const retryAfterSec = Math.ceil((oldest + windowMs - now) / 1000);
      res.setHeader('Retry-After', String(retryAfterSec));
      res.setHeader('X-RateLimit-Limit', String(max));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('X-RateLimit-Reset', String(Math.ceil((oldest + windowMs) / 1000)));
      return res.status(429).json({
        error: message,
        retryAfter: retryAfterSec,
      });
    }

    recent.push(now);
    rateLimitStore.set(key, { timestamps: recent });

    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(max - recent.length));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil((now + windowMs) / 1000)));

    next();
  };
}

const authRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 20, // 20 requests per minute per IP and route
  message: 'Too many authentication attempts. Please wait 60 seconds before trying again.',
});

// ==========================================
// HELPERS & AUTH MIDDLEWARE
// ==========================================
function getClientIp(req) {
  return req.ip || req.socket.remoteAddress || '127.0.0.1';
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function safeJsonParse(str, fallback = []) {
  try {
    return str ? JSON.parse(str) : fallback;
  } catch {
    return fallback;
  }
}

function getDatabaseStats() {
  const tables = [
    'users',
    'talents',
    'projects',
    'kanban_tasks',
    'contracts',
    'proposals',
    'message_threads',
    'messages',
    'files',
    'team_members',
    'payments',
    'time_logs',
    'wallet_transactions',
    'pricing_plans',
    'demo_payments',
    'resources',
    'bookmarks',
    'newsletter_subscribers',
    'notifications',
    'disputes',
    'productivity_reminders',
    'productivity_time_entries',
    'project_budgets',
    'project_transactions',
    'project_reviews',
  ];
  const counts = {};
  for (const t of tables) {
    counts[t] = db.prepare(`SELECT COUNT(*) as c FROM ${t}`).get().c;
  }
  counts.talents = db.prepare(`SELECT COUNT(*) AS c FROM talents t JOIN users u ON u.id = t.user_id AND u.role = 'freelancer'`).get().c;
  counts.projects = db.prepare(`SELECT COUNT(*) AS c FROM projects p JOIN users u ON u.id = p.client_id AND u.role = 'client'`).get().c;
  counts.active_projects = db.prepare(`SELECT COUNT(*) AS c FROM projects p JOIN users u ON u.id = p.client_id AND u.role = 'client' WHERE p.status != 'Completed'`).get().c;
  const ratingRow = db.prepare(`SELECT AVG(t.rating) AS average FROM talents t JOIN users u ON u.id = t.user_id AND u.role = 'freelancer' WHERE t.reviews_count > 0`).get();
  return {
    status: 'ok',
    port: PORT,
    uptimeSeconds: Math.floor(process.uptime()),
    memoryMB: Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1)),
    counts,
    averageTalentRating: Number(ratingRow?.average || 0),
    timestamp: new Date().toISOString(),
  };
}

function createNotification({
  userId = 'all',
  role = 'all',
  type = 'system',
  title,
  message,
  targetPage = 'projects',
  targetTab = '',
}) {
  try {
    const id = `notif-${randomUUID()}`;
    db.prepare(`
      INSERT INTO notifications (id, user_id, role, type, title, message, target_page, target_tab, is_read)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
    `).run(id, userId, role, type, title, message, targetPage, targetTab);
    return id;
  } catch (err) {
    console.error('Failed to insert notification:', err);
    return null;
  }
}

function formatUserRow(row) {
  if (!row) return null;
  const talent = row.role === 'freelancer'
    ? db.prepare(`
        SELECT verified, rating, reviews_count, job_success, completed_projects, available
        FROM talents WHERE user_id = ? LIMIT 1
      `).get(row.id)
    : null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    title: row.title,
    avatar: row.avatar,
    wallet_balance: row.wallet_balance,
    escrow_balance: row.escrow_balance,
    hourly_rate: row.hourly_rate,
    subscription_plan: row.subscription_plan || 'free',
    billing_cycle: row.billing_cycle || 'monthly',
    subscription_status: row.subscription_status || 'inactive',
    workspace_name: row.workspace_name || 'Workverse Ventures',
    billing_email: row.billing_email || row.email,
    auto_escrow_release: Boolean(row.auto_escrow_release ?? 1),
    two_factor_auth: Boolean(row.two_factor_auth ?? 1),
    email_digest: row.email_digest || 'Daily',
    verified: Boolean(talent?.verified),
    rating: Number(talent?.rating || 0),
    reviews_count: Number(talent?.reviews_count || 0),
    job_success: talent?.job_success || 'No ratings yet',
    completed_projects: Number(talent?.completed_projects || 0),
    available: talent ? Boolean(talent.available) : undefined,
  };
}

function formatTalentRow(r) {
  const savedReviews = r.user_id
    ? db.prepare(`
        SELECT r.id, r.rating, r.feedback, r.created_at,
               u.name AS client_name, u.avatar AS client_avatar,
               u.workspace_name AS client_company
        FROM project_reviews r
        JOIN users u ON u.id = r.client_id
        WHERE r.freelancer_id = ?
        ORDER BY r.created_at DESC
      `).all(r.user_id).map((review) => ({
        id: review.id,
        client: review.client_name,
        company: review.client_company || '',
        avatar: review.client_avatar || '',
        rating: review.rating,
        date: new Date(review.created_at).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        text: review.feedback,
      }))
    : [];
  return {
    id: r.id,
    userId: r.user_id,
    name: r.name,
    title: r.title,
    role: r.role,
    verified: Boolean(r.verified),
    available: Boolean(r.available),
    avatar: r.avatar,
    coverImage: r.cover_image,
    rating: r.rating,
    reviewsCount: r.reviews_count,
    hourlyRate: r.hourly_rate,
    location: r.location,
    experience: r.experience,
    jobSuccess: r.job_success,
    completedProjects: r.completed_projects,
    category: r.category,
    experienceLevel: r.experience_level,
    about: r.about,
    skills: safeJsonParse(r.skills, []),
    badges: safeJsonParse(r.badges, []),
    portfolio: safeJsonParse(r.portfolio, []),
    workHistory: safeJsonParse(r.work_history, []),
    reviews: [...savedReviews, ...safeJsonParse(r.reviews, [])],
  };
}

function formatProjectRow(r) {
  return {
    id: r.id,
    title: r.title,
    category: r.category,
    description: r.description,
    budget: r.budget,
    budgetMin: r.budget_min,
    budgetMax: r.budget_max,
    budgetType: r.budget_type,
    duration: r.duration,
    skills: safeJsonParse(r.skills, []),
    featured: Boolean(r.featured),
    status: r.status,
    progress: r.progress,
    deadline: r.deadline,
    clientId: r.client_id,
    client: r.client_name,
    client_name: r.client_name,
    clientRating: r.client_rating,
    thumbnail: r.thumbnail,
    team: safeJsonParse(r.team, []),
    milestones: safeJsonParse(r.milestones, []),
    teamExtra: r.team_extra || 0,
    type: r.type || 'dev',
    createdAt: r.created_at,
  };
}

function normalizeProjectMilestones(value) {
  if (!Array.isArray(value) || value.length > 10) return null;
  if (value.length === 0) return [];
  if (value.some((item) => !item || typeof item !== 'object' || Array.isArray(item) ||
      typeof item.name !== 'string' || !item.name.trim() || item.name.trim().length > 100 ||
      !Number.isInteger(item.percent) || item.percent < 1 || item.percent > 100)) return null;
  if (value.reduce((sum, item) => sum + item.percent, 0) !== 100) return null;
  return value.map((item) => ({ name: item.name.trim(), percent: item.percent }));
}

function isValidCalendarDeadline(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  const date = new Date(value.trim());
  if (Number.isNaN(date.getTime())) return false;
  return !/^\d{4}-\d{2}-\d{2}$/.test(value.trim()) || date.toISOString().slice(0, 10) === value.trim();
}

function formatContractRow(r) {
  return {
    ...r,
    client: {
      name: r.client_name,
      company: r.client_company,
      avatar: r.client_avatar,
    },
    totalEarned: r.total_earned,
    escrowLocked: r.escrow_locked,
    currentMilestone: r.current_milestone,
    weeklyLimit: r.weekly_limit,
    milestonesCount: r.milestones_count,
  };
}

function milestoneIdFor(contractId, milestoneName) {
  return `ms-${createHash('sha256').update(`${contractId}\0${milestoneName}`).digest('hex').slice(0, 16)}`;
}

function resolveContractMilestone(contract, milestoneParam) {
  const name = String(contract.current_milestone || '').trim();
  if (!name) return null;
  let param = String(milestoneParam || '').trim();
  try { param = decodeURIComponent(param).trim(); } catch { param = ''; }
  if (!param || param === 'current' || param === name || milestoneIdFor(contract.id, name) === param) {
    return { id: milestoneIdFor(contract.id, name), name };
  }
  return null;
}

function isContractParticipant(contract, userId) {
  return contract.client_id === userId || contract.freelancer_id === userId;
}

function getSubmissionAttachments(submissionId) {
  return db.prepare(`
    SELECT f.id, f.name, f.size, f.type, f.uploaded_by, f.date,
      f.project, f.project_id, f.mime_type, f.created_at
    FROM milestone_submission_files msf
    JOIN files f ON f.id = msf.file_id
    WHERE msf.submission_id = ?
    ORDER BY f.created_at ASC
  `).all(submissionId);
}

function getSubmissionReview(submissionId) {
  return db.prepare(`
    SELECT mr.*, u.name AS reviewer_name, u.role AS reviewer_role
    FROM milestone_reviews mr
    LEFT JOIN users u ON u.id = mr.reviewer_id
    WHERE mr.submission_id = ?
    ORDER BY mr.created_at DESC, mr.rowid DESC
    LIMIT 1
  `).get(submissionId) || null;
}

function formatMilestoneSubmission(row) {
  if (!row) return null;
  return {
    ...row,
    attachments: getSubmissionAttachments(row.id),
    review: getSubmissionReview(row.id),
  };
}

function formatProposalRow(r) {
  const submittedAt = Date.parse(r.submitted_date);
  return {
    ...r,
    projectTitle: r.project_title,
    bidAmount: r.bid_amount,
    submittedDate: Number.isNaN(submittedAt)
      ? r.submitted_date
      : new Date(submittedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    coverLetter: r.cover_letter,
    clientName: r.client_name,
    clientAvatar: r.client_avatar,
    statusBadgeColor:
      r.status && (r.status.includes('Accepted') || r.status.includes('Active'))
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : r.status && r.status.includes('Shortlisted')
        ? 'bg-amber-50 text-amber-700 border-amber-200'
        : r.status && (r.status.includes('Rejected') || r.status.includes('Declined'))
        ? 'bg-red-50 text-red-700 border-red-200'
        : 'bg-slate-100 text-slate-700 border-slate-200',
    candidate: {
      id: r.candidate_id,
      name: r.candidate_name,
      title: r.candidate_title,
      avatar: r.candidate_avatar,
      rating: r.candidate_rating,
      reviewsCount: r.candidate_reviews,
    },
  };
}

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Authentication token required' });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err || !decoded || !decoded.id) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(decoded.id);
    if (!userRow) {
      return res.status(401).json({ error: 'Session is no longer valid. Please sign in again.' });
    }
    req.user = formatUserRow(userRow);
    next();
  });
}

function optionalAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) return next();

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (!err && decoded && decoded.id) {
      const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(decoded.id);
      if (userRow) {
        req.user = formatUserRow(userRow);
      }
    }
    next();
  });
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: `This action requires a ${roles.join(' or ')} account` });
    }
    next();
  };
}


function canAccessProject(userId, projectId) {
  if (!userId || !projectId) return false;

  return Boolean(
    db.prepare(`
      SELECT p.id
      FROM projects p
      WHERE p.id = ?
      AND (
        p.client_id = ?

        OR EXISTS (
          SELECT 1
          FROM contracts c
          WHERE c.project_id = p.id
          AND c.freelancer_id = ?
          AND c.client_id = p.client_id
        )

        OR EXISTS (
          SELECT 1
          FROM proposals pr
          WHERE pr.candidate_id = ?
          AND pr.project_id = p.id
          AND pr.status = 'Accepted'
        )

        OR EXISTS (
          SELECT 1
          FROM team_members tm
          WHERE tm.project_id = p.id
          AND tm.member_user_id = ?
        )
      )
      LIMIT 1
    `).get(projectId, userId, userId, userId, userId)
  );
}


function resolveProjectForUser(userId, { projectId, projectTitle } = {}) {
  const project = projectId
    ? db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId)
    : db.prepare('SELECT * FROM projects WHERE lower(title) = lower(?) ORDER BY created_at DESC LIMIT 1').get(projectTitle || '');
  if (!project || !canAccessProject(userId, project.id)) return null;
  return project;
}

function canDownloadFile(userId, file) {
  const attachedContracts = db.prepare(`
    SELECT c.id, c.client_id, c.freelancer_id
    FROM milestone_submission_files msf
    JOIN milestone_submissions ms ON ms.id = msf.submission_id
    JOIN contracts c ON c.id = ms.contract_id
    WHERE msf.file_id = ?
  `).all(file.id);
  if (attachedContracts.length > 0) {
    return attachedContracts.some((contract) =>
      contract.client_id === userId || contract.freelancer_id === userId
    );
  }
  return file.user_id === userId || canAccessProject(userId, file.project_id);
}

app.use('/api/productivity', createProductivityRouter({ db, authenticateToken, requireRole }));

// ==========================================
// 1. ROOT CONTROL CENTER, API DOCS & HEALTH
// ==========================================
app.get('/dashboard', (req, res) => {
  return res.type('html').send(renderDashboardHtml(getDatabaseStats()));
});

app.get('/', (req, res) => {
  const wantsHtml = req.headers.accept && req.headers.accept.includes('text/html');
  if (wantsHtml && HAS_FRONTEND_BUILD) {
    return res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
  }
  const stats = getDatabaseStats();
  if (wantsHtml) {
    return res.type('html').send(renderDashboardHtml(stats));
  }
  return res.json({
    service: 'Workverse Production Backend API',
    docsUrl: `http://localhost:${PORT}/docs`,
    openApiUrl: `http://localhost:${PORT}/openapi.json`,
    ...stats,
  });
});

app.get(['/docs', '/docs/', '/api/docs', '/api-docs', '/swagger'], (req, res) => {
  const spec = getOpenApiSpec(PORT);
  return res.type('html').send(renderDocsHtml(spec));
});

app.get(['/openapi.json', '/api/openapi.json'], (req, res) => {
  res.json(getOpenApiSpec(PORT));
});

app.get('/api', (req, res) => {
  res.json({
    service: 'Workverse Production Backend API',
    docsUrl: `http://localhost:${PORT}/docs`,
    openApiUrl: `http://localhost:${PORT}/openapi.json`,
    ...getDatabaseStats(),
  });
});

app.get('/api/health', (req, res) => {
  const dbPing = db.prepare('SELECT 1 as ok').get();
  res.json({
    status: dbPing?.ok === 1 ? 'ok' : 'degraded',
    database: 'SQLite WAL Connected',
    message: 'Workverse Production Backend API is live & operational',
    port: PORT,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/system/metrics', (req, res, next) => (process.env.NODE_ENV === 'production' ? authenticateToken(req, res, next) : next()), (req, res) => {
  const mem = process.memoryUsage();
  const dbPing = db.prepare('SELECT 1 as ok').get();
  res.json({
    status: 'ok',
    uptime: {
      seconds: Math.floor(process.uptime()),
      formatted: `${Math.floor(process.uptime() / 3600)}h ${Math.floor((process.uptime() % 3600) / 60)}m ${Math.floor(process.uptime() % 60)}s`,
    },
    memory: {
      rssMB: +(mem.rss / 1024 / 1024).toFixed(2),
      heapTotalMB: +(mem.heapTotal / 1024 / 1024).toFixed(2),
      heapUsedMB: +(mem.heapUsed / 1024 / 1024).toFixed(2),
      externalMB: +(mem.external / 1024 / 1024).toFixed(2),
    },
    system: {
      platform: process.platform,
      arch: process.arch,
      nodeVersion: process.version,
      pid: process.pid,
    },
    database: {
      engine: 'SQLite 3 (Built-in WAL Mode)',
      healthy: dbPing?.ok === 1,
    },
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/stats', (req, res) => {
  res.json(getDatabaseStats());
});

// ==========================================
// 2. AUTHENTICATION & USER SETTINGS
// ==========================================
app.get('/api/avatar', (req, res) => {
  const seed = String(req.query.seed || 'Member').slice(0, 80);
  const svg = renderAvatarSvg(seed, req.query.style);
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(svg);
});

app.get('/api/avatar/photo/:userId', (req, res) => {
  const photo = db.prepare('SELECT mime_type, content FROM profile_photos WHERE user_id = ?').get(req.params.userId);
  if (!photo) return res.status(404).json({ error: 'Profile photo not found' });
  res.setHeader('Content-Type', photo.mime_type);
  res.setHeader('Cache-Control', 'no-store');
  res.send(Buffer.from(photo.content));
});

app.put('/api/auth/avatar', authenticateToken, (req, res) => {
  const { mimeType, contentBase64 } = req.body || {};
  if (typeof contentBase64 === 'string' && contentBase64.length > Math.ceil(2 * 1024 * 1024 * 4 / 3) + 4) {
    return res.status(413).json({ error: 'Profile photos must be under 2 MB' });
  }
  let photo;
  try {
    photo = decodeProfilePhoto(contentBase64, mimeType);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  try {
    const photoUrl = `/api/avatar/photo/${encodeURIComponent(req.user.id)}?v=${Date.now()}`;
    db.exec('BEGIN');
    db.prepare(`
      INSERT INTO profile_photos (user_id, mime_type, content, updated_at)
      VALUES (?, ?, ?, datetime('now'))
      ON CONFLICT(user_id) DO UPDATE SET mime_type = excluded.mime_type, content = excluded.content, updated_at = excluded.updated_at
    `).run(req.user.id, mimeType, photo);
    db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(photoUrl, req.user.id);
    db.prepare('UPDATE talents SET avatar = ? WHERE user_id = ?').run(photoUrl, req.user.id);
    db.exec('COMMIT');
    const user = formatUserRow(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id));
    res.json({ success: true, user });
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch {}
    console.error('Profile photo upload error:', err);
    res.status(500).json({ error: 'Could not save profile photo' });
  }
});

app.use('/api/auth/oauth', createOAuthRouter({
  db,
  jwtSecret: JWT_SECRET,
  formatUserRow,
  logAuditEvent,
  getClientIp,
  authRateLimiter,
}));

app.post('/api/auth/register', authRateLimiter, (req, res) => {
  try {
    const { name, email, password, role = 'client' } = req.body || {};

    if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) {
      return res.status(400).json({ error: 'Full name is required (max 100 characters)' });
    }
    if (typeof email !== 'string' || !EMAIL_PATTERN.test(email.trim()) || email.length > 254) {
      return res.status(400).json({ error: 'Valid email address is required' });
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 72) {
      return res.status(400).json({ error: 'Password must be between 6 and 72 characters' });
    }
    if (!['client', 'freelancer'].includes(role)) {
      return res.status(400).json({ error: 'Role must be client or freelancer' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    }

    const id = `usr-${randomUUID()}`;
    const passwordHash = bcrypt.hashSync(password, 10);
    const defaultAvatar = avatarUrl(name, inferAvatarStyle(name));
    const defaultTitle = role === 'freelancer' ? 'Full Stack Developer' : 'Project Manager & Founder';
    const starterWallet = 0;
    const starterEscrow = 0;

    db.prepare(`
      INSERT INTO users (id, name, email, password, role, title, avatar, wallet_balance, escrow_balance, hourly_rate, billing_email)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, name.trim(), cleanEmail, passwordHash, role, defaultTitle, defaultAvatar, starterWallet, starterEscrow, 45.0, cleanEmail);

    // If freelancer, also add to talents directory so Find Talent stays completely live
    if (role === 'freelancer') {
      const talentId = `${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${randomUUID().slice(0, 8)}`;
      db.prepare(`
        INSERT INTO talents (
          id, user_id, name, title, role, verified, available, avatar, cover_image,
          rating, reviews_count, hourly_rate, location, experience, job_success,
          completed_projects, category, experience_level, about, skills, badges, portfolio, work_history, reviews
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        talentId,
        id,
        name.trim(),
        defaultTitle,
        defaultTitle,
        0,
        1,
        defaultAvatar,
        'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1600&q=80',
        0,
        0,
        45,
        'Remote',
        'New to Workverse',
        'No ratings yet',
        0,
        'Development',
        'Entry Level',
        `${name.trim()} is building their Workverse profile.`,
        '[]',
        JSON.stringify(['New Member']),
        '[]',
        '[]',
        '[]'
      );
    }

    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    const user = formatUserRow(userRow);
    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '30d' });

    res.status(201).json({
      message: 'Account created successfully',
      token,
      user,
    });
  } catch (err) {
    console.error('Registration error:', err);
    res.status(500).json({ error: 'Internal server error during registration' });
  }
});

app.post('/api/auth/login', authRateLimiter, (req, res) => {
  try {
    const { email, password, role } = req.body || {};

    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const userRecord = db.prepare('SELECT * FROM users WHERE email = ?').get(cleanEmail);

    if (!userRecord) {
      return res.status(401).json({ error: 'No account found with this email. Please verify or sign up.' });
    }

    const passwordMatch = bcrypt.compareSync(password, userRecord.password);
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Incorrect password. Please verify and try again.' });
    }

    if (role && (role === 'client' || role === 'freelancer') && role !== userRecord.role) {
      return res.status(403).json({
        error: `This account is registered as ${userRecord.role}. Choose the ${userRecord.role} sign-in tab.`,
      });
    }

    const user = formatUserRow(userRecord);
    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '30d' });

    const ip = getClientIp(req);
    logAuditEvent({
      userId: user.id,
      action: 'auth.login',
      entityType: 'session',
      entityId: user.id,
      details: `User ${user.name} logged into ${user.role} workspace`,
      ip,
    });

    res.json({
      message: 'Login successful',
      token,
      user,
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Internal server error during login' });
  }
});

app.get('/api/auth/me', authenticateToken, (req, res) => {
  res.json({ user: req.user });
});

app.patch('/api/auth/profile', authenticateToken, (req, res) => {
  try {
    const { name, title, avatar, avatarStyle, hourlyRate, location, about, skills, available } = req.body || {};
    if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.trim().length > 100)) {
      return res.status(400).json({ error: 'Name must be 1 to 100 characters' });
    }
    for (const [label, value, max] of [['Title', title, 120], ['Location', location, 120], ['About', about, 5000]]) {
      if (value !== undefined && (typeof value !== 'string' || value.length > max)) {
        return res.status(400).json({ error: `${label} must be text up to ${max} characters` });
      }
    }
    let validAvatar = false;
    if (typeof avatar === 'string' && avatar.length <= 2048) {
      const value = avatar.trim();
      if (/^\/api\/avatar(?:$|[/?])/.test(value)) {
        validAvatar = true;
      } else {
        try {
          const parsed = new URL(value);
          validAvatar = parsed.protocol === 'https:' && Boolean(parsed.hostname) && !parsed.username && !parsed.password;
        } catch { /* Invalid URL */ }
      }
    }
    if (avatar !== undefined && !validAvatar) {
      return res.status(400).json({ error: 'Avatar must be an https image URL' });
    }
    const validRateType = typeof hourlyRate === 'number' ||
      (typeof hourlyRate === 'string' && hourlyRate.trim() !== '');
    const safeRate = hourlyRate === undefined ? null : Number(hourlyRate);
    if (safeRate !== null && (!validRateType || !Number.isFinite(safeRate) || safeRate < 0 || safeRate > 10000)) {
      return res.status(400).json({ error: 'Hourly rate must be between 0 and 10,000' });
    }
    if (avatarStyle !== undefined && !['masculine', 'feminine', 'neutral'].includes(avatarStyle)) {
      return res.status(400).json({ error: 'Choose a valid avatar appearance' });
    }
    if (skills !== undefined && (!Array.isArray(skills) || skills.length > 30 || skills.some((skill) => typeof skill !== 'string' || !skill.trim() || skill.trim().length > 50))) {
      return res.status(400).json({ error: 'Skills must contain up to 30 names of 1 to 50 characters' });
    }
    const cleanSkills = skills?.map((skill) => skill.trim()).filter((skill, index, all) => all.findIndex((candidate) => candidate.toLowerCase() === skill.toLowerCase()) === index);
    if (available !== undefined && typeof available !== 'boolean') {
      return res.status(400).json({ error: 'Availability must be true or false' });
    }
    const nextName = name === undefined ? req.user.name : String(name).trim();
    const selectedStyle = avatarStyle || generatedAvatarStyle(avatar) || generatedAvatarStyle(req.user.avatar);
    const nextAvatar = avatarStyle !== undefined || generatedAvatarStyle(avatar)
      ? avatarUrl(nextName, selectedStyle)
      : avatar === undefined && name !== undefined && generatedAvatarStyle(req.user.avatar)
        ? avatarUrl(nextName, selectedStyle)
        : avatar === undefined ? null : String(avatar).trim();

    db.prepare(`
      UPDATE users
      SET name = COALESCE(?, name), title = COALESCE(?, title), avatar = COALESCE(?, avatar),
          hourly_rate = COALESCE(?, hourly_rate)
      WHERE id = ?
    `).run(
      name === undefined ? null : String(name).trim(),
      title === undefined ? null : String(title).trim(),
      nextAvatar,
      safeRate,
      req.user.id
    );

    if (req.user.role === 'freelancer') {
      db.prepare(`
        UPDATE talents
        SET name = COALESCE(?, name), title = COALESCE(?, title), role = COALESCE(?, role),
            avatar = COALESCE(?, avatar), hourly_rate = COALESCE(?, hourly_rate),
            location = COALESCE(?, location), about = COALESCE(?, about),
            skills = COALESCE(?, skills), available = COALESCE(?, available)
        WHERE user_id = ?
      `).run(
        name === undefined ? null : String(name).trim(),
        title === undefined ? null : String(title).trim(),
        title === undefined ? null : String(title).trim(),
        nextAvatar,
        safeRate,
        location === undefined ? null : String(location).trim(),
        about === undefined ? null : String(about).trim(),
        cleanSkills === undefined ? null : JSON.stringify(cleanSkills),
        available === undefined ? null : (available ? 1 : 0),
        req.user.id
      );
    }

    if (nextAvatar && nextAvatar !== req.user.avatar && req.user.avatar?.startsWith('/api/avatar/photo/')) {
      db.prepare('DELETE FROM profile_photos WHERE user_id = ?').run(req.user.id);
    }

    const user = formatUserRow(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id));
    res.json({ success: true, user });
  } catch (err) {
    console.error('Profile update error:', err);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

app.post('/api/auth/forgot-password', authRateLimiter, (req, res) => {
  try {
    const { email } = req.body || {};
    if (typeof email !== 'string' || !EMAIL_PATTERN.test(email.trim())) {
      return res.status(400).json({ error: 'Please provide a valid email address' });
    }
    res.json({
      success: true,
      deliveryConfigured: false,
      message: 'Password-reset email delivery is not configured on localhost. Connect an email provider before enabling this flow.',
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'Failed to process password reset request' });
  }
});

app.get('/api/settings', authenticateToken, (req, res) => {
  try {
    const userId = req.user.id;
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    const formatted = formatUserRow(userRow);
    res.json({
      workspaceName: formatted?.workspace_name || 'Workverse Ventures',
      billingEmail: formatted?.billing_email || formatted?.email || '',
      autoEscrowRelease: formatted?.auto_escrow_release ?? true,
      twoFactorAuth: formatted?.two_factor_auth ?? true,
      emailDigest: formatted?.email_digest || 'Daily',
      subscriptionPlan: formatted?.subscription_plan || 'free',
    });
  } catch (err) {
    console.error('Settings fetch error:', err);
    res.status(500).json({ error: 'Failed to load settings' });
  }
});

app.put('/api/settings', authenticateToken, (req, res) => {
  try {
    const userId = req.user.id;
    const { workspaceName, billingEmail, autoEscrowRelease, twoFactorAuth, emailDigest } = req.body || {};

    for (const [label, value, max] of [['Workspace name', workspaceName, 100], ['Billing email', billingEmail, 254], ['Email digest', emailDigest, 30]]) {
      if (value !== undefined && value !== null && (typeof value !== 'string' || value.length > max)) {
        return res.status(400).json({ error: `${label} must be text up to ${max} characters` });
      }
    }
    if ([autoEscrowRelease, twoFactorAuth].some((value) => value !== undefined && typeof value !== 'boolean')) {
      return res.status(400).json({ error: 'Security and release settings must be true or false' });
    }
    if (emailDigest !== undefined && !['Daily', 'Weekly', 'Never'].includes(emailDigest)) {
      return res.status(400).json({ error: 'Email digest must be Daily, Weekly, or Never' });
    }
    const cleanText = (value) => (typeof value === 'string' && value.trim() ? value.trim() : null);
    if (cleanText(billingEmail) && !EMAIL_PATTERN.test(cleanText(billingEmail))) {
      return res.status(400).json({ error: 'Enter a valid billing email' });
    }

    db.prepare(`
      UPDATE users
      SET workspace_name = COALESCE(?, workspace_name),
          billing_email = COALESCE(?, billing_email),
          auto_escrow_release = COALESCE(?, auto_escrow_release),
          two_factor_auth = COALESCE(?, two_factor_auth),
          email_digest = COALESCE(?, email_digest)
      WHERE id = ?
    `).run(
      cleanText(workspaceName),
      cleanText(billingEmail),
      typeof autoEscrowRelease === 'boolean' ? (autoEscrowRelease ? 1 : 0) : null,
      typeof twoFactorAuth === 'boolean' ? (twoFactorAuth ? 1 : 0) : null,
      cleanText(emailDigest),
      userId
    );

    const updated = formatUserRow(db.prepare('SELECT * FROM users WHERE id = ?').get(userId));
    res.json({ success: true, settings: updated, message: 'Workspace & notification settings persisted to database.' });
  } catch (err) {
    console.error('Settings update error:', err);
    res.status(500).json({ error: 'Failed to save workspace settings' });
  }
});

// ==========================================
// 3. TALENTS DIRECTORY
// ==========================================
app.get('/api/talents', (req, res) => {
  try {
    const {
      search,
      category,
      experience,
      rateRange = 'All',
      location = 'All',
      availableOnly,
      verifiedOnly,
      topRatedOnly,
      sortBy = 'Top Rated',
      paginate,
    } = req.query;
    const allowedParameters = new Set([
      'search',
      'category',
      'experience',
      'rateRange',
      'location',
      'availableOnly',
      'verifiedOnly',
      'topRatedOnly',
      'sortBy',
      'page',
      'limit',
      'paginate',
    ]);
    if (Object.keys(req.query).some((key) => !allowedParameters.has(key))) {
      return res.status(400).json({ error: 'Unsupported talent filter' });
    }
    if ([search, category, experience].some((value) => value !== undefined && (typeof value !== 'string' || value.length > 100))) {
      return res.status(400).json({ error: 'Talent filters must be text of 100 characters or fewer' });
    }
    const booleanParameters = ['availableOnly', 'verifiedOnly', 'topRatedOnly', 'paginate'];
    if (booleanParameters.some((key) => req.query[key] !== undefined && !['true', 'false'].includes(req.query[key]))) {
      return res.status(400).json({ error: 'Talent boolean filters must be true or false' });
    }
    if (!['All', '< $35', '$35 - $50', '> $50'].includes(rateRange)) {
      return res.status(400).json({ error: 'Invalid talent rate range' });
    }
    if (!['All', 'United States', 'Europe', 'Global (Remote)'].includes(location)) {
      return res.status(400).json({ error: 'Invalid talent location' });
    }
    const sortOrders = {
      'Top Rated': 't.rating DESC, t.reviews_count DESC, t.created_at DESC',
      'Most Reviews': 't.reviews_count DESC, t.rating DESC, t.created_at DESC',
      'Rate: Low to High': 't.hourly_rate ASC, t.rating DESC',
      'Rate: High to Low': 't.hourly_rate DESC, t.rating DESC',
    };
    if (typeof sortBy !== 'string' || !Object.hasOwn(sortOrders, sortBy)) {
      return res.status(400).json({ error: 'Invalid talent sort order' });
    }

    const parsePositiveInteger = (value) => {
      if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null;
      const parsed = Number(value);
      return Number.isSafeInteger(parsed) ? parsed : null;
    };
    const page = req.query.page === undefined ? 1 : parsePositiveInteger(req.query.page);
    const limit = req.query.limit === undefined ? 6 : parsePositiveInteger(req.query.limit);
    if (page === null || limit === null || limit > 100 || !Number.isSafeInteger((page - 1) * limit)) {
      return res.status(400).json({ error: 'Page and limit must be positive integers; limit cannot exceed 100' });
    }

    const filters = [];
    const params = [];
    if (category && category !== 'All Categories') {
      filters.push('t.category = ?');
      params.push(category);
    }
    if (experience && experience !== 'All') {
      filters.push('t.experience_level = ?');
      params.push(experience);
    }
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      filters.push(`(
        instr(lower(t.name), ?) > 0
        OR instr(lower(t.title), ?) > 0
        OR EXISTS (
          SELECT 1
          FROM json_each(
            CASE
              WHEN json_valid(t.skills) THEN
                CASE WHEN json_type(t.skills) = 'array' THEN t.skills ELSE '[]' END
              ELSE '[]'
            END
          ) AS skill
          WHERE typeof(skill.value) = 'text'
            AND instr(lower(skill.value), ?) > 0
        )
      )`);
      params.push(q, q, q);
    }
    if (rateRange === '< $35') {
      filters.push('t.hourly_rate < ?');
      params.push(35);
    } else if (rateRange === '$35 - $50') {
      filters.push('t.hourly_rate >= ? AND t.hourly_rate <= ?');
      params.push(35, 50);
    } else if (rateRange === '> $50') {
      filters.push('t.hourly_rate > ?');
      params.push(50);
    }
    if (location === 'United States') {
      filters.push("instr(COALESCE(t.location, ''), ?) > 0");
      params.push('United States');
    } else if (location === 'Europe') {
      filters.push("(instr(COALESCE(t.location, ''), ?) > 0 OR instr(COALESCE(t.location, ''), ?) > 0)");
      params.push('UK', 'Germany');
    } else if (location === 'Global (Remote)') {
      filters.push("instr(COALESCE(t.location, ''), ?) > 0");
      params.push('Remote');
    }
    if (availableOnly === 'true') filters.push('t.available != 0');
    if (verifiedOnly === 'true') filters.push('t.verified != 0');
    if (topRatedOnly === 'true') {
      filters.push('t.rating >= ?');
      params.push(4.9);
    }

    const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const directoryFrom = `
      FROM talents t
      JOIN users u ON u.id = t.user_id AND u.role = 'freelancer'
    `;
    const total = db.prepare(`
      SELECT COUNT(*) AS total
      ${directoryFrom}
      ${whereClause}
    `).get(...params).total;
    const queryParams = paginate === 'true' ? [...params, limit, (page - 1) * limit] : params;
    const rows = db.prepare(`
      SELECT t.* FROM talents t
      JOIN users u ON u.id = t.user_id AND u.role = 'freelancer'
      ${whereClause}
      ORDER BY ${sortOrders[sortBy]}, t.id ASC
      ${paginate === 'true' ? 'LIMIT ? OFFSET ?' : ''}
    `).all(...queryParams);

    if (paginate !== 'true') {
      return res.json(rows.map(formatTalentRow));
    }

    const globalStats = db.prepare(`
      SELECT
        COUNT(*) AS registered_talent_count,
        COALESCE(SUM(CASE WHEN t.verified THEN 1 ELSE 0 END), 0) AS verified_talent_count,
        COALESCE(SUM(CASE WHEN t.reviews_count > 0 THEN t.reviews_count ELSE 0 END), 0) AS total_verified_reviews,
        COALESCE(AVG(CASE WHEN t.reviews_count > 0 THEN t.rating END), 0) AS average_talent_rating
      ${directoryFrom}
    `).get();
    const skillSpecializationCount = db.prepare(`
      SELECT COUNT(DISTINCT lower(trim(skill.value))) AS count
      FROM talents t
      JOIN users u ON u.id = t.user_id AND u.role = 'freelancer'
      JOIN json_each(
        CASE
          WHEN json_valid(t.skills) THEN
            CASE WHEN json_type(t.skills) = 'array' THEN t.skills ELSE '[]' END
          ELSE '[]'
        END
      ) AS skill
      WHERE typeof(skill.value) = 'text' AND trim(skill.value) != ''
    `).get().count;
    const categoryRows = db.prepare(`
      SELECT
        COUNT(*) AS all_categories,
        COALESCE(SUM(CASE WHEN t.category = 'Development' THEN 1 ELSE 0 END), 0) AS development,
        COALESCE(SUM(CASE WHEN t.category = 'Design & Creative' THEN 1 ELSE 0 END), 0) AS design_creative,
        COALESCE(SUM(CASE WHEN t.category = 'Data & Analytics' THEN 1 ELSE 0 END), 0) AS data_analytics,
        COALESCE(SUM(CASE WHEN t.category = 'Marketing' THEN 1 ELSE 0 END), 0) AS marketing
      ${directoryFrom}
    `).get();
    const totalPages = Math.ceil(total / limit);

    res.json({
      talents: rows.map(formatTalentRow),
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1,
      },
      stats: {
        registeredTalentCount: Number(globalStats.registered_talent_count),
        verifiedTalentCount: Number(globalStats.verified_talent_count),
        totalVerifiedReviews: Number(globalStats.total_verified_reviews),
        averageTalentRating: Number(globalStats.average_talent_rating),
        skillSpecializationCount: Number(skillSpecializationCount),
      },
      categoryCounts: {
        'All Categories': Number(categoryRows.all_categories),
        Development: Number(categoryRows.development),
        'Design & Creative': Number(categoryRows.design_creative),
        'Data & Analytics': Number(categoryRows.data_analytics),
        Marketing: Number(categoryRows.marketing),
      },
    });
  } catch (err) {
    console.error('Fetch talents error:', err);
    res.status(500).json({ error: 'Failed to fetch talents' });
  }
});

app.get('/api/talents/:id', (req, res) => {
  try {
    const row = db.prepare(`
      SELECT t.* FROM talents t JOIN users u ON u.id = t.user_id AND u.role = 'freelancer'
      WHERE t.id = ?
    `).get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Talent profile not found' });
    res.json(formatTalentRow(row));
  } catch (err) {
    console.error('Fetch talent error:', err);
    res.status(500).json({ error: 'Failed to fetch talent profile' });
  }
});

// ==========================================
// 4. PROJECTS CONTROLLER
// ==========================================
app.get('/api/projects', optionalAuth, (req, res) => {
  try {
    const { status, search, category, page, limit, sortBy, sortOrder, paginate, scope } = req.query;
    if ([status, search, category, sortBy, sortOrder, scope].some((value) => value !== undefined && (typeof value !== 'string' || value.length > 100))) {
      return res.status(400).json({ error: 'Project filters must be text of 100 characters or fewer' });
    }
    if ((page !== undefined && (typeof page !== 'string' || !/^[1-9]\d*$/.test(page) || Number(page) > 10000)) ||
        (limit !== undefined && (typeof limit !== 'string' || !/^[1-9]\d*$/.test(limit) || Number(limit) > 100)) ||
        (paginate !== undefined && !['true', 'false'].includes(paginate))) {
      return res.status(400).json({ error: 'Invalid project pagination parameters' });
    }
    let rows = db.prepare(`
      SELECT p.* FROM projects p
      JOIN users u ON u.id = p.client_id AND u.role = 'client'
      ORDER BY p.created_at DESC
    `).all().map(formatProjectRow);

    if (scope === 'mine') {
      if (!req.user) return res.status(401).json({ error: 'Authentication token required' });
      if (req.user.role === 'client') {
        rows = rows.filter((project) => project.clientId === req.user.id);
      } else {
        const projectIds = new Set(
          db.prepare(`
            SELECT project_id FROM proposals WHERE candidate_id = ?
            UNION
            SELECT c.project_id AS project_id FROM contracts c
            WHERE c.freelancer_id = ? AND c.project_id IS NOT NULL
          `).all(req.user.id, req.user.id).map((row) => row.project_id).filter(Boolean)
        );
        rows = rows.filter((project) => projectIds.has(project.id));
      }
    }
    if (status && status !== 'All') {
      rows = rows.filter((r) => {
        if (status === 'Active') return r.status === 'In Progress';
        if (status === 'Review') return r.status === 'In Review';
        if (status === 'Completed') return r.status === 'Completed';
        return r.status === status;
      });
    }

    if (category && category !== 'All Categories') {
      rows = rows.filter((r) => r.category === category);
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      rows = rows.filter(
        (r) =>
          (r.title && r.title.toLowerCase().includes(q)) ||
          (r.description && r.description.toLowerCase().includes(q)) ||
          (Array.isArray(r.skills) && r.skills.some((s) => s.toLowerCase().includes(q)))
      );
    }

    if (sortBy) {
      const order = (sortOrder || 'desc').toLowerCase() === 'asc' ? 1 : -1;
      rows.sort((a, b) => {
        if (sortBy === 'budget') return ((a.budgetMax || 0) - (b.budgetMax || 0)) * order;
        if (sortBy === 'progress') return ((a.progress || 0) - (b.progress || 0)) * order;
        if (sortBy === 'title') return (a.title || '').localeCompare(b.title || '') * order;
        return (new Date(a.createdAt || 0) - new Date(b.createdAt || 0)) * order;
      });
    }

    if (page || limit || paginate === 'true') {
      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const pageSize = Math.max(1, Math.min(100, parseInt(limit, 10) || 10));
      const total = rows.length;
      const totalPages = Math.ceil(total / pageSize) || 1;
      const offset = (pageNum - 1) * pageSize;
      const paginatedProjects = rows.slice(offset, offset + pageSize);

      return res.json({
        projects: paginatedProjects,
        pagination: {
          page: pageNum,
          limit: pageSize,
          total,
          totalPages,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1,
        },
      });
    }

    res.json(rows);
  } catch (err) {
    console.error('Fetch projects error:', err);
    res.status(500).json({ error: 'Failed to fetch projects' });
  }
});

app.get('/api/projects/:id', (req, res) => {
  try {
    const row = db.prepare(`
      SELECT p.* FROM projects p JOIN users u ON u.id = p.client_id AND u.role = 'client'
      WHERE p.id = ?
    `).get(req.params.id);
    if (!row) return res.status(404).json({ error: 'Project not found' });
    res.json(formatProjectRow(row));
  } catch (err) {
    console.error('Fetch single project error:', err);
    res.status(500).json({ error: 'Failed to fetch project' });
  }
});

app.post('/api/projects', authenticateToken, requireRole('client'), (req, res) => {
  try {
    const {
      title,
      category = 'Web Development',
      description = '',
      budget,
      budgetType = 'Fixed Price',
      duration = '2 - 3 Weeks',
      deadline = null,
      skills = [],
      team = [],
      milestones = [],
    } = req.body || {};

    if (typeof title !== 'string' || !title.trim() || title.trim().length > 160) {
      return res.status(400).json({ error: 'Project title must be 1 to 160 characters' });
    }
    if (typeof category !== 'string' || !category.trim() || category.length > 100 || !Array.isArray(skills) || !Array.isArray(team)) {
      return res.status(400).json({ error: 'Project category, skills, or team is invalid' });
    }
    if (typeof description !== 'string' || description.length > 5000 || typeof budgetType !== 'string' || budgetType.length > 50 || typeof duration !== 'string' || duration.length > 100) {
      return res.status(400).json({ error: 'Project description, budget type, or duration is invalid' });
    }
    if (skills.length > 30 || skills.some((skill) => typeof skill !== 'string' || !skill.trim() || skill.trim().length > 50)) {
      return res.status(400).json({ error: 'Project skills must contain up to 30 names of 1 to 50 characters' });
    }
    const cleanSkills = skills.map((skill) => skill.trim()).filter((skill, index, all) => all.findIndex((candidate) => candidate.toLowerCase() === skill.toLowerCase()) === index);
    if (team.length > 20 || team.some((member) => !member || typeof member !== 'object' || Array.isArray(member) ||
        typeof member.name !== 'string' || !member.name.trim() || member.name.trim().length > 100 ||
        (member.avatar !== undefined && (typeof member.avatar !== 'string' || member.avatar.length > 2048)))) {
      return res.status(400).json({ error: 'Project team must contain up to 20 named members' });
    }
    const cleanMilestones = normalizeProjectMilestones(milestones);
    if (cleanMilestones === null) return res.status(400).json({ error: 'Milestone phases must total 100 percent' });
    if (deadline !== null && !isValidCalendarDeadline(deadline)) {
      return res.status(400).json({ error: 'Please provide a valid deadline' });
    }
    const budgetString = typeof budget === 'string' || typeof budget === 'number' ? String(budget).trim() : '';
    if (!/^\$?\s*\d+(,\d{3})*(\.\d{1,2})?$/.test(budgetString)) {
      return res.status(400).json({ error: 'Invalid budget format' });
    }
    const numericBudget = Number(budgetString.replace(/[$,\s]/g, ''));
    if (!Number.isFinite(numericBudget) || numericBudget <= 0 || numericBudget > 10000000) {
      return res.status(400).json({ error: 'Budget must be between 0 and 10,000,000' });
    }

    const id = `proj-${randomUUID()}`;
    const clientId = req.user.id;
    const clientName = req.user.name;
    const thumbnail = 'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=600&q=80';
    const teamMembers =
      team.length > 0
        ? team.map((member) => ({ name: member.name.trim(), avatar: member.avatar || '' }))
        : [
            {
              name: req.user ? req.user.name : 'You',
              avatar: req.user
                ? req.user.avatar
                : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80',
            },
          ];

    db.prepare(`
      INSERT INTO projects (
        id, title, category, description, budget, budget_min, budget_max, budget_type,
        duration, skills, featured, status, progress, deadline, client_id, client_name,
        client_rating, thumbnail, team, milestones, team_extra, type
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      title.trim(),
      category,
      description,
      budgetString.startsWith('$') ? budgetString : `$${numericBudget.toLocaleString('en-US', { maximumFractionDigits: 2 })}`,
      numericBudget,
      numericBudget,
      budgetType,
      duration,
      JSON.stringify(cleanSkills),
      0,
      'In Progress',
      0,
      deadline?.trim() || null,
      clientId,
      clientName,
      0,
      thumbnail,
      JSON.stringify(teamMembers),
      JSON.stringify(cleanMilestones),
      0,
      category.includes('Design') ? 'design' : category.includes('AI') ? 'ai' : 'dev'
    );

    const created = formatProjectRow(db.prepare('SELECT * FROM projects WHERE id = ?').get(id));

    const ip = getClientIp(req);
    logAuditEvent({
      userId: clientId,
      action: 'project.create',
      entityType: 'project',
      entityId: id,
      details: `Project "${created.title}" created with budget ${budget}`,
      ip,
    });

    res.status(201).json({ success: true, project: created });
  } catch (err) {
    console.error('Create project error:', err);
    res.status(500).json({ error: 'Failed to create project' });
  }
});

app.patch('/api/projects/:id', authenticateToken, (req, res) => {
  try {
    const existing = db.prepare(
      'SELECT * FROM projects WHERE id = ?'
    ).get(req.params.id);

    if (!existing) {
      return res.status(404).json({ error: 'Project not found' });
    }

    if (existing.client_id !== req.user.id) {
      return res.status(403).json({
        error: 'Only the project owner can update this project'
      });
    }

    const { status, progress, deadline, budget, milestones } = req.body || {};

    const hasField = (field) =>
      Object.prototype.hasOwnProperty.call(req.body || {}, field);

    const allowedProjectFields = new Set(['status', 'progress', 'deadline', 'budget', 'milestones']);
    if (!['status', 'progress', 'deadline', 'budget', 'milestones'].some(hasField) ||
        Object.keys(req.body || {}).some((field) => !allowedProjectFields.has(field))) {
      return res.status(400).json({
        error: 'At least one valid project field must be provided'
      });
    }
    const cleanMilestones = hasField('milestones') ? normalizeProjectMilestones(milestones) : null;
    if (hasField('milestones') && cleanMilestones === null) {
      return res.status(400).json({ error: 'Milestone phases must total 100 percent' });
    }

    // Validate project status
    const allowedStatuses = [
      'In Progress',
      'In Review',
      'Completed'
    ];

    if (hasField('status')) {
      if (
        typeof status !== 'string' ||
        !allowedStatuses.includes(status)
      ) {
        return res.status(400).json({
          error: 'Invalid project status',
          allowedStatuses
        });
      }
    }

    // Validate project progress
    if (hasField('progress')) {
      if (
        typeof progress !== 'number' ||
        !Number.isFinite(progress) ||
        progress < 0 ||
        progress > 100
      ) {
        return res.status(400).json({
          error: 'Progress must be a number between 0 and 100'
        });
      }
    }
    if (status === 'Completed' && hasField('progress') && progress !== 100) {
      return res.status(400).json({ error: 'Completed projects must have 100 percent progress' });
    }

    // Validate deadline
    if (hasField('deadline')) {
      if (
        !isValidCalendarDeadline(deadline)
      ) {
        return res.status(400).json({
          error: 'Please provide a valid deadline'
        });
      }
    }

    // Validate budget
    let validatedBudget = null;
    let validatedNumeric = null;

    if (hasField('budget')) {
      if (
        typeof budget !== 'string' &&
        typeof budget !== 'number'
      ) {
        return res.status(400).json({
          error: 'Budget must be a valid positive amount'
        });
      }

      const budgetString = String(budget).trim();

      if (!/^\$?\s*\d+(,\d{3})*(\.\d{1,2})?$/.test(budgetString)) {
        return res.status(400).json({
          error: 'Invalid budget format'
        });
      }

      const numericBudget = Number(
        budgetString.replace(/[$,\s]/g, '')
      );

      if (
        !Number.isFinite(numericBudget) ||
        numericBudget <= 0 ||
        numericBudget > 10000000
      ) {
        return res.status(400).json({
          error: 'Budget must be between 0 and 10,000,000'
        });
      }

      validatedNumeric = numericBudget;

      validatedBudget = budgetString.startsWith('$')
        ? budgetString
        : `$${numericBudget.toLocaleString('en-US', {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2
          })}`;
    }

    db.prepare(`
      UPDATE projects
      SET status = ?,
          progress = ?,
          deadline = ?,
          budget = ?,
          budget_min = ?,
          budget_max = ?,
          milestones = ?
      WHERE id = ?
    `).run(
      hasField('status') ? status : existing.status,
      status === 'Completed' ? 100 : hasField('progress') ? progress : existing.progress,
      hasField('deadline') ? deadline.trim() : existing.deadline,
      hasField('budget') ? validatedBudget : existing.budget,
      hasField('budget') ? validatedNumeric : existing.budget_min,
      hasField('budget') ? validatedNumeric : existing.budget_max,
      hasField('milestones') ? JSON.stringify(cleanMilestones) : existing.milestones,
      req.params.id
    );

    const updated = formatProjectRow(
      db.prepare('SELECT * FROM projects WHERE id = ?')
        .get(req.params.id)
    );

    res.json({
      success: true,
      project: updated
    });

  } catch (err) {
    console.error('Update project error:', err);

    res.status(500).json({
      error: 'Failed to update project'
    });
  }
});

app.delete('/api/projects/:id', authenticateToken, (req, res) => {
  let transactionStarted = false;

  try {
    const projectId = req.params.id;

    const existing = db.prepare('SELECT * FROM projects WHERE id = ?').get(projectId);

    if (!existing) {
      return res.status(404).json({ error: 'Project not found' });
    }

    if (existing.client_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the project owner can delete this project' });
    }

    // Contracts, payments aur time logs ab project_id se check hote hain (title se nahi)
    const activeContracts = db.prepare(
      'SELECT COUNT(*) AS count FROM contracts WHERE project_id = ?'
    ).get(projectId).count;

    const relatedPayments = db.prepare(
      'SELECT COUNT(*) AS count FROM payments WHERE project_id = ?'
    ).get(projectId).count;

    const relatedTimeLogs = db.prepare(`
      SELECT COUNT(*) AS count
      FROM time_logs t
      JOIN contracts c ON c.title = t.project_title AND c.freelancer_id = t.user_id
      WHERE c.project_id = ?
    `).get(projectId).count;
    const productivityTimeEntries = db.prepare(
      'SELECT COUNT(*) AS count FROM productivity_time_entries WHERE project_id = ?'
    ).get(projectId).count;
    const productivityTransactions = db.prepare(
      'SELECT COUNT(*) AS count FROM project_transactions WHERE project_id = ?'
    ).get(projectId).count;
    const productivityReviews = db.prepare(
      'SELECT COUNT(*) AS count FROM project_reviews WHERE project_id = ?'
    ).get(projectId).count;

    // Financial history wale projects delete nahi hote
    if (activeContracts > 0 || relatedPayments > 0 || relatedTimeLogs > 0 ||
        productivityTimeEntries > 0 || productivityTransactions > 0 || productivityReviews > 0) {
      return res.status(409).json({
        error: 'Project has contractual or financial history and cannot be permanently deleted.',
        requiresArchive: true,
        relatedRecords: {
          contracts: activeContracts,
          payments: relatedPayments,
          timeLogs: relatedTimeLogs,
          productivityTimeEntries,
          productivityTransactions,
          productivityReviews,
        },
      });
    }

    db.exec('BEGIN IMMEDIATE TRANSACTION');
    transactionStarted = true;

    // Ab sirf isi project ka data delete hoga
    db.prepare(`
      DELETE FROM productivity_reminders
      WHERE project_id = ? OR task_id IN (SELECT id FROM kanban_tasks WHERE project_id = ?)
    `).run(projectId, projectId);
    db.prepare('DELETE FROM project_budgets WHERE project_id = ?').run(projectId);
    db.prepare('DELETE FROM kanban_tasks WHERE project_id = ?').run(projectId);
    db.prepare('DELETE FROM proposals WHERE project_id = ?').run(projectId);
    db.prepare('DELETE FROM files WHERE project_id = ?').run(projectId);
    db.prepare('DELETE FROM team_members WHERE project_id = ?').run(projectId);

    const result = db.prepare(
      'DELETE FROM projects WHERE id = ? AND client_id = ?'
    ).run(projectId, req.user.id);

    if (result.changes !== 1) {
      throw new Error('Project deletion failed');
    }

    db.exec('COMMIT');
    transactionStarted = false;

    return res.status(200).json({
      success: true,
      deletedId: projectId,
      message: 'Project and associated non-financial records deleted successfully.',
    });
  } catch (err) {
    if (transactionStarted) {
      try {
        db.exec('ROLLBACK');
      } catch (rollbackError) {
        console.error('Rollback error:', rollbackError.message);
      }
    }

    console.error('Delete project error:', err);

    return res.status(500).json({ error: 'Failed to delete project' });
  }
});

// ==========================================
// 5. KANBAN TASKS CONTROLLER
// ==========================================
app.get('/api/kanban', authenticateToken, (req, res) => {
  try {
    const tasks = db.prepare(`
      SELECT DISTINCT k.*
      FROM kanban_tasks k
      LEFT JOIN projects p ON p.id = k.project_id
      LEFT JOIN contracts c
        ON c.freelancer_id = ?
       AND (c.project_id = p.id OR (c.project_id IS NULL AND c.title = p.title))
      WHERE k.user_id = ? OR p.client_id = ? OR c.id IS NOT NULL
      ORDER BY k.created_at DESC
    `).all(req.user.id, req.user.id, req.user.id);
    res.json(tasks);
  } catch (err) {
    console.error('Fetch kanban tasks error:', err);
    res.status(500).json({ error: 'Failed to fetch kanban tasks' });
  }
});

app.post('/api/kanban', authenticateToken, (req, res) => {
  try {
    const {
      title,
      project = '',
      projectId,
      column = 'backlog',
      priority = 'Medium',
      estimate = '4 hrs',
      subtasks = '',
      assigneeName,
      assigneeRole,
      assignee,
    } = req.body || {};

    if (typeof title !== 'string' || !title.trim() || title.trim().length > 160) {
      return res.status(400).json({
        error: 'Task title must be 1 to 160 characters',
      });
    }
    const validCols = ['backlog', 'progress', 'review', 'done'];
    if (!validCols.includes(column) || !['Low', 'Medium', 'High', 'Urgent'].includes(priority)) {
      return res.status(400).json({ error: 'Choose a valid task column and priority' });
    }
    if (typeof estimate !== 'string' || estimate.trim().length > 40) {
      return res.status(400).json({ error: 'Task estimate must be under 40 characters' });
    }
    if (typeof subtasks !== 'string' || subtasks.length > 100) {
      return res.status(400).json({ error: 'Task checklist summary is invalid' });
    }
    if ([[project, 160], [projectId, 100], [assigneeName, 100], [assigneeRole, 100], [assignee, 2048]]
      .some(([value, max]) => value !== undefined && (typeof value !== 'string' || value.length > max))) {
      return res.status(400).json({ error: 'Task project or assignee details are invalid' });
    }

    const targetProject = resolveProjectForUser(req.user.id, { projectId, projectTitle: project });
    if (!targetProject) {
      return res.status(403).json({ error: 'Choose a project that belongs to your workspace' });
    }

    const id = `kb-${randomUUID()}`;
    const userId = req.user.id;

    // 12 columns, 12 placeholders, 12 values.
    db.prepare(`
      INSERT INTO kanban_tasks (
        id, project_id, project, title, column, priority,
        estimate, assignee, assignee_name, assignee_role,
        subtasks, user_id
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      targetProject.id,
      targetProject.title,
      title.trim(),
      column,
      priority,
      estimate,
      assignee || req.user?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80',
      assigneeName || req.user?.name || 'Arjun Mehta',
      assigneeRole || req.user?.title || 'Frontend Lead',
      subtasks.trim(),
      userId
    );

    const task = db.prepare('SELECT * FROM kanban_tasks WHERE id = ?').get(id);
    res.status(201).json({ success: true, task });
  } catch (err) {
    console.error('Create task error:', err);
    res.status(500).json({ error: 'Failed to create task' });
  }
});

app.patch('/api/kanban/:id/column', authenticateToken, (req, res) => {
  try {
    const { id } = req.params;
    const { column } = req.body || {};

    const validCols = ['backlog', 'progress', 'review', 'done'];
    if (!validCols.includes(column)) {
      return res.status(400).json({ error: 'Invalid column specified' });
    }

    const existing = db.prepare('SELECT * FROM kanban_tasks WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Kanban task not found' });
    }
    if (existing.user_id !== req.user.id && !canAccessProject(req.user.id, existing.project_id)) {
      return res.status(403).json({ error: 'You do not have access to this task' });
    }

    db.prepare('UPDATE kanban_tasks SET column = ? WHERE id = ?').run(column, id);
    const task = db.prepare('SELECT * FROM kanban_tasks WHERE id = ?').get(id);

    if (column === 'review') {
      const projectOwner = task.project_id ? db.prepare('SELECT client_id FROM projects WHERE id = ?').get(task.project_id) : null;
      createNotification({
        userId: projectOwner?.client_id || req.user.id,
        role: 'all',
        type: 'milestone',
        title: 'Deliverable Ready for Review',
        message: `"${task.title}" (${task.project}) was moved to Milestone Review.`,
        targetPage: 'projects',
        targetTab: 'kanban',
      });
    }

    res.json({ success: true, task });
  } catch (err) {
    console.error('Update task column error:', err);
    res.status(500).json({ error: 'Failed to update task column' });
  }
});

app.delete('/api/kanban/:id', authenticateToken, (req, res) => {
  try {
    const existing = db.prepare('SELECT * FROM kanban_tasks WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Kanban task not found' });
    if (existing.user_id !== req.user.id && !canAccessProject(req.user.id, existing.project_id)) {
      return res.status(403).json({ error: 'You do not have access to this task' });
    }
    const result = db.prepare('DELETE FROM kanban_tasks WHERE id = ?').run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ error: 'Kanban task not found' });
    res.json({ success: true, deletedId: req.params.id });
  } catch (err) {
    console.error('Delete kanban task error:', err);
    res.status(500).json({ error: 'Failed to delete task' });
  }
});

// ==========================================
// 6. CONTRACTS & PROPOSALS CONTROLLER
// ==========================================
app.get('/api/contracts', authenticateToken, (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT * FROM contracts
      WHERE client_id = ? OR freelancer_id = ?
      ORDER BY created_at DESC
    `).all(req.user.id, req.user.id);
    res.json(rows.map(formatContractRow));
  } catch (err) {
    console.error('Fetch contracts error:', err);
    res.status(500).json({ error: 'Failed to fetch contracts' });
  }
});

app.post('/api/contracts', authenticateToken, requireRole('client'), (req, res) => {
  let transactionStarted = false;
  try {
    const {
      title,
      freelancerId,
      freelancerName,
      budget,
      type = 'Fixed Price',
      deadline = null,
      projectId = null,
    } = req.body || {};

    if (typeof title !== 'string' || !title.trim() || title.trim().length > 160) {
      return res.status(400).json({ error: 'Contract milestone title must be 1 to 160 characters' });
    }
    if (typeof freelancerId !== 'string' || !freelancerId.trim() || freelancerId.length > 100 ||
        (projectId !== null && (typeof projectId !== 'string' || projectId.length > 100))) {
      return res.status(400).json({ error: 'Choose valid freelancer and project references' });
    }

    const freelancerUser = db.prepare(`
      SELECT u.* FROM users u
      WHERE u.role = 'freelancer' AND (
        u.id = ? OR u.id = (SELECT user_id FROM talents WHERE id = ?)
      )
      LIMIT 1
    `).get(freelancerId || '', freelancerId || '');
    if (!freelancerUser) {
      return res.status(400).json({ error: 'Select a registered freelancer before creating a contract' });
    }
    const linkedProject = projectId ? db.prepare('SELECT * FROM projects WHERE id = ? AND client_id = ?').get(projectId, req.user.id) : null;
    if (projectId && !linkedProject) return res.status(404).json({ error: 'Project not found in your workspace' });

    if (deadline !== null && !isValidCalendarDeadline(deadline)) return res.status(400).json({ error: 'Enter a valid contract deadline' });
    if (!['Fixed Price', 'Hourly'].includes(type)) return res.status(400).json({ error: 'Choose Fixed Price or Hourly billing' });
    const numericBudget = Number(budget);
    const budgetCents = Math.round(numericBudget * 100);
    if (!Number.isFinite(numericBudget) || numericBudget <= 0 || numericBudget > 10000000 || Math.abs(numericBudget * 100 - budgetCents) > 0.000001) return res.status(400).json({ error: 'Enter a valid milestone budget with at most two decimal places' });
    const formattedBudget = `$${numericBudget.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const id = `cnt-${randomUUID()}`;
    const clientName = req.user.name;
    const clientAvatar = req.user.avatar;
    const clientCompany = req.user.workspace_name || '';

    db.exec('BEGIN IMMEDIATE');
    transactionStarted = true;
    db.prepare(`
      INSERT INTO contracts (
        id, title, client_name, client_company, client_avatar, type, rate, weekly_limit,
        total_earned, escrow_locked, current_milestone, deadline, status, progress,
        milestones_count, thumbnail, freelancer_id, client_id, project_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      title.trim(),
      clientName,
      clientCompany,
      clientAvatar,
      type,
      formattedBudget,
      type === 'Hourly' ? '40 hrs/wk' : 'Fixed Milestone',
      '$0.00',
      '$0.00',
      `Phase 1: ${title.trim()}`,
      deadline,
      'In Progress',
      0,
      '0 of 1 approved',
      'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=400&q=80',
      freelancerUser.id,
      req.user.id,
      linkedProject?.id || null
    );

    // A contract offer is not a payment. Funding requires a separate provider flow.
    const payId = `tx-${randomUUID()}`;
    db.prepare(`
      INSERT INTO payments (id, milestone, project, recipient, recipient_id, amount, status, date, escrow_protected, client_id, project_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      payId,
      `Funding required: ${title.trim()}`,
      title.trim(),
      freelancerUser.name,
      freelancerUser.id,
      formattedBudget,
      'Pending Funding',
      new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
      0,
      req.user.id,
      linkedProject?.id || null
    );
    db.exec('COMMIT');
    transactionStarted = false;

    const created = formatContractRow(db.prepare('SELECT * FROM contracts WHERE id = ?').get(id));
    createNotification({
      userId: freelancerUser.id,
      role: 'freelancer',
      type: 'payment',
      title: `New Contract Offer (${formattedBudget})`,
      message: `${clientName} proposed milestone "${title.trim()}". Funding has not been collected.`,
      targetPage: 'projects',
      targetTab: 'contracts',
    });
    res.status(201).json({ success: true, contract: created, message: `Contract offer created for ${formattedBudget}. Funding has not been collected.` });
  } catch (err) {
    if (transactionStarted) {
      try { db.exec('ROLLBACK'); } catch (rollbackError) { console.error('Contract rollback error:', rollbackError); }
    }
    console.error('Create contract error:', err);
    res.status(500).json({ error: 'Failed to create contract' });
  }
});

// Milestone delivery and review routes. Milestones remain compatible with the
// existing contract current_milestone field; each stable ID is derived from
// contract ID and milestone name.
app.post('/api/contracts/:contractId/milestones/:milestoneId/submissions', authenticateToken, (req, res) => {
  let transactionStarted = false;
  try {
    const contract = db.prepare('SELECT * FROM contracts WHERE id = ?').get(req.params.contractId);
    if (!contract) return res.status(404).json({ error: 'Contract not found' });
    if (contract.freelancer_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the assigned freelancer can submit this milestone' });
    }
    if (!['In Progress', 'In Review'].includes(contract.status)) {
      return res.status(409).json({ error: 'Milestones can only be submitted on active contracts' });
    }

    const milestone = resolveContractMilestone(contract, req.params.milestoneId);
    if (!milestone) return res.status(400).json({ error: 'Invalid or unknown contract milestone reference' });

    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    if (!description || description.length > 5000) {
      return res.status(400).json({ error: 'Work description is required (max 5000 characters)' });
    }

    const suppliedFileIds = req.body?.fileIds;
    if (suppliedFileIds !== undefined && (!Array.isArray(suppliedFileIds) || suppliedFileIds.length > 20 ||
        suppliedFileIds.some((id) => typeof id !== 'string' || !id.trim() || id.trim().length > 100))) {
      return res.status(400).json({ error: 'A submission can include up to 20 valid file IDs' });
    }
    const fileIds = [...new Set((suppliedFileIds || []).map((id) => id.trim()))];

    const linkedProject = contract.project_id
      ? db.prepare('SELECT * FROM projects WHERE id = ?').get(contract.project_id)
      : db.prepare('SELECT * FROM projects WHERE lower(title) = lower(?) LIMIT 1').get(contract.title);
    for (const fileId of fileIds) {
      const file = db.prepare('SELECT * FROM files WHERE id = ?').get(fileId);
      if (!file) return res.status(400).json({ error: `Invalid file reference: ${fileId}` });
      if (!linkedProject || file.project_id !== linkedProject.id || !canAccessProject(req.user.id, file.project_id)) {
        return res.status(403).json({ error: 'Only project files associated with this contract can be attached' });
      }
    }

    const submissionId = `msub-${randomUUID()}`;

    db.exec('BEGIN IMMEDIATE');
    transactionStarted = true;
    const latest = db.prepare(`
      SELECT * FROM milestone_submissions
      WHERE contract_id = ? AND milestone_id = ?
      ORDER BY version DESC, created_at DESC LIMIT 1
    `).get(contract.id, milestone.id);
    if (latest?.status === 'Submitted') {
      db.exec('ROLLBACK');
      transactionStarted = false;
      return res.status(409).json({ error: 'This milestone already has a submission awaiting review' });
    }
    if (latest?.status === 'Approved') {
      db.exec('ROLLBACK');
      transactionStarted = false;
      return res.status(409).json({ error: 'This milestone has already been approved' });
    }
    const version = latest ? latest.version + 1 : 1;
    db.prepare(`
      INSERT INTO milestone_submissions
        (id, contract_id, milestone_id, milestone_name, submitted_by, description, version, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'Submitted')
    `).run(submissionId, contract.id, milestone.id, milestone.name, req.user.id, description, version);

    const attach = db.prepare('INSERT OR IGNORE INTO milestone_submission_files (submission_id, file_id) VALUES (?, ?)');
    for (const fileId of fileIds) attach.run(submissionId, fileId);

    db.exec('COMMIT');
    transactionStarted = false;

    logAuditEvent({
      userId: req.user.id,
      action: 'milestone.submit',
      entityType: 'milestone_submission',
      entityId: submissionId,
      details: { contractId: contract.id, milestoneId: milestone.id, milestoneName: milestone.name, version, fileCount: fileIds.length },
      ip: getClientIp(req),
    });
    createNotification({
      userId: contract.client_id,
      role: 'client',
      type: 'milestone',
      title: 'Milestone Submitted',
      message: `${req.user.name} submitted "${milestone.name}" for "${contract.title}" (version ${version}).`,
      targetPage: 'projects',
      targetTab: 'contracts',
    });

    const created = db.prepare('SELECT * FROM milestone_submissions WHERE id = ?').get(submissionId);
    res.status(201).json({ success: true, submission: formatMilestoneSubmission(created) });
  } catch (err) {
    if (transactionStarted) {
      try { db.exec('ROLLBACK'); } catch (rollbackError) { console.error('Milestone submission rollback error:', rollbackError); }
    }
    if (err && /UNIQUE constraint failed|constraint failed/i.test(String(err.message || err))) {
      return res.status(409).json({ error: 'A conflicting milestone submission version was created. Please retry.' });
    }
    console.error('Submit milestone error:', err);
    res.status(500).json({ error: 'Failed to submit milestone' });
  }
});

app.get('/api/contracts/:contractId/milestones/:milestoneId/submissions', authenticateToken, (req, res) => {
  try {
    const contract = db.prepare('SELECT * FROM contracts WHERE id = ?').get(req.params.contractId);
    if (!contract) return res.status(404).json({ error: 'Contract not found' });
    if (!isContractParticipant(contract, req.user.id)) {
      return res.status(403).json({ error: 'You do not have permission to view this contract milestone' });
    }
    const milestone = resolveContractMilestone(contract, req.params.milestoneId);
    if (!milestone) return res.status(400).json({ error: 'Invalid or unknown contract milestone reference' });

    const rows = db.prepare(`
      SELECT * FROM milestone_submissions
      WHERE contract_id = ? AND milestone_id = ?
      ORDER BY version DESC, created_at DESC
    `).all(contract.id, milestone.id);
    res.json({ milestone: { id: milestone.id, name: milestone.name }, submissions: rows.map(formatMilestoneSubmission) });
  } catch (err) {
    console.error('Fetch milestone submissions error:', err);
    res.status(500).json({ error: 'Failed to fetch milestone submissions' });
  }
});

app.get('/api/milestone-submissions/:submissionId', authenticateToken, (req, res) => {
  try {
    const submission = db.prepare('SELECT * FROM milestone_submissions WHERE id = ?').get(req.params.submissionId);
    if (!submission) return res.status(404).json({ error: 'Milestone submission not found' });
    const contract = db.prepare('SELECT * FROM contracts WHERE id = ?').get(submission.contract_id);
    if (!contract || !isContractParticipant(contract, req.user.id)) {
      return res.status(403).json({ error: 'You do not have permission to view this submission' });
    }
    res.json({ submission: formatMilestoneSubmission(submission), contract: formatContractRow(contract) });
  } catch (err) {
    console.error('Fetch milestone submission error:', err);
    res.status(500).json({ error: 'Failed to fetch milestone submission' });
  }
});

app.post('/api/milestone-submissions/:submissionId/reviews', authenticateToken, (req, res) => {
  let transactionStarted = false;
  try {
    const submission = db.prepare('SELECT * FROM milestone_submissions WHERE id = ?').get(req.params.submissionId);
    if (!submission) return res.status(404).json({ error: 'Milestone submission not found' });
    const contract = db.prepare('SELECT * FROM contracts WHERE id = ?').get(submission.contract_id);
    if (!contract) return res.status(404).json({ error: 'Contract not found' });
    if (contract.client_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the contract owner can review this submission' });
    }
    if (!['In Progress', 'In Review'].includes(contract.status)) {
      return res.status(409).json({ error: 'Milestones can only be reviewed on active contracts' });
    }
    const decision = typeof req.body?.decision === 'string' ? req.body.decision.trim() : '';
    if (!['Approved', 'Revision Requested'].includes(decision)) {
      return res.status(400).json({ error: 'Decision must be Approved or Revision Requested' });
    }
    if (req.body?.comment !== undefined && typeof req.body.comment !== 'string') {
      return res.status(400).json({ error: 'Review comment must be text' });
    }
    const comment = typeof req.body?.comment === 'string' ? req.body.comment.trim() : '';
    if (decision === 'Revision Requested' && (comment.length < 3 || comment.length > 5000)) {
      return res.status(400).json({ error: 'A meaningful revision comment is required (3 to 5000 characters)' });
    }
    if (comment.length > 5000) return res.status(400).json({ error: 'Review comment must not exceed 5000 characters' });

    db.exec('BEGIN IMMEDIATE');
    transactionStarted = true;
    const lockedSubmission = db.prepare('SELECT * FROM milestone_submissions WHERE id = ?').get(submission.id);
    if (!lockedSubmission || lockedSubmission.status !== 'Submitted') {
      db.exec('ROLLBACK');
      transactionStarted = false;
      return res.status(409).json({ error: 'This submission has already been reviewed' });
    }
    const statusUpdate = db.prepare('UPDATE milestone_submissions SET status = ? WHERE id = ? AND status = ?')
      .run(decision, submission.id, 'Submitted');
    if (statusUpdate.changes !== 1) {
      db.exec('ROLLBACK');
      transactionStarted = false;
      return res.status(409).json({ error: 'This submission has already been reviewed' });
    }
    db.prepare(`
      INSERT INTO milestone_reviews (id, submission_id, reviewer_id, decision, comment)
      VALUES (?, ?, ?, ?, ?)
    `).run(`mrev-${randomUUID()}`, submission.id, req.user.id, decision, comment || null);
    db.exec('COMMIT');
    transactionStarted = false;

    logAuditEvent({
      userId: req.user.id,
      action: decision === 'Approved' ? 'milestone.approve' : 'milestone.revision_request',
      entityType: 'milestone_submission',
      entityId: submission.id,
      details: { contractId: contract.id, milestoneName: submission.milestone_name, decision, version: submission.version },
      ip: getClientIp(req),
    });
    createNotification({
      userId: submission.submitted_by,
      role: 'freelancer',
      type: 'milestone',
      title: decision === 'Approved' ? 'Milestone Approved' : 'Revision Requested',
      message: decision === 'Approved'
        ? `${req.user.name} approved "${submission.milestone_name}" for "${contract.title}" (version ${submission.version}).`
        : `${req.user.name} requested revisions for "${submission.milestone_name}" on "${contract.title}".`,
      targetPage: 'projects',
      targetTab: 'contracts',
    });

    const updated = db.prepare('SELECT * FROM milestone_submissions WHERE id = ?').get(submission.id);
    res.json({ success: true, submission: formatMilestoneSubmission(updated) });
  } catch (err) {
    if (transactionStarted) {
      try { db.exec('ROLLBACK'); } catch (rollbackError) { console.error('Milestone review rollback error:', rollbackError); }
    }
    if (err && /UNIQUE constraint failed|constraint failed/i.test(String(err.message || err))) {
      return res.status(409).json({ error: 'This submission has already been reviewed' });
    }
    console.error('Review milestone error:', err);
    res.status(500).json({ error: 'Failed to review milestone' });
  }
});

const ALLOWED_CONTRACT_STATUSES = new Set(['In Progress', 'In Review', 'Completed', 'Paused', 'Cancelled']);

app.get('/api/contracts/:id', authenticateToken, (req, res) => {
  try {
    const row = db.prepare('SELECT * FROM contracts WHERE id = ?').get(req.params.id);
    if (!row) {
      return res.status(404).json({ error: 'Contract not found' });
    }

    if (row.client_id !== req.user.id && row.freelancer_id !== req.user.id) {
      return res.status(403).json({ error: 'You do not have permission to view this contract' });
    }

    const formatted = formatContractRow(row);
    if (row.project_id) {
      const proj = db.prepare('SELECT id, title, category, status FROM projects WHERE id = ?').get(row.project_id);
      if (proj) formatted.projectDetails = proj;
    }

    res.json(formatted);
  } catch (err) {
    console.error('Fetch single contract error:', err);
    res.status(500).json({ error: 'Failed to fetch contract' });
  }
});

app.patch('/api/contracts/:id', authenticateToken, (req, res) => {
  try {
    const existing = db.prepare('SELECT * FROM contracts WHERE id = ?').get(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Contract not found' });
    }

    if (existing.client_id !== req.user.id && existing.freelancer_id !== req.user.id) {
      return res.status(403).json({ error: 'You do not have permission to modify this contract' });
    }

    const allowedFields = new Set(['status', 'progress', 'currentMilestone', 'deadline']);
    const fields = req.body && !Array.isArray(req.body) && typeof req.body === 'object'
      ? Object.keys(req.body)
      : [];
    if (!fields.length || fields.some((field) => !allowedFields.has(field))) {
      return res.status(400).json({ error: 'Provide at least one supported contract field' });
    }

    const { status, progress, currentMilestone, deadline } = req.body;

    if (status !== undefined && !ALLOWED_CONTRACT_STATUSES.has(status)) {
      return res.status(400).json({ error: 'Invalid contract status. Allowed: In Progress, In Review, Completed, Paused, Cancelled' });
    }

    if (['Completed', 'Cancelled'].includes(existing.status)) {
      return res.status(409).json({ error: `This contract is already ${existing.status.toLowerCase()} and can no longer be changed` });
    }
    if (status !== undefined && req.user.id === existing.freelancer_id && ['Completed', 'Cancelled'].includes(status)) {
      return res.status(403).json({ error: 'Only the client can complete or cancel a contract. Use "In Review" to submit your work.' });
    }

    const progressValue = typeof progress === 'number' || (typeof progress === 'string' && progress.trim())
      ? Number(progress)
      : NaN;
    if (progress !== undefined && (!Number.isFinite(progressValue) || progressValue < 0 || progressValue > 100)) {
      return res.status(400).json({ error: 'Progress must be a number between 0 and 100' });
    }
    if (currentMilestone !== undefined && (typeof currentMilestone !== 'string' || currentMilestone.length > 200)) {
      return res.status(400).json({ error: 'Current milestone must be text under 200 characters' });
    }
    if (deadline !== undefined && (
      typeof deadline !== 'string' || deadline.length > 100 ||
      (deadline.trim() && !isValidCalendarDeadline(deadline))
    )) {
      return res.status(400).json({ error: 'Please provide a valid contract deadline' });
    }

    const nextStatus = status !== undefined ? status : existing.status;
    if (nextStatus === 'Completed' && progress !== undefined && Math.round(progressValue) !== 100) {
      return res.status(400).json({ error: 'Completed contracts must have 100 percent progress' });
    }
    const nextProgress = nextStatus === 'Completed' ? 100 : progress !== undefined ? Math.round(progressValue) : existing.progress;
    const nextMilestone = currentMilestone !== undefined ? String(currentMilestone).trim() : existing.current_milestone;
    const nextDeadline = deadline !== undefined ? String(deadline).trim() : existing.deadline;

    db.prepare(`
      UPDATE contracts
      SET status = ?, progress = ?, current_milestone = ?, deadline = ?
      WHERE id = ?
    `).run(nextStatus, nextProgress, nextMilestone, nextDeadline, req.params.id);

    logAuditEvent({
      userId: req.user.id,
      action: 'contract.update',
      entityType: 'contract',
      entityId: req.params.id,
      details: { status: nextStatus, progress: nextProgress },
      ip: getClientIp(req),
    });

    const updated = db.prepare('SELECT * FROM contracts WHERE id = ?').get(req.params.id);
    res.json(formatContractRow(updated));
  } catch (err) {
    console.error('Update contract error:', err);
    res.status(500).json({ error: 'Failed to update contract' });
  }
});

app.get('/api/proposals', authenticateToken, (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT DISTINCT pr.*
      FROM proposals pr
      LEFT JOIN projects p ON p.id = pr.project_id
      WHERE pr.candidate_id = ? OR p.client_id = ?
      ORDER BY pr.created_at DESC
    `).all(req.user.id, req.user.id);
    res.json(rows.map(formatProposalRow));
  } catch (err) {
    console.error('Fetch proposals error:', err);
    res.status(500).json({ error: 'Failed to fetch proposals' });
  }
});

app.post('/api/proposals', authenticateToken, requireRole('freelancer'), (req, res) => {
  try {
    const {
      project_id,
      project_title,
      bid_amount,
      duration,
      pitch,
      cover_letter = '',
    } = req.body || {};

    if (typeof project_id !== 'string' || !project_id.trim() || project_id.length > 100) return res.status(400).json({ error: 'Valid project ID is required' });
    const projRow = db.prepare('SELECT * FROM projects WHERE id = ?').get(project_id);
    if (!projRow) return res.status(404).json({ error: 'Project not found' });
    if (projRow.client_id === req.user.id) return res.status(400).json({ error: 'You cannot bid on your own project' });
    if (projRow.status === 'Completed') return res.status(400).json({ error: 'This project is completed and no longer accepts proposals' });
    const duplicate = db.prepare('SELECT id FROM proposals WHERE project_id = ? AND candidate_id = ?').get(project_id, req.user.id);
    if (duplicate) return res.status(409).json({ error: 'You already submitted a proposal for this project' });

    if (typeof duration !== 'string' || !duration.trim() || duration.length > 80 || typeof pitch !== 'string' || !pitch.trim() || pitch.length > 5000) return res.status(400).json({ error: 'Provide a duration and proposal pitch' });
    if (cover_letter !== null && (typeof cover_letter !== 'string' || cover_letter.length > 5000)) return res.status(400).json({ error: 'Cover letter must be text under 5,000 characters' });
    const bidText = typeof bid_amount === 'string' || typeof bid_amount === 'number' ? String(bid_amount).trim() : '';
    if (!/^\$?\s*\d+(,\d{3})*(\.\d{1,2})?$/.test(bidText)) return res.status(400).json({ error: 'Enter a valid proposal bid' });
    const bidValue = Number(bidText.replace(/[$,\s]/g, ''));
    if (!Number.isFinite(bidValue) || bidValue <= 0 || bidValue > 10000000) return res.status(400).json({ error: 'Proposal bid must be between 0 and 10,000,000' });
    const bidAmount = `$${bidValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const id = `prop-${randomUUID()}`;
    const candidateId = req.user.id;
    const candidateName = req.user.name;
    const candidateTitle = req.user.title;
    const candidateAvatar = req.user.avatar;
    const talent = db.prepare('SELECT rating, reviews_count FROM talents WHERE user_id = ?').get(req.user.id);
    const proposalClientAvatar = db.prepare('SELECT avatar FROM users WHERE id = ?').get(projRow.client_id)?.avatar || '';

    db.prepare(`
      INSERT INTO proposals (id, project_id, project_title, candidate_id, candidate_name, candidate_title, candidate_avatar, candidate_rating, candidate_reviews, bid_amount, duration, status, submitted_date, pitch, client_name, client_avatar, cover_letter)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      project_id,
      projRow.title,
      candidateId,
      candidateName,
      candidateTitle,
      candidateAvatar,
      talent?.rating || 0,
      talent?.reviews_count || 0,
      bidAmount,
      duration,
      'In Review',
      new Date().toISOString(),
      pitch,
      projRow.client_name,
      proposalClientAvatar,
      cover_letter?.trim() || pitch.trim()
    );

    const proposal = formatProposalRow(db.prepare('SELECT * FROM proposals WHERE id = ?').get(id));
    createNotification({
      userId: projRow.client_id,
      role: 'client',
      type: 'proposal',
      title: `New Bid on ${projRow.title}`,
      message: `${candidateName} submitted a proposal for ${bidAmount}.`,
      targetPage: 'projects',
      targetTab: 'proposals',
    });
    res.status(201).json({ success: true, proposal });
  } catch (err) {
    console.error('Create proposal error:', err);
    res.status(500).json({ error: 'Failed to submit proposal' });
  }
});

app.patch('/api/proposals/:id/status', authenticateToken, (req, res) => {
  let transactionStarted = false;
  try {
    const { id } = req.params;
    const { status } = req.body || {};

    const allowedStatuses = new Set(['Pending', 'In Review', 'Shortlisted', 'Accepted', 'Rejected']);
    if (typeof status !== 'string' || !allowedStatuses.has(status)) {
      return res.status(400).json({ error: 'Choose a valid proposal status' });
    }

    const existing = db.prepare('SELECT * FROM proposals WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Proposal not found' });
    }
    const proposalProject = db.prepare('SELECT * FROM projects WHERE id = ?').get(existing.project_id);
    if (!proposalProject || proposalProject.client_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the project owner can update this proposal' });
    }

    if (existing.status === 'Accepted' && status !== 'Accepted') {
      return res.status(409).json({ error: 'An accepted proposal cannot be changed. Cancel the contract instead.' });
    }
    if (status === 'Accepted') {
      if (proposalProject.status === 'Completed') {
        return res.status(409).json({ error: 'This project is already completed' });
      }
      const alreadyAccepted = db.prepare("SELECT id FROM proposals WHERE project_id = ? AND status = 'Accepted' AND id != ?").get(existing.project_id, id);
      if (alreadyAccepted) {
        return res.status(409).json({ error: 'Another proposal is already accepted for this project' });
      }
    }

    db.exec('BEGIN IMMEDIATE');
    transactionStarted = true;
    db.prepare('UPDATE proposals SET status = ? WHERE id = ?').run(status, id);

    // If accepted, automatically create an active contract if one doesn't exist for this proposal title
    if (status === 'Accepted') {
      const existingContract = db.prepare('SELECT id FROM contracts WHERE project_id = ? AND freelancer_id = ?').get(existing.project_id, existing.candidate_id);
      if (!existingContract) {
        db.prepare(`
          INSERT INTO contracts (
            id, title, client_name, client_company, client_avatar, type, rate, weekly_limit,
            total_earned, escrow_locked, current_milestone, deadline, status, progress,
            milestones_count, thumbnail, freelancer_id, client_id, project_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          `cnt-${randomUUID()}`,
          existing.project_title,
          req.user.name,
          req.user?.workspace_name || null,
          req.user?.avatar || null,
          proposalProject.budget_type === 'Hourly' ? 'Hourly' : 'Fixed Price',
          existing.bid_amount,
          existing.duration || 'Sprint',
          '$0.00',
          '$0.00',
          null,
          proposalProject.deadline,
          'In Progress',
          0,
          'No milestones approved',
          'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=400&q=80',
          existing.candidate_id,
          req.user.id,
          existing.project_id
        );
      }
    }

    const proposal = formatProposalRow(db.prepare('SELECT * FROM proposals WHERE id = ?').get(id));
    createNotification({
      userId: existing.candidate_id,
      role: 'freelancer',
      type: 'proposal',
      title: `Proposal ${status}`,
      message: `Your bid on "${existing.project_title}" was marked as ${status}.`,
      targetPage: 'projects',
      targetTab: status === 'Accepted' ? 'contracts' : 'my_proposals',
    });
    db.exec('COMMIT');
    transactionStarted = false;
    res.json({ success: true, proposal });
  } catch (err) {
    if (transactionStarted) {
      try { db.exec('ROLLBACK'); } catch (rollbackError) { console.error('Proposal rollback error:', rollbackError); }
    }
    console.error('Update proposal status error:', err);
    res.status(500).json({ error: 'Failed to update proposal status' });
  }
});

// ==========================================
// 7. TIME TRACKER & WALLET
// ==========================================
app.post('/api/time/log', authenticateToken, requireRole('freelancer'), (req, res) => {
  try {
    const {
      seconds,
      project_title = '',
    } = req.body || {};

    // Validate session duration
    if (
      typeof seconds !== 'number' ||
      !Number.isInteger(seconds) ||
      seconds <= 0 ||
      seconds > 86400
    ) {
      return res.status(400).json({
        error: 'Session time must be between 1 second and 24 hours',
      });
    }

    // Validate project title
    const projectTitle = typeof project_title === 'string' ? project_title.trim() : '';

    if (!projectTitle || projectTitle.length > 160) {
      return res.status(400).json({
        error: 'Project title must be 1 to 160 characters',
      });
    }

    // Verify awarded, active contract (single WHERE clause).
    const contract = db.prepare(`
      SELECT id
      FROM contracts
      WHERE freelancer_id = ?
        AND title = ?
        AND status IN ('In Progress', 'In Review')
      ORDER BY created_at DESC
      LIMIT 1
    `).get(req.user.id, projectTitle);

    if (!contract) {
      return res.status(403).json({
        error: 'Time can only be logged against one of your active, awarded contracts',
      });
    }

    // Get freelancer hourly rate
    const account = db.prepare(
      'SELECT hourly_rate FROM users WHERE id = ?'
    ).get(req.user.id);

    const hourlyRate = Number(account?.hourly_rate || 0);

    if (!Number.isFinite(hourlyRate) || hourlyRate < 0) {
      return res.status(400).json({
        error: 'Invalid hourly rate',
      });
    }

    const amountEarned = Number(
      ((seconds / 3600) * hourlyRate).toFixed(2)
    );

    const userId = req.user.id;
    const logId = `time-${randomUUID()}`;
    const formattedTime = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60]
      .map((part) => String(part).padStart(2, '0')).join(':');

    // Save time log only.
    // Do NOT credit wallet before client approval.
    db.prepare(`
      INSERT INTO time_logs (
        id,
        user_id,
        project_title,
        seconds,
        formatted_time,
        hourly_rate,
        amount_earned
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      logId,
      userId,
      projectTitle,
      seconds,
      formattedTime,
      hourlyRate,
      amountEarned
    );

    res.status(201).json({
      success: true,
      logId,
      amountEarned,
      paymentStatus: 'Pending Approval',
      message: 'Time log submitted successfully. Earnings will be credited after client approval.',
    });

  } catch (err) {
    console.error('Time log error:', err);

    res.status(500).json({
      error: 'Failed to submit time log',
    });
  }
});

app.get('/api/time/logs', authenticateToken, (req, res) => {
  try {
    const userId = req.user.id;
    const logs = db.prepare('SELECT * FROM time_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(userId);
    res.json(logs);
  } catch (err) {
    console.error('Fetch time logs error:', err);
    res.status(500).json({ error: 'Failed to fetch time logs' });
  }
});

app.get('/api/wallet', authenticateToken, (req, res) => {
  try {
    const userId = req.user.id;
    const user = db.prepare('SELECT wallet_balance, escrow_balance FROM users WHERE id = ?').get(userId);
    const transactions = db.prepare('SELECT * FROM wallet_transactions WHERE user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 30').all(userId);

    res.json({
      walletBalance: user ? user.wallet_balance : 0,
      escrowBalance: user ? user.escrow_balance : 0,
      transactions,
    });
  } catch (err) {
    console.error('Wallet fetch error:', err);
    res.status(500).json({ error: 'Failed to retrieve wallet information' });
  }
});

app.post('/api/wallet/withdraw', authenticateToken, (req, res) => {
  res.status(503).json({ error: 'Payouts are not configured. No withdrawal or balance change was made.' });
});

// ==========================================
// 8. MESSAGES & THREADS (100% SQLite)
// ==========================================
app.get('/api/messages', authenticateToken, (req, res) => {
  try {
    const threads = db.prepare(`
      SELECT * FROM message_threads
      WHERE participant_id IS NOT NULL
        AND (owner_id = ? OR participant_id = ?)
      ORDER BY updated_at DESC
    `).all(req.user.id, req.user.id);

    const allMessages = db.prepare(`
      SELECT m.*, m.rowid AS message_rowid FROM messages m
      JOIN message_threads t ON t.id = m.thread_id
      WHERE t.participant_id IS NOT NULL
        AND (t.owner_id = ? OR t.participant_id = ?)
      ORDER BY m.created_at ASC, m.rowid ASC
    `).all(req.user.id, req.user.id);

    const messagesByThread = new Map();

    for (const message of allMessages) {
      if (!messagesByThread.has(message.thread_id)) {
        messagesByThread.set(message.thread_id, []);
      }

      messagesByThread.get(message.thread_id).push(message);
    }

    const result = threads.map((tm) => {
      const msgs = messagesByThread.get(tm.id) || [];
      const last = msgs[msgs.length - 1];
      const otherUserId = tm.owner_id === req.user.id ? tm.participant_id : tm.owner_id;
      const otherUser = otherUserId ? db.prepare('SELECT * FROM users WHERE id = ?').get(otherUserId) : null;
      const readThrough = tm.owner_id === req.user.id ? tm.owner_last_read_rowid : tm.participant_last_read_rowid;
      const unread = msgs.filter((message) => message.sender_id && message.sender_id !== req.user.id && message.message_rowid > (readThrough || 0)).length;
      return {
        id: tm.id,
        user: {
          id: otherUser?.id || otherUserId || null,
          name: otherUser?.name || tm.user_name,
          role: otherUser?.title || tm.user_role,
          avatar: otherUser?.avatar || tm.user_avatar,
          online: Boolean(tm.user_online),
        },
        project: tm.project,
        lastMessage: last ? last.text : 'Conversation started',
        time: last ? last.time : 'Today',
        unread,
        messages: msgs.map(({ message_rowid, ...message }) => ({
          ...message,
          sender: message.sender_id ? (message.sender_id === req.user.id ? 'you' : 'them') : message.sender,
        })),
      };
    });

    res.json(result);
  } catch (err) {
    console.error('Fetch messages error:', err);
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

app.patch('/api/messages/:id/read', authenticateToken, (req, res) => {
  try {
    const thread = db.prepare('SELECT owner_id, participant_id FROM message_threads WHERE id = ?').get(req.params.id);
    if (!thread) return res.status(404).json({ error: 'Conversation not found' });
    if (thread.owner_id !== req.user.id && thread.participant_id !== req.user.id) {
      return res.status(403).json({ error: 'You do not have access to this conversation' });
    }
    const lastMessage = db.prepare('SELECT COALESCE(MAX(rowid), 0) AS rowid FROM messages WHERE thread_id = ?').get(req.params.id);
    const column = thread.owner_id === req.user.id ? 'owner_last_read_rowid' : 'participant_last_read_rowid';
    db.prepare(`UPDATE message_threads SET ${column} = ? WHERE id = ?`).run(lastMessage.rowid, req.params.id);
    res.json({ success: true, unread: 0 });
  } catch (err) {
    console.error('Mark conversation read error:', err);
    res.status(500).json({ error: 'Failed to mark conversation as read' });
  }
});

app.post('/api/messages', authenticateToken, (req, res) => {
  try {
    const {
      thread_id,
      text,
      project = 'General Collaboration',
      recipientName,
      recipientId,
      recipientRole = 'Verified Specialist',
      recipientAvatar = 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80',
    } = req.body || {};

    if (typeof text !== 'string' || !text.trim() || text.trim().length > 5000) {
      return res.status(400).json({ error: 'Message text must be 1 to 5,000 characters' });
    }
    const metadata = [
      [thread_id, 100], [project, 200], [recipientName, 200],
      [recipientId, 100], [recipientRole, 100], [recipientAvatar, 2048],
    ];
    if (metadata.some(([value, max]) => value !== undefined && (typeof value !== 'string' || value.length > max))) {
      return res.status(400).json({ error: 'Invalid conversation metadata' });
    }

    let targetThreadId = thread_id;

    // Look up or dynamically create thread when messaging from Find Talent / Profile
    if (targetThreadId) {
      const existingThread = db.prepare('SELECT * FROM message_threads WHERE id = ?').get(targetThreadId);
      if (!existingThread) return res.status(404).json({ error: 'Conversation not found' });
      if (existingThread.owner_id !== req.user.id && existingThread.participant_id !== req.user.id) {
        return res.status(403).json({ error: 'You do not have access to this conversation' });
      }
    }

    let recipientUser = null;
    if (!targetThreadId && (recipientId || recipientName)) {
      if (typeof recipientId === 'string' && recipientId) {
        recipientUser = db.prepare(`
          SELECT u.* FROM users u
          WHERE u.id = ? OR u.id = (SELECT user_id FROM talents WHERE id = ?)
          LIMIT 1
        `).get(recipientId, recipientId) || null;
      }
      if (!recipientUser && typeof recipientName === 'string' && recipientName.trim()) {
        const matches = db.prepare('SELECT * FROM users WHERE lower(name) = lower(?) LIMIT 2').all(recipientName.trim());
        if (matches.length > 1) {
          return res.status(409).json({ error: 'Several members share that name. Start the conversation from their profile instead.' });
        }
        recipientUser = matches[0] || null;
      }
      if (!recipientUser) return res.status(404).json({ error: 'The recipient must be a registered Workverse user' });
      if (recipientUser.id === req.user.id) return res.status(400).json({ error: 'You cannot message yourself' });

      const existingThread = db.prepare(`
        SELECT id FROM message_threads
        WHERE (owner_id = ? AND participant_id = ?) OR (owner_id = ? AND participant_id = ?)
        ORDER BY updated_at DESC LIMIT 1
      `).get(req.user.id, recipientUser.id, recipientUser.id, req.user.id);
      if (existingThread) {
        targetThreadId = existingThread.id;
      } else {
        targetThreadId = `thread-${randomUUID()}`;
        db.prepare(`
          INSERT INTO message_threads (id, user_name, user_role, user_avatar, user_online, project, unread, owner_id, participant_id)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          targetThreadId,
          recipientUser.name,
          recipientUser.title || recipientRole,
          recipientUser.avatar || recipientAvatar,
          1,
          project,
          0,
          req.user.id,
          recipientUser.id
        );
      }
    }

    if (!targetThreadId) {
      return res.status(400).json({ error: 'Conversation or recipient is required' });
    }

    const thread = db.prepare('SELECT * FROM message_threads WHERE id = ?').get(targetThreadId);
    const notifyUserId = thread.owner_id === req.user.id ? thread.participant_id : thread.owner_id;
    const threadProject = thread.project || 'General Collaboration';

    const id = `msg-${randomUUID()}`;
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    db.prepare(`
      INSERT INTO messages (id, thread_id, project, sender, text, time, sender_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, targetThreadId, threadProject, 'you', text.trim(), timeStr, req.user.id);

    db.prepare("UPDATE message_threads SET updated_at = datetime('now') WHERE id = ?").run(targetThreadId);

    createNotification({
      userId: notifyUserId,
      role: 'all',
      type: 'message',
      title: `New Message: ${threadProject}`,
      message: text.trim().slice(0, 140),
      targetPage: 'projects',
      targetTab: 'messages',
    });

    const message = db.prepare('SELECT * FROM messages WHERE id = ?').get(id);
    res.status(201).json({ success: true, threadId: targetThreadId, message });
  } catch (err) {
    console.error('Send message error:', err);
    res.status(500).json({ error: 'Failed to send message' });
  }
});

// ==========================================
// 9. FILES, TEAM & PAYMENTS
// ==========================================
app.get('/api/files', authenticateToken, (req, res) => {
  try {
    const files = db.prepare(`
      SELECT DISTINCT f.id, f.name, f.size, f.type, f.uploaded_by, f.date, f.project,
        f.user_id, f.project_id, f.mime_type, f.created_at
      FROM files f
      LEFT JOIN projects p ON p.id = f.project_id
      LEFT JOIN contracts c
        ON c.freelancer_id = ?
       AND (c.project_id = p.id OR (c.project_id IS NULL AND c.title = p.title))
      WHERE f.content_base64 IS NOT NULL AND (f.user_id = ? OR p.client_id = ? OR c.id IS NOT NULL)
      ORDER BY f.created_at DESC
    `).all(req.user.id, req.user.id, req.user.id);
    res.json(files);
  } catch (err) {
    console.error('Fetch files error:', err);
    res.status(500).json({ error: 'Failed to fetch files' });
  }
});

app.post('/api/files', authenticateToken, (req, res) => {
  try {
    const { name, project = '', projectId, mimeType = 'application/octet-stream', contentBase64 } = req.body || {};

    if (typeof name !== 'string' || !name.trim() || name.trim().length > 255) {
      return res.status(400).json({ error: 'File name is required (max 255 characters)' });
    }
    if (/[\\/\x00-\x1f\x7f]/.test(name)) {
      return res.status(400).json({ error: 'File name cannot contain a path or control characters' });
    }
    if (typeof project !== 'string' || project.length > 160 ||
        (projectId !== undefined && (typeof projectId !== 'string' || projectId.length > 100))) {
      return res.status(400).json({ error: 'Choose a valid project for the file' });
    }
    if (!contentBase64 || typeof contentBase64 !== 'string') {
      return res.status(400).json({ error: 'Choose a real file to upload' });
    }
    if (contentBase64.length > Math.ceil(10 * 1024 * 1024 / 3) * 4) {
      return res.status(413).json({ error: 'File exceeds the 10 MB local upload limit' });
    }
    if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(contentBase64)) return res.status(400).json({ error: 'File content is not valid base64' });
    const fileBytes = Buffer.from(contentBase64, 'base64');
    if (!fileBytes.length) return res.status(400).json({ error: 'Choose a nonempty file to upload' });
    if (fileBytes.length > 10 * 1024 * 1024) return res.status(413).json({ error: 'File exceeds the 10 MB local upload limit' });
    const size = `${(fileBytes.length / 1024).toFixed(2)} KB`;

    const targetProject = resolveProjectForUser(req.user.id, { projectId, projectTitle: project });
    if (!targetProject) return res.status(403).json({ error: 'Choose a project that belongs to your workspace' });

    const id = `f-${randomUUID()}`;
    const lowerName = name.trim().toLowerCase();
    const type = lowerName.endsWith('.pdf') ? 'pdf' : lowerName.endsWith('.fig') ? 'figma' : 'archive';
    if (typeof mimeType !== 'string' || mimeType.length > 127 ||
        !/^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/i.test(mimeType)) {
      return res.status(400).json({ error: 'Choose a valid file content type' });
    }
    const safeMime = mimeType.toLowerCase();
    const uploadedBy = req.user ? req.user.name : 'You';

    db.prepare(`
      INSERT INTO files (id, name, size, type, uploaded_by, date, project, user_id, project_id, mime_type, content_base64)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, name.trim(), size, type, uploadedBy, new Date().toISOString(), targetProject.title, req.user.id, targetProject.id, safeMime, contentBase64);

    const file = db.prepare(`SELECT id, name, size, type, uploaded_by, date, project, user_id, project_id, mime_type, created_at FROM files WHERE id = ?`).get(id);
    res.status(201).json({ success: true, file });
  } catch (err) {
    console.error('Upload file error:', err);
    res.status(500).json({ error: 'Failed to save file metadata' });
  }
});

app.get('/api/files/:id/download', authenticateToken, (req, res) => {
  try {
    const file = db.prepare('SELECT * FROM files WHERE id = ?').get(req.params.id);
    if (!file) return res.status(404).json({ error: 'File not found' });
    if (!file.content_base64) return res.status(404).json({ error: 'This legacy file has no uploaded content' });
    if (!canDownloadFile(req.user.id, file)) {
      return res.status(403).json({ error: 'You do not have access to this file' });
    }
    const asciiName = String(file.name).replace(/[^\x20-\x7E]/g, '_').replace(/["\\]/g, '_');
    const storedMime = String(file.mime_type || '').toLowerCase();
    const activeContent = /^(text\/html|application\/xhtml|image\/svg|text\/javascript|application\/javascript|text\/xml|application\/xml)/.test(storedMime);
    res.setHeader('Content-Type', storedMime && !activeContent ? storedMime : 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(file.name)}`);
    res.send(Buffer.from(file.content_base64, 'base64'));
  } catch (err) {
    console.error('Download file error:', err);
    res.status(500).json({ error: 'Failed to download file' });
  }
});

app.delete('/api/files/:id', authenticateToken, (req, res) => {
  try {
    const existing = db.prepare('SELECT * FROM files WHERE id = ?').get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'File not found' });
    const project = existing.project_id ? db.prepare('SELECT client_id FROM projects WHERE id = ?').get(existing.project_id) : null;
    if (existing.user_id !== req.user.id && project?.client_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the uploader or project owner can delete this file' });
    }
    const result = db.prepare('DELETE FROM files WHERE id = ?').run(req.params.id);
    if (result.changes === 0) return res.status(404).json({ error: 'File not found' });
    res.json({ success: true, deletedId: req.params.id });
  } catch (err) {
    console.error('Delete file error:', err);
    res.status(500).json({ error: 'Failed to delete file' });
  }
});

app.get('/api/team', authenticateToken, (req, res) => {
  try {
    const team = db.prepare(`
      SELECT * FROM team_members
      WHERE (owner_id = ? AND (member_user_id IS NOT NULL OR email != '')) OR member_user_id = ?
      ORDER BY created_at DESC
    `).all(req.user.id, req.user.id);
    res.json(team);
  } catch (err) {
    console.error('Fetch team error:', err);
    res.status(500).json({ error: 'Failed to fetch team members' });
  }
});

app.post('/api/team', authenticateToken, requireRole('client'), (req, res) => {
  try {
    const { name, email, role = 'Contributor', project = '', projectId } = req.body || {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return res.status(400).json({ error: 'Enter a valid invitation email' });
    if (name !== undefined && (typeof name !== 'string' || name.trim().length > 100)) return res.status(400).json({ error: 'Member name must be under 100 characters' });
    if (typeof role !== 'string' || !role.trim() || role.trim().length > 100) return res.status(400).json({ error: 'Team role must be 1 to 100 characters' });
    const memberName = name?.trim() || cleanEmail.split('@')[0];

    const targetProject = resolveProjectForUser(req.user.id, { projectId, projectTitle: project });
    if (!targetProject || targetProject.client_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the owner can invite people to this project' });
    }
    const memberUser = db.prepare('SELECT * FROM users WHERE lower(email) = ?').get(cleanEmail);
    if (memberUser?.id === req.user.id || cleanEmail === req.user.email.toLowerCase()) return res.status(400).json({ error: 'You are already the project owner' });
    const existingMember = db.prepare('SELECT id FROM team_members WHERE project_id = ? AND lower(email) = ?').get(targetProject.id, cleanEmail);
    if (existingMember) return res.status(409).json({ error: 'This person is already on the project team' });

    const id = `tm-${randomUUID()}`;
    db.prepare(`
      INSERT INTO team_members (id, name, role, project, status, hourly, avatar, permission, owner_id, member_user_id, email, project_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      memberName,
      role,
      targetProject.title,
      memberUser ? 'Active' : 'Invited',
      '',
      memberUser?.avatar || '',
      'Editor',
      req.user.id,
      memberUser?.id || null,
      cleanEmail,
      targetProject.id
    );

    if (memberUser) {
      createNotification({
        userId: memberUser.id,
        role: memberUser.role,
        type: 'team',
        title: `Added to ${targetProject.title}`,
        message: `${req.user.name} added you as ${role}.`,
        targetPage: 'projects',
        targetTab: 'team',
      });
    }

    const member = db.prepare('SELECT * FROM team_members WHERE id = ?').get(id);
    res.status(201).json({ success: true, member });
  } catch (err) {
    console.error('Invite member error:', err);
    res.status(500).json({ error: 'Failed to invite team member' });
  }
});

app.get('/api/payments', authenticateToken, (req, res) => {
  try {
    const payments = db.prepare(`
      SELECT * FROM payments
      WHERE client_id = ? OR recipient_id = ?
      ORDER BY created_at DESC
    `).all(req.user.id, req.user.id);
    res.json(
      payments.map((p) => ({
        ...p,
        escrowProtected: Boolean(p.escrow_protected),
      }))
    );
  } catch (err) {
    console.error('Fetch payments error:', err);
    res.status(500).json({ error: 'Failed to fetch payments' });
  }
});

app.patch('/api/payments/:id/release', authenticateToken, (req, res) => {
  let transactionStarted = false;
  try {
    const { id } = req.params;
    const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(id);

    if (!payment) {
      return res.status(404).json({ error: 'Payment record not found' });
    }
    if (payment.client_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the client who funded this payment can release it' });
    }
    if (payment.status === 'Released') {
      return res.status(400).json({ error: 'Escrow payment has already been released' });
    }
    if (payment.status === 'Disputed') {
      return res.status(409).json({ error: 'This payment is frozen while an open dispute is reviewed' });
    }
    if (payment.status !== 'In Escrow' && payment.status !== 'Pending Approval') {
      return res.status(409).json({ error: 'This milestone has not been funded and cannot be released' });
    }

    db.exec('BEGIN IMMEDIATE');
    transactionStarted = true;
    const released = db.prepare('UPDATE payments SET status = ? WHERE id = ? AND status = ?').run('Released', id, payment.status);
    if (released.changes !== 1) {
      throw new Error('Payment status changed during release');
    }

    if (payment.status === 'In Escrow') {
      const escrowAmt = parseFloat(String(payment.amount).replace(/[^0-9.]/g, ''));
      if (!isNaN(escrowAmt) && escrowAmt > 0) {
        db.prepare('UPDATE users SET escrow_balance = MAX(0, escrow_balance - ?) WHERE id = ?').run(escrowAmt, payment.client_id);
      }
    }

    if (payment.recipient_id) {
      const recipientUser = db.prepare('SELECT id FROM users WHERE id = ?').get(payment.recipient_id);
      const amtNumeric = parseFloat(String(payment.amount).replace(/[^0-9.]/g, ''));
      if (recipientUser && !isNaN(amtNumeric) && amtNumeric > 0) {
        db.prepare('UPDATE users SET wallet_balance = wallet_balance + ? WHERE id = ?').run(amtNumeric, payment.recipient_id);
        db.prepare(`
          INSERT INTO wallet_transactions (id, user_id, type, amount, method, status, note)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(`wtx-${randomUUID()}`, payment.recipient_id, 'milestone_release', amtNumeric, 'escrow', 'Completed', payment.milestone);
      }
    }

    createNotification({
      userId: payment.recipient_id,
      role: 'freelancer',
      type: 'payment',
      title: `Escrow Payment Released (${payment.amount})`,
      message: `${payment.project}: ${payment.milestone} released to ${payment.recipient}`,
      targetPage: 'projects',
      targetTab: 'earnings',
    });

    db.exec('COMMIT');
    transactionStarted = false;

    const updated = db.prepare('SELECT * FROM payments WHERE id = ?').get(id);
    res.json({
      success: true,
      payment: { ...updated, escrowProtected: Boolean(updated.escrow_protected) },
      message: `Escrow payment of ${payment.amount} released to ${payment.recipient}.`,
    });
  } catch (err) {
    if (transactionStarted) {
      try { db.exec('ROLLBACK'); } catch (rollbackError) { console.error('Release rollback error:', rollbackError); }
    }
    console.error('Release payment error:', err);
    res.status(500).json({ error: 'Failed to release escrow payment' });
  }
});

app.post('/api/wallet/demo-deposit', authenticateToken, (req, res) => {
  if (process.env.NODE_ENV === 'production' && process.env.WORKVERSE_DEMO_PAYMENTS !== 'true') {
    return res.status(503).json({ error: 'Deposits are not configured. No balance change was made.' });
  }
  try {
    const amount = req.body?.amount;
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0.01 || amount > 10000 || Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-6) {
      return res.status(400).json({ error: 'Deposit must be between 0.01 and 10,000 with at most two decimals' });
    }
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('UPDATE users SET wallet_balance = wallet_balance + ? WHERE id = ?').run(amount, req.user.id);
      db.prepare(`
        INSERT INTO wallet_transactions (id, user_id, type, amount, method, status, note)
        VALUES (?, ?, 'demo_deposit', ?, 'demo', 'Simulated', 'Simulated top-up. No real money moved.')
      `).run(`wtx-${randomUUID()}`, req.user.id, amount);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    const row = db.prepare('SELECT wallet_balance, escrow_balance FROM users WHERE id = ?').get(req.user.id);
    res.status(201).json({ success: true, simulation: true, walletBalance: row.wallet_balance, escrowBalance: row.escrow_balance });
  } catch (err) {
    console.error('Demo deposit error:', err);
    res.status(500).json({ error: 'Could not complete demo deposit' });
  }
});

app.patch('/api/payments/:id/fund', authenticateToken, requireRole('client'), (req, res) => {
  let transactionStarted = false;
  try {
    const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(req.params.id);
    if (!payment) return res.status(404).json({ error: 'Payment record not found' });
    if (payment.client_id !== req.user.id) {
      return res.status(403).json({ error: 'Only the client on this payment can fund it' });
    }
    if (payment.status !== 'Pending Funding') {
      return res.status(409).json({ error: `Only payments awaiting funding can be funded (current status: ${payment.status})` });
    }
    const amount = parseFloat(String(payment.amount).replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Payment amount is invalid' });
    }

    db.exec('BEGIN IMMEDIATE');
    transactionStarted = true;
    // Debit the wallet only if enough balance exists; the WHERE clause makes this race-safe.
    const debit = db.prepare('UPDATE users SET wallet_balance = wallet_balance - ?, escrow_balance = escrow_balance + ? WHERE id = ? AND wallet_balance >= ?')
      .run(amount, amount, req.user.id, amount);
    if (debit.changes !== 1) {
      db.exec('ROLLBACK');
      transactionStarted = false;
      return res.status(402).json({ error: 'Insufficient wallet balance. Add funds before funding this milestone.' });
    }
    const moved = db.prepare("UPDATE payments SET status = 'In Escrow', escrow_protected = 1 WHERE id = ? AND status = 'Pending Funding'").run(payment.id);
    if (moved.changes !== 1) throw new Error('Payment status changed during funding');
    db.prepare(`
      INSERT INTO wallet_transactions (id, user_id, type, amount, method, status, note)
      VALUES (?, ?, 'escrow_funding', ?, 'wallet', 'Completed', ?)
    `).run(`wtx-${randomUUID()}`, req.user.id, -amount, payment.milestone);
    db.prepare(`
      UPDATE contracts SET escrow_locked = ?
      WHERE client_id = ? AND freelancer_id = ? AND title = ?
    `).run(`$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, payment.client_id, payment.recipient_id, payment.project);
    createNotification({
      userId: payment.recipient_id,
      role: 'freelancer',
      type: 'payment',
      title: `Milestone Funded (${payment.amount})`,
      message: `${payment.project}: ${payment.milestone} is now held in escrow.`,
      targetPage: 'projects',
      targetTab: 'earnings',
    });
    db.exec('COMMIT');
    transactionStarted = false;

    const updated = db.prepare('SELECT * FROM payments WHERE id = ?').get(payment.id);
    const balances = db.prepare('SELECT wallet_balance, escrow_balance FROM users WHERE id = ?').get(req.user.id);
    res.json({
      success: true,
      payment: { ...updated, escrowProtected: Boolean(updated.escrow_protected) },
      walletBalance: balances.wallet_balance,
      escrowBalance: balances.escrow_balance,
    });
  } catch (err) {
    if (transactionStarted) {
      try { db.exec('ROLLBACK'); } catch (rollbackError) { console.error('Fund rollback error:', rollbackError); }
    }
    console.error('Fund payment error:', err);
    res.status(500).json({ error: 'Failed to fund escrow payment' });
  }
});

app.get('/api/disputes', authenticateToken, (req, res) => {
  try {
    const disputes = db.prepare(`
      SELECT d.*, c.title AS contract_title
      FROM disputes d
      LEFT JOIN contracts c ON c.id = d.contract_id
      WHERE d.opened_by = ? OR d.against_user_id = ?
      ORDER BY d.created_at DESC
    `).all(req.user.id, req.user.id);
    res.json(disputes);
  } catch (err) {
    console.error('Fetch disputes error:', err);
    res.status(500).json({ error: 'Failed to load disputes' });
  }
});

app.post('/api/disputes', authenticateToken, (req, res) => {
  try {
    const { contractId, contractTitle, reason, notes = '' } = req.body || {};
    if (typeof reason !== 'string' || !reason.trim() || reason.trim().length > 500) return res.status(400).json({ error: 'Dispute reason must be 1 to 500 characters' });
    if (typeof notes !== 'string' || notes.length > 5000) return res.status(400).json({ error: 'Dispute notes must be under 5,000 characters' });
    if ((contractId !== undefined && (typeof contractId !== 'string' || contractId.length > 100)) ||
        (contractTitle !== undefined && (typeof contractTitle !== 'string' || contractTitle.length > 160))) {
      return res.status(400).json({ error: 'Choose a valid contract for the dispute' });
    }
    const contract = contractId
      ? db.prepare('SELECT * FROM contracts WHERE id = ?').get(contractId)
      : db.prepare('SELECT * FROM contracts WHERE title = ? AND (client_id = ? OR freelancer_id = ?) ORDER BY created_at DESC LIMIT 1').get(contractTitle || '', req.user.id, req.user.id);
    if (!contract) return res.status(404).json({ error: 'Contract not found' });
    if (contract.client_id !== req.user.id && contract.freelancer_id !== req.user.id) {
      return res.status(403).json({ error: 'You are not a participant in this contract' });
    }
    const againstUserId = contract.client_id === req.user.id ? contract.freelancer_id : contract.client_id;
    const openDispute = db.prepare("SELECT id FROM disputes WHERE contract_id = ? AND opened_by = ? AND status = 'Open'").get(contract.id, req.user.id);
    if (openDispute) return res.status(409).json({ error: 'You already have an open dispute for this contract' });
    const id = `dsp-${randomUUID()}`;
    db.prepare(`
      INSERT INTO disputes (id, contract_id, opened_by, against_user_id, reason, notes, status)
      VALUES (?, ?, ?, ?, ?, ?, 'Open')
    `).run(id, contract.id, req.user.id, againstUserId, String(reason).trim(), String(notes).trim());

    // Sirf isi contract ke payments freeze honge
    db.prepare(`
      UPDATE payments SET status = 'Disputed'
      WHERE status IN ('In Escrow', 'Pending Approval')
        AND client_id = ? AND recipient_id = ?
        AND (
          (? IS NOT NULL AND project_id = ?)
          OR (project_id IS NULL AND project = ?)
        )
    `).run(
      contract.client_id,
      contract.freelancer_id,
      contract.project_id, contract.project_id,
      contract.title
    );

    createNotification({
      userId: againstUserId,
      role: 'all',
      type: 'dispute',
      title: `Dispute opened: ${contract.title}`,
      message: String(reason).trim(),
      targetPage: 'projects',
      targetTab: 'settings',
    });
    const dispute = db.prepare('SELECT * FROM disputes WHERE id = ?').get(id);
    res.status(201).json({ success: true, dispute });
  } catch (err) {
    console.error('Create dispute error:', err);
    res.status(500).json({ error: 'Failed to open dispute' });
  }
});

// ==========================================
// 10. PRICING, RESOURCES, BOOKMARKS, NEWSLETTER, SEARCH
// ==========================================
app.get('/api/pricing', (req, res) => {
  try {
    const rows = db.prepare('SELECT * FROM pricing_plans ORDER BY sort_order ASC').all();
    res.json(
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        tagline: r.tagline,
        icon: r.icon,
        badge: r.badge,
        priceMonthly: r.price_monthly,
        priceYearly: r.price_yearly,
        priceSymbol: r.price_symbol,
        priceUsdMonthly: r.price_usd_monthly,
        priceUsdYearly: r.price_usd_yearly,
        period: r.period,
        buttonText: r.button_text,
        buttonVariant: r.button_variant,
        highlighted: Boolean(r.highlighted),
        features: safeJsonParse(r.features, []),
      }))
    );
  } catch (err) {
    console.error('Fetch pricing error:', err);
    res.status(500).json({ error: 'Failed to load pricing plans' });
  }
});

app.post('/api/subscriptions', authenticateToken, (req, res) => {
  try {
    const { planId, billingCycle = 'monthly' } = req.body || {};
    if (typeof planId !== 'string' || !planId.trim() || planId.length > 50 || !['monthly', 'yearly'].includes(billingCycle)) return res.status(400).json({ error: 'A valid plan and billing cycle are required' });

    const plan = db.prepare('SELECT * FROM pricing_plans WHERE id = ?').get(planId);
    if (!plan) return res.status(404).json({ error: 'Selected plan does not exist' });

    if (planId !== 'free') return res.status(409).json({ error: 'Use demo checkout to select a paid tier.' });
    db.prepare("UPDATE users SET subscription_plan = 'free', billing_cycle = ?, subscription_status = 'inactive' WHERE id = ?").run(billingCycle, req.user.id);

    res.json({
      success: true,
      planId,
      billingCycle,
      message: 'Free plan is active. No payment was taken.',
    });
  } catch (err) {
    console.error('Subscription error:', err);
    res.status(500).json({ error: 'Failed to update subscription plan' });
  }
});

app.get('/api/billing/config', (req, res) => {
  res.json({ provider: 'demo', configured: true, currency: 'USD', simulation: true });
});

app.post('/api/billing/checkout', authenticateToken, (req, res) => {
  const { planId, billingCycle = 'monthly', paymentMethod } = req.body || {};
  if (!['pro', 'team', 'business'].includes(planId) || !['monthly', 'yearly'].includes(billingCycle) || paymentMethod !== 'demo_card') {
    return res.status(400).json({ error: 'Choose a paid plan, billing cycle, and demo card' });
  }
  try {
    const plan = db.prepare('SELECT * FROM pricing_plans WHERE id = ?').get(planId);
    if (!plan) return res.status(404).json({ error: 'Plan not found' });
    const monthlyUsd = billingCycle === 'yearly' ? plan.price_usd_yearly : plan.price_usd_monthly;
    const amountCents = monthlyUsd * (billingCycle === 'yearly' ? 12 : 1) * 100;
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0) return res.status(500).json({ error: 'Plan price is unavailable' });
    if (req.user.subscription_plan === planId && req.user.billing_cycle === billingCycle && req.user.subscription_status === 'demo_active') {
      const existingReceipt = db.prepare('SELECT id, plan_id AS planId, billing_cycle AS billingCycle, amount_cents AS amountCents, currency, status, created_at AS createdAt FROM demo_payments WHERE user_id = ? AND plan_id = ? AND billing_cycle = ? ORDER BY created_at DESC, id DESC LIMIT 1').get(req.user.id, planId, billingCycle);
      if (existingReceipt) return res.json({ success: true, simulation: true, alreadyActive: true, receipt: existingReceipt, message: `${plan.name} demo plan is already active.` });
    }
    const receipt = { id: `demo-${randomUUID()}`, userId: req.user.id, planId, billingCycle, amountCents, currency: 'USD', status: 'simulated' };
    db.exec('BEGIN IMMEDIATE');
    try {
      db.prepare('INSERT INTO demo_payments (id, user_id, plan_id, billing_cycle, amount_cents, currency, status) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(receipt.id, receipt.userId, receipt.planId, receipt.billingCycle, receipt.amountCents, receipt.currency, receipt.status);
      db.prepare("UPDATE users SET subscription_plan = ?, billing_cycle = ?, subscription_status = 'demo_active' WHERE id = ?")
        .run(planId, billingCycle, req.user.id);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    res.status(201).json({ success: true, simulation: true, receipt, message: `${plan.name} demo plan activated. No real payment was made.` });
  } catch (err) {
    console.error('Demo checkout error:', err);
    res.status(500).json({ error: 'Could not complete demo checkout' });
  }
});

app.get('/api/billing/receipts', authenticateToken, (req, res) => {
  try {
    const receipts = db.prepare('SELECT id, plan_id AS planId, billing_cycle AS billingCycle, amount_cents AS amountCents, currency, status, created_at AS createdAt FROM demo_payments WHERE user_id = ? ORDER BY created_at DESC, id DESC').all(req.user.id);
    res.json(receipts);
  } catch (err) {
    console.error('Fetch receipts error:', err);
    res.status(500).json({ error: 'Failed to load billing receipts' });
  }
});

app.get('/api/resources', (req, res) => {
  try {
    const rows = db.prepare('SELECT * FROM resources ORDER BY featured DESC, date DESC').all();
    res.json(
      rows.map((r) => ({
        id: r.id,
        title: r.title,
        excerpt: r.excerpt,
        category: r.category,
        readTime: r.read_time,
        date: r.date,
        author: {
          name: r.author_name,
          avatar: r.author_avatar,
        },
        image: r.image,
        featured: Boolean(r.featured),
        tags: safeJsonParse(r.tags, []),
        content: r.content,
      }))
    );
  } catch (err) {
    console.error('Fetch resources error:', err);
    res.status(500).json({ error: 'Failed to load resources' });
  }
});

app.get('/api/bookmarks', authenticateToken, (req, res) => {
  try {
    const userId = req.user.id;
    const { type } = req.query;
    if (type !== undefined && !['project', 'talent', 'resource'].includes(type)) {
      return res.status(400).json({ error: 'Choose a valid bookmark type' });
    }
    let rows = db.prepare('SELECT * FROM bookmarks WHERE user_id = ?').all(userId);
    if (type) {
      rows = rows.filter((r) => r.item_type === type);
    }
    res.json(rows.map((r) => ({ id: r.id, itemType: r.item_type, itemId: r.item_id })));
  } catch (err) {
    console.error('Fetch bookmarks error:', err);
    res.status(500).json({ error: 'Failed to load bookmarks' });
  }
});

app.post('/api/bookmarks/toggle', authenticateToken, (req, res) => {
  try {
    const { itemType, itemId } = req.body || {};
    const bookmarkTables = { project: 'projects', talent: 'talents', resource: 'resources' };
    if (!Object.hasOwn(bookmarkTables, itemType) || typeof itemId !== 'string' || !itemId.trim() || itemId.length > 100) return res.status(400).json({ error: 'Choose a valid item to save' });
    if (!db.prepare(`SELECT id FROM ${bookmarkTables[itemType]} WHERE id = ?`).get(itemId)) return res.status(404).json({ error: 'Item not found' });
    const userId = req.user.id;
    const existing = db.prepare('SELECT id FROM bookmarks WHERE user_id = ? AND item_type = ? AND item_id = ?').get(userId, itemType, itemId);

    let saved;
    if (existing) {
      db.prepare('DELETE FROM bookmarks WHERE id = ?').run(existing.id);
      saved = false;
    } else {
      db.prepare('INSERT INTO bookmarks (id, user_id, item_type, item_id) VALUES (?, ?, ?, ?)').run(
        `bm-${randomUUID()}`,
        userId,
        itemType,
        itemId
      );
      saved = true;
    }

    const updated = db.prepare('SELECT item_id FROM bookmarks WHERE user_id = ? AND item_type = ?').all(userId, itemType).map((r) => r.item_id);
    res.json({ success: true, saved, itemId, ids: updated });
  } catch (err) {
    console.error('Bookmark toggle error:', err);
    res.status(500).json({ error: 'Failed to toggle bookmark' });
  }
});

app.post('/api/newsletter', (req, res) => {
  try {
    const { email } = req.body || {};
    if (typeof email !== 'string' || email.trim().length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ error: 'Please enter a valid email address' });
    }
    const clean = email.trim().toLowerCase();
    const result = db.prepare('INSERT OR IGNORE INTO newsletter_subscribers (id, email) VALUES (?, ?)').run(`nl-${randomUUID()}`, clean);
    res.status(result.changes ? 201 : 200).json({ success: true, email: clean, message: result.changes ? 'Subscribed to Workverse Weekly!' : 'Already subscribed to Workverse Weekly.' });
  } catch (err) {
    console.error('Newsletter error:', err);
    res.status(500).json({ error: 'Failed to subscribe to newsletter' });
  }
});

app.get('/api/search', (req, res) => {
  try {
    if (req.query.q !== undefined && (typeof req.query.q !== 'string' || req.query.q.length > 100)) {
      return res.status(400).json({ error: 'Search query must be text of 100 characters or fewer' });
    }
    const q = (req.query.q || '').trim().toLowerCase();
    const talents = db
      .prepare(`SELECT t.* FROM talents t JOIN users u ON u.id = t.user_id AND u.role = 'freelancer'`)
      .all()
      .map(formatTalentRow)
      .filter((t) => !q || t.name.toLowerCase().includes(q) || t.title.toLowerCase().includes(q) || t.skills.some((s) => s.toLowerCase().includes(q)));

    const projects = db
      .prepare(`SELECT p.* FROM projects p JOIN users u ON u.id = p.client_id AND u.role = 'client'`)
      .all()
      .map(formatProjectRow)
      .filter((p) => !q || p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q) || p.skills.some((s) => s.toLowerCase().includes(q)));

    const articles = db
      .prepare('SELECT * FROM resources')
      .all()
      .map((r) => ({
        id: r.id,
        title: r.title,
        category: r.category,
        readTime: r.read_time,
        excerpt: r.excerpt,
      }))
      .filter((a) => !q || a.title.toLowerCase().includes(q) || a.category.toLowerCase().includes(q));

    res.json({ talents, projects, articles });
  } catch (err) {
    console.error('Global search error:', err);
    res.status(500).json({ error: 'Search query failed' });
  }
});

// ==========================================
// 10B. REAL-TIME NOTIFICATIONS API
// ==========================================
function formatNotificationRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    user_id: row.user_id,
    userId: row.user_id,
    role: row.role,
    type: row.type,
    title: row.title,
    message: row.message,
    target_page: row.target_page || 'projects',
    targetPage: row.target_page || 'projects',
    target_tab: row.target_tab || '',
    targetTab: row.target_tab || '',
    is_read: row.is_read,
    isRead: Boolean(row.is_read),
    created_at: row.created_at,
    createdAt: row.created_at,
  };
}

function resolveNotificationScope(req) {
  const activeUserId = req.user.id;
  const activeRole = req.user.role;
  return { activeUserId, activeRole };
}

app.get('/api/notifications', authenticateToken, (req, res) => {
  try {
    const { activeUserId, activeRole } = resolveNotificationScope(req);
    const rows = db
      .prepare(
        `SELECT * FROM notifications
         WHERE user_id = ? AND (role = ? OR role = 'all')
         ORDER BY created_at DESC, rowid DESC
         LIMIT 40`
      )
      .all(activeUserId, activeRole);

    const unreadRow = db
      .prepare(
        `SELECT COUNT(*) as count FROM notifications
         WHERE is_read = 0 AND user_id = ? AND (role = ? OR role = 'all')`
      )
      .get(activeUserId, activeRole);

    res.json({
      notifications: rows.map(formatNotificationRow),
      unreadCount: unreadRow ? unreadRow.count : 0,
    });
  } catch (err) {
    console.error('Fetch notifications error:', err);
    res.status(500).json({ error: 'Failed to load notifications' });
  }
});

app.patch('/api/notifications/read-all', authenticateToken, (req, res) => {
  try {
    const { activeUserId, activeRole } = resolveNotificationScope(req);
    db.prepare(
      `UPDATE notifications
       SET is_read = 1
       WHERE is_read = 0 AND user_id = ? AND (role = ? OR role = 'all')`
    ).run(activeUserId, activeRole);

    res.json({ success: true, unreadCount: 0 });
  } catch (err) {
    console.error('Mark all notifications read error:', err);
    res.status(500).json({ error: 'Failed to mark all notifications as read' });
  }
});

app.patch('/api/notifications/:id/read', authenticateToken, (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT * FROM notifications WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Notification not found' });
    }
    if (existing.user_id !== req.user.id) {
      return res.status(403).json({ error: 'You do not have access to this notification' });
    }

    db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(id);
    const updated = db.prepare('SELECT * FROM notifications WHERE id = ?').get(id);
    const { activeUserId, activeRole } = resolveNotificationScope(req);
    const unreadRow = db
      .prepare(
        `SELECT COUNT(*) as count FROM notifications
         WHERE is_read = 0 AND user_id = ? AND (role = ? OR role = 'all')`
      )
      .get(activeUserId, activeRole);

    res.json({
      success: true,
      notification: formatNotificationRow(updated),
      unreadCount: unreadRow ? unreadRow.count : 0,
    });
  } catch (err) {
    console.error('Mark notification read error:', err);
    res.status(500).json({ error: 'Failed to update notification' });
  }
});

app.delete('/api/notifications/:id', authenticateToken, (req, res) => {
  try {
    const { id } = req.params;
    const existing = db.prepare('SELECT * FROM notifications WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Notification not found' });
    }
    if (existing.user_id !== req.user.id) {
      return res.status(403).json({ error: 'You do not have access to this notification' });
    }
    db.prepare('DELETE FROM notifications WHERE id = ?').run(id);
    res.json({ success: true, id });
  } catch (err) {
    console.error('Delete notification error:', err);
    res.status(500).json({ error: 'Failed to delete notification' });
  }
});

// ==========================================
// 10C. WORKSPACE DATA EXPORT & IMPORT
// ==========================================
app.get('/api/workspace/export', authenticateToken, (req, res) => {
  try {
    const projects = db.prepare('SELECT * FROM projects ORDER BY created_at DESC').all().map(formatProjectRow).filter((project) => canAccessProject(req.user.id, project.id));
    const projectIds = new Set(projects.map((project) => project.id));
    const kanbanTasks = db.prepare('SELECT * FROM kanban_tasks ORDER BY created_at DESC').all().filter((task) => task.user_id === req.user.id || projectIds.has(task.project_id));
    const contracts = db.prepare('SELECT * FROM contracts WHERE client_id = ? OR freelancer_id = ? ORDER BY created_at DESC').all(req.user.id, req.user.id).map(formatContractRow);
    const proposals = db.prepare(`SELECT pr.* FROM proposals pr LEFT JOIN projects p ON p.id = pr.project_id WHERE pr.candidate_id = ? OR p.client_id = ? ORDER BY pr.created_at DESC`).all(req.user.id, req.user.id).map(formatProposalRow);
    const files = db.prepare('SELECT id, name, size, type, uploaded_by, date, project, user_id, project_id, mime_type, created_at FROM files ORDER BY created_at DESC').all().filter((file) => file.user_id === req.user.id || projectIds.has(file.project_id));

    res.json({
      platform: 'Workverse',
      version: '1.4.0',
      exportedAt: new Date().toISOString(),
      summary: {
        projectsCount: projects.length,
        tasksCount: kanbanTasks.length,
        contractsCount: contracts.length,
        proposalsCount: proposals.length,
        filesCount: files.length,
      },
      data: {
        projects,
        kanbanTasks,
        contracts,
        proposals,
        files,
      },
    });
  } catch (err) {
    console.error('Workspace export error:', err);
    res.status(500).json({ error: 'Failed to export workspace data' });
  }
});

// ==========================================
// 10E. FINANCIAL TRANSACTIONS & ESCROW CSV EXPORT
// ==========================================
app.get('/api/finances/export', authenticateToken, (req, res) => {
  try {
    const transactions = db.prepare('SELECT * FROM wallet_transactions WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
    const payments = db.prepare('SELECT * FROM payments WHERE client_id = ? OR recipient_id = ? ORDER BY created_at DESC').all(req.user.id, req.user.id);

    function escapeCsv(val) {
      if (val === null || val === undefined) return '""';
      let str = String(val).replace(/"/g, '""');
      // Neutralise spreadsheet formulas (CSV injection).
      if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
      return `"${str}"`;
    }

    const rows = [];
    rows.push(['Section', 'Record ID', 'Date', 'Entity / Recipient', 'Type / Milestone', 'Amount ($)', 'Status', 'Method / Reference Note'].map(escapeCsv).join(','));

    for (const tx of transactions) {
      rows.push([
        'Wallet Transaction',
        tx.id,
        tx.created_at || 'N/A',
        tx.user_id || 'System',
        tx.type || 'Transfer',
        Number(tx.amount || 0).toFixed(2),
        tx.status || 'Completed',
        `${tx.method || 'General'} - ${tx.note || ''}`,
      ].map(escapeCsv).join(','));
    }

    for (const p of payments) {
      rows.push([
        'Escrow Payment',
        p.id,
        p.date || p.created_at || 'N/A',
        p.recipient || 'Contractor',
        `${p.milestone} (${p.project})`,
        String(p.amount || '0').replace(/[^0-9.]/g, ''),
        p.status || 'Pending',
        p.escrow_protected ? 'Escrow Protected' : 'Direct',
      ].map(escapeCsv).join(','));
    }

    const csvContent = rows.join('\r\n');
    const filename = `workverse-financial-ledger-${Date.now()}.csv`;

    const ip = getClientIp(req);
    logAuditEvent({
      userId: req.user ? req.user.id : 'anonymous',
      action: 'finance.export_csv',
      entityType: 'report',
      entityId: filename,
      details: `Financial ledger exported with ${transactions.length} transactions and ${payments.length} escrow payments`,
      ip,
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.status(200).send(csvContent);
  } catch (err) {
    console.error('Financial export error:', err);
    res.status(500).json({ error: 'Failed to generate financial export' });
  }
});

// ==========================================
// 10D. COMPLIANCE AUDIT LOGGING
// ==========================================
app.get('/api/audit-logs', authenticateToken, (req, res) => {
  try {
    const { action, entity_type, limit = 50 } = req.query;
    if ([action, entity_type].some((value) => value !== undefined && (typeof value !== 'string' || value.length > 100))) {
      return res.status(400).json({ error: 'Audit log filters must be text of 100 characters or fewer' });
    }
    let query = 'SELECT * FROM audit_logs WHERE user_id = ?';
    const params = [req.user.id];

    if (action) {
      query += ' AND action = ?';
      params.push(action);
    }
    if (entity_type) {
      query += ' AND entity_type = ?';
      params.push(entity_type);
    }
    if (typeof limit !== 'string' && typeof limit !== 'number') return res.status(400).json({ error: 'Audit log limit must be between 1 and 200' });
    const requestedLimit = Number(limit);
    if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > 200) return res.status(400).json({ error: 'Audit log limit must be between 1 and 200' });
    query += ' ORDER BY timestamp DESC LIMIT ?';
    params.push(requestedLimit);

    const rows = db.prepare(query).all(...params);
    res.json(rows);
  } catch (err) {
    console.error('Fetch audit logs error:', err);
    res.status(500).json({ error: 'Failed to retrieve audit logs' });
  }
});

app.post('/api/audit-logs', authenticateToken, (req, res) => {
  try {
    const { action, entity_type, entity_id, details } = req.body || {};
    const serializedDetails = details == null ? null : typeof details === 'string' ? details : JSON.stringify(details);
    if (typeof action !== 'string' || !action.trim() || action.trim().length > 60 ||
        typeof entity_type !== 'string' || !entity_type.trim() || entity_type.trim().length > 60 ||
        (entity_id != null && (typeof entity_id !== 'string' || entity_id.length > 100)) ||
        (serializedDetails != null && serializedDetails.length > 1000)) {
      return res.status(400).json({ error: 'Invalid audit event fields or field length' });
    }
    const userId = req.user ? req.user.id : 'anonymous';
    const ip = getClientIp(req);
    const id = logAuditEvent({
      userId,
      action: `client.${action.trim()}`,
      entityType: entity_type.trim(),
      entityId: entity_id || null,
      details: serializedDetails || null,
      ip,
    });
    res.status(201).json({ success: true, id });
  } catch (err) {
    console.error('Create audit log error:', err);
    res.status(500).json({ error: 'Failed to log audit event' });
  }
});

// ==========================================
// 11. CLEAN 404 & GLOBAL ERROR MIDDLEWARE
// ==========================================
if (HAS_FRONTEND_BUILD) {
  app.get(/^\/(?!api(\/|$)|docs|openapi\.json|swagger|dashboard).*/, (req, res, next) => {
    if (!(req.headers.accept || '').includes('text/html')) return next();
    return res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
  });
}

app.use('/api', (req, res) => {
  res.status(404).json({
    error: `API route not found: ${req.method} ${req.originalUrl}`,
  });
});

app.use((err, req, res, next) => {
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error('Unhandled API Error:', err);
  res.status(status).json({
    error: status >= 500 ? 'Internal server error' : err.message || 'Bad request',
  });
});

// Start listening dual-stack (supports both localhost and 127.0.0.1)
const server = app.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(`🚀 WORKVERSE PRODUCTION BACKEND RUNNING ON:`);
  console.log(`👉 http://127.0.0.1:${PORT}`);
  console.log(`👉 http://localhost:${PORT}`);
  console.log(`=======================================================`);
});

// Graceful Shutdown handling for containers and process managers
function handleGracefulShutdown(signal) {
  console.log(`\n[${new Date().toISOString()}] Received ${signal}. Initiating graceful shutdown...`);
  server.close(() => {
    console.log(`[${new Date().toISOString()}] HTTP server closed successfully.`);
    try {
      if (db && typeof db.close === 'function') {
        db.close();
        console.log(`[${new Date().toISOString()}] SQLite database connection closed cleanly.`);
      }
    } catch (e) {
      console.error('Error closing database:', e);
    }
    process.exit(0);
  });

  setTimeout(() => {
    console.error(`[${new Date().toISOString()}] Could not close connections in time, forcefully shutting down.`);
    process.exit(1);
  }, 5000).unref();
}

process.on('SIGINT', () => handleGracefulShutdown('SIGINT'));
process.on('SIGTERM', () => handleGracefulShutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  console.error('[UNHANDLED REJECTION]', reason);
});
process.on('uncaughtException', (err) => {
  // The process may be in an unknown state: log, then exit so Docker/pm2 restarts it cleanly.
  console.error('[UNCAUGHT EXCEPTION]', err);
  process.exit(1);
});

module.exports = { app, server };
