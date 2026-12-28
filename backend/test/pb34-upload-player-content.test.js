import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { migrateDatabase } from '../scripts/migrations.js';
import { startServer } from '../src/app.js';
import { createDatabasePool, createPrismaClient } from '../src/config/database.js';
import { readServerConfig, readTestDatabaseUrl } from '../src/config/env.js';
import { hashPassword } from '../src/modules/auth/infrastructure/password.js';
import { GUEST_COOKIE_NAME } from '../src/modules/tracks/infrastructure/guest-cookie.js';

const execFileAsync = promisify(execFile);
const databaseUrl = readTestDatabaseUrl();
const pool = createDatabasePool(databaseUrl);
const prisma = createPrismaClient(pool);
const appOrigin = 'http://127.0.0.1:5173';
const jwtSecretBytes = Buffer.alloc(32, 61);
const guestCookieSecretBytes = Buffer.alloc(32, 79);
const password = 'pb34 upload player password 123';

let fixtureRoot;
let shortMp3Buffer;
let streamMp3Buffer;
let coverPngOne;
let coverPngTwo;

before(async () => {
  await migrateDatabase(databaseUrl);
  fixtureRoot = await mkdtemp(path.join(os.tmpdir(), 'soundwave-pb34-fixtures-'));

  const shortPath = path.join(fixtureRoot, 'short-2_2s.mp3');
  const streamPath = path.join(fixtureRoot, 'stream-15s.mp3');
  await execFileAsync('ffmpeg', [
    '-y', '-v', 'error',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2.2',
    '-c:a', 'libmp3lame', '-b:a', '128k',
    shortPath,
  ], { windowsHide: true });
  await execFileAsync('ffmpeg', [
    '-y', '-v', 'error',
    '-f', 'lavfi', '-i', 'sine=frequency=523.25:duration=15',
    '-c:a', 'libmp3lame', '-b:a', '128k',
    streamPath,
  ], { windowsHide: true });

  shortMp3Buffer = await readFile(shortPath);
  streamMp3Buffer = await readFile(streamPath);

  coverPngOne = await sharp({
    create: { width: 300, height: 300, channels: 4, background: { r: 47, g: 209, b: 123, alpha: 1 } },
  }).png().toBuffer();

  coverPngTwo = await sharp({
    create: { width: 400, height: 400, channels: 4, background: { r: 80, g: 130, b: 230, alpha: 1 } },
  }).png().toBuffer();
});

after(async () => {
  try {
    await prisma.$disconnect();
  } finally {
    await pool.end();
    if (fixtureRoot) {
      await rm(fixtureRoot, { recursive: true, force: true });
    }
  }
});

function extractCookiePair(headers, name) {
  const cookies = headers.getSetCookie?.() ?? [];
  const header = cookies.find((value) => value.startsWith(`${name}=`));
  return header ? header.split(';', 1)[0].trim() : undefined;
}

function assertError(result, status, code) {
  assert.equal(result.status, status);
  assert.equal(result.body?.success, false);
  assert.equal(result.body?.error?.code, code);
  return result.body.error;
}

async function listNonKeepFiles(dirPath) {
  try {
    return (await readdir(dirPath)).filter((name) => name !== '.gitkeep');
  } catch (error) {
    if (error?.code === 'ENOENT') return [];
    throw error;
  }
}

async function createAccount(emails, {
  username = 'PB34 User',
  email = `pb34-${randomUUID()}@example.test`,
  role = 'listener',
  verified = true,
  deleted = false,
} = {}) {
  emails.push(email);
  const passwordHash = await hashPassword(password);
  const { rows: [user] } = await pool.query(`
    INSERT INTO public.users (username, email, password_hash, role, email_verified_at, deleted_at)
    VALUES ($1, $2, $3, $4,
      CASE WHEN $5::boolean THEN clock_timestamp() ELSE NULL END,
      CASE WHEN $6::boolean THEN clock_timestamp() ELSE NULL END)
    RETURNING id, username, email, role
  `, [username, email, passwordHash, role, verified, deleted]);
  return { ...user, rawPassword: password };
}

async function createCreatorApplication({
  userId,
  status,
  reviewedBy = null,
  channelName = 'PB34 Channel',
  rejectionReason = null,
}) {
  await pool.query(`
    INSERT INTO public.creator_applications (
      user_id, submitted_channel_name, submitted_bio, activity_field,
      status, submitted_at, reviewed_by, reviewed_at, rejection_reason,
      channel_name, channel_bio
    )
    VALUES (
      $1, $2, 'Bio PB34', 'Âm nhạc',
      $3, clock_timestamp(), $4,
      CASE WHEN $3 = 'pending' THEN NULL ELSE clock_timestamp() END,
      $5,
      CASE WHEN $3 = 'approved' THEN $2 ELSE NULL END,
      CASE WHEN $3 = 'approved' THEN 'Bio PB34' ELSE NULL END
    )
  `, [userId, channelName, status, reviewedBy, rejectionReason]);
}

async function createGenre(genreSlugs, name = 'PB34 Genre') {
  const slug = `pb34-${randomUUID().slice(0, 8)}`;
  genreSlugs.push(slug);
  const { rows: [genre] } = await pool.query(
    'INSERT INTO public.genres (name, slug, description) VALUES ($1, $2, $3) RETURNING id, name, slug',
    [`${name} ${slug}`, slug, 'Thể loại thử PB34'],
  );
  return genre;
}

async function cleanupFixture({ emails = [], genreSlugs = [], mediaRoot }) {
  if (emails.length) {
    await pool.query(
      'DELETE FROM public.listen_cooldowns WHERE user_id IN (SELECT id FROM public.users WHERE email = ANY($1::text[])) OR track_id IN (SELECT id FROM public.tracks WHERE creator_id IN (SELECT id FROM public.users WHERE email = ANY($1::text[])))',
      [emails],
    );
    await pool.query(
      'DELETE FROM public.playlist_tracks WHERE track_id IN (SELECT id FROM public.tracks WHERE creator_id IN (SELECT id FROM public.users WHERE email = ANY($1::text[]))) OR playlist_id IN (SELECT id FROM public.playlists WHERE user_id IN (SELECT id FROM public.users WHERE email = ANY($1::text[])))',
      [emails],
    );
    await pool.query(
      'DELETE FROM public.playlists WHERE user_id IN (SELECT id FROM public.users WHERE email = ANY($1::text[]))',
      [emails],
    );
    await pool.query(
      'DELETE FROM public.tracks WHERE creator_id IN (SELECT id FROM public.users WHERE email = ANY($1::text[]))',
      [emails],
    );
    await pool.query(
      'DELETE FROM public.creator_applications WHERE user_id IN (SELECT id FROM public.users WHERE email = ANY($1::text[])) OR reviewed_by IN (SELECT id FROM public.users WHERE email = ANY($1::text[]))',
      [emails],
    );
    await pool.query(
      'DELETE FROM public.auth_sessions WHERE user_id IN (SELECT id FROM public.users WHERE email = ANY($1::text[]))',
      [emails],
    );
    await pool.query('DELETE FROM public.users WHERE email = ANY($1::text[])', [emails]);
  }
  if (genreSlugs.length) {
    await pool.query('DELETE FROM public.genres WHERE slug = ANY($1::text[])', [genreSlugs]);
  }
  if (mediaRoot) {
    await rm(mediaRoot, { recursive: true, force: true });
  }
}

async function startApp(overrides = {}) {
  const mediaRoot = overrides.MEDIA_ROOT ?? await mkdtemp(path.join(os.tmpdir(), 'soundwave-pb34-media-'));
  const config = readServerConfig({
    HOST: '127.0.0.1',
    APP_ORIGIN: appOrigin,
    DATABASE_URL: databaseUrl,
    JWT_ISSUER: 'soundwave-api',
    JWT_AUDIENCE: 'soundwave-web',
    JWT_SECRET_BASE64URL: jwtSecretBytes.toString('base64url'),
    GUEST_COOKIE_SECRET_BASE64URL: guestCookieSecretBytes.toString('base64url'),
    MEDIA_ROOT: mediaRoot,
    ...overrides,
  });
  const app = await startServer({ ...config, port: 0 });
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function request(method, targetPath, {
    origin,
    contentType,
    cookie,
    csrfToken,
    body,
    formData,
    headers: extraHeaders = {},
    rawBytes = false,
    fullPath = false,
  } = {}) {
    const headers = { ...extraHeaders };
    if (origin !== undefined) headers.Origin = origin;
    if (cookie !== undefined) headers.Cookie = cookie;
    if (csrfToken !== undefined) headers['X-CSRF-Token'] = csrfToken;

    let payload;
    if (formData !== undefined) {
      payload = formData;
    } else if (body !== undefined) {
      headers['Content-Type'] = contentType ?? 'application/json';
      payload = typeof body === 'string' ? body : JSON.stringify(body);
    } else if (contentType !== undefined) {
      headers['Content-Type'] = contentType;
    }

    const url = fullPath ? `${baseUrl}${targetPath}` : `${baseUrl}/api${targetPath}`;
    const response = await fetch(url, { method, headers, body: payload });
    if (rawBytes) {
      const buffer = Buffer.from(await response.arrayBuffer());
      return { status: response.status, headers: response.headers, buffer };
    }
    const text = await response.text();
    let parsed;
    try {
      parsed = text ? JSON.parse(text) : undefined;
    } catch {
      parsed = undefined;
    }
    return { status: response.status, headers: response.headers, body: parsed, text };
  }

  async function loginAs(user) {
    const login = await request('POST', '/auth/login', {
      origin: appOrigin,
      body: { email: user.email, password: user.rawPassword },
    });
    assert.equal(login.status, 200);
    const cookie = extractCookiePair(login.headers, 'soundwave_session');
    const csrf = await request('GET', '/auth/csrf', { cookie });
    assert.equal(csrf.status, 200);
    return { cookie, csrfToken: csrf.body.data.csrfToken };
  }

  return { app, mediaRoot, baseUrl, request, loginAs };
}

function buildUploadForm({
  audioBuffer = shortMp3Buffer,
  audioName = 'sample.mp3',
  audioType = 'audio/mpeg',
  coverBuffer,
  coverName = 'cover.png',
  coverType = 'image/png',
  fields = {},
} = {}) {
  const form = new FormData();
  if (audioBuffer !== null) {
    form.append('audioFile', new Blob([audioBuffer], { type: audioType }), audioName);
  }
  if (coverBuffer) {
    form.append('coverImage', new Blob([coverBuffer], { type: coverType }), coverName);
  }
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) form.append(key, String(value));
  }
  return form;
}

test('PB34 AC1: upload blocks pending/rejected creators, >30 MiB MP3, wrong ext, rolls back on DB error, and preserves LRC/show-notes text', async () => {
  const emails = [];
  const genreSlugs = [];
  const { app, mediaRoot, request, loginAs } = await startApp();
  try {
    const admin = await createAccount(emails, { username: 'PB34 Admin', role: 'admin' });
    const approvedCreator = await createAccount(emails, { username: 'PB34 Approved', role: 'creator' });
    await createCreatorApplication({
      userId: approvedCreator.id,
      status: 'approved',
      reviewedBy: admin.id,
      channelName: 'PB34 Music Hub',
    });
    const pendingCreator = await createAccount(emails, { username: 'PB34 Pending', role: 'listener' });
    await createCreatorApplication({
      userId: pendingCreator.id,
      status: 'pending',
      channelName: 'Pending Channel',
    });
    const rejectedCreator = await createAccount(emails, { username: 'PB34 Rejected', role: 'listener' });
    await createCreatorApplication({
      userId: rejectedCreator.id,
      status: 'rejected',
      reviewedBy: admin.id,
      channelName: 'Rejected Channel',
      rejectionReason: 'Thiếu thông tin mẫu',
    });
    const genre = await createGenre(genreSlugs, 'Ballad');

    const approvedSession = await loginAs(approvedCreator);
    const pendingSession = await loginAs(pendingCreator);
    const rejectedSession = await loginAs(rejectedCreator);

    // Pending and Rejected creators MUST be blocked with 403 FORBIDDEN before media persistence
    assertError(await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: pendingSession.cookie,
      csrfToken: pendingSession.csrfToken,
      formData: buildUploadForm({
        fields: { title: 'Pending Track', artistName: 'Pending', genreId: genre.id, trackType: 'music' },
      }),
    }), 403, 'FORBIDDEN');

    assertError(await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: rejectedSession.cookie,
      csrfToken: rejectedSession.csrfToken,
      formData: buildUploadForm({
        fields: { title: 'Rejected Track', artistName: 'Rejected', genreId: genre.id, trackType: 'music' },
      }),
    }), 403, 'FORBIDDEN');

    // Wrong extension (.wav carrying valid MP3 bytes) -> 400 VALIDATION_ERROR
    assertError(await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: approvedSession.cookie,
      csrfToken: approvedSession.csrfToken,
      formData: buildUploadForm({
        audioName: 'wrong-extension.wav',
        audioType: 'audio/wav',
        fields: { title: 'Wrong Ext', artistName: 'Creator', genreId: genre.id, trackType: 'music' },
      }),
    }), 400, 'VALIDATION_ERROR');

    // Oversized MP3 (> 30 MiB) -> 413 PAYLOAD_TOO_LARGE
    const over30MiB = Buffer.alloc(30 * 1024 * 1024 + 1024, 0x41);
    assertError(await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: approvedSession.cookie,
      csrfToken: approvedSession.csrfToken,
      formData: buildUploadForm({
        audioBuffer: over30MiB,
        audioName: 'too-large.mp3',
        fields: { title: 'Huge Audio', artistName: 'Creator', genreId: genre.id, trackType: 'music' },
      }),
    }), 413, 'PAYLOAD_TOO_LARGE');

    // Non-existent genreId -> fails in DB validation/transaction, leaves 0 rows and 0 published/temp files
    assertError(await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: approvedSession.cookie,
      csrfToken: approvedSession.csrfToken,
      formData: buildUploadForm({
        coverBuffer: coverPngOne,
        fields: { title: 'Ghost Genre', artistName: 'Creator', genreId: 99999999, trackType: 'music' },
      }),
    }), 400, 'VALIDATION_ERROR');

    assert.deepEqual(await listNonKeepFiles(path.join(mediaRoot, '.tmp')), []);
    assert.deepEqual(await listNonKeepFiles(path.join(mediaRoot, 'audio')), []);
    assert.deepEqual(await listNonKeepFiles(path.join(mediaRoot, 'images')), []);

    // Valid music upload with LRC synced plain text + valid podcast upload with timestamped show notes
    const lrcLyrics = '[00:00.00] Dòng mở đầu\n[00:02.00] Điệp khúc thử nghiệm PB34';
    const musicUp = await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: approvedSession.cookie,
      csrfToken: approvedSession.csrfToken,
      formData: buildUploadForm({
        coverBuffer: coverPngOne,
        fields: {
          title: 'PB34 Synced Song',
          artistName: 'PB34 Artist',
          genreId: genre.id,
          trackType: 'music',
          lyrics: lrcLyrics,
        },
      }),
    });
    assert.equal(musicUp.status, 201);
    assert.equal(musicUp.body.data.duration, 3); // ceil(2.2s) -> 3
    assert.equal(musicUp.body.data.lyrics.replace(/\r\n/g, '\n'), lrcLyrics);

    const showNotes = '[00:00]: Giới thiệu\n[00:05]: Nội dung chính';
    const podcastUp = await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: approvedSession.cookie,
      csrfToken: approvedSession.csrfToken,
      formData: buildUploadForm({
        fields: {
          title: 'PB34 Podcast Episode',
          artistName: 'PB34 Host',
          genreId: genre.id,
          trackType: 'podcast',
          description: showNotes,
        },
      }),
    });
    assert.equal(podcastUp.status, 201);
    assert.equal(podcastUp.body.data.lyrics, null);
    assert.equal(podcastUp.body.data.description.replace(/\r\n/g, '\n'), showNotes);

    // Read back via API-07 to verify exact plain-text preservation (multipart normalizes LF to CRLF)
    const musicDetail = await request('GET', `/tracks/${musicUp.body.data.id}`);
    assert.equal(musicDetail.status, 200);
    assert.equal(musicDetail.body.data.lyrics.replace(/\r\n/g, '\n'), lrcLyrics);
    assert.equal(musicDetail.body.data.audioUrl, `/api/tracks/${musicUp.body.data.id}/audio`);
    assert.equal(musicDetail.body.data.audioFilePath, undefined);

    const podcastDetail = await request('GET', `/tracks/${podcastUp.body.data.id}`);
    assert.equal(podcastDetail.status, 200);
    assert.equal(podcastDetail.body.data.lyrics, null);
    assert.equal(podcastDetail.body.data.description.replace(/\r\n/g, '\n'), showNotes);
  } finally {
    await app.close();
    await cleanupFixture({ emails, genreSlugs, mediaRoot });
  }
});

test('PB34 AC4 & TC-11/TC-21: concurrent cover updates serialize cleanly, PATCH rollback preserves cover, and media persists across server restart', async () => {
  const emails = [];
  const genreSlugs = [];
  const mediaRoot = await mkdtemp(path.join(os.tmpdir(), 'soundwave-pb34-restart-'));
  let running = await startApp({ MEDIA_ROOT: mediaRoot });
  try {
    const admin = await createAccount(emails, { username: 'PB34 Restart Admin', role: 'admin' });
    const creator = await createAccount(emails, { username: 'PB34 Restart Creator', role: 'creator' });
    await createCreatorApplication({
      userId: creator.id,
      status: 'approved',
      reviewedBy: admin.id,
      channelName: 'PB34 Restart Channel',
    });
    const genre = await createGenre(genreSlugs, 'Indie');
    const session = await running.loginAs(creator);

    const up = await running.request('POST', '/tracks', {
      origin: appOrigin,
      cookie: session.cookie,
      csrfToken: session.csrfToken,
      formData: buildUploadForm({
        coverBuffer: coverPngOne,
        fields: { title: 'Restart Track', artistName: 'Restart Artist', genreId: genre.id, trackType: 'music' },
      }),
    });
    assert.equal(up.status, 201);
    const track = up.body.data;
    const originalCover = track.coverImagePath;

    // PATCH multipart with invalid genreId -> rollback keeps original cover and cleans newly published file
    const badPatchForm = new FormData();
    badPatchForm.append('coverImage', new Blob([coverPngTwo], { type: 'image/png' }), 'rollback.png');
    badPatchForm.append('genreId', '99999999');
    assertError(await running.request('PATCH', `/tracks/${track.id}`, {
      origin: appOrigin,
      cookie: session.cookie,
      csrfToken: session.csrfToken,
      formData: badPatchForm,
    }), 400, 'VALIDATION_ERROR');

    const afterRollback = await running.request('GET', `/tracks/${track.id}`);
    assert.equal(afterRollback.status, 200);
    assert.equal(afterRollback.body.data.coverImagePath, originalCover);
    assert.equal((await running.request('GET', originalCover, { rawBytes: true, fullPath: true })).status, 200);

    // Two concurrent cover replacements serialize cleanly under row + media advisory lock
    const formA = new FormData();
    formA.append('coverImage', new Blob([coverPngOne], { type: 'image/png' }), 'cA.png');
    formA.append('title', 'Concurrent Title A');
    const formB = new FormData();
    formB.append('coverImage', new Blob([coverPngTwo], { type: 'image/png' }), 'cB.png');
    formB.append('title', 'Concurrent Title B');

    const [resA, resB] = await Promise.all([
      running.request('PATCH', `/tracks/${track.id}`, {
        origin: appOrigin,
        cookie: session.cookie,
        csrfToken: session.csrfToken,
        formData: formA,
      }),
      running.request('PATCH', `/tracks/${track.id}`, {
        origin: appOrigin,
        cookie: session.cookie,
        csrfToken: session.csrfToken,
        formData: formB,
      }),
    ]);
    assert.equal(resA.status, 200);
    assert.equal(resB.status, 200);
    assert.notEqual(resA.body.data.coverImagePath, resB.body.data.coverImagePath);

    const detailBeforeRestart = await running.request('GET', `/tracks/${track.id}`);
    const finalCover = detailBeforeRestart.body.data.coverImagePath;
    assert.ok(finalCover === resA.body.data.coverImagePath || finalCover === resB.body.data.coverImagePath);

    // Restart backend process on same DB and MEDIA_ROOT -> session, track detail, cover, and Range audio persist
    await running.app.close();
    running = await startApp({ MEDIA_ROOT: mediaRoot });

    const meAfterRestart = await running.request('GET', '/auth/me', { cookie: session.cookie });
    assert.equal(meAfterRestart.status, 200);
    assert.equal(meAfterRestart.body.data.id, creator.id);

    const detailAfterRestart = await running.request('GET', `/tracks/${track.id}`);
    assert.equal(detailAfterRestart.status, 200);
    assert.equal(detailAfterRestart.body.data.coverImagePath, finalCover);

    const coverAfterRestart = await running.request('GET', finalCover, { rawBytes: true, fullPath: true });
    assert.equal(coverAfterRestart.status, 200);

    const rangeAfterRestart = await running.request('GET', `/tracks/${track.id}/audio`, {
      headers: { Range: 'bytes=0-1023' },
      rawBytes: true,
    });
    assert.equal(rangeAfterRestart.status, 206);
    assert.equal(rangeAfterRestart.buffer.length, 1024);
    assert.equal(Buffer.compare(rangeAfterRestart.buffer, shortMp3Buffer.subarray(0, 1024)), 0);
  } finally {
    await running.app.close();
    await cleanupFixture({ emails, genreSlugs, mediaRoot });
  }
});

test('PB34 AC2/AC3/AC4 & TC-10/TC-17: in-flight audio stream finishes after soft delete, new requests return 404, and play cooldown works for Guest and User', async () => {
  const emails = [];
  const genreSlugs = [];
  const { app, mediaRoot, baseUrl, request, loginAs } = await startApp();
  try {
    const admin = await createAccount(emails, { username: 'PB34 Stream Admin', role: 'admin' });
    const creator = await createAccount(emails, { username: 'PB34 Stream Creator', role: 'creator' });
    const listener = await createAccount(emails, { username: 'PB34 Stream Listener', role: 'listener' });
    await createCreatorApplication({
      userId: creator.id,
      status: 'approved',
      reviewedBy: admin.id,
      channelName: 'PB34 Stream Channel',
    });
    const genre = await createGenre(genreSlugs, 'Pop');
    const creatorSession = await loginAs(creator);
    const listenerSession = await loginAs(listener);

    // Upload 15-second real MP3 (~240 KiB)
    const up = await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      formData: buildUploadForm({
        audioBuffer: streamMp3Buffer,
        audioName: 'long-15s.mp3',
        fields: { title: 'PB34 15s Stream Track', artistName: 'Stream Artist', genreId: genre.id, trackType: 'music' },
      }),
    });
    assert.equal(up.status, 201);
    const track = up.body.data;
    assert.equal(track.duration, 15);

    // Play count: <10s rejected without guest cookie; >=10s counted once per 30m for Guest, then once more after login
    const shortPlay = await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      body: { listenedSeconds: 9 },
    });
    assertError(shortPlay, 400, 'VALIDATION_ERROR');
    assert.equal(extractCookiePair(shortPlay.headers, GUEST_COOKIE_NAME), undefined);

    const guestPlay1 = await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      body: { listenedSeconds: 10 },
    });
    assert.equal(guestPlay1.status, 200);
    assert.deepEqual(guestPlay1.body.data, { counted: true, playCount: 1 });
    const guestCookie = extractCookiePair(guestPlay1.headers, GUEST_COOKIE_NAME);
    assert.ok(guestCookie);

    const guestPlay2 = await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      cookie: guestCookie,
      body: { listenedSeconds: 15 },
    });
    assert.equal(guestPlay2.status, 200);
    assert.deepEqual(guestPlay2.body.data, { counted: false, playCount: 1 });

    // Authenticated user counts independently under userId and enforces 30m cooldown
    const userPlay1 = await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      cookie: `${listenerSession.cookie}; ${guestCookie}`,
      csrfToken: listenerSession.csrfToken,
      body: { listenedSeconds: 10 },
    });
    assert.equal(userPlay1.status, 200);
    assert.deepEqual(userPlay1.body.data, { counted: true, playCount: 2 });

    const userPlay2 = await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: { listenedSeconds: 12 },
    });
    assert.equal(userPlay2.status, 200);
    assert.deepEqual(userPlay2.body.data, { counted: false, playCount: 2 });

    // Start streaming audio, read first chunk, soft-delete track mid-stream, finish draining stream cleanly
    const liveResp = await fetch(`${baseUrl}/api/tracks/${track.id}/audio`);
    assert.equal(liveResp.status, 200);
    assert.equal(liveResp.headers.get('Cache-Control'), 'no-store');
    const reader = liveResp.body.getReader();
    const firstRead = await reader.read();
    assert.equal(firstRead.done, false);
    const chunks = [Buffer.from(firstRead.value)];

    // Soft delete while stream is open
    const delResp = await request('DELETE', `/tracks/${track.id}`, {
      origin: appOrigin,
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
    });
    assert.equal(delResp.status, 204);

    // Drain remaining chunks of the already-started stream -> must match full original MP3 bytes
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      chunks.push(Buffer.from(next.value));
    }
    const streamedBuffer = Buffer.concat(chunks);
    assert.equal(Buffer.compare(streamedBuffer, streamMp3Buffer), 0);

    // Any NEW audio / detail / play request after soft delete MUST be blocked
    assertError(await request('GET', `/tracks/${track.id}/audio`), 404, 'TRACK_NOT_AVAILABLE');
    const headDeleted = await request('HEAD', `/tracks/${track.id}/audio`, { rawBytes: true });
    assert.equal(headDeleted.status, 404);
    assert.equal(headDeleted.buffer.length, 0);
    assertError(await request('GET', `/tracks/${track.id}`), 404, 'NOT_FOUND');
    assertError(await request('POST', `/tracks/${track.id}/play`, {
      origin: appOrigin,
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: { listenedSeconds: 10 },
    }), 404, 'NOT_FOUND');
  } finally {
    await app.close();
    await cleanupFixture({ emails, genreSlugs, mediaRoot });
  }
});
