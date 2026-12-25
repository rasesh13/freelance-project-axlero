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

async function run() {
  await testProviders();
  console.log('OAuth provider verification passed.');
}

run().catch((error) => {
  console.error('OAuth verification failed:', error);
  process.exitCode = 1;
});
