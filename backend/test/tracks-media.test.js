import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import {
  access, mkdir, mkdtemp, readdir, readFile, rm, unlink, utimes, writeFile,
} from 'node:fs/promises';
import { connect, createServer } from 'node:net';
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
import { runMediaCleanupOnce } from '../src/modules/tracks/application/media-cleanup.js';
import { createTracksService } from '../src/modules/tracks/application/tracks.service.js';
import { createMediaProcessor } from '../src/modules/tracks/infrastructure/media-processor.js';
import { createMediaStorage } from '../src/modules/tracks/infrastructure/media-storage.js';
import { createTracksRepository } from '../src/modules/tracks/infrastructure/tracks.repository.js';
import { databaseNow, withTransaction } from '../src/shared/postgres.js';

const execFileAsync = promisify(execFile);
const databaseUrl = readTestDatabaseUrl();
const pool = createDatabasePool(databaseUrl);
const prisma = createPrismaClient(pool);
const appOrigin = 'http://127.0.0.1:5173';
const jwtSecretBytes = Buffer.alloc(32, 31);
const password = 'tracks media test password 123';

let fixtureRoot;
let cbrMp3Buffer;
let vbrMp3Buffer;
let corruptMp3Buffer;
let validPngBuffer;
let largeResizedJpgBuffer;
let oversizedEdgePngBuffer;

before(async () => {
  await migrateDatabase(databaseUrl);
  fixtureRoot = await mkdtemp(path.join(os.tmpdir(), 'soundwave-media-fixtures-'));

  const cbrPath = path.join(fixtureRoot, 'cbr-1_4s.mp3');
  const vbrPath = path.join(fixtureRoot, 'vbr-1_3s.mp3');
  await execFileAsync('ffmpeg', [
    '-y', '-v', 'error',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1.4',
    '-c:a', 'libmp3lame', '-b:a', '128k',
    cbrPath,
  ], { windowsHide: true });
  await execFileAsync('ffmpeg', [
    '-y', '-v', 'error',
    '-f', 'lavfi', '-i', 'sine=frequency=660:duration=1.3',
    '-c:a', 'libmp3lame', '-q:a', '4',
    vbrPath,
  ], { windowsHide: true });

  cbrMp3Buffer = await readFile(cbrPath);
  vbrMp3Buffer = await readFile(vbrPath);
  // Truncated/corrupted frame sequence inside an MP3 payload
  corruptMp3Buffer = Buffer.concat([
    cbrMp3Buffer.subarray(0, 600),
    Buffer.alloc(1024, 0xff),
    Buffer.from('CORRUPT_PAYLOAD_BYTES_NOT_VALID_MP3_FRAMES'),
  ]);

  validPngBuffer = await sharp({
    create: { width: 200, height: 200, channels: 4, background: { r: 20, g: 160, b: 100, alpha: 1 } },
  }).png().toBuffer();

  largeResizedJpgBuffer = await sharp({
    create: { width: 1600, height: 800, channels: 3, background: { r: 40, g: 90, b: 200 } },
  }).jpeg({ quality: 80 }).toBuffer();

  oversizedEdgePngBuffer = await sharp({
    create: { width: 4100, height: 100, channels: 3, background: { r: 10, g: 10, b: 10 } },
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

async function fileExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function createAccount(emails, {
  username = 'Media User',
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

async function createApprovedCreator(emails, adminId, { username = 'Creator Approved', channelName = 'Approved Channel' } = {}) {
  const creator = await createAccount(emails, { username, role: 'creator' });
  await pool.query(`
    INSERT INTO public.creator_applications
      (user_id, submitted_channel_name, submitted_bio, activity_field, status, submitted_at, reviewed_by, reviewed_at, channel_name, channel_bio)
    VALUES ($1, $2, NULL, 'Music', 'approved', clock_timestamp() - interval '1 hour', $3, clock_timestamp() - interval '30 minutes', $2, 'Bio')
  `, [creator.id, channelName, adminId]);
  return creator;
}

async function createGenre(genreSlugs, namePrefix = 'Pop') {
  const slug = `${namePrefix.toLowerCase()}-${randomUUID().slice(0, 8)}`;
  genreSlugs.push(slug);
  const { rows: [genre] } = await pool.query(
    'INSERT INTO public.genres (name, slug, description) VALUES ($1, $2, $3) RETURNING id, name, slug',
    [`${namePrefix} ${slug}`, slug, 'Thể loại thử nghiệm'],
  );
  return genre;
}

async function cleanupFixture({ emails = [], genreSlugs = [], mediaRoot } = {}) {
  if (emails.length) {
    await pool.query(`DELETE FROM public.playlist_tracks WHERE playlist_id IN (
      SELECT id FROM public.playlists WHERE user_id IN (SELECT id FROM public.users WHERE email = ANY($1))
    ) OR track_id IN (
      SELECT id FROM public.tracks WHERE creator_id IN (SELECT id FROM public.users WHERE email = ANY($1))
    )`, [emails]);
    await pool.query(`DELETE FROM public.playlists WHERE user_id IN (
      SELECT id FROM public.users WHERE email = ANY($1)
    )`, [emails]);
    await pool.query(`DELETE FROM public.listen_cooldowns WHERE track_id IN (
      SELECT id FROM public.tracks WHERE creator_id IN (SELECT id FROM public.users WHERE email = ANY($1))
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
  const mediaRoot = environment.MEDIA_ROOT ?? await mkdtemp(path.join(os.tmpdir(), 'soundwave-media-root-'));
  const config = readServerConfig({
    DATABASE_URL: databaseUrl,
    APP_ORIGIN: appOrigin,
    JWT_ISSUER: 'soundwave-api',
    JWT_AUDIENCE: 'soundwave-web',
    JWT_SECRET_BASE64URL: jwtSecretBytes.toString('base64url'),
    MEDIA_ROOT: mediaRoot,
    ...environment,
  });
  const app = await startServer({ ...config, port: 0 });
  const originUrl = `http://127.0.0.1:${app.server.address().port}`;
  const baseUrl = `${originUrl}/api`;

  async function request(method, reqPath, {
    body, formData, raw, origin, contentType, cookie, csrfToken, headers: extraHeaders = {}, rawBytes = false, fullPath = false,
  } = {}) {
    const headers = { ...extraHeaders };
    if (origin !== undefined && origin !== false) headers.Origin = origin;
    if (contentType !== undefined && contentType !== false) headers['Content-Type'] = contentType;
    if (cookie) headers.Cookie = cookie;
    if (csrfToken !== undefined) headers['X-CSRF-Token'] = csrfToken;

    const init = { method, headers };
    if (formData !== undefined) init.body = formData;
    else if (raw !== undefined) init.body = raw;
    else if (body !== undefined) init.body = JSON.stringify(body);

    const url = fullPath ? `${originUrl}${reqPath}` : `${baseUrl}${reqPath}`;
    const response = await fetch(url, init);
    if (rawBytes) {
      const buffer = Buffer.from(await response.arrayBuffer());
      return { status: response.status, headers: response.headers, buffer };
    }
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

  return { app, mediaRoot, request, loginAs };
}

function buildUploadForm({
  audioBuffer = cbrMp3Buffer,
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
    if (Array.isArray(value)) {
      for (const item of value) form.append(key, item);
    } else if (value !== undefined) {
      form.append(key, String(value));
    }
  }
  return form;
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

test('API-09 uploads music (CBR) and podcast (VBR), computes ceil duration, resizes cover, and validates media/text (TC-09)', async () => {
  const emails = [];
  const genreSlugs = [];
  const { app, mediaRoot, request, loginAs } = await startApp();
  try {
    const admin = await createAccount(emails, { username: 'Admin Uploader', role: 'admin' });
    const creator = await createApprovedCreator(emails, admin.id, {
      username: 'Sơn Tùng',
      channelName: 'M-TP Official',
    });
    const listener = await createAccount(emails, { username: 'Plain Listener', role: 'listener' });
    const genre = await createGenre(genreSlugs, 'VPop');

    const adminSession = await loginAs(admin);
    const creatorSession = await loginAs(creator);
    const listenerSession = await loginAs(listener);

    // Auth / Role / Content-Type / Origin checks
    assertError(await request('POST', '/tracks', {
      formData: buildUploadForm({ fields: { title: 'A', artistName: 'B', genreId: genre.id, trackType: 'music' } }),
    }), 403, 'FORBIDDEN');
    assertError(await request('POST', '/tracks', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      body: { title: 'A' },
    }), 415, 'UNSUPPORTED_MEDIA_TYPE');
    assertUnauthorized(await request('POST', '/tracks', {
      origin: appOrigin,
      formData: buildUploadForm({ fields: { title: 'A', artistName: 'B', genreId: genre.id, trackType: 'music' } }),
    }));
    assertError(await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      formData: buildUploadForm({ fields: { title: 'A', artistName: 'B', genreId: genre.id, trackType: 'music' } }),
    }), 403, 'FORBIDDEN');

    // Creator uploads music (CBR 1.4s -> ceil 2) with large 1600x800 JPG cover and plain text containing "2 < 3"
    const musicUpload = await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      formData: buildUploadForm({
        audioBuffer: cbrMp3Buffer,
        coverBuffer: largeResizedJpgBuffer,
        coverName: 'big.jpg',
        coverType: 'image/jpeg',
        fields: {
          title: '  Nơi Này Có Anh  ',
          artistName: '  Sơn Tùng M-TP ',
          genreId: genre.id,
          trackType: 'music',
          lyrics: 'Đoạn 1: 2 < 3 và x > 1',
          description: '  [00:01] Intro bài hát ',
        },
      }),
    });
    assert.equal(musicUpload.status, 201);
    assert.equal(musicUpload.body.success, true);
    const music = musicUpload.body.data;
    assert.equal(music.title, 'Nơi Này Có Anh');
    assert.equal(music.artistName, 'Sơn Tùng M-TP');
    assert.equal(music.duration, 2);
    assert.equal(music.trackType, 'music');
    assert.equal(music.playCount, 0);
    assert.equal(music.audioUrl, `/api/tracks/${music.id}/audio`);
    assert.equal(music.audioFilePath, undefined);
    assert.equal(music.creator.channelName, 'M-TP Official');
    assert.equal(music.lyrics, 'Đoạn 1: 2 < 3 và x > 1');
    assert.equal(music.description, '[00:01] Intro bài hát');
    assert.match(music.coverImagePath, /^\/uploads\/images\/[0-9a-f-]{36}\.jpg$/);

    // Public cover image served at /uploads/images/... and resized to <= 1024px longest edge
    const coverResp = await request('GET', music.coverImagePath, { rawBytes: true, fullPath: true });
    assert.equal(coverResp.status, 200);
    assert.equal(coverResp.headers.get('Content-Type'), 'image/jpeg');
    const coverMeta = await sharp(coverResp.buffer).metadata();
    assert.equal(coverMeta.width, 1024);
    assert.equal(coverMeta.height, 512);

    // Audio directory is NEVER exposed statically
    const { rows: [musicRow] } = await pool.query(
      'SELECT audio_file_path, search_text FROM public.tracks WHERE id = $1',
      [music.id],
    );
    assert.match(musicRow.audio_file_path, /^audio\/[0-9a-f-]{36}\.mp3$/);
    assert.equal(musicRow.search_text, 'noi nay co anh son tung m-tp');
    const staticAudioAttempt = await request('GET', `/uploads/${musicRow.audio_file_path}`, { fullPath: true });
    assert.equal(staticAudioAttempt.status, 404);

    // Admin uploads podcast (VBR 1.3s -> ceil 2) without cover -> gets default cover served cleanly
    const podcastUpload = await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      formData: buildUploadForm({
        audioBuffer: vbrMp3Buffer,
        audioName: 'episode.mp3',
        fields: {
          title: 'Tập 1 Podcast',
          artistName: 'Host Đặng',
          genreId: genre.id,
          trackType: 'podcast',
          lyrics: '   ',
          description: '[05:20] Chủ đề 1',
        },
      }),
    });
    assert.equal(podcastUpload.status, 201);
    const podcast = podcastUpload.body.data;
    assert.equal(podcast.duration, 2);
    assert.equal(podcast.trackType, 'podcast');
    assert.equal(podcast.lyrics, null);
    assert.equal(podcast.creator.channelName, null);
    assert.equal(podcast.coverImagePath, '/uploads/images/default-cover.png');

    const defaultCoverResp = await request('GET', '/uploads/images/default-cover.png', { rawBytes: true, fullPath: true });
    assert.equal(defaultCoverResp.status, 200);
    assert.equal(defaultCoverResp.headers.get('Content-Type'), 'image/png');

    // Validation rejections: client duration field, HTML tag, podcast lyrics, corrupt/fake MP3, mismatched MIME, >4096px image, >5 MiB cover
    assertError(await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      formData: buildUploadForm({
        fields: { title: 'Test', artistName: 'Art', genreId: genre.id, trackType: 'music', duration: '999' },
      }),
    }), 400, 'VALIDATION_ERROR');

    assertError(await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      formData: buildUploadForm({
        fields: { title: 'Test', artistName: 'Art', genreId: genre.id, trackType: 'music', lyrics: '<script>alert(1)</script>' },
      }),
    }), 400, 'VALIDATION_ERROR');

    assertError(await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      formData: buildUploadForm({
        fields: { title: 'Pod', artistName: 'Host', genreId: genre.id, trackType: 'podcast', lyrics: 'Not allowed' },
      }),
    }), 400, 'VALIDATION_ERROR');

    // Fake .mp3 (PNG bytes renamed .mp3) -> 400
    assertError(await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      formData: buildUploadForm({
        audioBuffer: validPngBuffer,
        audioName: 'fake.mp3',
        fields: { title: 'Fake', artistName: 'Art', genreId: genre.id, trackType: 'music' },
      }),
    }), 400, 'VALIDATION_ERROR');

    // Corrupt MP3 frames -> 400
    assertError(await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      formData: buildUploadForm({
        audioBuffer: corruptMp3Buffer,
        audioName: 'corrupt.mp3',
        fields: { title: 'Corrupt', artistName: 'Art', genreId: genre.id, trackType: 'music' },
      }),
    }), 400, 'VALIDATION_ERROR');

    // Cover MIME mismatch (PNG bytes declared as image/jpeg) -> 400
    assertError(await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      formData: buildUploadForm({
        coverBuffer: validPngBuffer,
        coverName: 'wrong.png',
        coverType: 'image/jpeg',
        fields: { title: 'Mismatch', artistName: 'Art', genreId: genre.id, trackType: 'music' },
      }),
    }), 400, 'VALIDATION_ERROR');

    // Oversized image edge (>4096px) -> 400
    assertError(await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      formData: buildUploadForm({
        coverBuffer: oversizedEdgePngBuffer,
        coverName: 'wide.png',
        coverType: 'image/png',
        fields: { title: 'Wide', artistName: 'Art', genreId: genre.id, trackType: 'music' },
      }),
    }), 400, 'VALIDATION_ERROR');

    // Oversized cover (>5 MiB) -> 413
    const over5MiB = Buffer.alloc(5 * 1024 * 1024 + 1024, 1);
    assertError(await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      formData: buildUploadForm({
        coverBuffer: over5MiB,
        coverName: 'huge.png',
        coverType: 'image/png',
        fields: { title: 'Huge', artistName: 'Art', genreId: genre.id, trackType: 'music' },
      }),
    }), 413, 'PAYLOAD_TOO_LARGE');

    // Temp directory must be completely clean after failed & succeeded uploads
    const leftoverTmp = (await readdir(path.join(mediaRoot, '.tmp'))).filter((n) => n !== '.gitkeep');
    assert.deepEqual(leftoverTmp, []);
  } finally {
    await app.close();
    await cleanupFixture({ emails, genreSlugs, mediaRoot });
  }
});

test('API-09 returns 503 when ffprobe binary is missing and enforces max 2 concurrent uploads', async () => {
  const emails = [];
  const genreSlugs = [];
  const missingToolApp = await startApp({ FFPROBE_PATH: 'nonexistent-ffprobe-binary-xyz' });
  try {
    const admin = await createAccount(emails, { username: 'Admin Tool', role: 'admin' });
    const genre = await createGenre(genreSlugs, 'Jazz');
    const adminSession = await missingToolApp.loginAs(admin);

    assertError(await missingToolApp.request('POST', '/tracks', {
      origin: appOrigin,
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      formData: buildUploadForm({
        fields: { title: 'Tool Check', artistName: 'Art', genreId: genre.id, trackType: 'music' },
      }),
    }), 503, 'SERVICE_UNAVAILABLE');
  } finally {
    await missingToolApp.app.close();
    await cleanupFixture({ emails, genreSlugs, mediaRoot: missingToolApp.mediaRoot });
  }

  // Verify semaphore enforces max 2 concurrent slots directly
  const processor = createMediaProcessor({ maxConcurrency: 2 });
  assert.equal(processor.tryAcquireSlot(), true);
  assert.equal(processor.tryAcquireSlot(), true);
  assert.equal(processor.tryAcquireSlot(), false);
  processor.releaseSlot();
  assert.equal(processor.tryAcquireSlot(), true);
  processor.releaseSlot();
  processor.releaseSlot();
});

test('API-10, API-11, API-12 enforce ownership before Multer, update/reset cover, soft delete & sync playlists (TC-11, TC-16)', async () => {
  const emails = [];
  const genreSlugs = [];
  const { app, mediaRoot, request, loginAs } = await startApp();
  try {
    const admin = await createAccount(emails, { username: 'Admin Mod', role: 'admin' });
    const creatorA = await createApprovedCreator(emails, admin.id, { username: 'Creator A', channelName: 'Channel A' });
    const creatorB = await createApprovedCreator(emails, admin.id, { username: 'Creator B', channelName: 'Channel B' });
    const listener = await createAccount(emails, { username: 'Playlist Listener', role: 'listener' });
    const genre1 = await createGenre(genreSlugs, 'Indie');
    const genre2 = await createGenre(genreSlugs, 'Rock');

    const adminSession = await loginAs(admin);
    const sessionA = await loginAs(creatorA);
    const sessionB = await loginAs(creatorB);

    // Creator A uploads 2 tracks (music + podcast), Creator B uploads 1 track
    const upA1 = await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: sessionA.cookie,
      csrfToken: sessionA.csrfToken,
      formData: buildUploadForm({
        coverBuffer: validPngBuffer,
        coverName: 'c1.png',
        coverType: 'image/png',
        fields: { title: 'Bài Một', artistName: 'Ca Sĩ A', genreId: genre1.id, trackType: 'music', lyrics: 'Lời cũ' },
      }),
    });
    assert.equal(upA1.status, 201);
    const trackA1 = upA1.body.data;

    const upA2 = await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: sessionA.cookie,
      csrfToken: sessionA.csrfToken,
      formData: buildUploadForm({
        fields: { title: 'Podcast Hai', artistName: 'Host A', genreId: genre1.id, trackType: 'podcast', description: 'Ghi chú' },
      }),
    });
    assert.equal(upA2.status, 201);
    const trackA2 = upA2.body.data;

    const upB1 = await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: sessionB.cookie,
      csrfToken: sessionB.csrfToken,
      formData: buildUploadForm({
        fields: { title: 'Bài B', artistName: 'Ca Sĩ B', genreId: genre1.id, trackType: 'music' },
      }),
    });
    assert.equal(upB1.status, 201);
    const trackB1 = upB1.body.data;

    // API-12 my-uploads: Creator A sees only own tracks sorted created_at DESC, id DESC; Admin sees only Admin's own (0)
    const myA = await request('GET', '/tracks/my-uploads', { cookie: sessionA.cookie });
    assert.equal(myA.status, 200);
    assert.equal(myA.headers.get('Cache-Control'), 'no-store');
    assert.deepEqual(myA.body.data.map((t) => t.id), [trackA2.id, trackA1.id]);
    assert.deepEqual(myA.body.pagination, { page: 1, limit: 10, total: 2 });

    const myAMusic = await request('GET', '/tracks/my-uploads?type=music', { cookie: sessionA.cookie });
    assert.equal(myAMusic.status, 200);
    assert.deepEqual(myAMusic.body.data.map((t) => t.id), [trackA1.id]);

    const myAdmin = await request('GET', '/tracks/my-uploads', { cookie: adminSession.cookie });
    assert.equal(myAdmin.status, 200);
    assert.deepEqual(myAdmin.body.data, []);

    // API-10: Creator B attempting multipart PATCH on Creator A's track gets 404 BEFORE Multer writes any temp file
    const forbiddenMultipart = new FormData();
    forbiddenMultipart.append('coverImage', new Blob([validPngBuffer], { type: 'image/png' }), 'intrude.png');
    forbiddenMultipart.append('title', 'Hacked');
    assertError(await request('PATCH', `/tracks/${trackA1.id}`, {
      origin: appOrigin,
      cookie: sessionB.cookie,
      csrfToken: sessionB.csrfToken,
      formData: forbiddenMultipart,
    }), 404, 'NOT_FOUND');
    const tmpAfter404 = (await readdir(path.join(mediaRoot, '.tmp'))).filter((n) => n !== '.gitkeep');
    assert.deepEqual(tmpAfter404, []);

    // API-10 multipart without coverImage -> 400 even with valid metadata
    const noCoverForm = new FormData();
    noCoverForm.append('title', 'No Cover');
    assertError(await request('PATCH', `/tracks/${trackA1.id}`, {
      origin: appOrigin,
      cookie: sessionA.cookie,
      csrfToken: sessionA.csrfToken,
      formData: noCoverForm,
    }), 400, 'VALIDATION_ERROR');

    // API-10 JSON empty PATCH -> 400; podcast non-null lyrics -> 400; podcast empty/null lyrics -> 200
    assertError(await request('PATCH', `/tracks/${trackA1.id}`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: sessionA.cookie,
      csrfToken: sessionA.csrfToken,
      body: {},
    }), 400, 'VALIDATION_ERROR');

    assertError(await request('PATCH', `/tracks/${trackA2.id}`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: sessionA.cookie,
      csrfToken: sessionA.csrfToken,
      body: { lyrics: 'Invalid for podcast' },
    }), 400, 'VALIDATION_ERROR');

    const podNormalizedLyrics = await request('PATCH', `/tracks/${trackA2.id}`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: sessionA.cookie,
      csrfToken: sessionA.csrfToken,
      body: { lyrics: '   ' },
    });
    assert.equal(podNormalizedLyrics.status, 200);
    assert.equal(podNormalizedLyrics.body.data.lyrics, null);

    // API-10 multipart cover replace publishes new UUID cover while keeping old cover file until cleanup
    const oldCoverPath = trackA1.coverImagePath;
    const replaceForm = new FormData();
    replaceForm.append('coverImage', new Blob([largeResizedJpgBuffer], { type: 'image/jpeg' }), 'newcover.jpg');
    replaceForm.append('title', 'Bài Một (Remastered)');
    replaceForm.append('genreId', String(genre2.id));
    const replaced = await request('PATCH', `/tracks/${trackA1.id}`, {
      origin: appOrigin,
      cookie: sessionA.cookie,
      csrfToken: sessionA.csrfToken,
      formData: replaceForm,
    });
    assert.equal(replaced.status, 200);
    const newCoverPath = replaced.body.data.coverImagePath;
    assert.notEqual(newCoverPath, oldCoverPath);
    assert.equal(replaced.body.data.title, 'Bài Một (Remastered)');
    assert.equal(replaced.body.data.genre.id, genre2.id);
    assert.equal(replaced.body.data.lyrics, 'Lời cũ'); // omitted preserved

    // Both old cover (waiting for 24h cleanup) and new cover exist on disk
    assert.equal((await request('GET', oldCoverPath, { rawBytes: true, fullPath: true })).status, 200);
    assert.equal((await request('GET', newCoverPath, { rawBytes: true, fullPath: true })).status, 200);

    // API-10 JSON coverImage: null resets cover to default; Admin can edit any track
    const adminReset = await request('PATCH', `/tracks/${trackA1.id}`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { coverImage: null, lyrics: '   ' },
    });
    assert.equal(adminReset.status, 200);
    assert.equal(adminReset.body.data.coverImagePath, '/uploads/images/default-cover.png');
    assert.equal(adminReset.body.data.lyrics, null);
    assert.equal(adminReset.body.data.creator.id, creatorA.id); // owner unchanged

    // Put trackA1 and trackB1 into an active playlist to verify API-11 syncs playlist_tracks
    const { rows: [playlist] } = await pool.query(
      'INSERT INTO public.playlists (user_id, title) VALUES ($1, $2) RETURNING id',
      [listener.id, 'My Playlist'],
    );
    await pool.query(
      'INSERT INTO public.playlist_tracks (playlist_id, track_id, sort_order) VALUES ($1, $2, 1), ($1, $3, 2)',
      [playlist.id, trackA1.id, trackB1.id],
    );

    // Creator B cannot delete Creator A's track -> 404
    assertError(await request('DELETE', `/tracks/${trackA1.id}`, {
      origin: appOrigin,
      cookie: sessionB.cookie,
      csrfToken: sessionB.csrfToken,
    }), 404, 'NOT_FOUND');

    // Creator A deletes trackA1 -> 204 no body; playlist moves trackA1 behind trackB1; repeat delete -> 204
    const del1 = await request('DELETE', `/tracks/${trackA1.id}`, {
      origin: appOrigin,
      cookie: sessionA.cookie,
      csrfToken: sessionA.csrfToken,
    });
    assert.equal(del1.status, 204);
    assert.equal(del1.text, '');

    const { rows: orderAfterDelete } = await pool.query(
      'SELECT track_id AS "trackId", sort_order AS "sortOrder" FROM public.playlist_tracks WHERE playlist_id = $1 ORDER BY sort_order ASC',
      [playlist.id],
    );
    assert.deepEqual(orderAfterDelete, [
      { trackId: trackB1.id, sortOrder: 1 },
      { trackId: trackA1.id, sortOrder: 2 },
    ]);

    // Repeat DELETE by owner -> 204; published cover remains accessible
    const del2 = await request('DELETE', `/tracks/${trackA1.id}`, {
      origin: appOrigin,
      cookie: sessionA.cookie,
      csrfToken: sessionA.csrfToken,
    });
    assert.equal(del2.status, 204);
    assert.equal((await request('GET', newCoverPath, { rawBytes: true, fullPath: true })).status, 200);

    // my-uploads no longer returns soft-deleted trackA1
    const myAAfterDelete = await request('GET', '/tracks/my-uploads', { cookie: sessionA.cookie });
    assert.deepEqual(myAAfterDelete.body.data.map((t) => t.id), [trackA2.id]);
  } finally {
    await app.close();
    await cleanupFixture({ emails, genreSlugs, mediaRoot });
  }
});

test('API-28 GET and API-29 HEAD audio enforce Range, If-Range, preconditions, no-store, soft delete, ban & errors (TC-08, TC-17)', async () => {
  const emails = [];
  const genreSlugs = [];
  const { app, mediaRoot, request, loginAs } = await startApp();
  try {
    const admin = await createAccount(emails, { username: 'Admin Audio', role: 'admin' });
    const creator = await createApprovedCreator(emails, admin.id, { username: 'Audio Creator' });
    const genre = await createGenre(genreSlugs, 'Acoustic');
    const adminSession = await loginAs(admin);
    const creatorSession = await loginAs(creator);

    const up = await request('POST', '/tracks', {
      origin: appOrigin,
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      formData: buildUploadForm({
        audioBuffer: cbrMp3Buffer,
        fields: { title: 'Stream Test', artistName: 'Artist', genreId: genre.id, trackType: 'music' },
      }),
    });
    assert.equal(up.status, 201);
    const track = up.body.data;
    const totalSize = cbrMp3Buffer.length;

    // GET full (no Range) -> 200 exact bytes, no-store, no ETag/Last-Modified
    const fullGet = await request('GET', `/tracks/${track.id}/audio`, { rawBytes: true });
    assert.equal(fullGet.status, 200);
    assert.equal(fullGet.headers.get('Content-Type'), 'audio/mpeg');
    assert.equal(fullGet.headers.get('Accept-Ranges'), 'bytes');
    assert.equal(fullGet.headers.get('Content-Length'), String(totalSize));
    assert.equal(fullGet.headers.get('Cache-Control'), 'no-store');
    assert.equal(fullGet.headers.get('ETag'), null);
    assert.equal(fullGet.headers.get('Last-Modified'), null);
    assert.equal(Buffer.compare(fullGet.buffer, cbrMp3Buffer), 0);

    // Single closed Range -> 206 exact slice
    const closedRange = await request('GET', `/tracks/${track.id}/audio`, {
      headers: { Range: 'bytes=10-109' },
      rawBytes: true,
    });
    assert.equal(closedRange.status, 206);
    assert.equal(closedRange.headers.get('Content-Range'), `bytes 10-109/${totalSize}`);
    assert.equal(closedRange.headers.get('Content-Length'), '100');
    assert.equal(closedRange.headers.get('Cache-Control'), 'no-store');
    assert.equal(Buffer.compare(closedRange.buffer, cbrMp3Buffer.subarray(10, 110)), 0);

    // Open Range -> 206
    const openRange = await request('GET', `/tracks/${track.id}/audio`, {
      headers: { Range: `bytes=${totalSize - 50}-` },
      rawBytes: true,
    });
    assert.equal(openRange.status, 206);
    assert.equal(openRange.headers.get('Content-Range'), `bytes ${totalSize - 50}-${totalSize - 1}/${totalSize}`);
    assert.equal(Buffer.compare(openRange.buffer, cbrMp3Buffer.subarray(totalSize - 50)), 0);

    // Suffix Range -> 206
    const suffixRange = await request('GET', `/tracks/${track.id}/audio`, {
      headers: { Range: 'bytes=-64' },
      rawBytes: true,
    });
    assert.equal(suffixRange.status, 206);
    assert.equal(suffixRange.headers.get('Content-Range'), `bytes ${totalSize - 64}-${totalSize - 1}/${totalSize}`);
    assert.equal(Buffer.compare(suffixRange.buffer, cbrMp3Buffer.subarray(totalSize - 64)), 0);

    // Multi-range -> ignore Range and return full 200
    const multiRange = await request('GET', `/tracks/${track.id}/audio`, {
      headers: { Range: 'bytes=0-10, 20-30' },
      rawBytes: true,
    });
    assert.equal(multiRange.status, 200);
    assert.equal(multiRange.buffer.length, totalSize);

    // Unsupported unit -> ignore Range and return full 200
    const otherUnit = await request('GET', `/tracks/${track.id}/audio`, {
      headers: { Range: 'items=0-5' },
      rawBytes: true,
    });
    assert.equal(otherUnit.status, 200);
    assert.equal(otherUnit.buffer.length, totalSize);

    // If-Range cannot be confirmed (no ETag/Last-Modified) -> return full 200
    const ifRange = await request('GET', `/tracks/${track.id}/audio`, {
      headers: { Range: 'bytes=0-99', 'If-Range': '"some-etag"' },
      rawBytes: true,
    });
    assert.equal(ifRange.status, 200);
    assert.equal(ifRange.buffer.length, totalSize);

    // Malformed Range -> 400 VALIDATION_ERROR; Out-of-bounds Range -> 416 + Content-Range: bytes */size
    assertError(await request('GET', `/tracks/${track.id}/audio`, {
      headers: { Range: 'bytes=abc-def' },
    }), 400, 'VALIDATION_ERROR');

    const outOfBounds = await request('GET', `/tracks/${track.id}/audio`, {
      headers: { Range: `bytes=${totalSize + 100}-` },
    });
    assertError(outOfBounds, 416, 'RANGE_NOT_SATISFIABLE');
    assert.equal(outOfBounds.headers.get('Content-Range'), `bytes */${totalSize}`);
    assert.equal(outOfBounds.headers.get('Cache-Control'), 'no-store');

    // Preconditions: If-Match: * proceeds; specific tag -> 412; If-None-Match: * -> 304 no body
    const ifMatchStar = await request('GET', `/tracks/${track.id}/audio`, {
      headers: { 'If-Match': '*' },
      rawBytes: true,
    });
    assert.equal(ifMatchStar.status, 200);

    assertError(await request('GET', `/tracks/${track.id}/audio`, {
      headers: { 'If-Match': '"v1"' },
    }), 412, 'PRECONDITION_FAILED');

    const notModified = await request('GET', `/tracks/${track.id}/audio`, {
      headers: { 'If-None-Match': '*' },
      rawBytes: true,
    });
    assert.equal(notModified.status, 304);
    assert.equal(notModified.buffer.length, 0);
    assert.equal(notModified.headers.get('Cache-Control'), 'no-store');

    // HEAD ignores Range/If-Range and NEVER returns a body across all statuses
    const headOk = await request('HEAD', `/tracks/${track.id}/audio`, {
      headers: { Range: 'bytes=999999999-' },
      rawBytes: true,
    });
    assert.equal(headOk.status, 200);
    assert.equal(headOk.buffer.length, 0);
    assert.equal(headOk.headers.get('Content-Length'), String(totalSize));
    assert.equal(headOk.headers.get('Cache-Control'), 'no-store');
    assert.equal(headOk.headers.get('ETag'), null);

    const head412 = await request('HEAD', `/tracks/${track.id}/audio`, {
      headers: { 'If-Match': '"v1"' },
      rawBytes: true,
    });
    assert.equal(head412.status, 412);
    assert.equal(head412.buffer.length, 0);

    // GET/HEAD must NOT increment play_count
    const { rows: [playRow] } = await pool.query('SELECT play_count, audio_file_path FROM public.tracks WHERE id = $1', [track.id]);
    assert.equal(playRow.play_count, 0);

    // Banning creator blocks audio (404 TRACK_NOT_AVAILABLE; HEAD 404 no body), unbanning restores it
    await request('PATCH', `/admin/users/${creator.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { action: 'ban' },
    });
    assertError(await request('GET', `/tracks/${track.id}/audio`, {
      headers: { 'If-Match': '"v1"' }, // availability evaluated BEFORE preconditions -> 404, not 412!
    }), 404, 'TRACK_NOT_AVAILABLE');
    const headBanned = await request('HEAD', `/tracks/${track.id}/audio`, { rawBytes: true });
    assert.equal(headBanned.status, 404);
    assert.equal(headBanned.buffer.length, 0);

    await request('PATCH', `/admin/users/${creator.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { action: 'unban' },
    });
    assert.equal((await request('HEAD', `/tracks/${track.id}/audio`, { rawBytes: true })).status, 200);

    // Deleting physical audio file -> 503 MEDIA_UNAVAILABLE without leaking path
    const physicalAudioPath = path.join(mediaRoot, playRow.audio_file_path);
    await unlink(physicalAudioPath);
    const missingFileResp = await request('GET', `/tracks/${track.id}/audio`);
    const missingErr = assertError(missingFileResp, 503, 'MEDIA_UNAVAILABLE');
    assert.equal(JSON.stringify(missingErr).includes(mediaRoot), false);
    const headMissingFile = await request('HEAD', `/tracks/${track.id}/audio`, { rawBytes: true });
    assert.equal(headMissingFile.status, 503);
    assert.equal(headMissingFile.buffer.length, 0);

    // Soft-deleted track -> 404 TRACK_NOT_AVAILABLE even after creator unban
    await request('DELETE', `/tracks/${track.id}`, {
      origin: appOrigin,
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
    });
    assertError(await request('GET', `/tracks/${track.id}/audio`), 404, 'TRACK_NOT_AVAILABLE');
  } finally {
    await app.close();
    await cleanupFixture({ emails, genreSlugs, mediaRoot });
  }
});

test('Media lifecycle handles uncertain COMMIT reconciliation, scheduled 24h cleanup, and DB 503 (TC-09, TC-21)', async () => {
  const emails = [];
  const genreSlugs = [];
  const mediaRoot = await mkdtemp(path.join(os.tmpdir(), 'soundwave-cleanup-root-'));
  try {
    const admin = await createAccount(emails, { username: 'Admin Lifecycle', role: 'admin' });
    const genre = await createGenre(genreSlugs, 'LoFi');
    const storage = createMediaStorage(mediaRoot);
    const tracksRepo = createTracksRepository(prisma);
    const processor = createMediaProcessor();
    await storage.ensureBaseDirs();

    // Seed 1 committed track (active) and 1 soft-deleted track so cleanup preserves both
    const activeAudioName = `${randomUUID()}.mp3`;
    const activeCoverName = `${randomUUID()}.png`;
    const deletedAudioName = `${randomUUID()}.mp3`;
    const orphanOldAudioName = `${randomUUID()}.mp3`;
    const orphanFreshAudioName = `${randomUUID()}.mp3`;
    const orphanOldCoverName = `${randomUUID()}.jpg`;
    const activeOpAudioName = `${randomUUID()}.mp3`;

    await writeFile(path.join(storage.audioDir, activeAudioName), cbrMp3Buffer);
    await writeFile(path.join(storage.imagesDir, activeCoverName), validPngBuffer);
    await writeFile(path.join(storage.audioDir, deletedAudioName), cbrMp3Buffer);
    await writeFile(path.join(storage.audioDir, orphanOldAudioName), cbrMp3Buffer);
    await writeFile(path.join(storage.audioDir, orphanFreshAudioName), cbrMp3Buffer);
    await writeFile(path.join(storage.imagesDir, orphanOldCoverName), largeResizedJpgBuffer);
    await writeFile(path.join(storage.imagesDir, 'default-cover.png'), validPngBuffer);

    const oldTmpDir = path.join(storage.tmpDir, randomUUID());
    const freshTmpDir = path.join(storage.tmpDir, randomUUID());
    await mkdir(oldTmpDir, { recursive: true });
    await mkdir(freshTmpDir, { recursive: true });

    const activeOp = await storage.beginOperation();
    const activeOpAudioPath = path.join(storage.audioDir, activeOpAudioName);
    await writeFile(activeOpAudioPath, cbrMp3Buffer);
    activeOp.publishedPaths.add(`audio/${activeOpAudioName}`);

    await pool.query(`
      INSERT INTO public.tracks
        (title, artist_name, genre_id, creator_id, track_type, duration, audio_file_path, cover_image_path, search_text, deleted_at)
      VALUES
        ('Active', 'A', $1, $2, 'music', 2, $3, $4, 'active a', NULL),
        ('Soft Deleted', 'A', $1, $2, 'music', 2, $5, NULL, 'soft deleted a', clock_timestamp())
    `, [genre.id, admin.id, `audio/${activeAudioName}`, `/uploads/images/${activeCoverName}`, `audio/${deletedAudioName}`]);

    // Backdate files > 25 hours ago except fresh ones
    const oldTime = new Date(Date.now() - 25 * 60 * 60 * 1000);
    for (const p of [
      path.join(storage.audioDir, activeAudioName),
      path.join(storage.imagesDir, activeCoverName),
      path.join(storage.audioDir, deletedAudioName),
      path.join(storage.audioDir, orphanOldAudioName),
      path.join(storage.imagesDir, orphanOldCoverName),
      path.join(storage.imagesDir, 'default-cover.png'),
      activeOpAudioPath,
      oldTmpDir,
      activeOp.tempDir,
    ]) {
      await utimes(p, oldTime, oldTime);
    }

    const cleanupResult = await runMediaCleanupOnce({
      prisma,
      storage,
      tracksRepository: tracksRepo,
    });
    assert.equal(cleanupResult.deferred, false);
    assert.deepEqual(cleanupResult.deletedAudio, [`audio/${orphanOldAudioName}`]);
    assert.deepEqual(cleanupResult.deletedImages, [`/uploads/images/${orphanOldCoverName}`]);
    assert.deepEqual(cleanupResult.deletedTemp, [path.basename(oldTmpDir)]);

    // Preserved: active track audio/cover, soft-deleted track audio, fresh orphan, active op files, default-cover.png
    assert.equal(await fileExists(path.join(storage.audioDir, activeAudioName)), true);
    assert.equal(await fileExists(path.join(storage.imagesDir, activeCoverName)), true);
    assert.equal(await fileExists(path.join(storage.audioDir, deletedAudioName)), true);
    assert.equal(await fileExists(path.join(storage.audioDir, orphanFreshAudioName)), true);
    assert.equal(await fileExists(activeOpAudioPath), true);
    assert.equal(await fileExists(activeOp.tempDir), true);
    assert.equal(await fileExists(freshTmpDir), true);
    assert.equal(await fileExists(path.join(storage.imagesDir, 'default-cover.png')), true);
    assert.equal(await fileExists(path.join(storage.audioDir, orphanOldAudioName)), false);
    assert.equal(await fileExists(path.join(storage.imagesDir, orphanOldCoverName)), false);
    assert.equal(await fileExists(oldTmpDir), false);

    await storage.cleanupTempDir(activeOp);
    storage.endOperation(activeOp);

    // Uncertain COMMIT reconciliation: keeps committed file, deletes unreferenced rolled-back file
    const service = createTracksService({
      tracks: tracksRepo,
      storage,
      processor,
      userAccess: null,
      getCreatorProfile: null,
      syncTrackVisibility: null,
      withTransaction: (run) => withTransaction(prisma, run),
      databaseNow,
    });
    const rolledBackAudioName = `${randomUUID()}.mp3`;
    await writeFile(path.join(storage.audioDir, rolledBackAudioName), cbrMp3Buffer);

    const reconciled = await service.reconcileUncertainPublish([
      `audio/${activeAudioName}`,
      `audio/${rolledBackAudioName}`,
    ]);
    assert.equal(reconciled.checked, true);
    assert.deepEqual(reconciled.deleted, [`audio/${rolledBackAudioName}`]);
    assert.equal(await fileExists(path.join(storage.audioDir, activeAudioName)), true);
    assert.equal(await fileExists(path.join(storage.audioDir, rolledBackAudioName)), false);

    // DB disconnect via TCP proxy returns 503 SERVICE_UNAVAILABLE on audio & my-uploads
    const proxy = await startDatabaseProxy(databaseUrl);
    const proxyApp = await startApp({ DATABASE_URL: proxy.url, MEDIA_ROOT: mediaRoot });
    try {
      const adminSession = await proxyApp.loginAs(admin);
      await proxy.stop();

      assertError(await proxyApp.request('GET', '/tracks/my-uploads', { cookie: adminSession.cookie }), 503, 'SERVICE_UNAVAILABLE');
      assertError(await proxyApp.request('GET', '/tracks/1/audio'), 503, 'SERVICE_UNAVAILABLE');
      const headDbDown = await proxyApp.request('HEAD', '/tracks/1/audio', { rawBytes: true });
      assert.equal(headDbDown.status, 503);
      assert.equal(headDbDown.buffer.length, 0);
    } finally {
      await proxyApp.app.close();
    }
  } finally {
    await cleanupFixture({ emails, genreSlugs, mediaRoot });
  }
});
