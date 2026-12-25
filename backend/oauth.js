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

module.exports = {
  authorizationUrl,
  callbackUrl,
  exchangeOAuthCode,
  getOAuthIdentity,
  hash,
  providerConfig,
  publicOrigin,
};
