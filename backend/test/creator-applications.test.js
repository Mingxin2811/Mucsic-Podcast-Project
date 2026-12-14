import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { connect, createServer } from 'node:net';
import { after, before, test } from 'node:test';
import { migrateDatabase } from '../scripts/migrations.js';
import { startServer } from '../src/app.js';
import { createDatabasePool, createPrismaClient } from '../src/config/database.js';
import { readServerConfig, readTestDatabaseUrl } from '../src/config/env.js';
import { hashPassword } from '../src/modules/auth/infrastructure/password.js';

const databaseUrl = readTestDatabaseUrl();
const pool = createDatabasePool(databaseUrl);
const prisma = createPrismaClient(pool);
const appOrigin = 'http://127.0.0.1:5173';
const jwtSecretBytes = Buffer.alloc(32, 19);
const password = 'creator applications password';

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

function assertError(result, status, code) {
  assert.equal(result.status, status);
  assert.equal(result.body.success, false);
  assert.equal(result.body.error.code, code);
  return result.body.error;
}

async function createAccount(emails, {
  username = 'Listener User',
  email = `${randomUUID()}@example.test`,
  rawPassword = password,
  role = 'listener',
  createdAtOffsetSeconds = -3600,
} = {}) {
  emails.push(email);
  const passwordHash = await hashPassword(rawPassword);
  const { rows: [user] } = await pool.query(`
    INSERT INTO public.users (username, email, password_hash, role, created_at, email_verified_at)
    VALUES ($1, $2, $3, $4,
      clock_timestamp() + ($5::integer * interval '1 second'),
      clock_timestamp())
    RETURNING id, username, email, role, created_at
  `, [username, email, passwordHash, role, createdAtOffsetSeconds]);
  return { ...user, rawPassword };
}

async function cleanupAccounts(emails) {
  if (!emails.length) return;
  await pool.query(`DELETE FROM public.auth_sessions WHERE user_id IN (
    SELECT id FROM public.users WHERE email = ANY($1))`, [emails]);
  await pool.query(`DELETE FROM public.otp_challenges WHERE user_id IN (
    SELECT id FROM public.users WHERE email = ANY($1))`, [emails]);
  await pool.query(`DELETE FROM public.creator_applications WHERE user_id IN (
    SELECT id FROM public.users WHERE email = ANY($1))
    OR reviewed_by IN (SELECT id FROM public.users WHERE email = ANY($1))`, [emails]);
  await pool.query('DELETE FROM public.users WHERE email = ANY($1)', [emails]);
}

async function startApp(environment = {}) {
  const config = readServerConfig({
    DATABASE_URL: databaseUrl,
    APP_ORIGIN: appOrigin,
    JWT_ISSUER: 'soundwave-api',
    JWT_AUDIENCE: 'soundwave-web',
    JWT_SECRET_BASE64URL: jwtSecretBytes.toString('base64url'),
    ...environment,
  });
  const app = await startServer({ ...config, port: 0 });
  const baseUrl = `http://127.0.0.1:${app.server.address().port}/api`;

  async function request(method, path, {
    body, raw, origin, contentType, cookie, csrfToken,
  } = {}) {
    const headers = {};
    if (origin !== undefined && origin !== false) headers.Origin = origin;
    if (contentType !== undefined && contentType !== false) headers['Content-Type'] = contentType;
    if (cookie) headers.Cookie = cookie;
    if (csrfToken !== undefined) headers['X-CSRF-Token'] = csrfToken;

    const init = { method, headers };
    if (raw !== undefined) init.body = raw;
    else if (body !== undefined) init.body = JSON.stringify(body);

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

  return { app, request, loginAs };
}

test('API-35/36: submit, duplicate 409, concurrent submit 201/409, resubmit after rejected and history pagination', async () => {
  const emails = [];
  const { app, request, loginAs } = await startApp();
  try {
    const reviewer = await createAccount(emails, { role: 'admin' });
    const listener = await createAccount(emails, { createdAtOffsetSeconds: -86400 });
    const session = await loginAs(listener);

    const empty = await request('GET', '/creator-applications/me', { cookie: session.cookie });
    assert.equal(empty.status, 200);
    assert.equal(empty.headers.get('Cache-Control'), 'no-store');
    assert.deepEqual(empty.body, {
      success: true,
      data: { creatorStatus: 'none', channel: null, applications: [] },
      pagination: { page: 1, limit: 10, total: 0 },
    });

    // Two concurrent submissions create exactly one pending row.
    const concurrent = await Promise.all([
      request('POST', '/creator-applications/', {
        origin: appOrigin,
        contentType: 'application/json',
        cookie: session.cookie,
        csrfToken: session.csrfToken,
        body: { channelName: '  Nhạc Sáng  ', activityField: '  Acoustic  ', bio: '   ' },
      }),
      request('POST', '/creator-applications', {
        origin: appOrigin,
        contentType: 'application/json',
        cookie: session.cookie,
        csrfToken: session.csrfToken,
        body: { channelName: 'Kênh Hai', activityField: 'Podcast' },
      }),
    ]);
    assert.deepEqual(concurrent.map((r) => r.status).sort((a, b) => a - b), [201, 409]);
    const firstApp = concurrent.find((r) => r.status === 201).body.data;
    assert.equal(firstApp.status, 'pending');
    assert.ok(Date.parse(firstApp.submittedAt) > listener.created_at.getTime());

    // Subsequent submit while pending returns 409.
    assertError(await request('POST', '/creator-applications', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: session.cookie,
      csrfToken: session.csrfToken,
      body: { channelName: 'Kênh Ba', activityField: 'Indie' },
    }), 409, 'CONFLICT');

    // Simulate rejection in DB, then resubmit and verify newest-first history pagination.
    await pool.query(`
      UPDATE public.creator_applications
      SET status = 'rejected', reviewed_by = $1, reviewed_at = clock_timestamp(), rejection_reason = 'Thiếu mô tả'
      WHERE id = $2
    `, [reviewer.id, firstApp.applicationId]);

    const second = await request('POST', '/creator-applications', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: session.cookie,
      csrfToken: session.csrfToken,
      body: { channelName: 'Acoustic VN', activityField: 'Âm nhạc', bio: 'Giới thiệu đầy đủ' },
    });
    assert.equal(second.status, 201);
    const secondApp = second.body.data;

    const page1 = await request('GET', '/creator-applications/me?page=1&limit=1', { cookie: session.cookie });
    assert.equal(page1.status, 200);
    assert.equal(page1.body.data.creatorStatus, 'pending');
    assert.equal(page1.body.data.channel, null);
    assert.equal(page1.body.data.applications[0].applicationId, secondApp.applicationId);
    assert.deepEqual(page1.body.pagination, { page: 1, limit: 1, total: 2 });

    const page2 = await request('GET', '/creator-applications/me?page=2&limit=1', { cookie: session.cookie });
    assert.equal(page2.status, 200);
    assert.equal(page2.body.data.applications[0].applicationId, firstApp.applicationId);
  } finally {
    await app.close();
    await cleanupAccounts(emails);
  }
});

test('API-37: approved creator updates channel without mutating submitted snapshot or role; validates boundaries', async () => {
  const emails = [];
  const { app, request, loginAs } = await startApp();
  try {
    const admin = await createAccount(emails, { role: 'admin' });
    const listener = await createAccount(emails, { role: 'listener' });
    const creator = await createAccount(emails, { role: 'creator' });
    await pool.query(`
      INSERT INTO public.creator_applications (
        user_id, submitted_channel_name, submitted_bio, activity_field, status,
        submitted_at, reviewed_by, reviewed_at, channel_name, channel_bio
      ) VALUES ($1, 'Tên Lúc Nộp', 'Bio Lúc Nộp', 'Podcast', 'approved',
        clock_timestamp() - interval '1 minute', $2, clock_timestamp(), 'Tên Lúc Nộp', 'Bio Lúc Nộp')
    `, [creator.id, admin.id]);

    const listenerSession = await loginAs(listener);
    const creatorSession = await loginAs(creator);

    // Listener cannot update channel; Creator cannot re-apply.
    assertError(await request('PATCH', '/creator/channel', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: { channelName: 'Không Được' },
    }), 403, 'FORBIDDEN');

    assertError(await request('POST', '/creator-applications', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      body: { channelName: 'Nộp Lại', activityField: 'Music' },
    }), 403, 'FORBIDDEN');

    // Empty PATCH and channelName: null rejected.
    assertError(await request('PATCH', '/creator/channel', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      body: {},
    }), 400, 'VALIDATION_ERROR');

    assertError(await request('PATCH', '/creator/channel', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      body: { channelName: null },
    }), 400, 'VALIDATION_ERROR');

    // Update name only -> preserves bio; then bio: null -> clears bio.
    const patchName = await request('PATCH', '/creator/channel', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      body: { channelName: '  Tên Kênh Mới 🎵  ' },
    });
    assert.equal(patchName.status, 200);
    assert.deepEqual(patchName.body.data, { channelName: 'Tên Kênh Mới 🎵', bio: 'Bio Lúc Nộp' });

    const clearBio = await request('PATCH', '/creator/channel', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      body: { bio: null },
    });
    assert.equal(clearBio.status, 200);
    assert.deepEqual(clearBio.body.data, { channelName: 'Tên Kênh Mới 🎵', bio: null });

    const meApps = await request('GET', '/creator-applications/me', { cookie: creatorSession.cookie });
    assert.equal(meApps.status, 200);
    assert.deepEqual(meApps.body.data.channel, { channelName: 'Tên Kênh Mới 🎵', bio: null });
    assert.equal(meApps.body.data.applications[0].submittedChannelName, 'Tên Lúc Nộp');
    assert.equal(meApps.body.data.applications[0].submittedBio, 'Bio Lúc Nộp');

    // Unicode code point validation & duplicate pagination query rejected.
    assertError(await request('POST', '/creator-applications', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: { channelName: '🎵', activityField: '🎵'.repeat(101), bio: '🎵'.repeat(1001) },
    }), 400, 'VALIDATION_ERROR');

    assertError(await request('GET', '/creator-applications/me?page=1&page=2', {
      cookie: listenerSession.cookie,
    }), 400, 'VALIDATION_ERROR');
  } finally {
    await app.close();
    await cleanupAccounts(emails);
  }
});

test('API-36 returns 503 SERVICE_UNAVAILABLE when PostgreSQL becomes unreachable', async () => {
  const emails = [];
  const target = new URL(databaseUrl);
  const sockets = new Set();
  const proxy = createServer((client) => {
    const upstream = connect(Number(target.port || 5432), target.hostname);
    sockets.add(client);
    sockets.add(upstream);
    client.pipe(upstream);
    upstream.pipe(client);
    const drop = () => {
      sockets.delete(client);
      sockets.delete(upstream);
      client.destroy();
      upstream.destroy();
    };
    client.on('error', drop);
    upstream.on('error', drop);
    client.on('close', drop);
    upstream.on('close', drop);
  });
  proxy.listen(0, '127.0.0.1');
  await once(proxy, 'listening');

  const proxiedUrl = new URL(databaseUrl);
  proxiedUrl.hostname = '127.0.0.1';
  proxiedUrl.port = String(proxy.address().port);

  const { app, request, loginAs } = await startApp({ DATABASE_URL: proxiedUrl.toString() });
  try {
    const listener = await createAccount(emails);
    const session = await loginAs(listener);
    proxy.close();
    for (const socket of sockets) socket.destroy();

    const result = await request('GET', '/creator-applications/me', { cookie: session.cookie });
    assertError(result, 503, 'SERVICE_UNAVAILABLE');
  } finally {
    await app.close();
    await cleanupAccounts(emails);
  }
});
