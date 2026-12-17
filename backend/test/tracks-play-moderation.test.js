import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { connect, createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { migrateDatabase } from '../scripts/migrations.js';
import { startServer } from '../src/app.js';
import { createDatabasePool, createPrismaClient } from '../src/config/database.js';
import { readServerConfig, readTestDatabaseUrl } from '../src/config/env.js';
import { hashPassword } from '../src/modules/auth/infrastructure/password.js';
import { runListenCooldownCleanupOnce } from '../src/modules/tracks/application/listen-cooldown-cleanup.js';
import { createTracksService } from '../src/modules/tracks/application/tracks.service.js';
import { GUEST_COOKIE_NAME } from '../src/modules/tracks/infrastructure/guest-cookie.js';
import { createTracksRepository } from '../src/modules/tracks/infrastructure/tracks.repository.js';
import { acquirePlaylistVisibilityLock, databaseNow, withTransaction } from '../src/shared/postgres.js';
import { normalizeSearchText } from '../src/shared/search.js';

const databaseUrl = readTestDatabaseUrl();
const pool = createDatabasePool(databaseUrl);
const prisma = createPrismaClient(pool);
const appOrigin = 'http://127.0.0.1:5173';
const jwtSecretBytes = Buffer.alloc(32, 51);
const guestCookieSecretBytes = Buffer.alloc(32, 73);
const password = 'tracks play moderation test password 123';

const ADMIN_TRACK_KEYS = [
  'artistName',
  'coverImagePath',
  'createdAt',
  'creator',
  'deletedAt',
  'duration',
  'genre',
  'id',
  'playCount',
  'title',
  'trackType',
];

const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

before(() => migrateDatabase(databaseUrl));
after(async () => {
  try {
    await prisma.$disconnect();
  } finally {
    await pool.end();
  }
});

function getSetCookies(headers) {
  return headers.getSetCookie?.() ?? [];
}

function findSetCookie(headers, name) {
  return getSetCookies(headers).find((value) => value.startsWith(`${name}=`));
}

function extractCookiePair(headers, name) {
  const header = findSetCookie(headers, name);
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

function assertAdminTrackShape(item) {
  assert.deepEqual(Object.keys(item).sort(), ADMIN_TRACK_KEYS);
  assert.deepEqual(Object.keys(item.genre).sort(), ['id', 'name', 'slug']);
  assert.deepEqual(Object.keys(item.creator).sort(), ['channelName', 'deletedAt', 'id', 'username']);
  assert.equal(typeof item.id, 'number');
  assert.equal(typeof item.duration, 'number');
  assert.equal(typeof item.playCount, 'number');
  assert.equal(typeof item.createdAt, 'string');
  assert.equal(Object.hasOwn(item, 'audioUrl'), false);
  assert.equal(Object.hasOwn(item, 'audioFilePath'), false);
  assert.equal(Object.hasOwn(item, 'lyrics'), false);
  assert.equal(Object.hasOwn(item, 'description'), false);
}

async function createAccount(emails, {
  username = 'Moderation User',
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
    RETURNING id, username, email, role, deleted_at AS "deletedAt"
  `, [username, email, passwordHash, role, verified, deleted]);
  return { ...user, rawPassword };
}

async function createApprovedCreatorApplication({
  userId,
  reviewedBy,
  channelName = 'Approved Channel',
}) {
  await pool.query(`
    INSERT INTO public.creator_applications
      (user_id, submitted_channel_name, submitted_bio, activity_field, status,
       submitted_at, reviewed_by, reviewed_at, rejection_reason, channel_name, channel_bio)
    VALUES ($1, 'Submitted Name', NULL, 'Music', 'approved',
      '2026-12-01T08:00:00Z', $2, '2026-12-01T09:00:00Z', NULL, $3, 'Channel bio')
  `, [userId, reviewedBy, channelName]);
}

async function createGenre(genreSlugs, { name, slug, description = null }) {
  genreSlugs.push(slug);
  const { rows: [genre] } = await pool.query(`
    INSERT INTO public.genres (name, slug, description)
    VALUES ($1, $2, $3)
    RETURNING id, name, slug, description
  `, [name, slug, description]);
  return genre;
}

async function createTrack({
  title,
  artistName,
  genreId,
  creatorId,
  trackType = 'music',
  duration = 180,
  audioFilePath = `/uploads/audio/${randomUUID()}.mp3`,
  coverImagePath = null,
  playCount = 0,
  createdAt = '2026-12-10T10:00:00.000Z',
  deletedAt = null,
  lyrics = null,
  description = null,
}) {
  const searchText = normalizeSearchText(`${title} ${artistName}`);
  const { rows: [track] } = await pool.query(`
    INSERT INTO public.tracks (
      title, artist_name, genre_id, creator_id, track_type, duration,
      audio_file_path, cover_image_path, search_text, play_count,
      created_at, deleted_at, lyrics, description
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::timestamptz, $12::timestamptz, $13, $14)
    RETURNING id, title, artist_name AS "artistName", genre_id AS "genreId",
      creator_id AS "creatorId", track_type AS "trackType", duration,
      audio_file_path AS "audioFilePath", cover_image_path AS "coverImagePath",
      play_count AS "playCount", created_at AS "createdAt", deleted_at AS "deletedAt"
  `, [
    title, artistName, genreId, creatorId, trackType, duration,
    audioFilePath, coverImagePath, searchText, playCount,
    createdAt, deletedAt, lyrics, description,
  ]);
  return track;
}

async function cleanupFixture({ emails = [], genreSlugs = [], mediaRoot } = {}) {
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
  if (mediaRoot) {
    await rm(mediaRoot, { recursive: true, force: true });
  }
}

async function startApp(environment = {}) {
  const config = readServerConfig({
    DATABASE_URL: databaseUrl,
    APP_ORIGIN: appOrigin,
    JWT_ISSUER: 'soundwave-api',
    JWT_AUDIENCE: 'soundwave-web',
    JWT_SECRET_BASE64URL: jwtSecretBytes.toString('base64url'),
    GUEST_COOKIE_SECRET_BASE64URL: guestCookieSecretBytes.toString('base64url'),
    ...environment,
  });
  const app = await startServer({ ...config, port: 0 });
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function rawFetch(method, fullPath, {
    body,
    raw,
    origin,
    contentType,
    cookie,
    csrfToken,
  } = {}) {
    const headers = {};
    if (origin !== undefined && origin !== false) headers.Origin = origin;
    if (cookie !== undefined) headers.Cookie = cookie;
    if (csrfToken !== undefined) headers['X-CSRF-Token'] = csrfToken;

    let payload;
    if (raw !== undefined) {
      if (contentType !== undefined && contentType !== false) headers['Content-Type'] = contentType;
      payload = raw;
    } else if (body !== undefined) {
      headers['Content-Type'] = contentType === undefined ? 'application/json' : contentType;
      payload = JSON.stringify(body);
    } else if (contentType !== undefined && contentType !== false) {
      headers['Content-Type'] = contentType;
    }

    const response = await fetch(`${baseUrl}${fullPath}`, {
      method,
      headers,
      body: payload,
      redirect: 'manual',
    });
    const text = await response.text();
    let parsed;
    if (text.length > 0) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }
    return { status: response.status, headers: response.headers, body: parsed, rawText: text };
  }

  function request(method, apiPath, options) {
    return rawFetch(method, `/api${apiPath}`, options);
  }

  async function loginAs(account) {
    const login = await request('POST', '/auth/login', {
      origin: config.appOrigin,
      body: { email: account.email, password: account.rawPassword },
    });
    assert.equal(login.status, 200);
    const cookie = extractCookiePair(login.headers, 'soundwave_session');
    assert.ok(cookie);
    const csrf = await request('GET', '/auth/csrf', { cookie });
    assert.equal(csrf.status, 200);
    return { cookie, csrfToken: csrf.body.data.csrfToken };
  }

  return { app, request, rawFetch, loginAs };
}

async function startTcpProxy(targetUrl) {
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

test('API-08 enforces DEC-017 middleware order, validation, Guest cookie lifecycle, and session fallback (TC-10)', async () => {
  const emails = [];
  const genreSlugs = [];
  const { app, request, loginAs } = await startApp();
  try {
    const creator = await createAccount(emails, { username: 'Play Creator', role: 'creator' });
    const listener = await createAccount(emails, { username: 'Play Listener', role: 'listener' });
    const genre = await createGenre(genreSlugs, { name: 'Play Pop', slug: `play-pop-${randomUUID().slice(0, 6)}` });
    const track = await createTrack({
      title: 'Playable Song',
      artistName: 'Play Artist',
      genreId: genre.id,
      creatorId: creator.id,
      playCount: 10,
    });
    const listenerSession = await loginAs(listener);

    // 1. Missing Origin / wrong Origin / Origin: null -> 403
    assertError(await request('POST', `/tracks/${track.id}/play`, {
      body: { listenedSeconds: 10 },
    }), 403, 'FORBIDDEN');
    assertError(await request('POST', `/tracks/${track.id}/play`, {
      origin: 'null',
      body: { listenedSeconds: 10 },
    }), 403, 'FORBIDDEN');
    assertError(await request('POST', `/tracks/${track.id}/play`, {
      origin: 'http://evil.example',
      body: { listenedSeconds: 10 },
    }), 403, 'FORBIDDEN');

    // 2. Wrong Content-Type -> 415 (checked before session/CSRF)
    assertError(await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      contentType: 'text/plain',
      raw: '{"listenedSeconds":10}',
      cookie: listenerSession.cookie,
    }), 415, 'UNSUPPORTED_MEDIA_TYPE');

    // 3. Valid session + missing/wrong CSRF -> 403 (must NOT fall back to Guest)
    const missingCsrf = await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      cookie: listenerSession.cookie,
      body: { listenedSeconds: 10 },
    });
    assertError(missingCsrf, 403, 'FORBIDDEN');
    assert.equal(findSetCookie(missingCsrf.headers, GUEST_COOKIE_NAME), undefined);

    const wrongCsrf = await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      cookie: listenerSession.cookie,
      csrfToken: 'invalid-csrf-token',
      body: { listenedSeconds: 10 },
    });
    assertError(wrongCsrf, 403, 'FORBIDDEN');

    // 4. Malformed JSON -> 400; > 128 KiB -> 413
    assertError(await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      contentType: 'application/json',
      raw: '{bad json',
    }), 400, 'VALIDATION_ERROR');
    assertError(await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      contentType: 'application/json',
      raw: JSON.stringify({ listenedSeconds: 10, pad: 'x'.repeat(132 * 1024) }),
    }), 413, 'PAYLOAD_TOO_LARGE');

    // 5. Validation failures must NOT issue soundwave_guest cookie
    for (const badBody of [
      { listenedSeconds: 9.99 },
      { listenedSeconds: 0 },
      { listenedSeconds: -5 },
      { listenedSeconds: '10' },
      { listenedSeconds: null },
      {},
      { listenedSeconds: 10, extra: true },
    ]) {
      const badRes = await request('POST', `/tracks/${track.id}/play`, {
        origin: appOrigin,
        body: badBody,
      });
      assertError(badRes, 400, 'VALIDATION_ERROR');
      assert.equal(findSetCookie(badRes.headers, GUEST_COOKIE_NAME), undefined);
    }

    const badParamAndQuery = await request('POST', '/tracks/2147483648/play?extra=1', {
      origin: appOrigin,
      body: { listenedSeconds: 5 },
    });
    const badParamErr = assertError(badParamAndQuery, 400, 'VALIDATION_ERROR');
    const badFieldSet = new Set(badParamErr.details.fields.map((f) => f.field));
    assert.ok(badFieldSet.has('params.id'));
    assert.ok(badFieldSet.has('query.extra'));
    assert.ok(badFieldSet.has('body.listenedSeconds'));
    assert.equal(findSetCookie(badParamAndQuery.headers, GUEST_COOKIE_NAME), undefined);

    // 6. Guest play with boundary listenedSeconds=10 and trailing slash -> 200 + signed cookie attributes
    const guestPlay1 = await request('POST', `/tracks/${track.id}/play/`, {
      origin: appOrigin,
      body: { listenedSeconds: 10 },
    });
    assert.equal(guestPlay1.status, 200);
    assert.equal(guestPlay1.headers.get('Cache-Control'), 'no-store');
    assert.equal(guestPlay1.body.success, true);
    assert.deepEqual(guestPlay1.body.data, { counted: true, playCount: 11 });

    const setGuestHeader = findSetCookie(guestPlay1.headers, GUEST_COOKIE_NAME);
    assert.ok(setGuestHeader, 'Expected Set-Cookie for soundwave_guest');
    assert.match(setGuestHeader, /HttpOnly/i);
    assert.match(setGuestHeader, /SameSite=Lax/i);
    assert.match(setGuestHeader, /Path=\/api(?:;|$)/i);
    assert.match(setGuestHeader, /Max-Age=604800/i);
    assert.doesNotMatch(setGuestHeader, /;\s*Secure(?:;|$)/i);
    assert.doesNotMatch(setGuestHeader, /;\s*Domain=/i);

    const guestCookiePair = extractCookiePair(guestPlay1.headers, GUEST_COOKIE_NAME);

    // 7. Repeat with valid Guest cookie + decimal listenedSeconds=10.5 -> counted: false, no Set-Cookie
    const guestPlay2 = await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      cookie: guestCookiePair,
      body: { listenedSeconds: 10.5 },
    });
    assert.equal(guestPlay2.status, 200);
    assert.deepEqual(guestPlay2.body.data, { counted: false, playCount: 11 });
    assert.equal(findSetCookie(guestPlay2.headers, GUEST_COOKIE_NAME), undefined);

    // 8. Corrupted / tampered / duplicate soundwave_guest -> replaced with fresh signed UUID after validation
    for (const brokenCookie of [
      `${GUEST_COOKIE_NAME}=not-a-valid-cookie`,
      `${GUEST_COOKIE_NAME}=${randomUUID()}.tampered-signature`,
      `${guestCookiePair}; ${guestCookiePair}`,
    ]) {
      const res = await request('POST', `/tracks/${track.id}/play`, {
        origin: appOrigin,
        cookie: brokenCookie,
        body: { listenedSeconds: 12 },
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.counted, true);
      const replaced = extractCookiePair(res.headers, GUEST_COOKIE_NAME);
      assert.ok(replaced && replaced !== guestCookiePair);
    }

    // 9. Valid session takes priority over Guest cookie (even when broken Guest cookie is sent)
    const authPlay = await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      cookie: `${listenerSession.cookie}; ${GUEST_COOKIE_NAME}=broken-value`,
      csrfToken: listenerSession.csrfToken,
      body: { listenedSeconds: 15 },
    });
    assert.equal(authPlay.status, 200);
    assert.equal(authPlay.body.data.counted, true);
    assert.equal(findSetCookie(authPlay.headers, GUEST_COOKIE_NAME), undefined);
    const { rows: userCooldownRows } = await pool.query(
      'SELECT user_id, guest_id FROM public.listen_cooldowns WHERE track_id = $1 AND user_id = $2',
      [track.id, listener.id],
    );
    assert.equal(userCooldownRows.length, 1);
    assert.equal(userCooldownRows[0].guest_id, null);

    // 10. Revoked session falls back to Guest AND preserves soundwave_session cookie
    const logoutRes = await request('POST', '/auth/logout', {
      origin: appOrigin,
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
    });
    assert.equal(logoutRes.status, 204);

    const revokedFallback = await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      cookie: `${listenerSession.cookie}; ${guestCookiePair}`,
      body: { listenedSeconds: 20 },
    });
    assert.equal(revokedFallback.status, 200);
    assert.equal(revokedFallback.body.data.counted, false);
    assert.equal(findSetCookie(revokedFallback.headers, 'soundwave_session'), undefined);
    assert.equal(findSetCookie(revokedFallback.headers, GUEST_COOKIE_NAME), undefined);

    // Revoked session without Guest cookie -> falls back to Guest, mints soundwave_guest, preserves session cookie
    const revokedNewGuest = await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      cookie: listenerSession.cookie,
      body: { listenedSeconds: 20 },
    });
    assert.equal(revokedNewGuest.status, 200);
    assert.equal(revokedNewGuest.body.data.counted, true);
    assert.equal(findSetCookie(revokedNewGuest.headers, 'soundwave_session'), undefined);
    assert.ok(findSetCookie(revokedNewGuest.headers, GUEST_COOKIE_NAME));
  } finally {
    await app.close();
    await cleanupFixture({ emails, genreSlugs });
  }

  // 11. HTTPS APP_ORIGIN sets Secure flag; missing GUEST_COOKIE_SECRET_BASE64URL -> 503 only for Guest;
  // missing JWT_SECRET_BASE64URL -> Guest without session works, cookie with session -> 503.
  const emails2 = [];
  const genreSlugs2 = [];
  const httpsOrigin = 'https://soundwave.example.test';
  const httpsApp = await startApp({ APP_ORIGIN: httpsOrigin });
  try {
    const creator = await createAccount(emails2, { username: 'HTTPS Creator', role: 'creator' });
    const listener = await createAccount(emails2, { username: 'HTTPS Listener', role: 'listener' });
    const genre = await createGenre(genreSlugs2, { name: 'HTTPS Pop', slug: `https-pop-${randomUUID().slice(0, 6)}` });
    const track = await createTrack({
      title: 'HTTPS Song',
      artistName: 'HTTPS Artist',
      genreId: genre.id,
      creatorId: creator.id,
    });

    const httpsGuest = await httpsApp.request('POST', `/tracks/${track.id}/play`, {
      origin: httpsOrigin,
      body: { listenedSeconds: 10 },
    });
    assert.equal(httpsGuest.status, 200);
    const secureHeader = findSetCookie(httpsGuest.headers, GUEST_COOKIE_NAME);
    assert.ok(secureHeader);
    assert.match(secureHeader, /;\s*Secure(?:;|$)/i);

    const listenerSession = await httpsApp.loginAs(listener);
    await httpsApp.app.close();

    // Restart without GUEST_COOKIE_SECRET_BASE64URL
    const noGuestSecretApp = await startApp({
      APP_ORIGIN: httpsOrigin,
      GUEST_COOKIE_SECRET_BASE64URL: '',
    });
    try {
      const guestFail = await noGuestSecretApp.request('POST', `/tracks/${track.id}/play`, {
        origin: httpsOrigin,
        body: { listenedSeconds: 10 },
      });
      assertError(guestFail, 503, 'SERVICE_UNAVAILABLE');

      const authOk = await noGuestSecretApp.request('POST', `/tracks/${track.id}/play`, {
        origin: httpsOrigin,
        cookie: listenerSession.cookie,
        csrfToken: listenerSession.csrfToken,
        body: { listenedSeconds: 10 },
      });
      assert.equal(authOk.status, 200);
      assert.equal(authOk.body.data.counted, true);
    } finally {
      await noGuestSecretApp.app.close();
    }

    // Restart without JWT_SECRET_BASE64URL
    const noJwtSecretApp = await startApp({
      APP_ORIGIN: appOrigin,
      JWT_SECRET_BASE64URL: '',
    });
    try {
      const guestWithoutSessionOk = await noJwtSecretApp.request('POST', `/tracks/${track.id}/play`, {
        origin: appOrigin,
        body: { listenedSeconds: 10 },
      });
      assert.equal(guestWithoutSessionOk.status, 200);
      assert.equal(guestWithoutSessionOk.body.data.counted, true);

      const withSessionCookieFail = await noJwtSecretApp.request('POST', `/tracks/${track.id}/play`, {
        origin: appOrigin,
        cookie: listenerSession.cookie,
        body: { listenedSeconds: 10 },
      });
      assertError(withSessionCookieFail, 503, 'SERVICE_UNAVAILABLE');
    } finally {
      await noJwtSecretApp.app.close();
    }
  } finally {
    await httpsApp.app.close().catch(() => {});
    await cleanupFixture({ emails: emails2, genreSlugs: genreSlugs2 });
  }
});

test('API-08 enforces 30-minute sliding cooldown, concurrency, atomic rollback, and 7-day cleanup job (TC-10, DEC-022)', async () => {
  const emails = [];
  const genreSlugs = [];
  const mediaRoot = await mkdtemp(path.join(os.tmpdir(), 'soundwave-play-media-'));
  await mkdir(path.join(mediaRoot, 'audio'), { recursive: true });
  const audioName = `${randomUUID()}.mp3`;
  await writeFile(path.join(mediaRoot, 'audio', audioName), Buffer.from('ID3-fake-audio-bytes-for-stream-check'));

  const { app, request, loginAs } = await startApp({ MEDIA_ROOT: mediaRoot });
  try {
    const creator = await createAccount(emails, { username: 'Cooldown Creator', role: 'creator' });
    const bannedCreator = await createAccount(emails, { username: 'Banned Play Creator', role: 'creator', deleted: true });
    const listener = await createAccount(emails, { username: 'Cooldown Listener', role: 'listener' });
    const genre = await createGenre(genreSlugs, { name: 'Cooldown Genre', slug: `cd-${randomUUID().slice(0, 6)}` });

    const track = await createTrack({
      title: 'Cooldown Track',
      artistName: 'Cooldown Artist',
      genreId: genre.id,
      creatorId: creator.id,
      audioFilePath: `/uploads/audio/${audioName}`,
      playCount: 0,
    });
    const deletedTrack = await createTrack({
      title: 'Deleted Play Track',
      artistName: 'Cooldown Artist',
      genreId: genre.id,
      creatorId: creator.id,
      deletedAt: '2026-12-10T12:00:00.000Z',
    });
    const bannedOwnerTrack = await createTrack({
      title: 'Banned Owner Play Track',
      artistName: 'Banned Artist',
      genreId: genre.id,
      creatorId: bannedCreator.id,
    });

    // Soft-deleted / banned-owner / non-existent tracks -> 404 (no Guest cookie issued)
    for (const unavailableId of [deletedTrack.id, bannedOwnerTrack.id, 9999999]) {
      const res = await request('POST', `/tracks/${unavailableId}/play`, {
        origin: appOrigin,
        body: { listenedSeconds: 15 },
      });
      assertError(res, 404, 'NOT_FOUND');
      assert.equal(findSetCookie(res.headers, GUEST_COOKIE_NAME), undefined);
    }

    // GET & HEAD audio must NOT increment play_count
    const headAudio = await request('HEAD', `/tracks/${track.id}/audio`);
    assert.equal(headAudio.status, 200);
    const getAudio = await request('GET', `/tracks/${track.id}/audio`);
    assert.equal(getAudio.status, 200);
    const { rows: [afterAudioRow] } = await pool.query('SELECT play_count FROM public.tracks WHERE id = $1', [track.id]);
    assert.equal(afterAudioRow.play_count, 0);

    // Guest initial play -> counted: true, playCount: 1
    const g1 = await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      body: { listenedSeconds: 10 },
    });
    assert.equal(g1.status, 200);
    assert.deepEqual(g1.body.data, { counted: true, playCount: 1 });
    const guestCookie = extractCookiePair(g1.headers, GUEST_COOKIE_NAME);
    const guestId = guestCookie.slice(`${GUEST_COOKIE_NAME}=`.length).split('.')[0];

    const readLastCounted = async () => {
      const { rows: [row] } = await pool.query(
        'SELECT last_counted_at FROM public.listen_cooldowns WHERE track_id = $1 AND guest_id = $2::uuid',
        [track.id, guestId],
      );
      return row?.last_counted_at;
    };

    // Move last_counted_at to 29m59s ago -> still inside 30-minute window -> counted: false & timestamp unchanged
    await pool.query(
      `UPDATE public.listen_cooldowns
       SET last_counted_at = clock_timestamp() - INTERVAL '29 minutes 59 seconds'
       WHERE track_id = $1 AND guest_id = $2::uuid`,
      [track.id, guestId],
    );
    const beforeIgnored = await readLastCounted();
    const gBefore30 = await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      cookie: guestCookie,
      body: { listenedSeconds: 12 },
    });
    assert.equal(gBefore30.status, 200);
    assert.deepEqual(gBefore30.body.data, { counted: false, playCount: 1 });
    assert.equal((await readLastCounted()).toISOString(), beforeIgnored.toISOString());

    // Move last_counted_at to exact 30m00s ago -> counted: true, playCount: 2
    await pool.query(
      `UPDATE public.listen_cooldowns
       SET last_counted_at = clock_timestamp() - INTERVAL '30 minutes'
       WHERE track_id = $1 AND guest_id = $2::uuid`,
      [track.id, guestId],
    );
    const gAt30 = await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      cookie: guestCookie,
      body: { listenedSeconds: 12 },
    });
    assert.equal(gAt30.status, 200);
    assert.deepEqual(gAt30.body.data, { counted: true, playCount: 2 });

    // Move last_counted_at to 31m ago -> concurrent pair with same Guest cookie -> exactly 1 counted
    await pool.query(
      `UPDATE public.listen_cooldowns
       SET last_counted_at = clock_timestamp() - INTERVAL '31 minutes'
       WHERE track_id = $1 AND guest_id = $2::uuid`,
      [track.id, guestId],
    );
    const [concGuestA, concGuestB] = await Promise.all([
      request('POST', `/tracks/${track.id}/play`, {
        origin: appOrigin,
        cookie: guestCookie,
        body: { listenedSeconds: 15 },
      }),
      request('POST', `/tracks/${track.id}/play`, {
        origin: appOrigin,
        cookie: guestCookie,
        body: { listenedSeconds: 15 },
      }),
    ]);
    assert.equal(concGuestA.status, 200);
    assert.equal(concGuestB.status, 200);
    assert.deepEqual(
      [concGuestA.body.data.counted, concGuestB.body.data.counted].sort(),
      [false, true],
    );
    assert.equal(concGuestA.body.data.playCount, 3);
    assert.equal(concGuestB.body.data.playCount, 3);

    // Guest logs in -> switches identity to userId -> allowed 1 extra count at transition (DEC-010)
    const listenerSession = await loginAs(listener);
    const userPlay1 = await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      cookie: `${listenerSession.cookie}; ${guestCookie}`,
      csrfToken: listenerSession.csrfToken,
      body: { listenedSeconds: 10 },
    });
    assert.equal(userPlay1.status, 200);
    assert.deepEqual(userPlay1.body.data, { counted: true, playCount: 4 });

    // Repeat as authenticated user within 30m -> counted: false
    const userPlay2 = await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: { listenedSeconds: 30 },
    });
    assert.equal(userPlay2.status, 200);
    assert.deepEqual(userPlay2.body.data, { counted: false, playCount: 4 });

    // Concurrent pair for authenticated user at exact 30m boundary -> exactly 1 counted
    await pool.query(
      `UPDATE public.listen_cooldowns
       SET last_counted_at = clock_timestamp() - INTERVAL '30 minutes'
       WHERE track_id = $1 AND user_id = $2`,
      [track.id, listener.id],
    );
    const [concUserA, concUserB] = await Promise.all([
      request('POST', `/tracks/${track.id}/play`, {
        origin: appOrigin,
        cookie: listenerSession.cookie,
        csrfToken: listenerSession.csrfToken,
        body: { listenedSeconds: 10 },
      }),
      request('POST', `/tracks/${track.id}/play`, {
        origin: appOrigin,
        cookie: listenerSession.cookie,
        csrfToken: listenerSession.csrfToken,
        body: { listenedSeconds: 10 },
      }),
    ]);
    assert.equal(concUserA.status, 200);
    assert.equal(concUserB.status, 200);
    assert.deepEqual(
      [concUserA.body.data.counted, concUserB.body.data.counted].sort(),
      [false, true],
    );
    assert.equal(concUserA.body.data.playCount, 5);
    assert.equal(concUserB.body.data.playCount, 5);

    // Atomic rollback check: if incrementPlayCount fails, listen_cooldowns upsert must roll back too
    const baseTracksRepo = createTracksRepository(prisma);
    const failingTracksRepo = {
      ...baseTracksRepo,
      async incrementPlayCount() {
        throw new Error('simulated increment failure');
      },
    };
    const isolatedService = createTracksService({
      tracks: failingTracksRepo,
      userAccess: {
        async lockAccountById(tx, id) {
          const [row] = await tx.$queryRaw`
            SELECT id, deleted_at AS "deletedAt" FROM public.users WHERE id = ${id}::integer FOR UPDATE
          `;
          return row;
        },
      },
      withTransaction: (run) => withTransaction(prisma, run),
      databaseNow,
    });
    const rollbackGuestId = randomUUID();
    await assert.rejects(
      isolatedService.recordPlay({ trackId: track.id, userId: null, guestId: rollbackGuestId }),
      /simulated increment failure/,
    );
    const { rows: rolledBackRows } = await pool.query(
      'SELECT 1 FROM public.listen_cooldowns WHERE track_id = $1 AND guest_id = $2::uuid',
      [track.id, rollbackGuestId],
    );
    assert.equal(rolledBackRows.length, 0);
    const { rows: [unchangedTrack] } = await pool.query(
      'SELECT play_count FROM public.tracks WHERE id = $1',
      [track.id],
    );
    assert.equal(unchangedTrack.play_count, 5);

    // Direct 7-day cleanup job test
    const expiredGuestId = randomUUID();
    const recentGuestId = randomUUID();
    await pool.query(
      `INSERT INTO public.listen_cooldowns (track_id, user_id, guest_id, last_counted_at)
       VALUES
         ($1, NULL, $2::uuid, clock_timestamp() - INTERVAL '7 days 5 minutes'),
         ($1, NULL, $3::uuid, clock_timestamp() - INTERVAL '6 days 23 hours')`,
      [track.id, expiredGuestId, recentGuestId],
    );
    const deletedCount = await runListenCooldownCleanupOnce({ tracksRepository: baseTracksRepo });
    assert.equal(deletedCount, 1);

    const { rows: remainingCooldowns } = await pool.query(
      'SELECT guest_id::text AS "guestId" FROM public.listen_cooldowns WHERE guest_id = ANY($1::uuid[])',
      [[expiredGuestId, recentGuestId]],
    );
    assert.deepEqual(remainingCooldowns.map((r) => r.guestId), [recentGuestId]);

    // Verify startup cleanup deletes > 7 days rows automatically when server starts
    const startupExpiredGuestId = randomUUID();
    await pool.query(
      `INSERT INTO public.listen_cooldowns (track_id, user_id, guest_id, last_counted_at)
       VALUES ($1, NULL, $2::uuid, clock_timestamp() - INTERVAL '8 days')`,
      [track.id, startupExpiredGuestId],
    );
    const restartApp = await startApp({ MEDIA_ROOT: mediaRoot });
    await restartApp.app.close();

    const { rows: afterStartupRows } = await pool.query(
      'SELECT 1 FROM public.listen_cooldowns WHERE guest_id = $1::uuid',
      [startupExpiredGuestId],
    );
    assert.equal(afterStartupRows.length, 0);
  } finally {
    await app.close();
    await cleanupFixture({ emails, genreSlugs, mediaRoot });
  }
});

test('API-26 enforces admin RBAC, independent track/creator status filtering, pagination, and BR-009 Vietnamese search (TC-07, TC-16)', async () => {
  const emails = [];
  const genreSlugs = [];
  const { app, request, loginAs } = await startApp();
  try {
    const tag = randomUUID().slice(0, 8);
    const admin = await createAccount(emails, { username: 'Admin ModList', role: 'admin' });
    const listener = await createAccount(emails, { username: 'Listener ModList', role: 'listener' });
    const activeCreator = await createAccount(emails, { username: 'Active Creator', role: 'creator' });
    const bannedCreator = await createAccount(emails, {
      username: 'Banned Creator',
      role: 'creator',
      deleted: true,
    });
    await createApprovedCreatorApplication({
      userId: activeCreator.id,
      reviewedBy: admin.id,
      channelName: 'M-TP Official',
    });
    await createApprovedCreatorApplication({
      userId: bannedCreator.id,
      reviewedBy: admin.id,
      channelName: 'Banned Studio',
    });

    const genreMusic = await createGenre(genreSlugs, { name: `Pop ${tag}`, slug: `pop-${tag}` });
    const genrePodcast = await createGenre(genreSlugs, { name: `Talk ${tag}`, slug: `talk-${tag}` });

    const tiedTime = '2026-12-08T10:00:00.000Z';
    // 1. Active track + Active creator
    const tActiveActive = await createTrack({
      title: `Nơi Này Có Anh ${tag}`,
      artistName: 'Sơn   Tùng   M-TP',
      genreId: genreMusic.id,
      creatorId: activeCreator.id,
      trackType: 'music',
      playCount: 42100,
      coverImagePath: '/uploads/images/active-cover.jpg',
      createdAt: '2026-12-07T10:00:00.000Z',
    });
    // 2. Active track + Banned creator (MUST appear under status=active and status=all!)
    const tActiveBanned = await createTrack({
      title: `Đường Đến Đỉnh 100%_\\Wildcard ${tag}`,
      artistName: 'Đặng Hồng Đức',
      genreId: genreMusic.id,
      creatorId: bannedCreator.id,
      trackType: 'music',
      playCount: 300,
      createdAt: tiedTime,
    });
    // 3. Deleted track + Active admin creator (channelName null)
    const tDeletedActive = await createTrack({
      title: `Tập Podcast Bị Gỡ ${tag}`,
      artistName: 'Admin Host',
      genreId: genrePodcast.id,
      creatorId: admin.id,
      trackType: 'podcast',
      playCount: 150,
      createdAt: tiedTime,
      deletedAt: '2026-12-09T10:00:00.000Z',
    });
    // 4. Deleted track + Banned creator
    const tDeletedBanned = await createTrack({
      title: `Bản Thu Vi Phạm ${tag}`,
      artistName: 'Nghệ Sĩ Nặc Danh',
      genreId: genrePodcast.id,
      creatorId: bannedCreator.id,
      trackType: 'podcast',
      playCount: 50,
      createdAt: '2026-12-10T10:00:00.000Z',
      deletedAt: '2026-12-11T10:00:00.000Z',
    });

    const adminSession = await loginAs(admin);
    const listenerSession = await loginAs(listener);
    const creatorSession = await loginAs(activeCreator);

    // RBAC checks
    assertUnauthorized(await request('GET', '/admin/tracks'));
    assertError(await request('GET', '/admin/tracks', { cookie: listenerSession.cookie }), 403, 'FORBIDDEN');
    assertError(await request('GET', '/admin/tracks', { cookie: creatorSession.cookie }), 403, 'FORBIDDEN');

    // Default status=all, sorted created_at DESC, id DESC + trailing slash + no-store
    const allRes = await request('GET', `/admin/tracks/?keyword=${encodeURIComponent(tag)}`, {
      cookie: adminSession.cookie,
    });
    assert.equal(allRes.status, 200);
    assert.equal(allRes.headers.get('Cache-Control'), 'no-store');
    assert.equal(allRes.body.success, true);
    assert.deepEqual(allRes.body.pagination, { page: 1, limit: 10, total: 4 });
    assert.deepEqual(
      allRes.body.data.map((item) => item.id),
      [tDeletedBanned.id, tDeletedActive.id, tActiveBanned.id, tActiveActive.id],
    );
    for (const item of allRes.body.data) {
      assertAdminTrackShape(item);
    }

    const activeActiveItem = allRes.body.data.find((i) => i.id === tActiveActive.id);
    assert.equal(activeActiveItem.deletedAt, null);
    assert.equal(activeActiveItem.coverImagePath, '/uploads/images/active-cover.jpg');
    assert.equal(activeActiveItem.creator.channelName, 'M-TP Official');
    assert.equal(activeActiveItem.creator.deletedAt, null);

    const activeBannedItem = allRes.body.data.find((i) => i.id === tActiveBanned.id);
    assert.equal(activeBannedItem.deletedAt, null);
    assert.equal(activeBannedItem.coverImagePath, '/uploads/images/default-cover.png');
    assert.equal(activeBannedItem.creator.channelName, 'Banned Studio');
    assert.ok(activeBannedItem.creator.deletedAt);

    const deletedActiveItem = allRes.body.data.find((i) => i.id === tDeletedActive.id);
    assert.ok(deletedActiveItem.deletedAt);
    assert.equal(deletedActiveItem.creator.channelName, null);
    assert.equal(deletedActiveItem.creator.deletedAt, null);

    const deletedBannedItem = allRes.body.data.find((i) => i.id === tDeletedBanned.id);
    assert.ok(deletedBannedItem.deletedAt);
    assert.ok(deletedBannedItem.creator.deletedAt);

    // status=active filters strictly on tracks.deleted_at -> includes active track of banned creator!
    const activeOnly = await request('GET', `/admin/tracks?status=active&keyword=${encodeURIComponent(tag)}`, {
      cookie: adminSession.cookie,
    });
    assert.equal(activeOnly.status, 200);
    assert.deepEqual(activeOnly.body.data.map((i) => i.id), [tActiveBanned.id, tActiveActive.id]);
    assert.equal(activeOnly.body.pagination.total, 2);

    // status=deleted
    const deletedOnly = await request('GET', `/admin/tracks?status=deleted&keyword=${encodeURIComponent(tag)}`, {
      cookie: adminSession.cookie,
    });
    assert.equal(deletedOnly.status, 200);
    assert.deepEqual(deletedOnly.body.data.map((i) => i.id), [tDeletedBanned.id, tDeletedActive.id]);
    assert.equal(deletedOnly.body.pagination.total, 2);

    // Filter type + pagination
    const podcastPage = await request(
      'GET',
      `/admin/tracks?type=podcast&keyword=${encodeURIComponent(tag)}&page=2&limit=1`,
      { cookie: adminSession.cookie },
    );
    assert.equal(podcastPage.status, 200);
    assert.deepEqual(podcastPage.body.pagination, { page: 2, limit: 1, total: 2 });
    assert.deepEqual(podcastPage.body.data.map((i) => i.id), [tDeletedActive.id]);

    // BR-009 Vietnamese search: no diacritics, reversed word order, cross title+artist, NFD, đ/Đ -> d, literals
    const searchSonTung = await request(
      'GET',
      `/admin/tracks?keyword=${encodeURIComponent(`tung   son   anh ${tag}`)}`,
      { cookie: adminSession.cookie },
    );
    assert.equal(searchSonTung.status, 200);
    assert.deepEqual(searchSonTung.body.data.map((i) => i.id), [tActiveActive.id]);

    const searchNfd = await request(
      'GET',
      `/admin/tracks?keyword=${encodeURIComponent(`${'Sơn Tùng'.normalize('NFD')} ${tag}`)}`,
      { cookie: adminSession.cookie },
    );
    assert.equal(searchNfd.status, 200);
    assert.deepEqual(searchNfd.body.data.map((i) => i.id), [tActiveActive.id]);

    const searchDang = await request(
      'GET',
      `/admin/tracks?keyword=${encodeURIComponent(`duc dang duong 100%_\\wildcard ${tag}`)}`,
      { cookie: adminSession.cookie },
    );
    assert.equal(searchDang.status, 200);
    assert.deepEqual(searchDang.body.data.map((i) => i.id), [tActiveBanned.id]);

    const searchPercent = await request(
      'GET',
      `/admin/tracks?keyword=${encodeURIComponent(`% ${tag}`)}`,
      { cookie: adminSession.cookie },
    );
    assert.equal(searchPercent.status, 200);
    assert.deepEqual(searchPercent.body.data.map((i) => i.id), [tActiveBanned.id]);

    // Keyword boundaries: 100/101 non-BMP Unicode code points & 10/11 words
    assert.equal((await request(
      'GET',
      `/admin/tracks?keyword=${encodeURIComponent('🎵'.repeat(100))}`,
      { cookie: adminSession.cookie },
    )).status, 200);
    assertError(await request(
      'GET',
      `/admin/tracks?keyword=${encodeURIComponent('🎵'.repeat(101))}`,
      { cookie: adminSession.cookie },
    ), 400, 'VALIDATION_ERROR');

    assert.equal((await request(
      'GET',
      `/admin/tracks?keyword=${encodeURIComponent('a b c d e f g h i j')}`,
      { cookie: adminSession.cookie },
    )).status, 200);
    assertError(await request(
      'GET',
      `/admin/tracks?keyword=${encodeURIComponent('a b c d e f g h i j k')}`,
      { cookie: adminSession.cookie },
    ), 400, 'VALIDATION_ERROR');

    // Invalid / repeated / unknown query params
    const badQuery = await request(
      'GET',
      '/admin/tracks?status=banned&status=all&type=video&keyword=a&keyword=b&page=0&limit=101&sort=newest',
      { cookie: adminSession.cookie },
    );
    const badErr = assertError(badQuery, 400, 'VALIDATION_ERROR');
    const badFields = new Set(badErr.details.fields.map((f) => f.field));
    assert.ok(badFields.has('query.status'));
    assert.ok(badFields.has('query.type'));
    assert.ok(badFields.has('query.keyword'));
    assert.ok(badFields.has('query.page'));
    assert.ok(badFields.has('query.limit'));
    assert.ok(badFields.has('query.sort'));
  } finally {
    await app.close();
    await cleanupFixture({ emails, genreSlugs });
  }
});

test('API-27 enforces DEC-017 write order, soft-delete idempotency, playlist sync, audio blocking, and ban/unban interplay (TC-16, TC-17, DEC-022)', async () => {
  const emails = [];
  const genreSlugs = [];
  const mediaRoot = await mkdtemp(path.join(os.tmpdir(), 'soundwave-admin-del-'));
  await mkdir(path.join(mediaRoot, 'audio'), { recursive: true });
  await mkdir(path.join(mediaRoot, 'images'), { recursive: true });

  const audioName = `${randomUUID()}.mp3`;
  const coverName = `${randomUUID()}.png`;
  const audioDiskPath = path.join(mediaRoot, 'audio', audioName);
  await writeFile(audioDiskPath, Buffer.from('ID3-admin-moderation-audio-bytes'));
  await writeFile(path.join(mediaRoot, 'images', coverName), TINY_PNG);

  const { app, request, rawFetch, loginAs } = await startApp({ MEDIA_ROOT: mediaRoot });
  try {
    const admin = await createAccount(emails, { username: 'Admin Del', role: 'admin' });
    const creator = await createAccount(emails, { username: 'Creator Del', role: 'creator' });
    const otherCreator = await createAccount(emails, { username: 'Other Creator Del', role: 'creator' });
    const listener = await createAccount(emails, { username: 'Listener Del', role: 'listener' });
    const genre = await createGenre(genreSlugs, { name: 'Del Genre', slug: `del-${randomUUID().slice(0, 6)}` });

    const tTarget = await createTrack({
      title: 'Vi Pham Ban Quyen',
      artistName: 'Creator Del',
      genreId: genre.id,
      creatorId: creator.id,
      audioFilePath: `/uploads/audio/${audioName}`,
      coverImagePath: `/uploads/images/${coverName}`,
      playCount: 500,
    });
    const tCreatorSecond = await createTrack({
      title: 'Creator Second Track',
      artistName: 'Creator Del',
      genreId: genre.id,
      creatorId: creator.id,
    });
    const tCreatorThird = await createTrack({
      title: 'Creator Third Track',
      artistName: 'Creator Del',
      genreId: genre.id,
      creatorId: creator.id,
    });
    const tOtherVisible = await createTrack({
      title: 'Other Visible Track',
      artistName: 'Other Creator',
      genreId: genre.id,
      creatorId: otherCreator.id,
    });
    const tAlreadyHidden = await createTrack({
      title: 'Already Deleted Track',
      artistName: 'Other Creator',
      genreId: genre.id,
      creatorId: otherCreator.id,
      deletedAt: '2026-12-01T00:00:00.000Z',
    });

    // Seed active & deleted playlists
    const { rows: [activePlaylist] } = await pool.query(
      'INSERT INTO public.playlists (user_id, title) VALUES ($1, $2) RETURNING id',
      [listener.id, 'Active Moderation Playlist'],
    );
    const { rows: [deletedPlaylist] } = await pool.query(
      'INSERT INTO public.playlists (user_id, title, deleted_at) VALUES ($1, $2, clock_timestamp()) RETURNING id',
      [listener.id, 'Deleted Moderation Playlist'],
    );

    // Active playlist initial order:
    // 1: tTarget, 2: tOtherVisible, 3: tCreatorSecond, 4: tCreatorThird, 5: tAlreadyHidden
    for (const [trackId, sortOrder] of [
      [tTarget.id, 1],
      [tOtherVisible.id, 2],
      [tCreatorSecond.id, 3],
      [tCreatorThird.id, 4],
      [tAlreadyHidden.id, 5],
    ]) {
      await pool.query(
        'INSERT INTO public.playlist_tracks (playlist_id, track_id, sort_order) VALUES ($1, $2, $3)',
        [activePlaylist.id, trackId, sortOrder],
      );
    }
    await pool.query(
      'INSERT INTO public.playlist_tracks (playlist_id, track_id, sort_order) VALUES ($1, $2, 1), ($1, $3, 2)',
      [deletedPlaylist.id, tTarget.id, tOtherVisible.id],
    );

    const readOrder = async (playlistId) => {
      const { rows } = await pool.query(
        'SELECT track_id AS "trackId", sort_order AS "sortOrder" FROM public.playlist_tracks WHERE playlist_id = $1 ORDER BY sort_order ASC',
        [playlistId],
      );
      return rows;
    };

    const adminSession = await loginAs(admin);
    const creatorSession = await loginAs(creator);
    const listenerSession = await loginAs(listener);

    // DEC-017 write order: Origin -> Auth -> CSRF -> Role -> Validation (no Content-Type needed)
    assertError(await request('DELETE', `/admin/tracks/${tTarget.id}`), 403, 'FORBIDDEN');
    assertError(await request('DELETE', `/admin/tracks/${tTarget.id}`, {
      origin: 'null',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
    }), 403, 'FORBIDDEN');
    assertUnauthorized(await request('DELETE', `/admin/tracks/${tTarget.id}`, {
      origin: appOrigin,
    }));
    assertError(await request('DELETE', `/admin/tracks/${tTarget.id}`, {
      origin: appOrigin,
      cookie: adminSession.cookie,
    }), 403, 'FORBIDDEN');
    assertError(await request('DELETE', `/admin/tracks/${tTarget.id}`, {
      origin: appOrigin,
      cookie: adminSession.cookie,
      csrfToken: 'bad-csrf',
    }), 403, 'FORBIDDEN');
    assertError(await request('DELETE', `/admin/tracks/${tTarget.id}`, {
      origin: appOrigin,
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
    }), 403, 'FORBIDDEN');
    assertError(await request('DELETE', `/admin/tracks/${tTarget.id}`, {
      origin: appOrigin,
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
    }), 403, 'FORBIDDEN');

    const badParam = await request('DELETE', '/admin/tracks/0?extra=1', {
      origin: appOrigin,
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
    });
    const badParamErr = assertError(badParam, 400, 'VALIDATION_ERROR');
    const badFields = new Set(badParamErr.details.fields.map((f) => f.field));
    assert.ok(badFields.has('params.id'));
    assert.ok(badFields.has('query.extra'));

    // Absent track -> 404
    assertError(await request('DELETE', '/admin/tracks/2147483000', {
      origin: appOrigin,
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
    }), 404, 'NOT_FOUND');

    // Hold shared playlist visibility advisory lock to verify API-27 waits for exclusive lock
    let releaseSharedLock;
    const sharedHold = new Promise((resolve) => {
      releaseSharedLock = resolve;
    });
    let sharedReadyResolve;
    const sharedReady = new Promise((resolve) => {
      sharedReadyResolve = resolve;
    });
    const sharedTx = withTransaction(prisma, async (tx) => {
      await acquirePlaylistVisibilityLock(tx, 'shared');
      sharedReadyResolve();
      await sharedHold;
    });
    await sharedReady;

    let delDone = false;
    const delPromise = request('DELETE', `/admin/tracks/${tTarget.id}/`, {
      origin: appOrigin,
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
    }).then((res) => {
      delDone = true;
      return res;
    });

    await new Promise((resolve) => setTimeout(resolve, 120));
    assert.equal(delDone, false, 'API-27 must wait for exclusive playlist visibility advisory lock');
    releaseSharedLock();
    await sharedTx;

    const delRes = await delPromise;
    assert.equal(delRes.status, 204);
    assert.equal(delRes.rawText, '');

    // Verify soft-delete preserved DB row, audio file, links, and updated active playlist only
    const { rows: [deletedRow] } = await pool.query(
      'SELECT deleted_at FROM public.tracks WHERE id = $1',
      [tTarget.id],
    );
    assert.ok(deletedRow.deleted_at);
    const firstDeletedAtIso = deletedRow.deleted_at.toISOString();
    assert.ok((await stat(audioDiskPath)).isFile());

    assert.deepEqual(await readOrder(activePlaylist.id), [
      { trackId: tOtherVisible.id, sortOrder: 1 },
      { trackId: tCreatorSecond.id, sortOrder: 2 },
      { trackId: tCreatorThird.id, sortOrder: 3 },
      { trackId: tAlreadyHidden.id, sortOrder: 4 },
      { trackId: tTarget.id, sortOrder: 5 },
    ]);
    assert.deepEqual(await readOrder(deletedPlaylist.id), [
      { trackId: tTarget.id, sortOrder: 1 },
      { trackId: tOtherVisible.id, sortOrder: 2 },
    ]);

    // Idempotent repeat DELETE -> 204 empty body, preserves deleted_at and playlist order
    const delRepeat = await request('DELETE', `/admin/tracks/${tTarget.id}`, {
      origin: appOrigin,
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
    });
    assert.equal(delRepeat.status, 204);
    assert.equal(delRepeat.rawText, '');
    const { rows: [afterRepeatRow] } = await pool.query(
      'SELECT deleted_at FROM public.tracks WHERE id = $1',
      [tTarget.id],
    );
    assert.equal(afterRepeatRow.deleted_at.toISOString(), firstDeletedAtIso);

    // Public APIs & Audio API-28/29 reject removed track; public cover image remains served
    assertError(await request('GET', `/tracks/${tTarget.id}`), 404, 'NOT_FOUND');
    assertError(await request('POST', `/tracks/${tTarget.id}/play`, {
      origin: appOrigin,
      body: { listenedSeconds: 15 },
    }), 404, 'NOT_FOUND');

    const getAudioBlocked = await request('GET', `/tracks/${tTarget.id}/audio`);
    assertError(getAudioBlocked, 404, 'TRACK_NOT_AVAILABLE');
    assert.equal(getAudioBlocked.headers.get('Cache-Control'), 'no-store');

    const headAudioBlocked = await request('HEAD', `/tracks/${tTarget.id}/audio`);
    assert.equal(headAudioBlocked.status, 404);
    assert.equal(headAudioBlocked.rawText, '');
    assert.equal(headAudioBlocked.headers.get('Cache-Control'), 'no-store');

    const publicCover = await rawFetch('GET', `/uploads/images/${coverName}`);
    assert.equal(publicCover.status, 200);

    // Ban creator -> tCreatorSecond & tCreatorThird move to hidden group after tTarget
    const banCreatorRes = await request('PATCH', `/admin/users/${creator.id}/status`, {
      origin: appOrigin,
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { action: 'ban' },
    });
    assert.equal(banCreatorRes.status, 200);
    const orderAfterBan = await readOrder(activePlaylist.id);
    assert.deepEqual(orderAfterBan, [
      { trackId: tOtherVisible.id, sortOrder: 1 },
      { trackId: tAlreadyHidden.id, sortOrder: 2 },
      { trackId: tTarget.id, sortOrder: 3 },
      { trackId: tCreatorSecond.id, sortOrder: 4 },
      { trackId: tCreatorThird.id, sortOrder: 5 },
    ]);

    // Admin deletes tCreatorSecond while its owner is ALREADY banned:
    // sets deleted_at without shuffling already-hidden links
    const delWhileBanned = await request('DELETE', `/admin/tracks/${tCreatorSecond.id}`, {
      origin: appOrigin,
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
    });
    assert.equal(delWhileBanned.status, 204);
    assert.deepEqual(await readOrder(activePlaylist.id), orderAfterBan);

    // Unban creator -> ONLY tCreatorThird becomes visible again (at end of visible group);
    // tTarget & tCreatorSecond (deleted via API-27) remain deleted and hidden!
    const unbanCreatorRes = await request('PATCH', `/admin/users/${creator.id}/status`, {
      origin: appOrigin,
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { action: 'unban' },
    });
    assert.equal(unbanCreatorRes.status, 200);
    assert.deepEqual(await readOrder(activePlaylist.id), [
      { trackId: tOtherVisible.id, sortOrder: 1 },
      { trackId: tCreatorThird.id, sortOrder: 2 },
      { trackId: tAlreadyHidden.id, sortOrder: 3 },
      { trackId: tTarget.id, sortOrder: 4 },
      { trackId: tCreatorSecond.id, sortOrder: 5 },
    ]);

    assert.equal((await request('GET', `/tracks/${tCreatorThird.id}`)).status, 200);
    assertError(await request('GET', `/tracks/${tCreatorSecond.id}`), 404, 'NOT_FOUND');
    assertError(await request('GET', `/tracks/${tTarget.id}/audio`), 404, 'TRACK_NOT_AVAILABLE');
  } finally {
    await app.close();
    await cleanupFixture({ emails, genreSlugs, mediaRoot });
  }
});

test('API-08, API-26, and API-27 return 503 SERVICE_UNAVAILABLE when PostgreSQL is unreachable', async () => {
  const emails = [];
  const genreSlugs = [];
  const proxy = await startTcpProxy(databaseUrl);
  const { app, request, loginAs } = await startApp({ DATABASE_URL: proxy.url });
  try {
    const admin = await createAccount(emails, { username: 'Admin Proxy', role: 'admin' });
    const listener = await createAccount(emails, { username: 'Listener Proxy', role: 'listener' });
    const genre = await createGenre(genreSlugs, { name: 'Proxy Genre', slug: `proxy-${randomUUID().slice(0, 6)}` });
    const track = await createTrack({
      title: 'Proxy Track',
      artistName: 'Proxy Artist',
      genreId: genre.id,
      creatorId: admin.id,
    });

    const adminSession = await loginAs(admin);
    const listenerSession = await loginAs(listener);

    await proxy.stop();

    // API-08 Guest branch -> 503
    assertError(await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      body: { listenedSeconds: 10 },
    }), 503, 'SERVICE_UNAVAILABLE');

    // API-08 Authenticated session branch (DB fails while verifying session) -> 503
    assertError(await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: { listenedSeconds: 10 },
    }), 503, 'SERVICE_UNAVAILABLE');

    // API-26 -> 503
    assertError(await request('GET', '/admin/tracks', {
      cookie: adminSession.cookie,
    }), 503, 'SERVICE_UNAVAILABLE');

    // API-27 -> 503
    assertError(await request('DELETE', `/admin/tracks/${track.id}`, {
      origin: appOrigin,
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
    }), 503, 'SERVICE_UNAVAILABLE');
  } finally {
    await proxy.stop().catch(() => {});
    await app.close();
    await cleanupFixture({ emails, genreSlugs });
  }
});
