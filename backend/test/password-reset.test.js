import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { connect, createServer } from 'node:net';
import { after, before, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { migrateDatabase } from '../scripts/migrations.js';
import { startServer } from '../src/app.js';
import { createDatabasePool, createPrismaClient } from '../src/config/database.js';
import { readServerConfig, readTestDatabaseUrl } from '../src/config/env.js';
import { deleteOldChallenges } from '../src/modules/auth/infrastructure/otp.repository.js';
import { hashPassword } from '../src/modules/auth/infrastructure/password.js';

const databaseUrl = readTestDatabaseUrl();
const pool = createDatabasePool(databaseUrl);
const prisma = createPrismaClient(pool);
const appOrigin = 'http://127.0.0.1:5173';
const jwtSecretBytes = Buffer.alloc(32, 15);
const otpSecretBytes = Buffer.alloc(32, 17);
const initialPassword = '  initial reset password  ';
const resetPasswordValue = '  after reset password  ';
const changedPasswordValue = '  after change password  ';
const genericForgotBody = {
  success: true,
  data: null,
  message: 'Nếu tài khoản đủ điều kiện, bạn sẽ nhận được mã khôi phục.',
};

before(() => migrateDatabase(databaseUrl));
after(async () => {
  try {
    await prisma.$disconnect();
  } finally {
    await pool.end();
  }
});

function acceptedBySmtp({ to }) {
  return { accepted: [to.address] };
}

function smtpRejection() {
  return Object.assign(new Error('Synthetic SMTP rejection'), { responseCode: 550 });
}

function smtpTimeout() {
  return Object.assign(new Error('Synthetic SMTP timeout'), { code: 'ETIMEDOUT' });
}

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

async function getUser(email) {
  const { rows: [user] } = await pool.query('SELECT * FROM public.users WHERE email = $1', [email]);
  return user;
}

async function getChallenges(email, purpose) {
  const params = [email];
  let filter = '';
  if (purpose) {
    params.push(purpose);
    filter = ' AND otp.purpose = $2';
  }
  const { rows } = await pool.query(`
    SELECT otp.id, otp.purpose, otp.created_at, otp.expires_at, otp.consumed_at, otp.invalidated_at,
      otp.delivery_status, otp.failed_attempts, host(otp.request_ip) AS request_ip,
      octet_length(otp.code_digest) AS digest_length
    FROM public.otp_challenges otp
    JOIN public.users usr ON usr.id = otp.user_id
    WHERE usr.email = $1${filter}
    ORDER BY otp.created_at DESC, otp.id DESC
  `, params);
  return rows;
}

async function getSessions(userId) {
  const { rows } = await pool.query(`
    SELECT id, created_at, expires_at, revoked_at
    FROM public.auth_sessions
    WHERE user_id = $1
    ORDER BY created_at ASC
  `, [userId]);
  return rows;
}

async function waitForDeliveryStatus(email, expectedStatus, timeoutMs = 3000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const [latest] = await getChallenges(email, 'reset_password');
    if (latest && latest.delivery_status === expectedStatus) return latest;
    await delay(15);
  }
  const [latest] = await getChallenges(email, 'reset_password');
  assert.equal(latest?.delivery_status, expectedStatus);
  return latest;
}

async function fixture(t, environment = {}) {
  const emails = [];
  const sentOtps = [];
  let stubError;
  let providerResult = acceptedBySmtp;

  const config = readServerConfig({
    DATABASE_URL: databaseUrl,
    APP_ORIGIN: appOrigin,
    JWT_ISSUER: 'soundwave-api',
    JWT_AUDIENCE: 'soundwave-web',
    JWT_SECRET_BASE64URL: jwtSecretBytes.toString('base64url'),
    OTP_HMAC_SECRET_BASE64URL: otpSecretBytes.toString('base64url'),
    GMAIL_SMTP_USER: 'sender@gmail.com',
    GMAIL_SMTP_APP_PASSWORD: 'abcd efgh ijkl mnop',
    ...environment,
  });

  const app = await startServer({ ...config, port: 0 }, {
    createMailTransport(options) {
      assert.deepEqual(options, {
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: { user: 'sender@gmail.com', pass: 'abcdefghijklmnop' },
      });
      return {
        async sendMail(message) {
          try {
            assert.deepEqual(message.from, { name: 'Soundwave', address: 'sender@gmail.com' });
            assert.ok(emails.includes(message.to.address));
            assert.ok(message.signal instanceof AbortSignal);
            const otp = message.text.match(/\b[0-9]{6}\b/)?.[0];
            assert.ok(otp);
            sentOtps.push({ email: message.to.address, subject: message.subject, otp });
          } catch (error) {
            stubError = error;
            throw error;
          }
          return providerResult(message);
        },
      };
    },
  });

  t.after(async () => {
    await app.close();
    if (emails.length) {
      await pool.query(`DELETE FROM public.auth_sessions WHERE user_id IN (
        SELECT id FROM public.users WHERE email = ANY($1))`, [emails]);
      await pool.query(`DELETE FROM public.otp_challenges WHERE user_id IN (
        SELECT id FROM public.users WHERE email = ANY($1))`, [emails]);
      await pool.query('DELETE FROM public.users WHERE email = ANY($1)', [emails]);
    }
    if (stubError) throw stubError;
  });

  const baseUrl = `http://127.0.0.1:${app.server.address().port}/api/auth`;

  async function request(method, path, {
    body, raw, origin = appOrigin, contentType = 'application/json', cookie, csrfToken,
  } = {}) {
    const headers = {};
    if (origin !== false && origin !== undefined) headers.Origin = origin;
    if (contentType !== false && contentType !== undefined) headers['Content-Type'] = contentType;
    if (cookie) headers.Cookie = cookie;
    if (csrfToken !== undefined) headers['X-CSRF-Token'] = csrfToken;

    const init = { method, headers };
    if (raw !== undefined) init.body = raw;
    else if (body !== undefined) init.body = JSON.stringify(body);

    const startedAt = performance.now();
    const response = await fetch(`${baseUrl}/${path}`, init);
    const elapsedMs = performance.now() - startedAt;
    const text = await response.text();
    let parsed;
    if (text.length > 0) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }
    return { status: response.status, headers: response.headers, body: parsed, rawBody: text, elapsedMs };
  }

  async function createAccount({
    username = 'Reset Wave',
    email = `${randomUUID()}@example.test`,
    rawPassword = initialPassword,
    verified = true,
    deleted = false,
  } = {}) {
    emails.push(email);
    const passwordHash = await hashPassword(rawPassword);
    const { rows: [user] } = await pool.query(`
      INSERT INTO public.users (username, email, password_hash, email_verified_at, deleted_at)
      VALUES ($1, $2, $3,
        CASE WHEN $4::boolean THEN clock_timestamp() ELSE NULL END,
        CASE WHEN $5::boolean THEN clock_timestamp() ELSE NULL END)
      RETURNING id, username, email, role, created_at, email_verified_at, deleted_at
    `, [username, email, passwordHash, verified, deleted]);
    return { ...user, rawPassword };
  }

  async function openSession(email, password = initialPassword) {
    const res = await request('POST', 'login', { body: { email, password } });
    assert.equal(res.status, 200);
    const cookie = extractSessionCookie(res.headers);
    const csrfRes = await request('GET', 'csrf', { origin: false, contentType: false, cookie: cookie.pair });
    assert.equal(csrfRes.status, 200);
    return { cookie, csrfToken: csrfRes.body.data.csrfToken };
  }

  return {
    emails,
    sentOtps,
    provider(fn) { providerResult = fn; },
    createAccount,
    openSession,
    request,
    login(body, options) { return request('POST', 'login', { body, ...options }); },
    me(options) { return request('GET', 'me', { origin: false, contentType: false, ...options }); },
    forgot(body, options) { return request('POST', 'forgot-password', { body, ...options }); },
    reset(body, options) { return request('POST', 'reset-password', { body, ...options }); },
    change(body, options) { return request('POST', 'change-password', { body, ...options }); },
  };
}

test('TC-04 API-32 returns generic 202 with comparable latency across account and SMTP states', async (t) => {
  const f = await fixture(t);
  const active = await f.createAccount();
  const unverified = await f.createAccount({ verified: false });
  const locked = await f.createAccount({ verified: true, deleted: true });
  const missingEmail = `${randomUUID()}@example.test`;

  // Protocol & validation guards
  assertError(await f.forgot({ email: active.email }, { origin: false }), 403, 'FORBIDDEN');
  assertError(await f.forgot({ email: active.email }, { origin: 'null' }), 403, 'FORBIDDEN');
  assertError(await f.forgot({ email: active.email }, { contentType: 'text/plain' }), 415, 'UNSUPPORTED_MEDIA_TYPE');
  const badEmail = assertError(await f.forgot({ email: 'not-an-email' }), 400, 'VALIDATION_ERROR');
  assert.ok(badEmail.details.fields.some((item) => item.field === 'body.email'));
  const extraField = assertError(await f.forgot({ email: active.email, extra: 1 }), 400, 'VALIDATION_ERROR');
  assert.ok(extraField.details.fields.some((item) => item.field === 'body.extra'));
  const extraQuery = assertError(
    await f.request('POST', 'forgot-password?foo=1', { body: { email: active.email } }),
    400,
    'VALIDATION_ERROR',
  );
  assert.ok(extraQuery.details.fields.some((item) => item.field === 'query.foo'));

  // 1. Non-existent, unverified, locked -> same 202, 0 challenges
  const missingRes = await f.forgot({ email: missingEmail });
  const unverifiedRes = await f.forgot({ email: unverified.email });
  const lockedRes = await f.forgot({ email: locked.email });
  for (const res of [missingRes, unverifiedRes, lockedRes]) {
    assert.equal(res.status, 202);
    assert.deepEqual(res.body, genericForgotBody);
  }
  assert.equal((await getChallenges(unverified.email)).length, 0);
  assert.equal((await getChallenges(locked.email)).length, 0);
  assert.equal(f.sentOtps.length, 0);

  // 2. Eligible user with accepted SMTP -> 202, reset_password OTP saved with request_ip NULL
  const activeRes = await f.forgot({ email: `  ${active.email.toUpperCase()}  ` });
  assert.equal(activeRes.status, 202);
  assert.deepEqual(activeRes.body, genericForgotBody);
  const storedAccepted = await waitForDeliveryStatus(active.email, 'accepted');
  assert.equal(storedAccepted.purpose, 'reset_password');
  assert.equal(storedAccepted.request_ip, null);
  assert.equal(storedAccepted.digest_length, 32);
  assert.equal(storedAccepted.invalidated_at, null);
  assert.equal(f.sentOtps.at(-1).subject, 'Mã đặt lại mật khẩu Soundwave');

  // 3. Within 60s cooldown -> still 202, no second challenge created
  const cooldownRes = await f.forgot({ email: active.email });
  assert.equal(cooldownRes.status, 202);
  assert.deepEqual(cooldownRes.body, genericForgotBody);
  assert.equal((await getChallenges(active.email, 'reset_password')).length, 1);

  // 4. SMTP deterministic rejection (550) -> still 202, challenge marked failed & invalidated
  const rejectUser = await f.createAccount();
  f.provider(() => { throw smtpRejection(); });
  const rejectRes = await f.forgot({ email: rejectUser.email });
  assert.equal(rejectRes.status, 202);
  assert.deepEqual(rejectRes.body, genericForgotBody);
  const storedFailed = await waitForDeliveryStatus(rejectUser.email, 'failed');
  assert.ok(storedFailed.invalidated_at);

  // 5. Slow SMTP timeout -> API-32 still returns 202 quickly (comparable timing, not blocked by 250ms SMTP delay)
  const slowUser = await f.createAccount();
  f.provider(async () => {
    await delay(250);
    throw smtpTimeout();
  });
  const slowRes = await f.forgot({ email: slowUser.email });
  assert.equal(slowRes.status, 202);
  assert.deepEqual(slowRes.body, genericForgotBody);
  assert.ok(slowRes.elapsedMs < 200, `Expected async delivery not to block response (took ${slowRes.elapsedMs}ms)`);
  assert.ok(Math.abs(slowRes.elapsedMs - missingRes.elapsedMs) < 150);

  const storedUnknown = await waitForDeliveryStatus(slowUser.email, 'unknown');
  assert.equal(storedUnknown.invalidated_at, null);
});

test('TC-04 API-32 rate limit is separate from registration and atomic on the 5th slot', async (t) => {
  const f = await fixture(t);
  const user = await f.createAccount();

  // Seed 5 recent verify_email challenges -> must NOT block reset_password quota
  for (let i = 0; i < 5; i += 1) {
    await pool.query(`
      INSERT INTO public.otp_challenges
        (id, user_id, purpose, code_digest, delivery_status, created_at, expires_at, invalidated_at)
      VALUES ($1, $2, 'verify_email', $3, 'accepted',
        now() - ($4::integer * INTERVAL '2 minutes'),
        now() + INTERVAL '5 minutes',
        now() - ($4::integer * INTERVAL '2 minutes'))
    `, [randomUUID(), user.id, Buffer.alloc(32, i + 1), i + 1]);
  }

  // Issue 4 reset_password OTPs spaced > 60s apart; each invalidates the previous open one
  for (let i = 0; i < 4; i += 1) {
    const res = await f.forgot({ email: user.email });
    assert.equal(res.status, 202);
    await waitForDeliveryStatus(user.email, 'accepted');
    await pool.query(`
      UPDATE public.otp_challenges
      SET created_at = created_at - INTERVAL '2 minutes'
      WHERE user_id = $1 AND purpose = 'reset_password'
    `, [user.id]);
  }
  const afterFour = await getChallenges(user.email, 'reset_password');
  assert.equal(afterFour.length, 4);
  assert.equal(afterFour.filter((row) => !row.invalidated_at).length, 1);

  // Two concurrent requests competing for the 5th slot -> both 202, only one creates the 5th row
  const [raceA, raceB] = await Promise.all([
    f.forgot({ email: user.email }),
    f.forgot({ email: user.email }),
  ]);
  assert.equal(raceA.status, 202);
  assert.equal(raceB.status, 202);
  await waitForDeliveryStatus(user.email, 'accepted');
  const afterFive = await getChallenges(user.email, 'reset_password');
  assert.equal(afterFive.length, 5);
  assert.equal(afterFive.filter((row) => !row.invalidated_at).length, 1);

  // Move all 5 past 60s cooldown (still within 1 hour) -> 6th attempt returns 202 without creating a row
  await pool.query(`
    UPDATE public.otp_challenges
    SET created_at = created_at - INTERVAL '2 minutes'
    WHERE user_id = $1 AND purpose = 'reset_password'
  `, [user.id]);
  const sixth = await f.forgot({ email: user.email });
  assert.equal(sixth.status, 202);
  assert.deepEqual(sixth.body, genericForgotBody);
  assert.equal((await getChallenges(user.email, 'reset_password')).length, 5);
});

test('TC-04 API-33 enforces OTP lifecycle, reserved 15s window, 3-strikes, and revokes all sessions', async (t) => {
  const f = await fixture(t);
  const user = await f.createAccount();
  const unverified = await f.createAccount({ verified: false });
  const locked = await f.createAccount({ verified: true, deleted: true });

  // Protocol & DTO validation
  assertError(await f.reset({ email: user.email, otp: '123456', newPassword: resetPasswordValue }, { origin: false }), 403, 'FORBIDDEN');
  assertError(await f.reset({ email: user.email, otp: '123456', newPassword: resetPasswordValue }, { contentType: 'text/plain' }), 415, 'UNSUPPORTED_MEDIA_TYPE');
  const shortPw = assertError(await f.reset({ email: user.email, otp: '123456', newPassword: '12345678901' }), 400, 'VALIDATION_ERROR');
  assert.ok(shortPw.details.fields.some((item) => item.field === 'body.newPassword'));
  const longPw = assertError(await f.reset({ email: user.email, otp: '123456', newPassword: 'a'.repeat(129) }), 400, 'VALIDATION_ERROR');
  assert.ok(longPw.details.fields.some((item) => item.field === 'body.newPassword'));

  // Generic 400 for ineligible accounts (no field details leak)
  for (const targetEmail of [`${randomUUID()}@example.test`, unverified.email, locked.email]) {
    const err = assertError(await f.reset({ email: targetEmail, otp: '123456', newPassword: resetPasswordValue }), 400, 'VALIDATION_ERROR');
    assert.equal(err.details, undefined);
  }

  // Reserved window < 15s keeps failed_attempts at 0; >= 15s transitions to unknown and verifies
  let releaseSmtp;
  const smtpHeld = new Promise((resolve) => { releaseSmtp = resolve; });
  f.provider(async (message) => {
    await smtpHeld;
    return acceptedBySmtp(message);
  });

  assert.equal((await f.forgot({ email: user.email })).status, 202);
  while (f.sentOtps.length === 0) await delay(10);
  const reservedOtp = f.sentOtps.at(-1).otp;

  const tooEarly = assertError(
    await f.reset({ email: user.email, otp: reservedOtp, newPassword: resetPasswordValue }),
    400,
    'VALIDATION_ERROR',
  );
  assert.equal(tooEarly.details, undefined);
  const [stillReserved] = await getChallenges(user.email, 'reset_password');
  assert.equal(stillReserved.delivery_status, 'reserved');
  assert.equal(stillReserved.failed_attempts, 0);

  // Move created_at back by 16s -> transitions to unknown; wrong OTP increments failed_attempts
  await pool.query("UPDATE public.otp_challenges SET created_at = created_at - INTERVAL '16 seconds' WHERE id = $1", [stillReserved.id]);
  const wrongOtp = reservedOtp === '000000' ? '000001' : '000000';
  assertError(await f.reset({ email: user.email, otp: wrongOtp, newPassword: resetPasswordValue }), 400, 'VALIDATION_ERROR');
  const [afterFirstWrong] = await getChallenges(user.email, 'reset_password');
  assert.equal(afterFirstWrong.delivery_status, 'unknown');
  assert.equal(afterFirstWrong.failed_attempts, 1);

  // 2nd and 3rd wrong attempts invalidate the challenge
  assertError(await f.reset({ email: user.email, otp: wrongOtp, newPassword: resetPasswordValue }), 400, 'VALIDATION_ERROR');
  assertError(await f.reset({ email: user.email, otp: wrongOtp, newPassword: resetPasswordValue }), 400, 'VALIDATION_ERROR');
  const [afterThirdWrong] = await getChallenges(user.email, 'reset_password');
  assert.equal(afterThirdWrong.failed_attempts, 3);
  assert.ok(afterThirdWrong.invalidated_at);

  // Correct OTP is now rejected because challenge was invalidated on 3rd strike
  assertError(await f.reset({ email: user.email, otp: reservedOtp, newPassword: resetPasswordValue }), 400, 'VALIDATION_ERROR');
  releaseSmtp();
  await delay(30);

  // Issue a fresh OTP after advancing cooldown, test expiry rejection, then issue another and succeed
  f.provider(acceptedBySmtp);
  await pool.query("UPDATE public.otp_challenges SET created_at = created_at - INTERVAL '2 minutes' WHERE user_id = $1", [user.id]);
  assert.equal((await f.forgot({ email: user.email })).status, 202);
  const expiredChallenge = await waitForDeliveryStatus(user.email, 'accepted');
  const expiredOtp = f.sentOtps.at(-1).otp;
  await pool.query("UPDATE public.otp_challenges SET expires_at = clock_timestamp() - INTERVAL '1 second' WHERE id = $1", [expiredChallenge.id]);
  assertError(await f.reset({ email: user.email, otp: expiredOtp, newPassword: resetPasswordValue }), 400, 'VALIDATION_ERROR');

  // Open two independent sessions before resetting password
  const sessionA = await f.openSession(user.email, initialPassword);
  const sessionB = await f.openSession(user.email, initialPassword);
  assert.equal((await getSessions(user.id)).length, 2);

  await pool.query("UPDATE public.otp_challenges SET created_at = created_at - INTERVAL '2 minutes' WHERE user_id = $1", [user.id]);
  assert.equal((await f.forgot({ email: user.email })).status, 202);
  await waitForDeliveryStatus(user.email, 'accepted');
  const finalOtp = f.sentOtps.at(-1).otp;

  // Successful reset -> 204 empty body, revokes both sessions, updates scrypt hash, OTP consumed
  const success = await f.reset({ email: user.email, otp: finalOtp, newPassword: resetPasswordValue });
  assert.equal(success.status, 204);
  assert.equal(success.rawBody, '');

  const [consumed] = await getChallenges(user.email, 'reset_password');
  assert.ok(consumed.consumed_at);
  const updatedUser = await getUser(user.email);
  assert.match(updatedUser.password_hash, /^scrypt\$v1\$N=32768,r=8,p=3\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$/);

  const sessionsAfter = await getSessions(user.id);
  assert.equal(sessionsAfter.length, 2);
  assert.ok(sessionsAfter.every((row) => row.revoked_at !== null));
  assertUnauthorized(await f.me({ cookie: sessionA.cookie.pair }));
  assertUnauthorized(await f.me({ cookie: sessionB.cookie.pair }));

  // Old password fails, new password (with spaces preserved) logs in, OTP cannot be reused
  assertUnauthorized(await f.login({ email: user.email, password: initialPassword }));
  assert.equal((await f.login({ email: user.email, password: resetPasswordValue })).status, 200);
  assertError(await f.reset({ email: user.email, otp: finalOtp, newPassword: changedPasswordValue }), 400, 'VALIDATION_ERROR');
});

test('TC-04/TC-05 API-33 rolls back atomically on user update failure and blocks concurrent old-password login', async (t) => {
  const f = await fixture(t);
  const user = await f.createAccount();
  const session = await f.openSession(user.email, initialPassword);

  assert.equal((await f.forgot({ email: user.email })).status, 202);
  const challenge = await waitForDeliveryStatus(user.email, 'accepted');
  const otp = f.sentOtps.at(-1).otp;

  // 1. Atomic rollback when updating users.password_hash fails
  const originalHash = (await getUser(user.email)).password_hash;
  await pool.query(`ALTER TABLE public.users ADD CONSTRAINT soundwave_test_reject_pw_reset
    CHECK (id <> ${user.id} OR password_hash = '${originalHash}')`);
  try {
    assertError(await f.reset({ email: user.email, otp, newPassword: resetPasswordValue }), 500, 'INTERNAL_ERROR');
    const [afterFail] = await getChallenges(user.email, 'reset_password');
    assert.equal(afterFail.id, challenge.id);
    assert.equal(afterFail.consumed_at, null);
    assert.equal((await f.me({ cookie: session.cookie.pair })).status, 200);
  } finally {
    await pool.query('ALTER TABLE public.users DROP CONSTRAINT soundwave_test_reject_pw_reset');
  }

  // 2. Race: in-flight login with old password waits on user row while API-33 commits -> login gets 401
  const blocker = await pool.connect();
  try {
    await blocker.query('BEGIN');
    await blocker.query('SELECT id FROM public.users WHERE id = $1 FOR UPDATE', [user.id]);

    const pendingLogin = f.login({ email: user.email, password: initialPassword });
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      const { rows } = await pool.query(`
        SELECT 1 FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock' AND state = 'active'
      `);
      if (rows.length > 0) break;
      await delay(20);
    }

    // Release blocker and immediately reset password
    await blocker.query('ROLLBACK');
    const [loginResult, resetResult] = await Promise.all([
      pendingLogin,
      f.reset({ email: user.email, otp, newPassword: resetPasswordValue }),
    ]);

    assert.equal(resetResult.status, 204);
    if (loginResult.status === 200) {
      // If login committed before reset took the lock, reset MUST have revoked that newly issued session too
      const racedCookie = extractSessionCookie(loginResult.headers);
      assertUnauthorized(await f.me({ cookie: racedCookie.pair }));
    } else {
      assertUnauthorized(loginResult);
    }
    const allSessions = await getSessions(user.id);
    assert.ok(allSessions.every((row) => row.revoked_at !== null));
  } finally {
    try {
      await blocker.query('ROLLBACK');
    } catch {
      // Ignore already rolled back
    }
    blocker.release();
  }
});

test('TC-04/TC-05 API-34 enforces Origin/Content-Type/Auth/CSRF order, revokes all sessions, and clears cookie', async (t) => {
  const f = await fixture(t);
  const user = await f.createAccount();
  const sessionA = await f.openSession(user.email, initialPassword);
  const sessionB = await f.openSession(user.email, initialPassword);

  // Order: Origin (403) -> Content-Type (415) -> Session (401) -> CSRF (403) -> DTO (400)
  assertError(
    await f.change({ currentPassword: initialPassword, newPassword: changedPasswordValue }, { origin: false }),
    403,
    'FORBIDDEN',
  );
  assertError(
    await f.change({ currentPassword: initialPassword, newPassword: changedPasswordValue }, { contentType: 'text/plain' }),
    415,
    'UNSUPPORTED_MEDIA_TYPE',
  );
  assertUnauthorized(
    await f.change({ currentPassword: initialPassword, newPassword: changedPasswordValue }),
  );
  assertError(
    await f.change(
      { currentPassword: initialPassword, newPassword: changedPasswordValue },
      { cookie: sessionA.cookie.pair },
    ),
    403,
    'FORBIDDEN',
  );
  assertError(
    await f.change(
      { currentPassword: initialPassword, newPassword: changedPasswordValue },
      { cookie: sessionA.cookie.pair, csrfToken: 'invalid-csrf-token' },
    ),
    403,
    'FORBIDDEN',
  );
  const shortNew = assertError(
    await f.change(
      { currentPassword: initialPassword, newPassword: 'short' },
      { cookie: sessionA.cookie.pair, csrfToken: sessionA.csrfToken },
    ),
    400,
    'VALIDATION_ERROR',
  );
  assert.ok(shortNew.details.fields.some((item) => item.field === 'body.newPassword'));

  // Wrong currentPassword (both valid length and short) -> 400, sessions stay active
  assertError(
    await f.change(
      { currentPassword: 'wrong valid length password', newPassword: changedPasswordValue },
      { cookie: sessionA.cookie.pair, csrfToken: sessionA.csrfToken },
    ),
    400,
    'VALIDATION_ERROR',
  );
  assertError(
    await f.change(
      { currentPassword: 'short', newPassword: changedPasswordValue },
      { cookie: sessionA.cookie.pair, csrfToken: sessionA.csrfToken },
    ),
    400,
    'VALIDATION_ERROR',
  );
  assert.equal((await f.me({ cookie: sessionA.cookie.pair })).status, 200);
  assert.equal((await f.me({ cookie: sessionB.cookie.pair })).status, 200);

  // Success -> 204 empty body, clears session cookie, revokes BOTH sessions
  const changed = await f.change(
    { currentPassword: initialPassword, newPassword: changedPasswordValue },
    { cookie: sessionA.cookie.pair, csrfToken: sessionA.csrfToken },
  );
  assert.equal(changed.status, 204);
  assert.equal(changed.rawBody, '');
  const clearedCookie = extractSessionCookie(changed.headers);
  assert.ok(clearedCookie);
  assert.equal(clearedCookie.value, '');
  assert.ok(clearedCookie.attributes.includes('Path=/'));
  assert.ok(clearedCookie.attributes.includes('HttpOnly'));
  assert.ok(clearedCookie.attributes.includes('SameSite=Lax'));
  assert.ok(!clearedCookie.attributes.includes('Secure'));

  assertUnauthorized(await f.me({ cookie: sessionA.cookie.pair }));
  assertUnauthorized(await f.me({ cookie: sessionB.cookie.pair }));
  assertUnauthorized(await f.login({ email: user.email, password: initialPassword }));
  assert.equal((await f.login({ email: user.email, password: changedPasswordValue })).status, 200);
});

test('TC-04 cleanup removes 7-day-old verify_email and reset_password OTPs while keeping recent ones', async (t) => {
  const f = await fixture(t);
  const user = await f.createAccount();

  const oldVerifyId = randomUUID();
  const recentVerifyId = randomUUID();
  const oldResetId = randomUUID();
  const recentResetId = randomUUID();

  await pool.query(`
    INSERT INTO public.otp_challenges
      (id, user_id, purpose, code_digest, delivery_status, created_at, expires_at, invalidated_at)
    VALUES
      ($1, $5, 'verify_email', $6, 'accepted', now() - INTERVAL '8 days', now() - INTERVAL '8 days', now() - INTERVAL '8 days'),
      ($2, $5, 'verify_email', $6, 'accepted', now() - INTERVAL '6 days', now() - INTERVAL '6 days', NULL),
      ($3, $5, 'reset_password', $6, 'accepted', now() - INTERVAL '8 days', now() - INTERVAL '8 days', now() - INTERVAL '8 days'),
      ($4, $5, 'reset_password', $6, 'accepted', now() - INTERVAL '6 days', now() - INTERVAL '6 days', NULL)
  `, [oldVerifyId, recentVerifyId, oldResetId, recentResetId, user.id, Buffer.alloc(32, 3)]);

  await deleteOldChallenges(prisma);
  const remaining = (await getChallenges(user.email)).map((row) => row.id).sort();
  assert.deepEqual(remaining, [recentResetId, recentVerifyId].sort());
});

test('TC-04/TC-05 handles missing OTP/SMTP config and database disconnection with 503', async (t) => {
  // Missing HMAC + SMTP -> API-32 & API-33 return 503, API-34 still works
  const noOtpConfig = await fixture(t, { OTP_HMAC_SECRET_BASE64URL: '', GMAIL_SMTP_APP_PASSWORD: '' });
  const userA = await noOtpConfig.createAccount();
  assertError(await noOtpConfig.forgot({ email: userA.email }), 503, 'SERVICE_UNAVAILABLE');
  assertError(await noOtpConfig.reset({ email: userA.email, otp: '123456', newPassword: resetPasswordValue }), 503, 'SERVICE_UNAVAILABLE');
  const sessionA = await noOtpConfig.openSession(userA.email, initialPassword);
  assert.equal(
    (await noOtpConfig.change(
      { currentPassword: initialPassword, newPassword: changedPasswordValue },
      { cookie: sessionA.cookie.pair, csrfToken: sessionA.csrfToken },
    )).status,
    204,
  );

  // Valid HMAC, missing SMTP -> API-32 returns 503, API-33 still verifies an existing OTP
  const issuer = await fixture(t);
  const userB = await issuer.createAccount();
  assert.equal((await issuer.forgot({ email: userB.email })).status, 202);
  await waitForDeliveryStatus(userB.email, 'accepted');
  const issuedOtp = issuer.sentOtps.at(-1).otp;

  const noSmtp = await fixture(t, { GMAIL_SMTP_APP_PASSWORD: '' });
  assertError(await noSmtp.forgot({ email: userB.email }), 503, 'SERVICE_UNAVAILABLE');
  assert.equal(
    (await noSmtp.reset({ email: userB.email, otp: issuedOtp, newPassword: resetPasswordValue })).status,
    204,
  );

  // Database connection loss via TCP proxy -> API-32/33/34 all return 503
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
  const proxied = await fixture(t, { DATABASE_URL: proxyUrl.href });
  const userC = await proxied.createAccount();
  const sessionC = await proxied.openSession(userC.email, initialPassword);
  await disconnect();

  assertError(await proxied.forgot({ email: userC.email }), 503, 'SERVICE_UNAVAILABLE');
  assertError(await proxied.reset({ email: userC.email, otp: '123456', newPassword: resetPasswordValue }), 503, 'SERVICE_UNAVAILABLE');
  assertError(
    await proxied.change(
      { currentPassword: initialPassword, newPassword: changedPasswordValue },
      { cookie: sessionC.cookie.pair, csrfToken: sessionC.csrfToken },
    ),
    503,
    'SERVICE_UNAVAILABLE',
  );
});
