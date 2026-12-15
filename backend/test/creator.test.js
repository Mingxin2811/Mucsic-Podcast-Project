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
import { createCreatorService } from '../src/modules/creator/application/creator.service.js';
import { createCreatorApplicationsRepository } from '../src/modules/creator/infrastructure/creator-applications.repository.js';
import { databaseNow, withTransaction } from '../src/shared/postgres.js';

const databaseUrl = readTestDatabaseUrl();
const pool = createDatabasePool(databaseUrl);
const prisma = createPrismaClient(pool);
const appOrigin = 'http://127.0.0.1:5173';
const jwtSecretBytes = Buffer.alloc(32, 17);
const password = 'creator test password 123';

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
  username = 'Creator Candidate',
  email = `${randomUUID()}@example.test`,
  rawPassword = password,
  role = 'listener',
  verified = true,
  deleted = false,
  createdAtOffsetSeconds = -3600,
} = {}) {
  emails.push(email);
  const passwordHash = await hashPassword(rawPassword);
  const { rows: [user] } = await pool.query(`
    INSERT INTO public.users (username, email, password_hash, role, created_at, email_verified_at, deleted_at)
    VALUES ($1, $2, $3, $4,
      clock_timestamp() + ($5::integer * interval '1 second'),
      CASE WHEN $6::boolean THEN clock_timestamp() ELSE NULL END,
      CASE WHEN $7::boolean THEN clock_timestamp() ELSE NULL END)
    RETURNING id, username, email, role, created_at, email_verified_at, deleted_at
  `, [username, email, passwordHash, role, createdAtOffsetSeconds, verified, deleted]);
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

test('full Creator lifecycle (TC-18): submit, reject, resubmit, approve, immediate role effect and channel PATCH', async () => {
  const emails = [];
  const { app, request, loginAs } = await startApp();
  try {
    // Ensure applicationId and userId differ by creating two accounts first.
    const admin = await createAccount(emails, { username: 'Soundwave Admin', role: 'admin' });
    const listener = await createAccount(emails, {
      username: 'Minh Nguyen',
      createdAtOffsetSeconds: -86400,
    });
    const listenerSession = await loginAs(listener);
    const adminSession = await loginAs(admin);

    // 1. Before any submission, API-36 returns creatorStatus: none, channel: null, applications: [].
    const emptyMe = await request('GET', '/creator-applications/me', {
      cookie: listenerSession.cookie,
    });
    assert.equal(emptyMe.status, 200);
    assert.equal(emptyMe.headers.get('Cache-Control'), 'no-store');
    assert.deepEqual(emptyMe.body, {
      success: true,
      data: {
        creatorStatus: 'none',
        channel: null,
        applications: [],
      },
      pagination: { page: 1, limit: 10, total: 0 },
    });

    // 2. API-35 accepts trailing slash and trims fields; bio whitespace becomes null.
    const firstSubmit = await request('POST', '/creator-applications/', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: {
        channelName: '  Nhạc Buổi Sáng  ',
        activityField: '  Nhạc acoustic  ',
        bio: '   ',
      },
    });
    assert.equal(firstSubmit.status, 201);
    const app1 = firstSubmit.body.data;
    assert.equal(app1.status, 'pending');
    assert.equal(app1.submittedChannelName, 'Nhạc Buổi Sáng');
    assert.equal(app1.activityField, 'Nhạc acoustic');
    assert.equal(app1.submittedBio, null);
    assert.equal(app1.reviewedAt, null);
    assert.equal(app1.reviewedBy, null);
    assert.equal(app1.rejectionReason, null);
    assert.notEqual(app1.submittedAt, listener.created_at.toISOString());
    assert.ok(Date.parse(app1.submittedAt) > listener.created_at.getTime());

    // Duplicate submission while pending returns 409.
    const dupSubmit = await request('POST', '/creator-applications', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: { channelName: 'Kênh Khác', activityField: 'Podcast' },
    });
    assertError(dupSubmit, 409, 'CONFLICT');

    // 3. API-24 lists pending application with username & email.
    const pendingList = await request('GET', '/admin/creators/pending', {
      cookie: adminSession.cookie,
    });
    assert.equal(pendingList.status, 200);
    assert.equal(pendingList.headers.get('Cache-Control'), 'no-store');
    assert.equal(pendingList.body.pagination.total, 1);
    assert.equal(pendingList.body.data[0].applicationId, app1.applicationId);
    assert.equal(pendingList.body.data[0].username, 'Minh Nguyen');
    assert.equal(pendingList.body.data[0].email, listener.email);

    // 4. API-25 reject keeps role as listener and records reviewer/reason.
    const rejectResult = await request('PATCH', `/admin/creators/${app1.applicationId}/review`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: {
        decision: 'reject',
        rejectionReason: '  Vui lòng bổ sung mô tả kênh rõ hơn.  ',
      },
    });
    assert.equal(rejectResult.status, 200);
    assert.equal(rejectResult.body.data.role, 'listener');
    assert.equal(rejectResult.body.data.application.status, 'rejected');
    assert.equal(rejectResult.body.data.application.reviewedBy, admin.id);
    assert.ok(rejectResult.body.data.application.reviewedAt);
    assert.equal(
      rejectResult.body.data.application.rejectionReason,
      'Vui lòng bổ sung mô tả kênh rõ hơn.',
    );

    // Re-reviewing an already rejected application returns 409.
    const reReview = await request('PATCH', `/admin/creators/${app1.applicationId}/review`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { decision: 'approve' },
    });
    assertError(reReview, 409, 'CONFLICT');

    // Rejected listener still cannot edit channel.
    const editBeforeApprove = await request('PATCH', '/creator/channel', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: { channelName: 'Không Được Phép' },
    });
    assertError(editBeforeApprove, 403, 'FORBIDDEN');

    // 5. Rejected listener can resubmit; API-36 returns history newest first.
    const secondSubmit = await request('POST', '/creator-applications', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: {
        channelName: 'Acoustic Studio',
        activityField: 'Âm nhạc độc lập',
        bio: 'Chia sẻ bản thu mộc hàng tuần',
      },
    });
    assert.equal(secondSubmit.status, 201);
    const app2 = secondSubmit.body.data;
    assert.notEqual(app2.applicationId, app1.applicationId);
    assert.notEqual(app2.applicationId, listener.id);

    const historyPage1 = await request('GET', '/creator-applications/me?page=1&limit=1', {
      cookie: listenerSession.cookie,
    });
    assert.equal(historyPage1.status, 200);
    assert.equal(historyPage1.body.data.creatorStatus, 'pending');
    assert.equal(historyPage1.body.data.channel, null);
    assert.equal(historyPage1.body.data.applications.length, 1);
    assert.equal(historyPage1.body.data.applications[0].applicationId, app2.applicationId);
    assert.deepEqual(historyPage1.body.pagination, { page: 1, limit: 1, total: 2 });

    const historyPage2 = await request('GET', '/creator-applications/me?page=2&limit=1', {
      cookie: listenerSession.cookie,
    });
    assert.equal(historyPage2.status, 200);
    assert.equal(historyPage2.body.data.applications[0].applicationId, app1.applicationId);

    // 6. Admin approves app2 -> role becomes creator immediately for existing session cookie!
    const approveResult = await request('PATCH', `/admin/creators/${app2.applicationId}/review/`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { decision: 'approve' },
    });
    assert.equal(approveResult.status, 200);
    assert.equal(approveResult.body.data.role, 'creator');
    assert.equal(approveResult.body.data.application.status, 'approved');
    assert.equal(approveResult.body.data.application.reviewedBy, admin.id);
    assert.equal(approveResult.body.data.application.rejectionReason, null);

    // Verify immediate effect on pre-approval cookie via /api/auth/me (TC-05 + TC-18).
    const meAfterApprove = await request('GET', '/auth/me', {
      cookie: listenerSession.cookie,
    });
    assert.equal(meAfterApprove.status, 200);
    assert.equal(meAfterApprove.body.data.role, 'creator');
    assert.equal(meAfterApprove.body.data.creatorStatus, 'approved');
    assert.equal(meAfterApprove.body.data.channelName, 'Acoustic Studio');
    assert.equal(meAfterApprove.body.data.bio, 'Chia sẻ bản thu mộc hàng tuần');

    // Approved creator can no longer submit a new application with the same session.
    const submitAfterApprove = await request('POST', '/creator-applications', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: { channelName: 'Kênh Mới', activityField: 'Podcast' },
    });
    assertError(submitAfterApprove, 403, 'FORBIDDEN');

    // 7. API-37: PATCH channelName only preserves bio; PATCH bio: null clears bio; snapshot unchanged.
    const patchName = await request('PATCH', '/creator/channel', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: { channelName: '  Acoustic Live VN  ' },
    });
    assert.equal(patchName.status, 200);
    assert.deepEqual(patchName.body.data, {
      channelName: 'Acoustic Live VN',
      bio: 'Chia sẻ bản thu mộc hàng tuần',
    });

    const patchBioNull = await request('PATCH', '/creator/channel', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: { bio: null },
    });
    assert.equal(patchBioNull.status, 200);
    assert.deepEqual(patchBioNull.body.data, {
      channelName: 'Acoustic Live VN',
      bio: null,
    });

    // Verify submittedChannelName/submittedBio snapshot and role are preserved.
    const meAppsAfterPatch = await request('GET', '/creator-applications/me', {
      cookie: listenerSession.cookie,
    });
    assert.equal(meAppsAfterPatch.status, 200);
    assert.equal(meAppsAfterPatch.body.data.creatorStatus, 'approved');
    assert.deepEqual(meAppsAfterPatch.body.data.channel, {
      channelName: 'Acoustic Live VN',
      bio: null,
    });
    assert.equal(meAppsAfterPatch.body.data.applications[0].submittedChannelName, 'Acoustic Studio');
    assert.equal(meAppsAfterPatch.body.data.applications[0].submittedBio, 'Chia sẻ bản thu mộc hàng tuần');

    const meFinal = await request('GET', '/auth/me', { cookie: listenerSession.cookie });
    assert.equal(meFinal.status, 200);
    assert.equal(meFinal.body.data.role, 'creator');
    assert.equal(meFinal.body.data.channelName, 'Acoustic Live VN');
    assert.equal(meFinal.body.data.bio, null);
  } finally {
    await app.close();
    await cleanupAccounts(emails);
  }
});

test('API-24 orders pending applications oldest first and excludes banned applicants', async () => {
  const emails = [];
  const { app, request, loginAs } = await startApp();
  try {
    const admin = await createAccount(emails, { role: 'admin' });
    const u1 = await createAccount(emails, { username: 'User One' });
    const u2 = await createAccount(emails, { username: 'User Two' });
    const u3 = await createAccount(emails, { username: 'User Three' });
    const adminSession = await loginAs(admin);

    const sameTime = new Date('2026-12-01T08:00:00.000Z');
    const laterTime = new Date('2026-12-01T09:00:00.000Z');
    const { rows: [a1] } = await pool.query(`
      INSERT INTO public.creator_applications (user_id, submitted_channel_name, activity_field, submitted_at)
      VALUES ($1, 'Kênh 1', 'Nhạc trẻ', $2) RETURNING id
    `, [u1.id, sameTime]);
    const { rows: [a2] } = await pool.query(`
      INSERT INTO public.creator_applications (user_id, submitted_channel_name, activity_field, submitted_at)
      VALUES ($1, 'Kênh 2', 'Podcast', $2) RETURNING id
    `, [u2.id, sameTime]);
    const { rows: [a3] } = await pool.query(`
      INSERT INTO public.creator_applications (user_id, submitted_channel_name, activity_field, submitted_at)
      VALUES ($1, 'Kênh 3', 'Indie', $2) RETURNING id
    `, [u3.id, laterTime]);

    // Ban u2 so u2's pending application must be excluded from API-24 and rejected on API-25.
    await pool.query('UPDATE public.users SET deleted_at = clock_timestamp() WHERE id = $1', [u2.id]);

    const page1 = await request('GET', '/admin/creators/pending?page=1&limit=1', {
      cookie: adminSession.cookie,
    });
    assert.equal(page1.status, 200);
    assert.deepEqual(page1.body.pagination, { page: 1, limit: 1, total: 2 });
    assert.equal(page1.body.data[0].applicationId, a1.id);

    const page2 = await request('GET', '/admin/creators/pending?page=2&limit=1', {
      cookie: adminSession.cookie,
    });
    assert.equal(page2.status, 200);
    assert.equal(page2.body.data[0].applicationId, a3.id);

    // Past last page returns empty list with accurate total.
    const page99 = await request('GET', '/admin/creators/pending?page=99&limit=10', {
      cookie: adminSession.cookie,
    });
    assert.equal(page99.status, 200);
    assert.deepEqual(page99.body.data, []);
    assert.equal(page99.body.pagination.total, 2);

    // Reviewing banned applicant's pending application returns 409 CONFLICT.
    const reviewBanned = await request('PATCH', `/admin/creators/${a2.id}/review`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { decision: 'approve' },
    });
    assertError(reviewBanned, 409, 'CONFLICT');
  } finally {
    await app.close();
    await cleanupAccounts(emails);
  }
});

test('enforces DEC-017 check order, roles, Unicode length limits, pagination and error contracts', async () => {
  const emails = [];
  const { app, request, loginAs } = await startApp();
  try {
    const admin = await createAccount(emails, { role: 'admin' });
    const listener = await createAccount(emails, { role: 'listener' });
    const creator = await createAccount(emails, { role: 'creator' });
    await pool.query(`
      INSERT INTO public.creator_applications (
        user_id, submitted_channel_name, activity_field, status,
        submitted_at, reviewed_by, reviewed_at, channel_name
      ) VALUES ($1, 'Approved Channel', 'Music', 'approved',
        clock_timestamp() - interval '1 minute', $2, clock_timestamp(), 'Approved Channel')
    `, [creator.id, admin.id]);

    const adminSession = await loginAs(admin);
    const listenerSession = await loginAs(listener);
    const creatorSession = await loginAs(creator);

    // 1. Origin before session/content-type (DEC-017).
    const missingOriginAndSession = await request('POST', '/creator-applications', {
      body: { channelName: 'Test', activityField: 'Music' },
    });
    assertError(missingOriginAndSession, 403, 'FORBIDDEN');

    const nullOrigin = await request('POST', '/creator-applications', {
      origin: 'null',
      contentType: 'application/json',
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: { channelName: 'Test', activityField: 'Music' },
    });
    assertError(nullOrigin, 403, 'FORBIDDEN');

    // 2. Content-Type checked before session.
    const wrongContentType = await request('POST', '/creator-applications', {
      origin: appOrigin,
      contentType: 'text/plain',
      raw: '{}',
    });
    assertError(wrongContentType, 415, 'UNSUPPORTED_MEDIA_TYPE');

    // 3. Session checked before CSRF; returns 401 with challenge & no-store.
    const missingSession = await request('POST', '/creator-applications', {
      origin: appOrigin,
      contentType: 'application/json',
      body: { channelName: 'Test', activityField: 'Music' },
    });
    assertUnauthorized(missingSession);

    const missingSessionGet = await request('GET', '/creator-applications/me');
    assertUnauthorized(missingSessionGet);

    // 4. CSRF checked before role.
    const missingCsrf = await request('POST', '/creator-applications', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      body: { channelName: 'Test', activityField: 'Music' },
    });
    assertError(missingCsrf, 403, 'FORBIDDEN');

    // 5. Role checks across endpoints.
    assertError(await request('GET', '/admin/creators/pending', { cookie: listenerSession.cookie }), 403, 'FORBIDDEN');
    assertError(await request('GET', '/admin/creators/pending', { cookie: creatorSession.cookie }), 403, 'FORBIDDEN');
    assertError(await request('POST', '/creator-applications', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { channelName: 'Admin Try', activityField: 'Music' },
    }), 403, 'FORBIDDEN');
    assertError(await request('PATCH', '/creator/channel', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { channelName: 'Admin Try' },
    }), 403, 'FORBIDDEN');
    assertError(await request('PATCH', '/admin/creators/1/review', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      body: { decision: 'approve' },
    }), 403, 'FORBIDDEN');

    // 6. Malformed JSON -> 400; > 128 KiB -> 413.
    assertError(await request('POST', '/creator-applications', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      raw: '{"channelName":',
    }), 400, 'VALIDATION_ERROR');

    assertError(await request('POST', '/creator-applications', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: { channelName: 'Ab', activityField: 'Cd', bio: 'a'.repeat(140 * 1024) },
    }), 413, 'PAYLOAD_TOO_LARGE');

    // 7. Unicode code point boundaries (astral char '🎵' counts as 1 code point, not 2 UTF-16 units).
    const invalidSubmit = await request('POST', '/creator-applications?extra=1', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: {
        channelName: ' 🎵 ',
        activityField: '🎵'.repeat(101),
        bio: '🎵'.repeat(1001),
        unknownKey: true,
      },
    });
    const submitErr = assertError(invalidSubmit, 400, 'VALIDATION_ERROR');
    const submitFields = submitErr.details.fields.map((item) => item.field);
    assert.ok(submitFields.includes('query.extra'));
    assert.ok(submitFields.includes('body.channelName'));
    assert.ok(submitFields.includes('body.activityField'));
    assert.ok(submitFields.includes('body.bio'));
    assert.ok(submitFields.includes('body.unknownKey'));

    // Exact Unicode boundary (2 chars, 100 chars, 1000 chars) succeeds!
    const exactBoundary = await request('POST', '/creator-applications', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: {
        channelName: '🎵'.repeat(2),
        activityField: '🎵'.repeat(100),
        bio: '🎵'.repeat(1000),
      },
    });
    assert.equal(exactBoundary.status, 201);
    const pendingId = exactBoundary.body.data.applicationId;

    // 8. API-37 validation: empty PATCH and channelName: null rejected.
    assertError(await request('PATCH', '/creator/channel', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      body: {},
    }), 400, 'VALIDATION_ERROR');

    const nullChannelName = await request('PATCH', '/creator/channel', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      body: { channelName: null },
    });
    assert.equal(
      assertError(nullChannelName, 400, 'VALIDATION_ERROR').details.fields[0].field,
      'body.channelName',
    );

    // 9. API-25 validation: invalid IDs, approve with rejectionReason, reject without/over-500 reason, 404.
    for (const badId of ['0', '-5', 'abc', '2147483648']) {
      const res = await request('PATCH', `/admin/creators/${badId}/review`, {
        origin: appOrigin,
        contentType: 'application/json',
        cookie: adminSession.cookie,
        csrfToken: adminSession.csrfToken,
        body: { decision: 'approve' },
      });
      const err = assertError(res, 400, 'VALIDATION_ERROR');
      assert.ok(err.details.fields.some((f) => f.field === 'params.id'));
    }

    assertError(await request('PATCH', '/admin/creators/999999999/review', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { decision: 'approve' },
    }), 404, 'NOT_FOUND');

    const approveWithReason = await request('PATCH', `/admin/creators/${pendingId}/review`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { decision: 'approve', rejectionReason: null },
    });
    assert.ok(
      assertError(approveWithReason, 400, 'VALIDATION_ERROR')
        .details.fields.some((f) => f.field === 'body.rejectionReason'),
    );

    const rejectEmptyReason = await request('PATCH', `/admin/creators/${pendingId}/review`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { decision: 'reject', rejectionReason: '   ' },
    });
    assert.ok(
      assertError(rejectEmptyReason, 400, 'VALIDATION_ERROR')
        .details.fields.some((f) => f.field === 'body.rejectionReason'),
    );

    const rejectTooLong = await request('PATCH', `/admin/creators/${pendingId}/review`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { decision: 'reject', rejectionReason: '🎵'.repeat(501) },
    });
    assert.ok(
      assertError(rejectTooLong, 400, 'VALIDATION_ERROR')
        .details.fields.some((f) => f.field === 'body.rejectionReason'),
    );

    // Exact 500 Unicode code points succeeds on reject.
    const rejectExact500 = await request('PATCH', `/admin/creators/${pendingId}/review`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { decision: 'reject', rejectionReason: '🎵'.repeat(500) },
    });
    assert.equal(rejectExact500.status, 200);

    // 10. Pagination query validation: duplicate, out-of-range, unknown query.
    for (const query of ['?page=1&page=2', '?limit=101', '?page=0', '?limit=0', '?foo=bar']) {
      assertError(await request('GET', `/creator-applications/me${query}`, {
        cookie: listenerSession.cookie,
      }), 400, 'VALIDATION_ERROR');
      assertError(await request('GET', `/admin/creators/pending${query}`, {
        cookie: adminSession.cookie,
      }), 400, 'VALIDATION_ERROR');
    }
  } finally {
    await app.close();
    await cleanupAccounts(emails);
  }
});

test('concurrent submit and concurrent admin reviews follow DEC-022 locking without deadlock', async () => {
  const emails = [];
  const { app, request, loginAs } = await startApp();
  try {
    // Create admin1 < applicant < admin2 so both lock directions (adminId < applicantId and adminId > applicantId) execute concurrently!
    const admin1 = await createAccount(emails, { username: 'Admin Low', role: 'admin' });
    const applicant = await createAccount(emails, { username: 'Concurrent Applicant', role: 'listener' });
    const admin2 = await createAccount(emails, { username: 'Admin High', role: 'admin' });
    assert.ok(admin1.id < applicant.id && applicant.id < admin2.id);

    const applicantSession = await loginAs(applicant);
    const admin1Session = await loginAs(admin1);
    const admin2Session = await loginAs(admin2);

    // 1. Two concurrent submissions -> exactly one 201 and one 409.
    const submitResults = await Promise.all([
      request('POST', '/creator-applications', {
        origin: appOrigin,
        contentType: 'application/json',
        cookie: applicantSession.cookie,
        csrfToken: applicantSession.csrfToken,
        body: { channelName: 'Concurrent Channel A', activityField: 'Music' },
      }),
      request('POST', '/creator-applications', {
        origin: appOrigin,
        contentType: 'application/json',
        cookie: applicantSession.cookie,
        csrfToken: applicantSession.csrfToken,
        body: { channelName: 'Concurrent Channel B', activityField: 'Podcast' },
      }),
    ]);
    const submitStatuses = submitResults.map((r) => r.status).sort((a, b) => a - b);
    assert.deepEqual(submitStatuses, [201, 409]);

    const created = submitResults.find((r) => r.status === 201).body.data;
    const { rows: pendingRows } = await pool.query(
      'SELECT id FROM public.creator_applications WHERE user_id = $1 AND status = $2',
      [applicant.id, 'pending'],
    );
    assert.equal(pendingRows.length, 1);

    // 2. Two Admins concurrently review the same pending application -> exactly one 200 and one 409.
    const reviewResults = await Promise.all([
      request('PATCH', `/admin/creators/${created.applicationId}/review`, {
        origin: appOrigin,
        contentType: 'application/json',
        cookie: admin1Session.cookie,
        csrfToken: admin1Session.csrfToken,
        body: { decision: 'approve' },
      }),
      request('PATCH', `/admin/creators/${created.applicationId}/review`, {
        origin: appOrigin,
        contentType: 'application/json',
        cookie: admin2Session.cookie,
        csrfToken: admin2Session.csrfToken,
        body: { decision: 'reject', rejectionReason: 'Thiếu thông tin' },
      }),
    ]);
    const reviewStatuses = reviewResults.map((r) => r.status).sort((a, b) => a - b);
    assert.deepEqual(reviewStatuses, [200, 409]);

    const winner = reviewResults.find((r) => r.status === 200).body.data;
    const { rows: [dbUser] } = await pool.query('SELECT role FROM public.users WHERE id = $1', [applicant.id]);
    const { rows: [dbApp] } = await pool.query(
      'SELECT status, reviewed_by FROM public.creator_applications WHERE id = $1',
      [created.applicationId],
    );
    assert.equal(dbApp.status, winner.application.status);
    assert.equal(dbApp.reviewed_by, winner.application.reviewedBy);
    assert.equal(dbUser.role, winner.role);
  } finally {
    await app.close();
    await cleanupAccounts(emails);
  }
});

test('approve transaction rolls back creator_applications atomically if users.role update fails', async () => {
  const emails = [];
  try {
    const admin = await createAccount(emails, { role: 'admin' });
    const listener = await createAccount(emails, { role: 'listener' });
    const { rows: [pending] } = await pool.query(`
      INSERT INTO public.creator_applications (user_id, submitted_channel_name, activity_field, submitted_at)
      VALUES ($1, 'Atomic Channel', 'Indie', clock_timestamp()) RETURNING id
    `, [listener.id]);

    const applications = createCreatorApplicationsRepository(prisma);
    const service = createCreatorService({
      applications,
      userAccess: {
        lockAccountById: async (tx, id) => {
          const [row] = await tx.$queryRaw`
            SELECT id, role, email_verified_at AS "emailVerifiedAt", deleted_at AS "deletedAt"
            FROM public.users WHERE id = ${id}::integer FOR UPDATE
          `;
          return row;
        },
        lockAccountsByIds: async (tx, ids) => {
          const locked = new Map();
          for (const id of [...new Set(ids)].sort((a, b) => a - b)) {
            const [row] = await tx.$queryRaw`
              SELECT id, role, email_verified_at AS "emailVerifiedAt", deleted_at AS "deletedAt"
              FROM public.users WHERE id = ${id}::integer FOR UPDATE
            `;
            if (row) locked.set(row.id, row);
          }
          return locked;
        },
        updateRole: async () => {
          throw new Error('Simulated role update failure');
        },
      },
      withTransaction: (run) => withTransaction(prisma, run),
      databaseNow,
    });

    await assert.rejects(
      service.reviewApplication({
        adminUserId: admin.id,
        applicationId: pending.id,
        decision: 'approve',
        rejectionReason: null,
      }),
      /Simulated role update failure/,
    );

    const { rows: [dbApp] } = await pool.query(
      'SELECT status, reviewed_by, channel_name FROM public.creator_applications WHERE id = $1',
      [pending.id],
    );
    const { rows: [dbUser] } = await pool.query('SELECT role FROM public.users WHERE id = $1', [listener.id]);
    assert.equal(dbApp.status, 'pending');
    assert.equal(dbApp.reviewed_by, null);
    assert.equal(dbApp.channel_name, null);
    assert.equal(dbUser.role, 'listener');
  } finally {
    await cleanupAccounts(emails);
  }
});

test('Creator routes return 503 SERVICE_UNAVAILABLE when PostgreSQL becomes unreachable', async () => {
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
    const listener = await createAccount(emails, { role: 'listener' });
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
