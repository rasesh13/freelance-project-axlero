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

module.exports = {
  authorizationUrl,
  callbackUrl,
  connectOAuthIdentity,
  exchangeOAuthCode,
  getOAuthIdentity,
  hash,
  providerConfig,
  publicOrigin,
};
