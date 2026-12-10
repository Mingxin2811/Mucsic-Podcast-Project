import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { connect, createServer } from 'node:net';
import { after, before, test } from 'node:test';
import { decodeJwt, decodeProtectedHeader, SignJWT } from 'jose';
import { migrateDatabase } from '../scripts/migrations.js';
import { startServer } from '../src/app.js';
import { createDatabasePool, createPrismaClient } from '../src/config/database.js';
import { readServerConfig, readTestDatabaseUrl } from '../src/config/env.js';
import { hashPassword } from '../src/modules/auth/infrastructure/password.js';

const databaseUrl = readTestDatabaseUrl();
const pool = createDatabasePool(databaseUrl);
const prisma = createPrismaClient(pool);
const appOrigin = 'http://127.0.0.1:5173';
const jwtSecretBytes = Buffer.alloc(32, 11);
const alternateJwtSecretBytes = Buffer.alloc(32, 13);
const password = '  session test password  ';
const replacementPassword = 'new session test password';

before(() => migrateDatabase(databaseUrl));
after(async () => {
  try {
    await prisma.$disconnect();
  } finally {
    await pool.end();
  }
});

function extractSessionCookie(headers) {
  const cookies = headers.getSetCookie?.() ?? [];
  const header = cookies.find((value) => value.startsWith('soundwave_session='));
  if (!header) return undefined;
  const [pair, ...attributes] = header.split(';').map((part) => part.trim());
  const value = pair.slice('soundwave_session='.length);
  return { raw: header, value, pair, attributes };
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
  username = 'Wave Listener',
  email = `${randomUUID()}@example.test`,
  rawPassword = password,
  role = 'listener',
  verified = true,
  deleted = false,
  avatarUrl = null,
} = {}) {
  emails.push(email);
  const passwordHash = await hashPassword(rawPassword);
  const { rows: [user] } = await pool.query(`
    INSERT INTO public.users (username, email, password_hash, role, email_verified_at, deleted_at, avatar_url)
    VALUES ($1, $2, $3, $4,
      CASE WHEN $5::boolean THEN clock_timestamp() ELSE NULL END,
      CASE WHEN $6::boolean THEN clock_timestamp() ELSE NULL END,
      $7)
    RETURNING id, username, email, role, avatar_url, created_at, email_verified_at, deleted_at
  `, [username, email, passwordHash, role, verified, deleted, avatarUrl]);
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
  const baseUrl = `http://127.0.0.1:${app.server.address().port}/api/auth`;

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

    const response = await fetch(`${baseUrl}/${path}`, init);
    const text = await response.text();
    let parsed;
    if (text.length > 0) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }
    return { status: response.status, headers: response.headers, body: parsed, text };
  }

  return {
    app,
    request,
    login(payload, options = {}) {
      return request('POST', options.path ?? 'login', {
        origin: appOrigin, contentType: 'application/json', body: payload, ...options,
      });
    },
    logout(options = {}) {
      return request('POST', options.path ?? 'logout', { origin: appOrigin, ...options });
    },
    me(options = {}) {
      return request('GET', options.path ?? 'me', options);
    },
    csrf(options = {}) {
      return request('GET', options.path ?? 'csrf', options);
    },
  };
}

async function fixture(t, environment = {}) {
  const emails = [];
  let active = await startApp(environment);
  t.after(async () => {
    try {
      await active.app.close();
    } finally {
      await cleanupAccounts(emails);
    }
  });

  return {
    emails,
    createAccount(options) {
      return createAccount(emails, options);
    },
    get current() {
      return active;
    },
    async restart(nextEnvironment = environment) {
      await active.app.close();
      active = await startApp(nextEnvironment);
      return active;
    },
    login(payload, options) { return active.login(payload, options); },
    logout(options) { return active.logout(options); },
    me(options) { return active.me(options); },
    csrf(options) { return active.csrf(options); },
    request(method, path, options) { return active.request(method, path, options); },
  };
}

async function getSessions(userId) {
  const { rows } = await pool.query(`
    SELECT id, user_id, csrf_token, created_at, expires_at, revoked_at
    FROM public.auth_sessions WHERE user_id = $1 ORDER BY created_at ASC, id ASC
  `, [userId]);
  return rows;
}

test('TC-03 issues HS256 cookie sessions, independent logins, /me and stable 32-byte CSRF tokens', async (t) => {
  const f = await fixture(t);
  const user = await f.createAccount({ username: 'Wave User' });

  const first = await f.login({ email: `  ${user.email.toUpperCase()}  `, password }, { path: 'login/' });
  assert.equal(first.status, 200);
  assert.equal(first.body.success, true);
  assert.equal(first.body.token, undefined);
  assert.equal(first.body.data.token, undefined);
  assert.deepEqual(first.body.data, {
    id: user.id,
    username: 'Wave User',
    email: user.email,
    role: 'listener',
    creatorStatus: 'none',
    channelName: null,
    bio: null,
    avatarUrl: '/uploads/images/default-avatar.png',
    createdAt: user.created_at.toISOString(),
  });

  const firstCookie = extractSessionCookie(first.headers);
  assert.ok(firstCookie?.value);
  const lowerAttrs = firstCookie.attributes.map((attr) => attr.toLowerCase());
  assert.ok(lowerAttrs.includes('httponly'));
  assert.ok(lowerAttrs.includes('path=/'));
  assert.ok(lowerAttrs.includes('samesite=lax'));
  assert.ok(!lowerAttrs.includes('secure'));
  assert.ok(!lowerAttrs.some((attr) => attr.startsWith('domain=')));

  const header = decodeProtectedHeader(firstCookie.value);
  assert.equal(header.alg, 'HS256');
  const claims = decodeJwt(firstCookie.value);
  assert.equal(claims.sub, String(user.id));
  assert.equal(claims.iss, 'soundwave-api');
  assert.equal(claims.aud, 'soundwave-web');
  assert.equal(claims.exp - claims.iat, 24 * 60 * 60);
  assert.equal(claims.email, undefined);
  assert.equal(claims.role, undefined);

  const second = await f.login({ email: user.email, password });
  assert.equal(second.status, 200);
  const secondCookie = extractSessionCookie(second.headers);
  assert.ok(secondCookie?.value && secondCookie.value !== firstCookie.value);

  const sessions = await getSessions(user.id);
  assert.equal(sessions.length, 2);
  assert.notEqual(sessions[0].id, sessions[1].id);
  assert.equal(sessions[0].expires_at - sessions[0].created_at, 24 * 60 * 60 * 1000);
  assert.equal(sessions[0].csrf_token.length, 32);
  assert.equal(sessions[0].revoked_at, null);
  assert.ok(!sessions[0].csrf_token.equals(sessions[1].csrf_token));

  const me = await f.me({ cookie: firstCookie.pair });
  assert.equal(me.status, 200);
  assert.deepEqual(me.body, first.body);

  const csrf1 = await f.csrf({ cookie: firstCookie.pair });
  const csrf2 = await f.csrf({ cookie: firstCookie.pair });
  assert.equal(csrf1.status, 200);
  assert.equal(csrf1.headers.get('Cache-Control'), 'no-store');
  assert.equal(csrf1.body.success, true);
  assert.equal(csrf1.body.data.csrfToken, csrf2.body.data.csrfToken);
  const decodedCsrf = Buffer.from(csrf1.body.data.csrfToken, 'base64url');
  assert.equal(decodedCsrf.length, 32);
  assert.equal(decodedCsrf.toString('base64url'), csrf1.body.data.csrfToken);

  const otherCsrf = await f.csrf({ cookie: secondCookie.pair });
  assert.equal(otherCsrf.status, 200);
  assert.notEqual(otherCsrf.body.data.csrfToken, csrf1.body.data.csrfToken);
});

test('TC-03 uses identical 401 errors for failed login states and validates login HTTP inputs', async (t) => {
  const f = await fixture(t);
  const active = await f.createAccount();
  const unverified = await f.createAccount({ verified: false });
  const locked = await f.createAccount({ deleted: true });

  const failures = [
    await f.login({ email: active.email, password: password.trim() }),
    await f.login({ email: active.email, password: 'short' }),
    await f.login({ email: `${randomUUID()}@example.test`, password }),
    await f.login({ email: unverified.email, password }),
    await f.login({ email: locked.email, password }),
  ];

  const [reference] = failures;
  for (const result of failures) {
    assertUnauthorized(result);
    assert.deepEqual(result.body, reference.body);
    assert.equal(extractSessionCookie(result.headers), undefined);
  }

  for (const origin of [false, 'null', 'http://127.0.0.1:5174']) {
    const forbidden = await f.login({ email: active.email, password }, {
      origin, contentType: 'text/plain', raw: '{',
    });
    assertError(forbidden, 403, 'FORBIDDEN');
  }
  assertError(await f.login({ email: active.email, password }, { contentType: 'text/plain' }),
    415, 'UNSUPPORTED_MEDIA_TYPE');
  assertError(await f.login(undefined, { raw: '{' }), 400, 'VALIDATION_ERROR');
  assertError(await f.login({ email: active.email, password: 'x'.repeat(128 * 1024) }),
    413, 'PAYLOAD_TOO_LARGE');

  const invalidFields = assertError(await f.login({ email: 'bad', password: '', extra: true }),
    400, 'VALIDATION_ERROR').details.fields;
  assert.deepEqual(invalidFields.map(({ field }) => field).sort(),
    ['body.email', 'body.extra', 'body.password']);
  const queryError = assertError(await f.login({ email: active.email, password }, { path: 'login?foo=1' }),
    400, 'VALIDATION_ERROR');
  assert.equal(queryError.details.fields[0].field, 'query.foo');
});

test('TC-03 aligns login and /me user shape across none, pending, rejected, approved Creator and Admin', async (t) => {
  const f = await fixture(t);
  const admin = await f.createAccount({ role: 'admin', username: 'Admin One', avatarUrl: '/uploads/images/admin.png' });
  const pendingUser = await f.createAccount({ username: 'Pending User' });
  const rejectedUser = await f.createAccount({ username: 'Rejected User' });
  const approvedUser = await f.createAccount({ role: 'creator', username: 'Approved Creator' });

  await pool.query(`
    INSERT INTO public.creator_applications (user_id, submitted_channel_name, submitted_bio, activity_field, status)
    VALUES ($1, 'Pending Channel', 'Pending bio', 'Music', 'pending')
  `, [pendingUser.id]);

  await pool.query(`
    INSERT INTO public.creator_applications (
      user_id, submitted_channel_name, submitted_bio, activity_field, status,
      reviewed_by, reviewed_at, rejection_reason
    ) VALUES ($1, 'Rejected Channel', 'Rejected bio', 'Podcast', 'rejected', $2, now(), 'Incomplete profile')
  `, [rejectedUser.id, admin.id]);

  await pool.query(`
    INSERT INTO public.creator_applications (
      user_id, submitted_channel_name, submitted_bio, activity_field, status,
      submitted_at, reviewed_by, reviewed_at, rejection_reason
    ) VALUES ($1, 'Old Channel', 'Old bio', 'Music', 'rejected',
      now() - INTERVAL '2 days', $2, now() - INTERVAL '1 day', 'Try again')
  `, [approvedUser.id, admin.id]);

  await pool.query(`
    INSERT INTO public.creator_applications (
      user_id, submitted_channel_name, submitted_bio, activity_field, status,
      submitted_at, reviewed_by, reviewed_at, channel_name, channel_bio
    ) VALUES ($1, 'Submitted Name', 'Submitted bio', 'Music', 'approved',
      now() - INTERVAL '1 hour', $2, now(), 'Live Channel Name', 'Live bio')
  `, [approvedUser.id, admin.id]);

  const cases = [
    {
      account: admin,
      expected: {
        role: 'admin', creatorStatus: 'none', channelName: null, bio: null, avatarUrl: '/uploads/images/admin.png',
      },
    },
    {
      account: pendingUser,
      expected: {
        role: 'listener', creatorStatus: 'pending', channelName: null, bio: null,
        avatarUrl: '/uploads/images/default-avatar.png',
      },
    },
    {
      account: rejectedUser,
      expected: {
        role: 'listener', creatorStatus: 'rejected', channelName: null, bio: null,
        avatarUrl: '/uploads/images/default-avatar.png',
      },
    },
    {
      account: approvedUser,
      expected: {
        role: 'creator', creatorStatus: 'approved', channelName: 'Live Channel Name', bio: 'Live bio',
        avatarUrl: '/uploads/images/default-avatar.png',
      },
    },
  ];

  for (const { account, expected } of cases) {
    const loggedIn = await f.login({ email: account.email, password });
    assert.equal(loggedIn.status, 200);
    const cookie = extractSessionCookie(loggedIn.headers);
    const me = await f.me({ cookie: cookie.pair });
    assert.equal(me.status, 200);
    assert.deepEqual(me.body, loggedIn.body);
    assert.deepEqual(loggedIn.body.data, {
      id: account.id,
      username: account.username,
      email: account.email,
      createdAt: account.created_at.toISOString(),
      ...expected,
    });
  }

  await pool.query(`
    UPDATE public.creator_applications SET channel_bio = NULL
    WHERE user_id = $1 AND status = 'approved'
  `, [approvedUser.id]);
  const loggedInNullBio = await f.login({ email: approvedUser.email, password });
  assert.equal(loggedInNullBio.body.data.bio, null);
});

test('TC-05 enforces write-check order, CSRF, no-body logout and single-session revocation', async (t) => {
  const f = await fixture(t);
  const user = await f.createAccount();
  const login1 = await f.login({ email: user.email, password });
  const login2 = await f.login({ email: user.email, password });
  const cookie1 = extractSessionCookie(login1.headers);
  const cookie2 = extractSessionCookie(login2.headers);
  const csrf1 = (await f.csrf({ cookie: cookie1.pair })).body.data.csrfToken;

  // Missing both Origin and session -> Origin checked first -> 403
  assertError(await f.logout({ origin: false }), 403, 'FORBIDDEN');
  assertError(await f.logout({ origin: 'null', cookie: cookie1.pair, csrfToken: csrf1 }), 403, 'FORBIDDEN');
  assertError(await f.logout({ origin: 'http://127.0.0.1:5174', cookie: cookie1.pair, csrfToken: csrf1 }),
    403, 'FORBIDDEN');

  // Valid Origin + missing session -> 401 + challenge + no-store
  assertUnauthorized(await f.logout({ origin: appOrigin }));

  // Valid Origin + valid session + missing/invalid CSRF -> 403
  assertError(await f.logout({ cookie: cookie1.pair }), 403, 'FORBIDDEN');
  assertError(await f.logout({ cookie: cookie1.pair, csrfToken: 'invalid-token' }), 403, 'FORBIDDEN');
  assertError(await f.logout({ cookie: cookie1.pair, csrfToken: Buffer.alloc(32, 1).toString('base64url') }),
    403, 'FORBIDDEN');

  // Unknown query params rejected with 400
  assertError(await f.me({ path: 'me?x=1', cookie: cookie1.pair }), 400, 'VALIDATION_ERROR');
  assertError(await f.csrf({ path: 'csrf?x=1', cookie: cookie1.pair }), 400, 'VALIDATION_ERROR');
  assertError(await f.logout({ path: 'logout?x=1', cookie: cookie1.pair, csrfToken: csrf1 }),
    400, 'VALIDATION_ERROR');

  // Valid logout without body and without Content-Type -> 204 empty body + clears cookie
  const loggedOut = await f.logout({ cookie: cookie1.pair, csrfToken: csrf1, contentType: false });
  assert.equal(loggedOut.status, 204);
  assert.equal(loggedOut.text, '');
  const clearedCookie = extractSessionCookie(loggedOut.headers);
  assert.ok(clearedCookie);
  assert.equal(clearedCookie.value, '');
  const clearedAttrs = clearedCookie.attributes.map((attr) => attr.toLowerCase());
  assert.ok(clearedAttrs.includes('httponly'));
  assert.ok(clearedAttrs.includes('path=/'));
  assert.ok(clearedAttrs.includes('samesite=lax'));
  assert.ok(!clearedAttrs.some((attr) => attr.startsWith('domain=')));

  // Revoked session rejected everywhere, including repeat logout
  assertUnauthorized(await f.logout({ cookie: cookie1.pair, csrfToken: csrf1 }));
  assertUnauthorized(await f.me({ cookie: cookie1.pair }));
  assertUnauthorized(await f.csrf({ cookie: cookie1.pair }));

  // Second session stays active; concurrent double logout yields [204, 401]
  const csrf2 = (await f.csrf({ cookie: cookie2.pair })).body.data.csrfToken;
  assert.equal((await f.me({ cookie: cookie2.pair })).status, 200);
  const [raceA, raceB] = await Promise.all([
    f.logout({ cookie: cookie2.pair, csrfToken: csrf2 }),
    f.logout({ cookie: cookie2.pair, csrfToken: csrf2 }),
  ]);
  assert.deepEqual([raceA.status, raceB.status].sort(), [204, 401]);
});

test('TC-05 rejects invalid JWTs, survives restart, handles key rotation, live role change and ban/unban', async (t) => {
  const f = await fixture(t);
  const admin = await f.createAccount({ role: 'admin' });
  const user = await f.createAccount();
  const loggedIn = await f.login({ email: user.email, password });
  const cookie = extractSessionCookie(loggedIn.headers);
  const [session] = await getSessions(user.id);
  const nowSec = Math.floor(Date.now() / 1000);

  const badTokens = [
    // Wrong signing key
    await new SignJWT({ sid: session.id }).setProtectedHeader({ alg: 'HS256' })
      .setSubject(String(user.id)).setIssuer('soundwave-api').setAudience('soundwave-web')
      .setIssuedAt(nowSec).setExpirationTime(nowSec + 3600).sign(alternateJwtSecretBytes),
    // Wrong algorithm HS384
    await new SignJWT({ sid: session.id }).setProtectedHeader({ alg: 'HS384' })
      .setSubject(String(user.id)).setIssuer('soundwave-api').setAudience('soundwave-web')
      .setIssuedAt(nowSec).setExpirationTime(nowSec + 3600).sign(jwtSecretBytes),
    // Unsigned alg: none
    `${Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')}.${Buffer.from(
      JSON.stringify({ sub: String(user.id), sid: session.id, iss: 'soundwave-api', aud: 'soundwave-web',
        iat: nowSec, exp: nowSec + 3600 }),
    ).toString('base64url')}.`,
    // Wrong issuer
    await new SignJWT({ sid: session.id }).setProtectedHeader({ alg: 'HS256' })
      .setSubject(String(user.id)).setIssuer('other-api').setAudience('soundwave-web')
      .setIssuedAt(nowSec).setExpirationTime(nowSec + 3600).sign(jwtSecretBytes),
    // Wrong audience
    await new SignJWT({ sid: session.id }).setProtectedHeader({ alg: 'HS256' })
      .setSubject(String(user.id)).setIssuer('soundwave-api').setAudience('other-web')
      .setIssuedAt(nowSec).setExpirationTime(nowSec + 3600).sign(jwtSecretBytes),
    // Expired exp
    await new SignJWT({ sid: session.id }).setProtectedHeader({ alg: 'HS256' })
      .setSubject(String(user.id)).setIssuer('soundwave-api').setAudience('soundwave-web')
      .setIssuedAt(nowSec - 7200).setExpirationTime(nowSec - 60).sign(jwtSecretBytes),
    // Non-UUID sid
    await new SignJWT({ sid: 'not-a-uuid' }).setProtectedHeader({ alg: 'HS256' })
      .setSubject(String(user.id)).setIssuer('soundwave-api').setAudience('soundwave-web')
      .setIssuedAt(nowSec).setExpirationTime(nowSec + 3600).sign(jwtSecretBytes),
    // Mismatched sub (different user ID than session owner)
    await new SignJWT({ sid: session.id }).setProtectedHeader({ alg: 'HS256' })
      .setSubject(String(admin.id)).setIssuer('soundwave-api').setAudience('soundwave-web')
      .setIssuedAt(nowSec).setExpirationTime(nowSec + 3600).sign(jwtSecretBytes),
  ];

  for (const token of badTokens) {
    assertUnauthorized(await f.me({ cookie: `soundwave_session=${token}` }));
    assertUnauthorized(await f.csrf({ cookie: `soundwave_session=${token}` }));
  }
  assertUnauthorized(await f.me());
  assertUnauthorized(await f.me({ cookie: `${cookie.pair}; ${cookie.pair}` }));

  // Survives backend restart
  await f.restart();
  assert.equal((await f.me({ cookie: cookie.pair })).status, 200);
  assert.equal((await f.csrf({ cookie: cookie.pair })).status, 200);

  // Live Creator approval takes effect on the next request using the existing cookie
  await pool.query(`
    INSERT INTO public.creator_applications (
      user_id, submitted_channel_name, activity_field, status,
      reviewed_by, reviewed_at, channel_name, channel_bio
    ) VALUES ($1, 'Fresh Channel', 'Music', 'approved', $2, now(), 'Fresh Channel', 'Updated bio')
  `, [user.id, admin.id]);
  await pool.query("UPDATE public.users SET role = 'creator' WHERE id = $1", [user.id]);
  const promoted = await f.me({ cookie: cookie.pair });
  assert.equal(promoted.status, 200);
  assert.equal(promoted.body.data.role, 'creator');
  assert.equal(promoted.body.data.creatorStatus, 'approved');
  assert.equal(promoted.body.data.channelName, 'Fresh Channel');
  assert.equal(promoted.body.data.bio, 'Updated bio');

  // Expired in PostgreSQL auth_sessions -> 401
  await pool.query("UPDATE public.auth_sessions SET expires_at = clock_timestamp() - INTERVAL '1 second' WHERE id = $1",
    [session.id]);
  assertUnauthorized(await f.me({ cookie: cookie.pair }));
  await pool.query("UPDATE public.auth_sessions SET expires_at = clock_timestamp() + INTERVAL '24 hours' WHERE id = $1",
    [session.id]);
  assert.equal((await f.me({ cookie: cookie.pair })).status, 200);

  // Ban blocks active session; unban does not revive revoked session
  await pool.query('UPDATE public.users SET deleted_at = clock_timestamp() WHERE id = $1', [user.id]);
  assertUnauthorized(await f.me({ cookie: cookie.pair }));
  await pool.query('UPDATE public.auth_sessions SET revoked_at = clock_timestamp() WHERE user_id = $1', [user.id]);
  await pool.query('UPDATE public.users SET deleted_at = NULL WHERE id = $1', [user.id]);
  assertUnauthorized(await f.me({ cookie: cookie.pair }));

  const reLogin = await f.login({ email: user.email, password });
  assert.equal(reLogin.status, 200);
  const reLoginCookie = extractSessionCookie(reLogin.headers);

  // JWT key rotation: stop, revoke sessions, switch secret, restart
  await pool.query('UPDATE public.auth_sessions SET revoked_at = clock_timestamp() WHERE user_id = $1', [user.id]);
  await f.restart({ JWT_SECRET_BASE64URL: alternateJwtSecretBytes.toString('base64url') });
  assertUnauthorized(await f.me({ cookie: reLoginCookie.pair }));
  const afterRotation = await f.login({ email: user.email, password });
  assert.equal(afterRotation.status, 200);
  assert.equal((await f.me({ cookie: extractSessionCookie(afterRotation.headers).pair })).status, 200);
});

test('TC-05 rechecks password hash under user row lock when password changes during login', async (t) => {
  const f = await fixture(t);
  const user = await f.createAccount();
  const newHash = await hashPassword(replacementPassword);

  const blocker = await pool.connect();
  try {
    await blocker.query('BEGIN');
    await blocker.query('SELECT id FROM public.users WHERE id = $1 FOR UPDATE', [user.id]);

    const pendingLogin = f.login({ email: user.email, password });
    // Wait until the login transaction queues on the locked user row
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      const { rows } = await pool.query(`
        SELECT 1 FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock' AND state = 'active'
      `);
      if (rows.length > 0) break;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }

    await blocker.query('UPDATE public.users SET password_hash = $1 WHERE id = $2', [newHash, user.id]);
    await blocker.query('COMMIT');

    const result = await pendingLogin;
    assertUnauthorized(result);
    assert.equal((await getSessions(user.id)).length, 0);
  } finally {
    try {
      await blocker.query('ROLLBACK');
    } catch {
      // Ignore rollback after commit
    }
    blocker.release();
  }
});

test('TC-05 returns 503 when JWT secret is missing or database connection is lost', async (t) => {
  const unconfigured = await fixture(t, { JWT_SECRET_BASE64URL: '' });
  const user = await unconfigured.createAccount();
  assertError(await unconfigured.login({ email: user.email, password }), 503, 'SERVICE_UNAVAILABLE');
  assertError(await unconfigured.me(), 503, 'SERVICE_UNAVAILABLE');
  assertError(await unconfigured.csrf(), 503, 'SERVICE_UNAVAILABLE');
  assertError(await unconfigured.logout(), 503, 'SERVICE_UNAVAILABLE');
  assert.equal((await getSessions(user.id)).length, 0);

  const destination = new URL(databaseUrl);
  const sockets = new Set();
  const proxy = createServer((socket) => {
    const upstream = connect({
      host: destination.hostname.replace(/^\[|\]$/g, ''),
      port: Number(destination.port || 5432),
    });
    sockets.add(socket);
    const closePair = () => {
      sockets.delete(socket);
      socket.destroy();
      upstream.destroy();
    };
    socket.once('close', closePair);
    upstream.once('close', closePair);
    socket.on('error', closePair);
    upstream.on('error', closePair);
    socket.pipe(upstream).pipe(socket);
  });
  proxy.listen(0, '127.0.0.1');
  await once(proxy, 'listening');
  let closed;
  const disconnect = () => {
    if (!closed) {
      closed = new Promise((resolve, reject) => proxy.close((error) => (error ? reject(error) : resolve())));
      for (const socket of sockets) socket.destroy();
    }
    return closed;
  };
  t.after(disconnect);

  const proxyUrl = new URL(databaseUrl);
  proxyUrl.hostname = '127.0.0.1';
  proxyUrl.port = String(proxy.address().port);
  const f = await fixture(t, { DATABASE_URL: proxyUrl.href });
  const activeUser = await f.createAccount();
  const loggedIn = await f.login({ email: activeUser.email, password });
  const cookie = extractSessionCookie(loggedIn.headers);
  const csrf = (await f.csrf({ cookie: cookie.pair })).body.data.csrfToken;

  await disconnect();

  assertError(await f.login({ email: activeUser.email, password }), 503, 'SERVICE_UNAVAILABLE');
  assertError(await f.me({ cookie: cookie.pair }), 503, 'SERVICE_UNAVAILABLE');
  assertError(await f.csrf({ cookie: cookie.pair }), 503, 'SERVICE_UNAVAILABLE');
  assertError(await f.logout({ cookie: cookie.pair, csrfToken: csrf }), 503, 'SERVICE_UNAVAILABLE');
});
