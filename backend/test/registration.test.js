import assert from 'node:assert/strict';
import { randomInt, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { connect, createServer } from 'node:net';
import { after, before, test } from 'node:test';
import { migrateDatabase } from '../scripts/migrations.js';
import { startServer } from '../src/app.js';
import { createDatabasePool, createPrismaClient } from '../src/config/database.js';
import { readServerConfig, readTestDatabaseUrl } from '../src/config/env.js';
import { deleteOldRegistrationChallenges } from '../src/modules/auth/infrastructure/otp.repository.js';

const databaseUrl = readTestDatabaseUrl();
const pool = createDatabasePool(databaseUrl);
const prisma = createPrismaClient(pool);
const appOrigin = 'http://127.0.0.1:5173';
const password = '  test password  ';
const replacementPassword = 'another test password';
const verified = { success: true, data: { emailVerified: true } };
const pending = { success: true, data: { emailVerified: false } };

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

async function fixture(t, environment = {}) {
  const email = `${randomUUID()}@example.test`;
  const emails = [email];
  const sentOtps = [];
  let stubError;
  let providerResult = acceptedBySmtp;
  const config = readServerConfig({
    DATABASE_URL: databaseUrl,
    APP_ORIGIN: appOrigin,
    OTP_HMAC_SECRET_BASE64URL: Buffer.alloc(32, 9).toString('base64url'),
    GMAIL_SMTP_USER: 'sender@gmail.com',
    GMAIL_SMTP_APP_PASSWORD: 'abcd efgh ijkl mnop',
    ...environment,
  });
  const app = await startServer({ ...config, port: 0 }, {
    createMailTransport(options) {
      assert.deepEqual(options, {
        host: 'smtp.gmail.com', port: 465, secure: true,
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
            const [stored] = await challenges(message.to.address);
            assert.equal(stored?.delivery_status, 'reserved');
            sentOtps.push(otp);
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
    await pool.query(`DELETE FROM public.otp_challenges WHERE user_id IN (
      SELECT id FROM public.users WHERE email = ANY($1))`, [emails]);
    await pool.query('DELETE FROM public.users WHERE email = ANY($1)', [emails]);
    if (stubError) throw stubError;
  });

  async function post(path, body, { origin = appOrigin, contentType = 'application/json', raw } = {}) {
    const headers = {};
    if (origin !== false) headers.Origin = origin;
    if (contentType !== false) headers['Content-Type'] = contentType;
    const response = await fetch(`http://127.0.0.1:${app.server.address().port}/api/auth/${path}`, {
      method: 'POST', headers, body: raw ?? JSON.stringify(body),
    });
    return { status: response.status, headers: response.headers, body: await response.json() };
  }

  const registration = { username: '  👋 Wave  ', email, password };
  return {
    email, emails, sentOtps, registration, post,
    provider(result) { providerResult = result; },
    register(fields) { return post('register', { ...registration, ...fields }); },
    resend(fields) { return post('resend-verification', { email, password, ...fields }); },
    verify(otp, fields) { return post('verify-email', { email, password, otp, ...fields }); },
  };
}

async function getUser(email) {
  const { rows: [user] } = await pool.query('SELECT * FROM public.users WHERE email = $1', [email]);
  return user;
}

async function challenges(email) {
  const { rows } = await pool.query(`
    SELECT otp.id, purpose, otp.created_at, expires_at, consumed_at, invalidated_at, delivery_status,
      failed_attempts, host(request_ip) AS request_ip, octet_length(code_digest) AS digest_length
    FROM public.otp_challenges otp JOIN public.users usr ON usr.id = otp.user_id
    WHERE usr.email = $1 ORDER BY otp.created_at DESC
  `, [email]);
  return rows;
}

async function age(id, seconds) {
  await pool.query(`
    UPDATE public.otp_challenges SET created_at = clock_timestamp() - ($2 * INTERVAL '1 second'),
      expires_at = clock_timestamp() + ((300 - $2) * INTERVAL '1 second') WHERE id = $1
  `, [id, seconds]);
}

function assertError(result, status, code) {
  assert.equal(result.status, status);
  assert.equal(result.body.success, false);
  assert.equal(result.body.error.code, code);
  return result.body.error;
}

function assertRetry(result, maxSeconds) {
  assertError(result, 429, 'RATE_LIMITED');
  const header = result.headers.get('Retry-After') ?? '';
  assert.match(header, /^[1-9][0-9]*$/);
  assert.ok(Number(header) <= maxSeconds);
}

function differentOtp(otp) {
  const offset = randomInt(1, 1_000_000);
  return String((Number(otp) + offset) % 1_000_000).padStart(6, '0');
}

test('TC-01 normalizes email, allows duplicate usernames and registers a pending Listener', async (t) => {
  const f = await fixture(t);
  const created = await f.register({ email: `  ${f.email.toUpperCase()}  ` });
  assert.equal(created.status, 201);
  assert.deepEqual(created.body, pending);
  assert.equal(created.headers.get('Set-Cookie'), null);
  const user = await getUser(f.email);
  assert.equal(user.username, '👋 Wave');
  assert.equal(user.role, 'listener');
  assert.equal(user.email_verified_at, null);
  assert.ok(/^scrypt\$v1\$N=32768,r=8,p=3\$[\w-]{22}\$[\w-]{43}$/.test(user.password_hash));

  const [otp] = await challenges(f.email);
  assert.equal(otp.request_ip, null);
  assert.equal(otp.digest_length, 32);
  assert.equal(otp.delivery_status, 'accepted');
  assert.equal(otp.expires_at - otp.created_at, 300_000);
  const duplicate = await f.register({ email: f.email.toUpperCase() });
  assert.deepEqual(assertError(duplicate, 409, 'CONFLICT').details, { nextAction: 'resendVerification' });
  assert.equal(f.sentOtps.length, 1);

  const secondEmail = `${randomUUID()}@example.test`;
  f.emails.push(secondEmail);
  assert.equal((await f.register({ email: secondEmail })).status, 201);
  const otherUser = await getUser(secondEmail);
  assert.equal(otherUser.username, user.username);
  assert.ok(otherUser.password_hash !== user.password_hash);
});

test('TC-01 validates headers before parsing, strict JSON fields and Unicode lengths', async (t) => {
  const f = await fixture(t);
  for (const path of ['register', 'verify-email', 'resend-verification']) {
    for (const origin of [false, 'null', 'http://127.0.0.1:5174']) {
      const result = await f.post(path, {}, { origin, contentType: 'text/plain', raw: '{' });
      assertError(result, 403, 'FORBIDDEN');
    }
    assertError(await f.post(path, {}, { contentType: 'text/plain' }), 415, 'UNSUPPORTED_MEDIA_TYPE');
  }
  const invalidJson = assertError(await f.post('register', {}, { raw: '{' }), 400, 'VALIDATION_ERROR');
  assert.equal(invalidJson.details, undefined);
  assertError(await f.register({ username: 'x'.repeat(128 * 1024) }), 413, 'PAYLOAD_TOO_LARGE');
  const invalidFields = assertError(await f.register({ username: ' 👋 ', email: 'invalid',
    password: 'a'.repeat(11), role: 'admin' }), 400, 'VALIDATION_ERROR').details.fields;
  assert.deepEqual(invalidFields.map(({ field }) => field).sort(),
    ['body.email', 'body.password', 'body.role', 'body.username']);
  assert.ok(invalidFields.every(({ reason }) => typeof reason === 'string' && reason.length > 0));
  const tooLong = assertError(await f.register({ username: '👋'.repeat(51), password: '👋'.repeat(129) }),
    400, 'VALIDATION_ERROR');
  assert.deepEqual(tooLong.details.fields.map(({ field }) => field).sort(), ['body.password', 'body.username']);
  assert.equal(assertError(await f.register({ username: 'test\0name' }),
    400, 'VALIDATION_ERROR').details.fields[0].field, 'body.username');
  assert.equal(assertError(await f.post('register?extra=1', f.registration),
    400, 'VALIDATION_ERROR').details.fields[0].field, 'query.extra');
  assert.equal(assertError(await f.verify(123456), 400, 'VALIDATION_ERROR').details.fields[0].field, 'body.otp');

  const otherEmail = `${randomUUID()}@example.test`;
  f.emails.push(otherEmail);
  assert.equal((await f.post('register/', { ...f.registration, username: ' 👋👋 ',
    password: '👋'.repeat(12) })).status, 201);
  assert.equal((await f.register({ email: otherEmail, username: '👋'.repeat(50),
    password: '👋'.repeat(128) })).status, 201);
});

test('TC-01 reuses the ID at 24 hours and changes the current credentials atomically', async (t) => {
  const f = await fixture(t);
  assert.equal((await f.register()).status, 201);
  const user = await getUser(f.email);
  const [oldOtp] = await challenges(f.email);

  await age(oldOtp.id, 24 * 60 * 60 - 5);
  const tooSoon = await f.register({ username: 'New name', password: replacementPassword });
  assert.deepEqual(assertError(tooSoon, 409, 'CONFLICT').details, { nextAction: 'resendVerification' });
  await age(oldOtp.id, 24 * 60 * 60 + 1);
  const replaced = await f.register({ username: ' New name ', password: replacementPassword });
  assert.equal(replaced.status, 202);
  assert.deepEqual(replaced.body, pending);
  const updated = await getUser(f.email);
  assert.equal(updated.id, user.id);
  assert.equal(updated.username, 'New name');
  assert.ok(updated.password_hash !== user.password_hash);
  const [current, previous] = await challenges(f.email);
  assert.equal(previous.id, oldOtp.id);
  assert.ok(previous.invalidated_at);
  assertError(await f.verify(f.sentOtps.at(-1)), 400, 'VALIDATION_ERROR');
  assertError(await f.resend(), 400, 'VALIDATION_ERROR');
  assert.equal((await challenges(f.email))[0].id, current.id);
  assert.equal((await challenges(f.email))[0].failed_attempts, 0);
  assert.equal((await f.verify(f.sentOtps.at(-1), { password: replacementPassword })).status, 200);
});

test('TC-01 concurrent registration of one email commits one user and one delivery', async (t) => {
  const f = await fixture(t);
  const [first, second] = await Promise.all([f.register(), f.register({ email: f.email.toUpperCase() })]);
  assert.deepEqual([first.status, second.status].sort(), [201, 409]);
  assert.equal(f.sentOtps.length, 1);
  assert.equal((await challenges(f.email)).length, 1);
  const { rows: [{ count }] } = await pool.query('SELECT count(*)::int FROM public.users WHERE email = $1', [f.email]);
  assert.equal(count, 1);
});

test('TC-02 verifies once, consumes the OTP atomically and leaves login separate', async (t) => {
  const f = await fixture(t);
  await f.register();
  const otp = f.sentOtps[0];
  assertError(await f.verify(otp, { password: password.trim() }), 400, 'VALIDATION_ERROR');
  assertError(await f.resend({ password: password.trim() }), 400, 'VALIDATION_ERROR');
  assert.equal((await challenges(f.email))[0].failed_attempts, 0);
  const results = await Promise.all([f.verify(otp), f.verify(otp)]);
  assert.deepEqual(results.map((result) => result.status).sort(), [200, 400]);
  const success = results.find((result) => result.status === 200);
  assert.deepEqual(success.body, verified);
  assert.equal(success.headers.get('Set-Cookie'), null);
  const user = await getUser(f.email);
  const [challenge] = await challenges(f.email);
  assert.ok(user.email_verified_at);
  assert.deepEqual(user.email_verified_at, challenge.consumed_at);
  assert.equal(challenge.invalidated_at, null);
  const { rowCount } = await pool.query('SELECT id FROM public.auth_sessions WHERE user_id = $1', [user.id]);
  assert.equal(rowCount, 0);
  assertError(await f.resend(), 400, 'VALIDATION_ERROR');
  const duplicate = assertError(await f.register(), 409, 'CONFLICT');
  assert.equal(duplicate.details, undefined);
});

test('TC-02 rejects expired, replaced and exhausted codes and only counts incorrect comparisons', async (t) => {
  const f = await fixture(t);
  await f.register();
  const [original] = await challenges(f.email);
  await age(original.id, 301);
  assertError(await f.verify(f.sentOtps[0]), 400, 'VALIDATION_ERROR');
  assert.equal((await challenges(f.email))[0].failed_attempts, 0);
  assert.equal((await f.resend()).status, 202);

  const [fresh] = await challenges(f.email);
  await age(fresh.id, 61);
  const resent = await f.resend();
  assert.equal(resent.status, 202);
  assert.deepEqual(resent.body, pending);
  assert.ok((await challenges(f.email))[1].invalidated_at);
  assert.ok(f.sentOtps[1] !== f.sentOtps[2]);

  for (const attempt of [1, 2, 3]) {
    const wrongCode = attempt === 1 ? f.sentOtps[1] : differentOtp(f.sentOtps[2]);
    const invalid = assertError(await f.verify(wrongCode), 400, 'VALIDATION_ERROR');
    assert.equal(invalid.details, undefined);
    const [latest] = await challenges(f.email);
    assert.equal(latest.failed_attempts, attempt);
    assert.equal(Boolean(latest.invalidated_at), attempt === 3);
  }
  assertError(await f.verify(f.sentOtps[2]), 400, 'VALIDATION_ERROR');
  assert.equal((await challenges(f.email))[0].failed_attempts, 3);
  assert.equal((await getUser(f.email)).email_verified_at, null);
});

test('TC-02 shares the 60-second and rolling-hour limits across registration and resends', async (t) => {
  const f = await fixture(t);
  await f.register();
  const [initial] = await challenges(f.email);
  await age(initial.id, 55);
  assertRetry(await f.resend(), 5);

  for (let issued = 1; issued < 4; issued++) {
    const [latest] = await challenges(f.email);
    await age(latest.id, 61);
    assert.equal((await f.resend()).status, 202);
  }
  const [latest] = await challenges(f.email);
  await age(latest.id, 61);
  const requests = await Promise.all([f.resend(), f.resend()]);
  assert.deepEqual(requests.map((result) => result.status).sort(), [202, 429]);
  assertRetry(requests.find((result) => result.status === 429), 3600);
  const history = await challenges(f.email);
  assert.equal(history.length, 5);
  assert.equal(f.sentOtps.length, 5);

  await age(history[0].id, 61);
  assertRetry(await f.resend(), 3600);
  await age(history.at(-1).id, 3601);
  assert.equal((await f.resend()).status, 202);
});

test('TC-01/02 records a rejected send, counts it and accepts an OTP after an uncertain send', async (t) => {
  const f = await fixture(t);
  f.provider(() => { throw smtpRejection(); });
  assertError(await f.register(), 503, 'SERVICE_UNAVAILABLE');
  const [failed] = await challenges(f.email);
  assert.equal(failed.delivery_status, 'failed');
  assert.ok(failed.invalidated_at);
  assert.equal((await getUser(f.email)).email_verified_at, null);
  assertError(await f.verify(f.sentOtps[0]), 400, 'VALIDATION_ERROR');
  assertRetry(await f.resend(), 60);

  await age(failed.id, 61);
  f.provider(() => { throw new Error('Synthetic dropped SMTP connection'); });
  assert.equal((await f.resend()).status, 202);
  const [connectionError] = await challenges(f.email);
  assert.equal(connectionError.delivery_status, 'unknown');
  await age(connectionError.id, 61);
  f.provider(({ signal }) => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
  }));
  const result = await f.resend();
  assert.equal(result.status, 202);
  assert.deepEqual(result.body, pending);
  const [unknown] = await challenges(f.email);
  assert.equal(unknown.delivery_status, 'unknown');
  assert.equal(unknown.invalidated_at, null);
  assert.equal(unknown.expires_at - unknown.created_at, 300_000);
  assert.equal((await f.verify(f.sentOtps.at(-1))).status, 200);
});

test('TC-02 retries a fresh reservation, then preserves consumption on a late provider result', async (t) => {
  const f = await fixture(t);
  const entered = Promise.withResolvers();
  const providerResponse = Promise.withResolvers();
  f.provider(async () => {
    entered.resolve();
    await providerResponse.promise;
    throw smtpRejection();
  });
  const registering = f.register();
  try {
    await Promise.race([entered.promise, registering]);
    const [reserved] = await challenges(f.email);
    assert.equal(reserved?.delivery_status, 'reserved');
    const waiting = await f.verify(f.sentOtps[0]);
    const { retryAfterSeconds } = assertError(waiting, 409, 'CONFLICT').details;
    assert.ok(Number.isInteger(retryAfterSeconds) && retryAfterSeconds > 0 && retryAfterSeconds <= 15);
    assert.equal((await challenges(f.email))[0].failed_attempts, 0);
    await age(reserved.id, 16);
    assert.deepEqual((await f.verify(f.sentOtps[0])).body, verified);
    assert.equal((await challenges(f.email))[0].delivery_status, 'unknown');
  } finally {
    providerResponse.resolve();
    await registering;
  }
  assertError(await registering, 503, 'SERVICE_UNAVAILABLE');
  const [final] = await challenges(f.email);
  assert.equal(final.delivery_status, 'failed');
  assert.deepEqual(final.consumed_at, (await getUser(f.email)).email_verified_at);
  assert.equal(final.invalidated_at, null);
});

test('TC-02 removes registration history older than seven days and keeps newer or reset entries', async (t) => {
  const f = await fixture(t);
  await f.register();
  const [original] = await challenges(f.email);
  await age(original.id, 7 * 24 * 60 * 60 + 1);
  await f.resend();
  const [recent] = await challenges(f.email);
  const resetId = randomUUID();
  const user = await getUser(f.email);
  await pool.query(`INSERT INTO public.otp_challenges
    (id, user_id, purpose, code_digest, delivery_status, created_at, expires_at)
    VALUES ($1, $2, 'reset_password', $3, 'accepted', now() - INTERVAL '8 days', now() - INTERVAL '8 days')`,
  [resetId, user.id, Buffer.alloc(32, 7)]);

  await deleteOldRegistrationChallenges(prisma);
  assert.deepEqual((await challenges(f.email)).map(({ id }) => id), [recent.id, resetId]);
});

test('registration refuses to mutate data without configuration', async (t) => {
  const f = await fixture(t, { OTP_HMAC_SECRET_BASE64URL: 'invalid', GMAIL_SMTP_APP_PASSWORD: '' });
  assertError(await f.register(), 503, 'SERVICE_UNAVAILABLE');
  assertError(await f.verify('012345'), 503, 'SERVICE_UNAVAILABLE');
  assertError(await f.resend(), 503, 'SERVICE_UNAVAILABLE');
  assert.equal(await getUser(f.email), undefined);
  assert.equal(f.sentOtps.length, 0);
});

test('verification of an existing OTP only needs the HMAC configuration', async (t) => {
  const f = await fixture(t);
  assert.equal((await f.register()).status, 201);
  const withoutSender = await fixture(t, { GMAIL_SMTP_APP_PASSWORD: '' });
  assertError(await withoutSender.resend({ email: f.email }), 503, 'SERVICE_UNAVAILABLE');
  const result = await withoutSender.verify(f.sentOtps[0], { email: f.email });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, verified);
});

test('verification rolls back OTP consumption when updating the user fails', async (t) => {
  const f = await fixture(t);
  assert.equal((await f.register()).status, 201);
  const user = await getUser(f.email);
  assert.ok(Number.isSafeInteger(user.id));

  // PostgreSQL requires a literal in a CHECK definition. Restrict the check to this fixture.
  await pool.query(`ALTER TABLE public.users ADD CONSTRAINT soundwave_test_reject_verification
    CHECK (id <> ${user.id} OR email_verified_at IS NULL)`);
  try {
    assertError(await f.verify(f.sentOtps[0]), 500, 'INTERNAL_ERROR');
    const [challenge] = await challenges(f.email);
    assert.equal(challenge.consumed_at, null);
    assert.equal((await getUser(f.email)).email_verified_at, null);
  } finally {
    await pool.query('ALTER TABLE public.users DROP CONSTRAINT soundwave_test_reject_verification');
  }

  assert.deepEqual((await f.verify(f.sentOtps[0])).body, verified);
});

test('Auth returns 503 when Prisma loses its database connection', async (t) => {
  const destination = new URL(databaseUrl);
  const sockets = new Set();
  const proxy = createServer((socket) => {
    const upstream = connect({
      host: destination.hostname.replace(/^\[|\]$/g, ''), port: Number(destination.port || 5432),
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
      closed = new Promise((resolve, reject) => proxy.close((error) => error ? reject(error) : resolve()));
      for (const socket of sockets) socket.destroy();
    }
    return closed;
  };
  t.after(disconnect);

  const proxyUrl = new URL(databaseUrl);
  proxyUrl.hostname = '127.0.0.1';
  proxyUrl.port = String(proxy.address().port);
  const f = await fixture(t, { DATABASE_URL: proxyUrl.href });
  assert.equal((await f.register()).status, 201);
  await disconnect();

  assertError(await f.verify(f.sentOtps[0]), 503, 'SERVICE_UNAVAILABLE');
  assertError(await f.register(), 503, 'SERVICE_UNAVAILABLE');
  assert.equal((await challenges(f.email)).length, 1);
  assert.equal((await challenges(f.email))[0].consumed_at, null);
});
