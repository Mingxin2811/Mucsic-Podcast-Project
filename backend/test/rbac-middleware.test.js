import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { promisify } from 'node:util';
import { after, before, test } from 'node:test';
import express from 'express';
import { migrateDatabase } from '../scripts/migrations.js';
import { createDatabasePool, createPrismaClient } from '../src/config/database.js';
import { readServerConfig, readTestDatabaseUrl } from '../src/config/env.js';
import { createAuthModule } from '../src/modules/auth/index.js';
import { hashPassword } from '../src/modules/auth/infrastructure/password.js';
import { handleCommonHttpError } from '../src/shared/http.js';
import { withTransaction } from '../src/shared/postgres.js';

const databaseUrl = readTestDatabaseUrl();
const pool = createDatabasePool(databaseUrl);
const prisma = createPrismaClient(pool);
const appOrigin = 'http://127.0.0.1:5173';
const jwtSecretBytes = Buffer.alloc(32, 23);
const password = 'rbac middleware password 123';

before(() => migrateDatabase(databaseUrl));
after(async () => {
  try {
    await prisma.$disconnect();
  } finally {
    await pool.end();
  }
});

function extractSessionCookiePair(headers) {
  const cookies = headers.getSetCookie?.() ?? [];
  const header = cookies.find((value) => value.startsWith('soundwave_session='));
  return header ? header.split(';', 1)[0].trim() : undefined;
}

async function createAccount(emails, {
  username = 'RBAC User',
  email = `${randomUUID()}@example.test`,
  rawPassword = password,
  role = 'listener',
  verified = true,
  deleted = false,
} = {}) {
  emails.push(email);
  const passwordHash = await hashPassword(rawPassword);
  const { rows: [user] } = await pool.query(`
    INSERT INTO public.users (username, email, password_hash, role, email_verified_at, deleted_at)
    VALUES ($1, $2, $3, $4,
      CASE WHEN $5::boolean THEN clock_timestamp() ELSE NULL END,
      CASE WHEN $6::boolean THEN clock_timestamp() ELSE NULL END)
    RETURNING id, username, email, role
  `, [username, email, passwordHash, role, verified, deleted]);
  return { ...user, rawPassword };
}

async function cleanupAccounts(emails) {
  if (!emails.length) return;
  await pool.query(`DELETE FROM public.auth_sessions WHERE user_id IN (
    SELECT id FROM public.users WHERE email = ANY($1))`, [emails]);
  await pool.query(`DELETE FROM public.otp_challenges WHERE user_id IN (
    SELECT id FROM public.users WHERE email = ANY($1))`, [emails]);
  await pool.query(`DELETE FROM public.creator_applications WHERE user_id IN (
    SELECT id FROM public.users WHERE email = ANY($1))`, [emails]);
  await pool.query('DELETE FROM public.users WHERE email = ANY($1)', [emails]);
}

async function startRbacHarness(environment = {}) {
  const config = readServerConfig({
    DATABASE_URL: databaseUrl,
    APP_ORIGIN: appOrigin,
    JWT_ISSUER: 'soundwave-api',
    JWT_AUDIENCE: 'soundwave-web',
    JWT_SECRET_BASE64URL: jwtSecretBytes.toString('base64url'),
    ...environment,
  });
  const auth = createAuthModule({
    prisma,
    config,
    getCreatorProfile: async () => ({ creatorStatus: 'none', channelName: null, bio: null }),
  });

  const app = express();
  app.use('/api/auth', auth.router);

  const probe = express.Router();
  const parseJson = express.json({ limit: '128kb' });
  probe.post(
    '/creator-only',
    auth.guards.requireOrigin,
    auth.guards.requireJsonContentType,
    auth.guards.requireAuth,
    auth.guards.requireCsrf,
    auth.guards.requireRole('creator', 'admin'),
    parseJson,
    (request, response) => {
      response.status(200).json({ success: true, data: { role: request.auth.user.role } });
    },
  );
  probe.get(
    '/admin-only',
    auth.guards.requireAuth,
    auth.guards.requireRole('admin'),
    (request, response) => {
      response.status(200).json({ success: true, data: { role: request.auth.user.role } });
    },
  );
  probe.use((error, _request, response, next) => {
    if (response.headersSent) return next(error);
    return handleCommonHttpError(error, response, 'rbac-probe');
  });
  app.use('/api/probe', probe);

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;

  async function request(method, path, { body, origin, contentType, cookie, csrfToken } = {}) {
    const headers = {};
    if (origin !== undefined && origin !== false) headers.Origin = origin;
    if (contentType !== undefined && contentType !== false) headers['Content-Type'] = contentType;
    if (cookie) headers.Cookie = cookie;
    if (csrfToken !== undefined) headers['X-CSRF-Token'] = csrfToken;
    const init = { method, headers };
    if (body !== undefined) init.body = JSON.stringify(body);
    const response = await fetch(`${baseUrl}${path}`, init);
    const text = await response.text();
    return {
      status: response.status,
      headers: response.headers,
      body: text ? JSON.parse(text) : undefined,
    };
  }

  async function loginAs(account) {
    const login = await request('POST', '/auth/login', {
      origin: appOrigin,
      contentType: 'application/json',
      body: { email: account.email, password: account.rawPassword },
    });
    assert.equal(login.status, 200);
    const cookie = extractSessionCookiePair(login.headers);
    const csrf = await request('GET', '/auth/csrf', { cookie });
    assert.equal(csrf.status, 200);
    return { cookie, csrfToken: csrf.body.data.csrfToken };
  }

  return {
    auth,
    request,
    loginAs,
    close: () => promisify(server.close).call(server),
  };
}

test('RBAC guards enforce Origin, Content-Type, DB session 401, CSRF, role 403 and live role promotion', async () => {
  const emails = [];
  const harness = await startRbacHarness();
  try {
    const listener = await createAccount(emails, { role: 'listener' });
    const creator = await createAccount(emails, { role: 'creator' });
    const admin = await createAccount(emails, { role: 'admin' });

    const listenerSession = await harness.loginAs(listener);
    const creatorSession = await harness.loginAs(creator);
    const adminSession = await harness.loginAs(admin);

    // 1. Write check order: Origin -> Content-Type -> Session -> CSRF -> Role.
    assert.equal((await harness.request('POST', '/probe/creator-only', {
      body: { role: 'admin' },
    })).status, 403);

    assert.equal((await harness.request('POST', '/probe/creator-only', {
      origin: appOrigin,
      contentType: 'text/plain',
      body: {},
    })).status, 415);

    const unauth = await harness.request('POST', '/probe/creator-only', {
      origin: appOrigin,
      contentType: 'application/json',
      body: { role: 'admin' },
    });
    assert.equal(unauth.status, 401);
    assert.equal(unauth.headers.get('WWW-Authenticate'), 'SoundwaveSession realm="Soundwave"');
    assert.equal(unauth.headers.get('Cache-Control'), 'no-store');

    assert.equal((await harness.request('POST', '/probe/creator-only', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      body: {},
    })).status, 403);

    // 2. Listener cannot spoof role via request body; denied with 403.
    const listenerDenied = await harness.request('POST', '/probe/creator-only', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: { role: 'admin' },
    });
    assert.equal(listenerDenied.status, 403);
    assert.equal(listenerDenied.body.error.code, 'FORBIDDEN');

    // 3. Creator allowed on creator/admin route, denied on admin-only route.
    const creatorAllowed = await harness.request('POST', '/probe/creator-only', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      body: {},
    });
    assert.equal(creatorAllowed.status, 200);
    assert.equal(creatorAllowed.body.data.role, 'creator');

    assert.equal((await harness.request('GET', '/probe/admin-only', {
      cookie: creatorSession.cookie,
    })).status, 403);

    // 4. Admin allowed on both routes.
    assert.equal((await harness.request('GET', '/probe/admin-only', {
      cookie: adminSession.cookie,
    })).status, 200);

    // 5. Role update via userAccess takes effect immediately on the listener's existing session!
    const lockedIds = await withTransaction(prisma, async (tx) => {
      const locked = await harness.auth.userAccess.lockAccountsByIds(tx, [admin.id, listener.id, admin.id]);
      await harness.auth.userAccess.updateRole(tx, listener.id, 'creator');
      return [...locked.keys()];
    });
    assert.deepEqual(lockedIds, [listener.id, admin.id].sort((a, b) => a - b));

    const listenerPromoted = await harness.request('POST', '/probe/creator-only', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: {},
    });
    assert.equal(listenerPromoted.status, 200);
    assert.equal(listenerPromoted.body.data.role, 'creator');
  } finally {
    await harness.close();
    await cleanupAccounts(emails);
  }
});

test('requireAuth guard returns 503 directly on consumer routes when JWT secret is missing', async () => {
  const harness = await startRbacHarness({ JWT_SECRET_BASE64URL: '' });
  try {
    const response = await harness.request('GET', '/probe/admin-only');
    assert.equal(response.status, 503);
    assert.equal(response.body.error.code, 'SERVICE_UNAVAILABLE');
  } finally {
    await harness.close();
  }
});
