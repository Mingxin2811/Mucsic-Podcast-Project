import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { connect, createServer } from 'node:net';
import { after, before, test } from 'node:test';
import { migrateDatabase } from '../scripts/migrations.js';
import { startServer } from '../src/app.js';
import { createDatabasePool, createPrismaClient } from '../src/config/database.js';
import { readServerConfig, readTestDatabaseUrl } from '../src/config/env.js';
import { createAdminUsersService } from '../src/modules/auth/application/admin-users.service.js';
import { hashPassword } from '../src/modules/auth/infrastructure/password.js';
import { createSessionsRepository } from '../src/modules/auth/infrastructure/sessions.repository.js';
import { createUsersRepository } from '../src/modules/auth/infrastructure/users.repository.js';
import { acquirePlaylistVisibilityLock, databaseNow, withTransaction } from '../src/shared/postgres.js';

const databaseUrl = readTestDatabaseUrl();
const pool = createDatabasePool(databaseUrl);
const prisma = createPrismaClient(pool);
const appOrigin = 'http://127.0.0.1:5173';
const jwtSecretBytes = Buffer.alloc(32, 23);
const password = 'admin users test password 123';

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

function assertUnauthorized(result) {
  const error = assertError(result, 401, 'UNAUTHENTICATED');
  assert.equal(result.headers.get('WWW-Authenticate'), 'SoundwaveSession realm="Soundwave"');
  assert.equal(result.headers.get('Cache-Control'), 'no-store');
  return error;
}

async function createAccount(emails, {
  username = 'Test Account',
  email = `${randomUUID()}@example.test`,
  rawPassword = password,
  role = 'listener',
  verified = true,
  deleted = false,
  avatarUrl = null,
  createdAt = null,
  createdAtOffsetSeconds = -3600,
} = {}) {
  emails.push(email);
  const passwordHash = await hashPassword(rawPassword);
  const { rows: [user] } = await pool.query(`
    INSERT INTO public.users (username, email, password_hash, role, avatar_url, created_at, email_verified_at, deleted_at)
    VALUES ($1, $2, $3, $4, $5,
      COALESCE($6::timestamptz, clock_timestamp() + ($7::integer * interval '1 second')),
      CASE WHEN $8::boolean THEN clock_timestamp() ELSE NULL END,
      CASE WHEN $9::boolean THEN clock_timestamp() ELSE NULL END)
    RETURNING id, username, email, role, avatar_url, created_at, email_verified_at, deleted_at
  `, [username, email, passwordHash, role, avatarUrl, createdAt, createdAtOffsetSeconds, verified, deleted]);
  return { ...user, rawPassword };
}

async function cleanupFixture({ emails = [], genreSlugs = [] } = {}) {
  if (emails.length) {
    await pool.query(`DELETE FROM public.playlist_tracks WHERE playlist_id IN (
      SELECT id FROM public.playlists WHERE user_id IN (
        SELECT id FROM public.users WHERE email = ANY($1)
      )
    ) OR track_id IN (
      SELECT id FROM public.tracks WHERE creator_id IN (
        SELECT id FROM public.users WHERE email = ANY($1)
      )
    )`, [emails]);
    await pool.query(`DELETE FROM public.playlists WHERE user_id IN (
      SELECT id FROM public.users WHERE email = ANY($1)
    )`, [emails]);
    await pool.query(`DELETE FROM public.listen_cooldowns WHERE track_id IN (
      SELECT id FROM public.tracks WHERE creator_id IN (
        SELECT id FROM public.users WHERE email = ANY($1)
      )
    ) OR user_id IN (SELECT id FROM public.users WHERE email = ANY($1))`, [emails]);
    await pool.query(`DELETE FROM public.tracks WHERE creator_id IN (
      SELECT id FROM public.users WHERE email = ANY($1)
    )`, [emails]);
    await pool.query(`DELETE FROM public.auth_sessions WHERE user_id IN (
      SELECT id FROM public.users WHERE email = ANY($1)
    )`, [emails]);
    await pool.query(`DELETE FROM public.otp_challenges WHERE user_id IN (
      SELECT id FROM public.users WHERE email = ANY($1)
    )`, [emails]);
    await pool.query(`DELETE FROM public.creator_applications WHERE user_id IN (
      SELECT id FROM public.users WHERE email = ANY($1)
    ) OR reviewed_by IN (SELECT id FROM public.users WHERE email = ANY($1))`, [emails]);
    await pool.query('DELETE FROM public.users WHERE email = ANY($1)', [emails]);
  }
  if (genreSlugs.length) {
    await pool.query('DELETE FROM public.genres WHERE slug = ANY($1)', [genreSlugs]);
  }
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
    let parsed;
    if (text.length > 0) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }
    return { status: response.status, headers: response.headers, body: parsed };
  }

  async function loginAs(account) {
    const login = await request('POST', '/auth/login', {
      origin: appOrigin,
      contentType: 'application/json',
      body: { email: account.email, password: account.rawPassword },
    });
    assert.equal(login.status, 200);
    const cookie = extractSessionCookiePair(login.headers);
    assert.ok(cookie);
    const csrf = await request('GET', '/auth/csrf', { cookie });
    assert.equal(csrf.status, 200);
    return { cookie, csrfToken: csrf.body.data.csrfToken, user: login.body.data };
  }

  return { app, request, loginAs };
}

async function startDatabaseProxy(targetUrl) {
  const target = new URL(targetUrl);
  const sockets = new Set();
  const proxy = createServer((client) => {
    const upstream = connect(Number(target.port || 5432), target.hostname);
    sockets.add(client);
    sockets.add(upstream);
    client.pipe(upstream);
    upstream.pipe(client);
    const drop = () => {
      client.destroy();
      upstream.destroy();
    };
    client.on('error', drop);
    upstream.on('error', drop);
    client.on('close', () => sockets.delete(client));
    upstream.on('close', () => sockets.delete(upstream));
  });
  proxy.listen(0, '127.0.0.1');
  await once(proxy, 'listening');
  const proxyUrl = new URL(targetUrl);
  proxyUrl.hostname = '127.0.0.1';
  proxyUrl.port = String(proxy.address().port);

  return {
    url: proxyUrl.toString(),
    async stop() {
      for (const socket of sockets) socket.destroy();
      await new Promise((resolve) => proxy.close(resolve));
    },
  };
}

test('API-22 and API-23 enforce DEC-017 middleware order, RBAC, and validation', async () => {
  const emails = [];
  const { app, request, loginAs } = await startApp();
  try {
    const admin = await createAccount(emails, { username: 'Admin Guard', role: 'admin' });
    const listener = await createAccount(emails, { username: 'Listener Guard', role: 'listener' });
    const creator = await createAccount(emails, { username: 'Creator Guard', role: 'creator' });

    const adminSession = await loginAs(admin);
    const listenerSession = await loginAs(listener);
    const creatorSession = await loginAs(creator);

    // Guest -> 401 with challenge and no-store
    assertUnauthorized(await request('GET', '/admin/users'));

    // Non-admin -> 403
    assertError(await request('GET', '/admin/users', { cookie: listenerSession.cookie }), 403, 'FORBIDDEN');
    assertError(await request('GET', '/admin/users', { cookie: creatorSession.cookie }), 403, 'FORBIDDEN');

    // DEC-017 write order: Origin -> Content-Type -> Session -> CSRF -> Role -> Validation
    // Missing Origin AND missing session -> 403 (Origin checked first)
    assertError(await request('PATCH', `/admin/users/${listener.id}/status`, {
      contentType: 'application/json',
      body: { action: 'ban' },
    }), 403, 'FORBIDDEN');

    // Origin: null -> 403
    assertError(await request('PATCH', `/admin/users/${listener.id}/status`, {
      origin: 'null',
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { action: 'ban' },
    }), 403, 'FORBIDDEN');

    // Valid Origin, wrong Content-Type, missing session -> 415
    assertError(await request('PATCH', `/admin/users/${listener.id}/status`, {
      origin: appOrigin,
      contentType: 'text/plain',
      raw: '{"action":"ban"}',
    }), 415, 'UNSUPPORTED_MEDIA_TYPE');

    // Valid Origin + Content-Type, missing session -> 401 with challenge
    assertUnauthorized(await request('PATCH', `/admin/users/${listener.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      body: { action: 'ban' },
    }));

    // Valid session, missing/wrong CSRF -> 403
    assertError(await request('PATCH', `/admin/users/${listener.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      body: { action: 'ban' },
    }), 403, 'FORBIDDEN');
    assertError(await request('PATCH', `/admin/users/${listener.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: 'wrong-csrf-token',
      body: { action: 'ban' },
    }), 403, 'FORBIDDEN');

    // Valid session + CSRF, non-admin role -> 403
    assertError(await request('PATCH', `/admin/users/${creator.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: { action: 'ban' },
    }), 403, 'FORBIDDEN');

    // Malformed JSON -> 400
    assertError(await request('PATCH', `/admin/users/${listener.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      raw: '{bad json',
    }), 400, 'VALIDATION_ERROR');

    // Payload > 128 KiB -> 413
    assertError(await request('PATCH', `/admin/users/${listener.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      raw: JSON.stringify({ action: 'ban', padding: 'x'.repeat(132 * 1024) }),
    }), 413, 'PAYLOAD_TOO_LARGE');

    // Empty PATCH body, unknown key, invalid action, invalid params.id, unexpected query -> 400 with fields
    const badPatch = await request('PATCH', '/admin/users/2147483648/status?extra=1', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { action: 'suspend', foo: 'bar' },
    });
    const badPatchErr = assertError(badPatch, 400, 'VALIDATION_ERROR');
    const badFields = new Set(badPatchErr.details.fields.map((f) => f.field));
    assert.ok(badFields.has('params.id'));
    assert.ok(badFields.has('query.extra'));
    assert.ok(badFields.has('body.action'));
    assert.ok(badFields.has('body.foo'));

    const emptyPatch = await request('PATCH', `/admin/users/${listener.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: {},
    });
    assertError(emptyPatch, 400, 'VALIDATION_ERROR');

    // Trailing slash works directly on both GET /admin/users/ and PATCH /admin/users/:id/status/
    const trailingList = await request('GET', '/admin/users/', { cookie: adminSession.cookie });
    assert.equal(trailingList.status, 200);
    assert.equal(trailingList.headers.get('Cache-Control'), 'no-store');

    const trailingPatch = await request('PATCH', `/admin/users/${listener.id}/status/`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { action: 'ban' },
    });
    assert.equal(trailingPatch.status, 200);
    assert.equal(trailingPatch.body.data.id, listener.id);
    assert.ok(trailingPatch.body.data.deletedAt);
  } finally {
    await app.close();
    await cleanupFixture({ emails });
  }
});

test('API-22 supports filtering, pagination, creator summaries, and BR-009 Vietnamese search', async () => {
  const emails = [];
  const { app, request, loginAs } = await startApp();
  try {
    const tag = randomUUID().slice(0, 8);
    const tiedTime = '2026-12-01T10:00:00.000Z';

    const admin = await createAccount(emails, {
      username: `Quản Trị ${tag}`,
      email: `admin.${tag}@example.test`,
      role: 'admin',
      createdAt: '2026-12-01T09:00:00.000Z',
    });
    const sonTung = await createAccount(emails, {
      username: 'Sơn   Tùng   M-TP',
      email: `sontung.${tag}@mtp.test`,
      role: 'creator',
      avatarUrl: '/uploads/images/custom-avatar.png',
      createdAt: tiedTime,
    });
    const dangUser = await createAccount(emails, {
      username: 'Đặng Hồng Đức',
      email: `dang_100%\\user.${tag}@example.test`,
      role: 'listener',
      verified: false,
      createdAt: tiedTime,
    });
    const bannedCreator = await createAccount(emails, {
      username: `Bị Khóa ${tag}`,
      email: `banned.${tag}@example.test`,
      role: 'creator',
      deleted: true,
      createdAt: '2026-12-01T11:00:00.000Z',
    });
    const pendingListener = await createAccount(emails, {
      username: `Chờ Duyệt ${tag}`,
      email: `pending.${tag}@example.test`,
      role: 'listener',
      createdAt: '2026-12-01T12:00:00.000Z',
    });

    // Seed creator applications for creatorStatus & channelName resolution
    await pool.query(`
      INSERT INTO public.creator_applications
        (user_id, submitted_channel_name, submitted_bio, activity_field, status, submitted_at, reviewed_by, reviewed_at, rejection_reason, channel_name, channel_bio)
      VALUES
        ($1, 'Old Submit Name', NULL, 'V-Pop', 'approved', '2026-12-01T10:05:00Z', $4, '2026-12-01T10:10:00Z', NULL, 'M-TP Official', 'Kênh chính thức'),
        ($2, 'Pending Channel', NULL, 'Podcast', 'pending', '2026-12-01T12:05:00Z', NULL, NULL, NULL, NULL, NULL),
        ($3, 'Rejected Channel', NULL, 'Indie', 'rejected', '2026-12-01T11:05:00Z', $4, '2026-12-01T11:10:00Z', 'Chưa đủ thông tin kênh', NULL, NULL)
    `, [sonTung.id, pendingListener.id, bannedCreator.id, admin.id]);

    const adminSession = await loginAs(admin);

    // Search by tag to isolate fixture accounts, check sorting created_at DESC, id DESC
    const listAll = await request('GET', `/admin/users?keyword=${encodeURIComponent(tag)}&limit=10`, {
      cookie: adminSession.cookie,
    });
    assert.equal(listAll.status, 200);
    assert.equal(listAll.body.success, true);
    assert.deepEqual(listAll.body.pagination, { page: 1, limit: 10, total: 5 });

    // Order: pendingListener (12:00), bannedCreator (11:00), dangUser (10:00, higher id), sonTung (10:00, lower id), admin (09:00)
    assert.deepEqual(
      listAll.body.data.map((item) => item.id),
      [pendingListener.id, bannedCreator.id, dangUser.id, sonTung.id, admin.id],
    );

    // Verify exact 10 fields and absence of passwordHash
    const sonTungItem = listAll.body.data.find((u) => u.id === sonTung.id);
    assert.deepEqual(Object.keys(sonTungItem).sort(), [
      'avatarUrl', 'channelName', 'createdAt', 'creatorStatus', 'deletedAt',
      'email', 'emailVerifiedAt', 'id', 'role', 'username',
    ]);
    assert.equal(sonTungItem.creatorStatus, 'approved');
    assert.equal(sonTungItem.channelName, 'M-TP Official');
    assert.equal(sonTungItem.avatarUrl, '/uploads/images/custom-avatar.png');
    assert.equal(sonTungItem.deletedAt, null);
    assert.ok(sonTungItem.emailVerifiedAt);

    const dangItem = listAll.body.data.find((u) => u.id === dangUser.id);
    assert.equal(dangItem.creatorStatus, 'none');
    assert.equal(dangItem.channelName, null);
    assert.equal(dangItem.avatarUrl, '/uploads/images/default-avatar.png');
    assert.equal(dangItem.emailVerifiedAt, null);

    const pendingItem = listAll.body.data.find((u) => u.id === pendingListener.id);
    assert.equal(pendingItem.creatorStatus, 'pending');
    assert.equal(pendingItem.channelName, null);

    const bannedItem = listAll.body.data.find((u) => u.id === bannedCreator.id);
    assert.equal(bannedItem.creatorStatus, 'rejected');
    assert.equal(bannedItem.channelName, null);
    assert.ok(bannedItem.deletedAt);

    // Filter role + status + pagination
    const activeCreators = await request('GET', `/admin/users?role=creator&status=active&keyword=${encodeURIComponent(tag)}`, {
      cookie: adminSession.cookie,
    });
    assert.equal(activeCreators.status, 200);
    assert.deepEqual(activeCreators.body.data.map((u) => u.id), [sonTung.id]);
    assert.equal(activeCreators.body.pagination.total, 1);

    const bannedUsers = await request('GET', `/admin/users?status=banned&keyword=${encodeURIComponent(tag)}`, {
      cookie: adminSession.cookie,
    });
    assert.equal(bannedUsers.status, 200);
    assert.deepEqual(bannedUsers.body.data.map((u) => u.id), [bannedCreator.id]);

    const page2 = await request('GET', `/admin/users?keyword=${encodeURIComponent(tag)}&page=2&limit=2`, {
      cookie: adminSession.cookie,
    });
    assert.equal(page2.status, 200);
    assert.deepEqual(page2.body.pagination, { page: 2, limit: 2, total: 5 });
    assert.deepEqual(page2.body.data.map((u) => u.id), [dangUser.id, sonTung.id]);

    // Vietnamese search normalization: no diacritics, reversed word order, cross-field email + username, NFD decomposed
    const searchNoAccent = await request(
      'GET',
      `/admin/users?keyword=${encodeURIComponent(`tung   son ${tag}`)}`,
      { cookie: adminSession.cookie },
    );
    assert.equal(searchNoAccent.status, 200);
    assert.deepEqual(searchNoAccent.body.data.map((u) => u.id), [sonTung.id]);

    // NFD decomposed Vietnamese input
    const nfdKeyword = 'Sơn Tùng'.normalize('NFD') + ` ${tag}`;
    const searchNfd = await request('GET', `/admin/users?keyword=${encodeURIComponent(nfdKeyword)}`, {
      cookie: adminSession.cookie,
    });
    assert.equal(searchNfd.status, 200);
    assert.deepEqual(searchNfd.body.data.map((u) => u.id), [sonTung.id]);

    // đ/Đ -> d and literal %, _, \ escaping
    const searchDang = await request(
      'GET',
      `/admin/users?keyword=${encodeURIComponent(`duc dang 100%\\user ${tag}`)}`,
      { cookie: adminSession.cookie },
    );
    assert.equal(searchDang.status, 200);
    assert.deepEqual(searchDang.body.data.map((u) => u.id), [dangUser.id]);

    // Literal % does not match arbitrary users
    const searchPercentOnly = await request(
      'GET',
      `/admin/users?keyword=${encodeURIComponent(`% ${tag}`)}`,
      { cookie: adminSession.cookie },
    );
    assert.equal(searchPercentOnly.status, 200);
    assert.deepEqual(searchPercentOnly.body.data.map((u) => u.id), [dangUser.id]);

    // Keyword boundaries: 100 non-BMP Unicode code points OK, 101 -> 400; 10 words OK, 11 words -> 400
    const emoji100 = '🎵'.repeat(100);
    const emoji101 = '🎵'.repeat(101);
    assert.equal((await request('GET', `/admin/users?keyword=${encodeURIComponent(emoji100)}`, {
      cookie: adminSession.cookie,
    })).status, 200);
    assertError(await request('GET', `/admin/users?keyword=${encodeURIComponent(emoji101)}`, {
      cookie: adminSession.cookie,
    }), 400, 'VALIDATION_ERROR');

    const tenWords = 'a b c d e f g h i j';
    const elevenWords = 'a b c d e f g h i j k';
    assert.equal((await request('GET', `/admin/users?keyword=${encodeURIComponent(tenWords)}`, {
      cookie: adminSession.cookie,
    })).status, 200);
    assertError(await request('GET', `/admin/users?keyword=${encodeURIComponent(elevenWords)}`, {
      cookie: adminSession.cookie,
    }), 400, 'VALIDATION_ERROR');

    // Invalid query params: unknown, repeated, invalid enums, out-of-range pagination
    const badQuery = await request(
      'GET',
      '/admin/users?role=superadmin&status=deleted&page=0&limit=101&role=admin&unknown=1',
      { cookie: adminSession.cookie },
    );
    const badQueryErr = assertError(badQuery, 400, 'VALIDATION_ERROR');
    const badQueryFields = new Set(badQueryErr.details.fields.map((f) => f.field));
    assert.ok(badQueryFields.has('query.role'));
    assert.ok(badQueryFields.has('query.status'));
    assert.ok(badQueryFields.has('query.page'));
    assert.ok(badQueryFields.has('query.limit'));
    assert.ok(badQueryFields.has('query.unknown'));
  } finally {
    await app.close();
    await cleanupFixture({ emails });
  }
});

test('API-23 enforces admin protection, revokes all sessions on ban, and is idempotent (TC-05 & TC-15)', async () => {
  const emails = [];
  const { app, request, loginAs } = await startApp();
  try {
    const admin1 = await createAccount(emails, { username: 'Admin One', role: 'admin' });
    const target = await createAccount(emails, { username: 'Target Listener', role: 'listener' });
    const admin2 = await createAccount(emails, { username: 'Admin Two', role: 'admin' });

    const admin1Session = await loginAs(admin1);
    const admin2Session = await loginAs(admin2);

    // Target opens 2 independent sessions
    const targetSession1 = await loginAs(target);
    const targetSession2 = await loginAs(target);
    assert.equal((await request('GET', '/auth/me', { cookie: targetSession1.cookie })).status, 200);
    assert.equal((await request('GET', '/auth/me', { cookie: targetSession2.cookie })).status, 200);

    // Cannot ban/unban self or another admin -> 403
    assertError(await request('PATCH', `/admin/users/${admin1.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: admin1Session.cookie,
      csrfToken: admin1Session.csrfToken,
      body: { action: 'ban' },
    }), 403, 'FORBIDDEN');
    assertError(await request('PATCH', `/admin/users/${admin2.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: admin1Session.cookie,
      csrfToken: admin1Session.csrfToken,
      body: { action: 'ban' },
    }), 403, 'FORBIDDEN');
    assertError(await request('PATCH', `/admin/users/${admin2.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: admin1Session.cookie,
      csrfToken: admin1Session.csrfToken,
      body: { action: 'unban' },
    }), 403, 'FORBIDDEN');

    // Non-existent user -> 404
    assertError(await request('PATCH', '/admin/users/2147483640/status', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: admin1Session.cookie,
      csrfToken: admin1Session.csrfToken,
      body: { action: 'ban' },
    }), 404, 'NOT_FOUND');

    // Ban target -> 200, revokes BOTH sessions immediately
    const ban1 = await request('PATCH', `/admin/users/${target.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: admin1Session.cookie,
      csrfToken: admin1Session.csrfToken,
      body: { action: 'ban' },
    });
    assert.equal(ban1.status, 200);
    assert.equal(ban1.body.success, true);
    assert.equal(ban1.body.data.id, target.id);
    assert.ok(ban1.body.data.deletedAt);
    const firstDeletedAt = ban1.body.data.deletedAt;

    // Both old sessions rejected immediately, login rejected
    assertUnauthorized(await request('GET', '/auth/me', { cookie: targetSession1.cookie }));
    assertUnauthorized(await request('GET', '/auth/me', { cookie: targetSession2.cookie }));
    assertUnauthorized(await request('POST', '/auth/login', {
      origin: appOrigin,
      contentType: 'application/json',
      body: { email: target.email, password: target.rawPassword },
    }));

    // Repeat ban preserves original deletedAt and revokes any stray session
    await pool.query(`
      INSERT INTO public.auth_sessions (id, user_id, csrf_token, created_at, expires_at)
      VALUES ($1::uuid, $2, $3, clock_timestamp(), clock_timestamp() + interval '1 day')
    `, [randomUUID(), target.id, Buffer.alloc(32, 9)]);

    const ban2 = await request('PATCH', `/admin/users/${target.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: admin1Session.cookie,
      csrfToken: admin1Session.csrfToken,
      body: { action: 'ban' },
    });
    assert.equal(ban2.status, 200);
    assert.equal(ban2.body.data.deletedAt, firstDeletedAt);
    const { rows: [activeAfterBan2] } = await pool.query(
      'SELECT COUNT(*)::integer AS count FROM public.auth_sessions WHERE user_id = $1 AND revoked_at IS NULL',
      [target.id],
    );
    assert.equal(activeAfterBan2.count, 0);

    // Unban -> 200 with deletedAt: null; old sessions remain revoked; fresh login succeeds
    const unban1 = await request('PATCH', `/admin/users/${target.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: admin2Session.cookie,
      csrfToken: admin2Session.csrfToken,
      body: { action: 'unban' },
    });
    assert.equal(unban1.status, 200);
    assert.deepEqual(unban1.body.data, { id: target.id, deletedAt: null });

    assertUnauthorized(await request('GET', '/auth/me', { cookie: targetSession1.cookie }));
    assertUnauthorized(await request('GET', '/auth/me', { cookie: targetSession2.cookie }));
    const freshSession = await loginAs(target);
    assert.equal((await request('GET', '/auth/me', { cookie: freshSession.cookie })).status, 200);

    // Repeat unban -> 200 with deletedAt: null and keeps active session untouched
    const unban2 = await request('PATCH', `/admin/users/${target.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: admin1Session.cookie,
      csrfToken: admin1Session.csrfToken,
      body: { action: 'unban' },
    });
    assert.equal(unban2.status, 200);
    assert.deepEqual(unban2.body.data, { id: target.id, deletedAt: null });
    assert.equal((await request('GET', '/auth/me', { cookie: freshSession.cookie })).status, 200);

    // Concurrent updates from admin1 (< target) and admin2 (> target) do not deadlock
    const [concurrentA, concurrentB] = await Promise.all([
      request('PATCH', `/admin/users/${target.id}/status`, {
        origin: appOrigin,
        contentType: 'application/json',
        cookie: admin1Session.cookie,
        csrfToken: admin1Session.csrfToken,
        body: { action: 'ban' },
      }),
      request('PATCH', `/admin/users/${target.id}/status`, {
        origin: appOrigin,
        contentType: 'application/json',
        cookie: admin2Session.cookie,
        csrfToken: admin2Session.csrfToken,
        body: { action: 'ban' },
      }),
    ]);
    assert.equal(concurrentA.status, 200);
    assert.equal(concurrentB.status, 200);
    assert.equal(concurrentA.body.data.deletedAt, concurrentB.body.data.deletedAt);
  } finally {
    await app.close();
    await cleanupFixture({ emails });
  }
});

test('API-23 synchronizes affected playlist_tracks atomically and honors advisory locks (DEC-022)', async () => {
  const emails = [];
  const genreSlugs = [];
  const { app, request, loginAs } = await startApp();
  try {
    const admin = await createAccount(emails, { username: 'Admin Sync', role: 'admin' });
    const targetCreator = await createAccount(emails, { username: 'Target Creator', role: 'creator' });
    const otherCreator = await createAccount(emails, { username: 'Other Creator', role: 'creator' });
    const listener = await createAccount(emails, { username: 'Playlist Owner', role: 'listener' });

    const slug = `pop-${randomUUID().slice(0, 8)}`;
    genreSlugs.push(slug);
    const { rows: [genre] } = await pool.query(
      'INSERT INTO public.genres (name, slug) VALUES ($1, $2) RETURNING id',
      [`Genre ${slug}`, slug],
    );

    const insertTrack = async (creatorId, title, deleted = false) => {
      const { rows: [track] } = await pool.query(`
        INSERT INTO public.tracks
          (title, artist_name, genre_id, creator_id, track_type, duration, audio_file_path, search_text, deleted_at)
        VALUES ($1, 'Artist', $2, $3, 'music', 180, $4, $5, CASE WHEN $6::boolean THEN clock_timestamp() ELSE NULL END)
        RETURNING id, deleted_at
      `, [title, genre.id, creatorId, `/tmp/${randomUUID()}.mp3`, title.toLowerCase(), deleted]);
      return track;
    };

    const otherActive1 = await insertTrack(otherCreator.id, 'Other Active 1');
    const targetActive1 = await insertTrack(targetCreator.id, 'Target Active 1');
    const targetActive2 = await insertTrack(targetCreator.id, 'Target Active 2');
    const otherActive2 = await insertTrack(otherCreator.id, 'Other Active 2');
    const targetSoftDeleted = await insertTrack(targetCreator.id, 'Target Deleted', true);
    const otherSoftDeleted = await insertTrack(otherCreator.id, 'Other Deleted', true);

    const { rows: [activePlaylist] } = await pool.query(
      'INSERT INTO public.playlists (user_id, title) VALUES ($1, $2) RETURNING id',
      [listener.id, 'Active Playlist'],
    );
    const { rows: [deletedPlaylist] } = await pool.query(
      'INSERT INTO public.playlists (user_id, title, deleted_at) VALUES ($1, $2, clock_timestamp()) RETURNING id',
      [listener.id, 'Deleted Playlist'],
    );

    // Initial order in activePlaylist:
    // 1: otherActive1, 2: targetActive1, 3: otherActive2, 4: targetActive2, 5: targetSoftDeleted, 6: otherSoftDeleted
    const initialActiveLinks = [
      [activePlaylist.id, otherActive1.id, 1],
      [activePlaylist.id, targetActive1.id, 2],
      [activePlaylist.id, otherActive2.id, 3],
      [activePlaylist.id, targetActive2.id, 4],
      [activePlaylist.id, targetSoftDeleted.id, 5],
      [activePlaylist.id, otherSoftDeleted.id, 6],
    ];
    for (const [playlistId, trackId, sortOrder] of initialActiveLinks) {
      await pool.query(
        'INSERT INTO public.playlist_tracks (playlist_id, track_id, sort_order) VALUES ($1, $2, $3)',
        [playlistId, trackId, sortOrder],
      );
    }

    // Deleted playlist must NEVER be modified
    await pool.query(
      'INSERT INTO public.playlist_tracks (playlist_id, track_id, sort_order) VALUES ($1, $2, 1), ($1, $3, 2)',
      [deletedPlaylist.id, targetActive1.id, otherActive1.id],
    );

    const readOrder = async (playlistId) => {
      const { rows } = await pool.query(
        'SELECT track_id AS "trackId", sort_order AS "sortOrder" FROM public.playlist_tracks WHERE playlist_id = $1 ORDER BY sort_order ASC',
        [playlistId],
      );
      return rows;
    };

    const adminSession = await loginAs(admin);

    // Hold shared playlist visibility advisory lock in another transaction to verify API-23 waits for exclusive lock
    let releaseSharedLock;
    const sharedLocked = new Promise((resolve) => {
      releaseSharedLock = resolve;
    });
    let sharedAcquired;
    const sharedReady = new Promise((resolve) => {
      sharedAcquired = resolve;
    });

    const sharedTx = withTransaction(prisma, async (tx) => {
      await acquirePlaylistVisibilityLock(tx, 'shared');
      sharedAcquired();
      await sharedLocked;
    });
    await sharedReady;

    let banResolved = false;
    const banPromise = request('PATCH', `/admin/users/${targetCreator.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { action: 'ban' },
    }).then((res) => {
      banResolved = true;
      return res;
    });

    await new Promise((resolve) => setTimeout(resolve, 120));
    assert.equal(banResolved, false, 'API-23 must wait for exclusive playlist visibility advisory lock');
    releaseSharedLock();
    await sharedTx;

    const banRes = await banPromise;
    assert.equal(banRes.status, 200);

    // Tracks' own deleted_at must NOT be changed when creator is banned
    const { rows: targetTracksAfterBan } = await pool.query(
      'SELECT id, deleted_at FROM public.tracks WHERE id = ANY($1::integer[]) ORDER BY id ASC',
      [[targetActive1.id, targetActive2.id, targetSoftDeleted.id]],
    );
    assert.equal(targetTracksAfterBan.find((t) => t.id === targetActive1.id).deleted_at, null);
    assert.equal(targetTracksAfterBan.find((t) => t.id === targetActive2.id).deleted_at, null);
    assert.ok(targetTracksAfterBan.find((t) => t.id === targetSoftDeleted.id).deleted_at);

    // Active playlist moves targetActive1 & targetActive2 to hidden group after already-hidden tracks
    assert.deepEqual(await readOrder(activePlaylist.id), [
      { trackId: otherActive1.id, sortOrder: 1 },
      { trackId: otherActive2.id, sortOrder: 2 },
      { trackId: targetSoftDeleted.id, sortOrder: 3 },
      { trackId: otherSoftDeleted.id, sortOrder: 4 },
      { trackId: targetActive1.id, sortOrder: 5 },
      { trackId: targetActive2.id, sortOrder: 6 },
    ]);

    // Deleted playlist remains untouched
    assert.deepEqual(await readOrder(deletedPlaylist.id), [
      { trackId: targetActive1.id, sortOrder: 1 },
      { trackId: otherActive1.id, sortOrder: 2 },
    ]);

    // Repeat ban does NOT change playlist order
    const repeatBanRes = await request('PATCH', `/admin/users/${targetCreator.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { action: 'ban' },
    });
    assert.equal(repeatBanRes.status, 200);
    assert.deepEqual(await readOrder(activePlaylist.id), [
      { trackId: otherActive1.id, sortOrder: 1 },
      { trackId: otherActive2.id, sortOrder: 2 },
      { trackId: targetSoftDeleted.id, sortOrder: 3 },
      { trackId: otherSoftDeleted.id, sortOrder: 4 },
      { trackId: targetActive1.id, sortOrder: 5 },
      { trackId: targetActive2.id, sortOrder: 6 },
    ]);

    // Unban places targetActive1 & targetActive2 at the END of the visible group, BEFORE still-hidden tracks
    const unbanRes = await request('PATCH', `/admin/users/${targetCreator.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { action: 'unban' },
    });
    assert.equal(unbanRes.status, 200);
    assert.deepEqual(await readOrder(activePlaylist.id), [
      { trackId: otherActive1.id, sortOrder: 1 },
      { trackId: otherActive2.id, sortOrder: 2 },
      { trackId: targetActive1.id, sortOrder: 3 },
      { trackId: targetActive2.id, sortOrder: 4 },
      { trackId: targetSoftDeleted.id, sortOrder: 5 },
      { trackId: otherSoftDeleted.id, sortOrder: 6 },
    ]);

    // Individually soft-deleted track stays soft-deleted after unban
    const { rows: [softDeletedCheck] } = await pool.query(
      'SELECT deleted_at FROM public.tracks WHERE id = $1',
      [targetSoftDeleted.id],
    );
    assert.ok(softDeletedCheck.deleted_at);

    // Repeat unban keeps playlist order identical
    const repeatUnbanRes = await request('PATCH', `/admin/users/${targetCreator.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { action: 'unban' },
    });
    assert.equal(repeatUnbanRes.status, 200);
    assert.deepEqual(await readOrder(activePlaylist.id), [
      { trackId: otherActive1.id, sortOrder: 1 },
      { trackId: otherActive2.id, sortOrder: 2 },
      { trackId: targetActive1.id, sortOrder: 3 },
      { trackId: targetActive2.id, sortOrder: 4 },
      { trackId: targetSoftDeleted.id, sortOrder: 5 },
      { trackId: otherSoftDeleted.id, sortOrder: 6 },
    ]);
  } finally {
    await app.close();
    await cleanupFixture({ emails, genreSlugs });
  }
});

test('API-23 rolls back atomically on failure and returns 503 when PostgreSQL is unavailable', async () => {
  const emails = [];
  try {
    const admin = await createAccount(emails, { username: 'Admin Rollback', role: 'admin' });
    const target = await createAccount(emails, { username: 'Target Rollback', role: 'creator' });

    // Create an active session for target
    await pool.query(`
      INSERT INTO public.auth_sessions (id, user_id, csrf_token, created_at, expires_at)
      VALUES ($1::uuid, $2, $3, clock_timestamp(), clock_timestamp() + interval '1 day')
    `, [randomUUID(), target.id, Buffer.alloc(32, 5)]);

    const users = createUsersRepository(prisma);
    const sessions = createSessionsRepository(prisma);
    const service = createAdminUsersService({
      users,
      sessions,
      lockAccountsByIds: async (tx, ids) => {
        const map = new Map();
        for (const id of [...new Set(ids)].sort((a, b) => a - b)) {
          const row = await users.lockAccountById(tx, id);
          if (row) map.set(row.id, row);
        }
        return map;
      },
      syncPlaylistVisibilityForCreator: async () => {
        throw new Error('Injected playlist sync failure');
      },
      withTransaction: (run) => withTransaction(prisma, run),
      databaseNow,
    });

    await assert.rejects(
      () => service.updateUserStatus({ adminUserId: admin.id, targetUserId: target.id, action: 'ban' }),
      /Injected playlist sync failure/,
    );

    // Verify both users.deleted_at and auth_sessions.revoked_at rolled back
    const { rows: [userRow] } = await pool.query('SELECT deleted_at FROM public.users WHERE id = $1', [target.id]);
    assert.equal(userRow.deleted_at, null);
    const { rows: [sessionRow] } = await pool.query(
      'SELECT COUNT(*)::integer AS count FROM public.auth_sessions WHERE user_id = $1 AND revoked_at IS NULL',
      [target.id],
    );
    assert.equal(sessionRow.count, 1);

    // Test 503 SERVICE_UNAVAILABLE via TCP proxy drop
    const proxy = await startDatabaseProxy(databaseUrl);
    const { app, request, loginAs } = await startApp({ DATABASE_URL: proxy.url });
    try {
      const adminSession = await loginAs(admin);
      await proxy.stop();

      assertError(await request('GET', '/admin/users', { cookie: adminSession.cookie }), 503, 'SERVICE_UNAVAILABLE');
      assertError(await request('PATCH', `/admin/users/${target.id}/status`, {
        origin: appOrigin,
        contentType: 'application/json',
        cookie: adminSession.cookie,
        csrfToken: adminSession.csrfToken,
        body: { action: 'ban' },
      }), 503, 'SERVICE_UNAVAILABLE');
    } finally {
      await app.close();
    }
  } finally {
    await cleanupFixture({ emails });
  }
});
