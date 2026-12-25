const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const {
  authorizationUrl,
  connectOAuthIdentity,
  exchangeOAuthCode,
  getOAuthIdentity,
} = require('./oauth');

function reply(data) {
  return { ok: true, json: async () => data };
}

async function testProviders() {
  const config = { clientId: 'test-client', clientSecret: 'test-secret' };
  const googleUrl = new URL(authorizationUrl('google', config, 'http://localhost:5052/api/auth/oauth/google/callback', 'state-value', 'verifier-value'));
  assert.equal(googleUrl.hostname, 'accounts.google.com');
  assert.equal(googleUrl.searchParams.get('state'), 'state-value');
  assert.equal(googleUrl.searchParams.get('scope'), 'openid email profile');
  assert.equal(googleUrl.searchParams.get('code_challenge_method'), 'S256');
  const githubUrl = new URL(authorizationUrl('github', config, 'http://localhost:5052/api/auth/oauth/github/callback', 'state-value'));
  assert.equal(githubUrl.searchParams.get('scope'), 'read:user user:email');

  const accessToken = await exchangeOAuthCode('google', 'temporary-code', config, 'http://localhost/callback', 'verifier',
    async (_url, options) => {
      assert.equal(options.body.get('code_verifier'), 'verifier');
      assert.equal(options.body.get('grant_type'), 'authorization_code');
      return reply({ access_token: 'provider-access-token' });
    });
  assert.equal(accessToken, 'provider-access-token');

  const google = await getOAuthIdentity('google', 'token', async () => reply({
    sub: 'google-subject', email: ' Person@Example.com ', email_verified: true, name: 'Person Example',
  }));
  assert.deepEqual(google, { provider: 'google', subject: 'google-subject', email: 'person@example.com', name: 'Person Example' });
  await assert.rejects(getOAuthIdentity('google', 'token', async () => reply({
    sub: 'google-subject', email: 'person@example.com', email_verified: false,
  })), /verified/);

  const github = await getOAuthIdentity('github', 'token', async (url) =>
    reply(url.endsWith('/user') ? { id: 12345, login: 'octocat' } : [
      { email: 'unverified@example.com', primary: true, verified: false },
      { email: 'verified@example.com', primary: true, verified: true },
    ]));
  assert.deepEqual(github, { provider: 'github', subject: '12345', email: 'verified@example.com', name: 'octocat' });
  await assert.rejects(getOAuthIdentity('github', 'token', async (url) =>
    reply(url.endsWith('/user') ? { id: 12345, login: 'octocat' } : [])), /verified primary/);
}

function testAccountLinking() {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT, email TEXT UNIQUE, password TEXT NOT NULL,
      role TEXT, title TEXT, avatar TEXT, wallet_balance REAL, escrow_balance REAL,
      hourly_rate REAL, billing_email TEXT);
    CREATE TABLE talents (id TEXT PRIMARY KEY, user_id TEXT, name TEXT, title TEXT, role TEXT,
      verified INTEGER, available INTEGER, avatar TEXT, rating REAL, reviews_count INTEGER,
      hourly_rate REAL, location TEXT, experience TEXT, job_success TEXT, completed_projects INTEGER,
      category TEXT, experience_level TEXT, about TEXT, skills TEXT, badges TEXT,
      portfolio TEXT, work_history TEXT, reviews TEXT);
    CREATE TABLE oauth_identities (provider TEXT, subject TEXT, user_id TEXT REFERENCES users(id),
      PRIMARY KEY (provider, subject), UNIQUE (provider, user_id));
  `);
  const google = { provider: 'google', subject: 'g-1', email: 'alice@example.com', name: 'Alice' };
  const first = connectOAuthIdentity(db, google, 'client');
  assert.equal(first.role, 'client');
  assert.equal(connectOAuthIdentity(db, google, 'freelancer').id, first.id, 'A linked identity retains its original role');
  const github = { provider: 'github', subject: 'gh-1', email: 'alice@example.com', name: 'Alice Other' };
  assert.equal(connectOAuthIdentity(db, github, 'client').id, first.id, 'Verified email can link a second provider');
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM users').get().count, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM oauth_identities').get().count, 2);

  const freelancer = connectOAuthIdentity(db,
    { provider: 'github', subject: 'gh-2', email: 'bob@example.com', name: 'Bob' }, 'freelancer');
  assert.equal(freelancer.role, 'freelancer');
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM talents WHERE user_id = ?').get(freelancer.id).count, 1);
  db.close();
}

async function run() {
  await testProviders();
  testAccountLinking();
  console.log('OAuth provider and account linking verification passed.');
}

run().catch((error) => {
  console.error('OAuth verification failed:', error);
  process.exitCode = 1;
});
