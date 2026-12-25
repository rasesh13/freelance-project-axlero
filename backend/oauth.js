const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { createHash, randomBytes, randomUUID, timingSafeEqual } = require('node:crypto');
const { avatarUrl, inferAvatarStyle } = require('./avatar');

const PROVIDERS = new Set(['google', 'github']);
const STATE_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 60 * 1000;

function hash(value) {
  return createHash('sha256').update(value).digest('hex');
}

function publicOrigin(name, fallback) {
  const url = new URL(process.env[name] || fallback);
  if (process.env.NODE_ENV === 'production' && url.protocol !== 'https:') {
    throw new Error(`${name} must use HTTPS in production`);
  }
  return url.origin;
}

function providerConfig(provider) {
  if (!PROVIDERS.has(provider)) return null;
  const prefix = provider.toUpperCase();
  const clientId = process.env[`${prefix}_CLIENT_ID`];
  const clientSecret = process.env[`${prefix}_CLIENT_SECRET`];
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

function callbackUrl(apiOrigin, provider) {
  return `${apiOrigin}/api/auth/oauth/${provider}/callback`;
}

function authorizationUrl(provider, config, redirectUri, state, codeVerifier) {
  const url = new URL(provider === 'google'
    ? 'https://accounts.google.com/o/oauth2/v2/auth'
    : 'https://github.com/login/oauth/authorize');
  url.searchParams.set('client_id', config.clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('state', state);
  if (provider === 'google') {
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('code_challenge', createHash('sha256').update(codeVerifier).digest('base64url'));
    url.searchParams.set('code_challenge_method', 'S256');
  } else {
    url.searchParams.set('scope', 'read:user user:email');
  }
  return url.toString();
}

async function readProviderJson(url, options = {}, fetchImpl = fetch) {
  const response = await fetchImpl(url, { ...options, signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('The identity provider did not complete sign-in');
  return response.json();
}

async function exchangeOAuthCode(provider, code, config, redirectUri, codeVerifier, fetchImpl = fetch) {
  const params = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    code,
    redirect_uri: redirectUri,
  });
  if (provider === 'google') {
    params.set('grant_type', 'authorization_code');
    params.set('code_verifier', codeVerifier);
  }
  const result = await readProviderJson(provider === 'google'
    ? 'https://oauth2.googleapis.com/token'
    : 'https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params,
  }, fetchImpl);
  if (typeof result.access_token !== 'string' || !result.access_token) {
    throw new Error('The identity provider did not issue an access token');
  }
  return result.access_token;
}

async function getOAuthIdentity(provider, accessToken, fetchImpl = fetch) {
  const headers = { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' };
  let subject;
  let email;
  let name;
  if (provider === 'google') {
    const profile = await readProviderJson('https://openidconnect.googleapis.com/v1/userinfo', { headers }, fetchImpl);
    if (profile.email_verified !== true) throw new Error('A verified provider email is required');
    subject = profile.sub;
    email = profile.email;
    name = profile.name;
  } else if (provider === 'github') {
    const [profile, emails] = await Promise.all([
      readProviderJson('https://api.github.com/user', { headers }, fetchImpl),
      readProviderJson('https://api.github.com/user/emails?per_page=100', { headers }, fetchImpl),
    ]);
    const primary = Array.isArray(emails) ? emails.find((item) => item.primary && item.verified) : null;
    if (!primary) throw new Error('A verified primary GitHub email is required');
    subject = String(profile.id || '');
    email = primary.email;
    name = profile.name || profile.login;
  } else {
    throw new Error('Unknown identity provider');
  }
  if (typeof subject !== 'string' || !subject || typeof email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    throw new Error('The identity provider returned an incomplete profile');
  }
  const normalizedEmail = email.trim().toLowerCase();
  return { provider, subject, email: normalizedEmail, name: String(name || normalizedEmail.split('@')[0]).trim().slice(0, 100) };
}

function connectOAuthIdentity(db, identity, role) {
  if (!PROVIDERS.has(identity.provider) || !['client', 'freelancer'].includes(role)) {
    throw new Error('Invalid provider or account role');
  }
  db.exec('BEGIN IMMEDIATE');
  try {
    const linked = db.prepare(`
      SELECT u.* FROM oauth_identities oi
      JOIN users u ON u.id = oi.user_id
      WHERE oi.provider = ? AND oi.subject = ?
    `).get(identity.provider, identity.subject);
    if (linked) {
      db.exec('COMMIT');
      return linked;
    }

    let user = db.prepare('SELECT * FROM users WHERE email = ?').get(identity.email);
    if (!user) {
      const id = `usr-${randomUUID()}`;
      const name = identity.name || identity.email.split('@')[0];
      const title = role === 'freelancer' ? 'Independent Professional' : 'Project Manager';
      const avatar = avatarUrl(name, inferAvatarStyle(name));
      const disabledPassword = bcrypt.hashSync(randomBytes(32).toString('hex'), 10);
      db.prepare(`
        INSERT INTO users (id, name, email, password, role, title, avatar, wallet_balance, escrow_balance, hourly_rate, billing_email)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 45, ?)
      `).run(id, name, identity.email, disabledPassword, role, title, avatar, identity.email);
      if (role === 'freelancer') {
        db.prepare(`
          INSERT INTO talents (id, user_id, name, title, role, verified, available, avatar,
            rating, reviews_count, hourly_rate, location, experience, job_success,
            completed_projects, category, experience_level, about, skills, badges, portfolio, work_history, reviews)
          VALUES (?, ?, ?, ?, ?, 0, 1, ?, 0, 0, 45, 'Remote', 'New to Workverse',
            'No ratings yet', 0, 'Development', 'Entry Level', ?, '[]', '["New Member"]', '[]', '[]', '[]')
        `).run(`oauth-${randomUUID()}`, id, name, title, title, avatar, `${name} is building their Workverse profile.`);
      }
      user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    }
    db.prepare('INSERT INTO oauth_identities (provider, subject, user_id) VALUES (?, ?, ?)')
      .run(identity.provider, identity.subject, user.id);
    db.exec('COMMIT');
    return user;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function createOAuthRouter({ db, jwtSecret, formatUserRow, logAuditEvent, getClientIp, authRateLimiter }) {
  const router = express.Router();
  const frontendOrigin = publicOrigin('FRONTEND_ORIGIN', 'http://localhost:5173');
  const apiOrigin = publicOrigin('PUBLIC_API_ORIGIN', `http://localhost:${process.env.PORT || 5000}`);
  const secureCookie = process.env.NODE_ENV === 'production';
  const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: secureCookie, path: '/api/auth/oauth' };

  function errorRedirect(code) {
    const url = new URL(frontendOrigin);
    url.searchParams.set('oauth_error', code);
    url.hash = 'auth';
    return url.toString();
  }

  function cookieValue(req, name) {
    const entry = (req.headers.cookie || '').split(';').map((item) => item.trim())
      .find((item) => item.startsWith(`${name}=`));
    if (!entry) return null;
    try { return decodeURIComponent(entry.slice(name.length + 1)); } catch { return null; }
  }

  router.get('/config', (_req, res) => {
    res.json({ google: Boolean(providerConfig('google')), github: Boolean(providerConfig('github')) });
  });

  router.post('/session', authRateLimiter, (req, res) => {
    const code = req.body?.code;
    if (typeof code !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(code)) {
      return res.status(400).json({ error: 'Invalid social sign-in code' });
    }
    const session = db.prepare('DELETE FROM oauth_sessions WHERE code_hash = ? RETURNING user_id, expires_at')
      .get(hash(code));
    if (!session || session.expires_at < Date.now()) {
      return res.status(401).json({ error: 'Social sign-in expired. Please try again.' });
    }
    const user = formatUserRow(db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id));
    if (!user) return res.status(401).json({ error: 'Social sign-in account is unavailable' });
    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, jwtSecret, { expiresIn: '30d' });
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ token, user });
  });

  router.get('/:provider/start', authRateLimiter, (req, res) => {
    const { provider } = req.params;
    if (!PROVIDERS.has(provider)) return res.status(404).json({ error: 'Unknown sign-in provider' });
    const config = providerConfig(provider);
    if (!config) return res.status(503).json({ error: 'This sign-in provider is not configured yet' });
    const role = req.query.role || 'client';
    if (!['client', 'freelancer'].includes(role)) return res.status(400).json({ error: 'Choose a valid account role' });

    const state = randomBytes(32).toString('base64url');
    const codeVerifier = provider === 'google' ? randomBytes(32).toString('base64url') : null;
    db.prepare('DELETE FROM oauth_flows WHERE expires_at < ?').run(Date.now());
    db.prepare('INSERT INTO oauth_flows (state_hash, provider, role, code_verifier, expires_at) VALUES (?, ?, ?, ?, ?)')
      .run(hash(state), provider, role, codeVerifier, Date.now() + STATE_TTL_MS);
    res.cookie('wv_oauth_state', state, { ...cookieOptions, maxAge: STATE_TTL_MS });
    res.redirect(authorizationUrl(provider, config, callbackUrl(apiOrigin, provider), state, codeVerifier));
  });

  router.get('/:provider/callback', authRateLimiter, async (req, res) => {
    const { provider } = req.params;
    const state = req.query.state;
    const savedState = cookieValue(req, 'wv_oauth_state');
    res.clearCookie('wv_oauth_state', cookieOptions);
    if (!PROVIDERS.has(provider) || typeof state !== 'string' || typeof savedState !== 'string' ||
        state.length !== savedState.length || !timingSafeEqual(Buffer.from(state), Buffer.from(savedState))) {
      return res.redirect(errorRedirect('invalid_state'));
    }
    const flow = db.prepare('DELETE FROM oauth_flows WHERE state_hash = ? RETURNING provider, role, code_verifier, expires_at')
      .get(hash(state));
    if (!flow || flow.provider !== provider || flow.expires_at < Date.now()) {
      return res.redirect(errorRedirect('expired_state'));
    }
    if (req.query.error) return res.redirect(errorRedirect('cancelled'));
    if (typeof req.query.code !== 'string' || !req.query.code || req.query.code.length > 2048) {
      return res.redirect(errorRedirect('missing_code'));
    }
    try {
      const config = providerConfig(provider);
      if (!config) return res.redirect(errorRedirect('unavailable'));
      const token = await exchangeOAuthCode(provider, req.query.code, config,
        callbackUrl(apiOrigin, provider), flow.code_verifier);
      const identity = await getOAuthIdentity(provider, token);
      const user = connectOAuthIdentity(db, identity, flow.role);
      const oneTimeCode = randomBytes(32).toString('base64url');
      db.prepare('DELETE FROM oauth_sessions WHERE expires_at < ?').run(Date.now());
      db.prepare('INSERT INTO oauth_sessions (code_hash, user_id, expires_at) VALUES (?, ?, ?)')
        .run(hash(oneTimeCode), user.id, Date.now() + SESSION_TTL_MS);
      logAuditEvent({ userId: user.id, action: 'auth.oauth.login', entityType: 'session',
        entityId: user.id, details: { provider }, ip: getClientIp(req) });
      const destination = new URL(frontendOrigin);
      destination.hash = `oauth=${encodeURIComponent(oneTimeCode)}`;
      return res.redirect(destination.toString());
    } catch (error) {
      console.error('Social sign-in failed:', error.message);
      return res.redirect(errorRedirect('provider_failed'));
    }
  });

  return router;
}

module.exports = {
  authorizationUrl,
  callbackUrl,
  connectOAuthIdentity,
  createOAuthRouter,
  exchangeOAuthCode,
  getOAuthIdentity,
  hash,
  providerConfig,
  publicOrigin,
};
