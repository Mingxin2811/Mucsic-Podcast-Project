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
import { normalizeSearchText } from '../src/shared/search.js';

const databaseUrl = readTestDatabaseUrl();
const pool = createDatabasePool(databaseUrl);
const prisma = createPrismaClient(pool);
const appOrigin = 'http://127.0.0.1:5173';
const jwtSecretBytes = Buffer.alloc(32, 41);
const password = 'tracks discovery test password 123';

const TRACK_SUMMARY_KEYS = [
  'artistName',
  'audioUrl',
  'coverImagePath',
  'createdAt',
  'creator',
  'duration',
  'genre',
  'id',
  'playCount',
  'title',
  'trackType',
];

const TRACK_DETAIL_KEYS = [...TRACK_SUMMARY_KEYS, 'description', 'lyrics'].sort();
const GENRE_KEYS = ['description', 'id', 'name', 'slug'];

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

function assertTrackSummaryShape(item) {
  assert.deepEqual(Object.keys(item).sort(), TRACK_SUMMARY_KEYS);
  assert.deepEqual(Object.keys(item.genre).sort(), ['id', 'name', 'slug']);
  assert.deepEqual(Object.keys(item.creator).sort(), ['channelName', 'id', 'username']);
  assert.equal(item.audioUrl, `/api/tracks/${item.id}/audio`);
  assert.equal(typeof item.id, 'number');
  assert.equal(typeof item.duration, 'number');
  assert.equal(typeof item.playCount, 'number');
  assert.equal(typeof item.createdAt, 'string');
  assert.equal(Object.hasOwn(item, 'audioFilePath'), false);
  assert.equal(Object.hasOwn(item, 'searchText'), false);
}

function assertTrackDetailShape(item) {
  assert.deepEqual(Object.keys(item).sort(), TRACK_DETAIL_KEYS);
  assert.deepEqual(Object.keys(item.genre).sort(), ['id', 'name', 'slug']);
  assert.deepEqual(Object.keys(item.creator).sort(), ['channelName', 'id', 'username']);
  assert.equal(item.audioUrl, `/api/tracks/${item.id}/audio`);
  assert.equal(Object.hasOwn(item, 'audioFilePath'), false);
  assert.equal(Object.hasOwn(item, 'searchText'), false);
}

async function createAccount(emails, {
  username = 'Discovery User',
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

async function createApprovedCreatorApplication({
  userId,
  reviewedBy,
  submittedChannelName = 'Submitted Channel',
  channelName = 'Approved Channel',
  channelBio = 'Official bio',
}) {
  await pool.query(`
    INSERT INTO public.creator_applications
      (user_id, submitted_channel_name, submitted_bio, activity_field, status,
       submitted_at, reviewed_by, reviewed_at, rejection_reason, channel_name, channel_bio)
    VALUES ($1, $2, NULL, 'Music', 'approved',
      '2026-12-01T08:00:00Z', $3, '2026-12-01T09:00:00Z', NULL, $4, $5)
  `, [userId, submittedChannelName, reviewedBy, channelName, channelBio]);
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
      cover_image_path AS "coverImagePath", play_count AS "playCount",
      created_at AS "createdAt", deleted_at AS "deletedAt", lyrics, description
  `, [
    title, artistName, genreId, creatorId, trackType, duration,
    audioFilePath, coverImagePath, searchText, playCount,
    createdAt, deletedAt, lyrics, description,
  ]);
  return track;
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
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function request(method, path, {
    body,
    origin,
    cookie,
    csrfToken,
    contentType,
  } = {}) {
    const headers = {};
    if (origin !== undefined) headers.Origin = origin;
    if (cookie !== undefined) headers.Cookie = cookie;
    if (csrfToken !== undefined) headers['X-CSRF-Token'] = csrfToken;
    let payload;
    if (body !== undefined) {
      headers['Content-Type'] = contentType ?? 'application/json';
      payload = JSON.stringify(body);
    } else if (contentType !== undefined) {
      headers['Content-Type'] = contentType;
    }

    const response = await fetch(`${baseUrl}/api${path}`, {
      method,
      headers,
      body: payload,
      redirect: 'manual',
    });
    const text = await response.text();
    let parsed;
    try {
      parsed = text ? JSON.parse(text) : undefined;
    } catch {
      parsed = text;
    }
    return { status: response.status, headers: response.headers, body: parsed };
  }

  async function loginAs(account) {
    const login = await request('POST', '/auth/login', {
      origin: appOrigin,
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

test('API-13 and API-14 list genres, validate slugs/queries, and paginate visible tracks', async () => {
  const emails = [];
  const genreSlugs = [];
  const { app, request } = await startApp();
  try {
    // Empty genres list -> 200 [] without pagination
    const emptyGenres = await request('GET', '/genres');
    assert.equal(emptyGenres.status, 200);
    assert.equal(emptyGenres.body.success, true);
    assert.deepEqual(emptyGenres.body.data, []);
    assert.equal(Object.hasOwn(emptyGenres.body, 'pagination'), false);

    // Seed genres and tracks
    const admin = await createAccount(emails, { username: 'Admin Genres', role: 'admin' });
    const creator = await createAccount(emails, { username: 'Creator Genres', role: 'creator' });
    const bannedCreator = await createAccount(emails, {
      username: 'Banned Creator',
      role: 'creator',
      deleted: true,
    });
    await createApprovedCreatorApplication({
      userId: creator.id,
      reviewedBy: admin.id,
      channelName: 'V-Pop Studio',
    });

    const g1 = await createGenre(genreSlugs, { name: 'V-Pop', slug: 'v-pop', description: 'Nhạc Việt hiện đại' });
    const g2 = await createGenre(genreSlugs, { name: 'Indie Chill', slug: 'indie-chill', description: null });
    const g3 = await createGenre(genreSlugs, { name: 'Empty Genre', slug: 'empty-genre', description: null });

    const tiedTime = '2026-12-05T10:00:00.000Z';
    const tOld = await createTrack({
      title: 'Bài Cũ',
      artistName: 'Ca Sĩ A',
      genreId: g1.id,
      creatorId: creator.id,
      playCount: 500,
      createdAt: '2026-12-04T10:00:00.000Z',
    });
    const tTieLowId = await createTrack({
      title: 'Bài Đồng Mốc 1',
      artistName: 'Ca Sĩ A',
      genreId: g1.id,
      creatorId: creator.id,
      playCount: 200,
      createdAt: tiedTime,
    });
    const tTieHighId = await createTrack({
      title: 'Bài Đồng Mốc 2',
      artistName: 'Admin Host',
      genreId: g1.id,
      creatorId: admin.id,
      playCount: 200,
      createdAt: tiedTime,
    });
    // Hidden tracks: soft-deleted & banned creator
    await createTrack({
      title: 'Bài Đã Gỡ',
      artistName: 'Ca Sĩ A',
      genreId: g1.id,
      creatorId: creator.id,
      playCount: 9999,
      createdAt: '2026-12-06T10:00:00.000Z',
      deletedAt: '2026-12-07T00:00:00.000Z',
    });
    await createTrack({
      title: 'Bài Chủ Bị Khóa',
      artistName: 'Banned Artist',
      genreId: g1.id,
      creatorId: bannedCreator.id,
      playCount: 8888,
      createdAt: '2026-12-06T11:00:00.000Z',
    });
    // Track in another genre
    await createTrack({
      title: 'Indie Track',
      artistName: 'Indie Artist',
      genreId: g2.id,
      creatorId: creator.id,
      playCount: 1000,
    });

    // API-13 ordered by id ASC, exact Genre shape including null description, trailing slash works
    const genresRes = await request('GET', '/genres/');
    assert.equal(genresRes.status, 200);
    assert.equal(Object.hasOwn(genresRes.body, 'pagination'), false);
    assert.deepEqual(genresRes.body.data.map((g) => g.id), [g1.id, g2.id, g3.id]);
    for (const genre of genresRes.body.data) {
      assert.deepEqual(Object.keys(genre).sort(), GENRE_KEYS);
    }
    assert.equal(genresRes.body.data[0].description, 'Nhạc Việt hiện đại');
    assert.equal(genresRes.body.data[1].description, null);

    // API-13 rejects any query param
    const genresBadQuery = await request('GET', '/genres?page=1&extra=true');
    const genresBadErr = assertError(genresBadQuery, 400, 'VALIDATION_ERROR');
    const genresBadFields = new Set(genresBadErr.details.fields.map((f) => f.field));
    assert.ok(genresBadFields.has('query.page'));
    assert.ok(genresBadFields.has('query.extra'));

    // API-14 default sort=newest (created_at DESC, id DESC), hides soft-deleted & banned creator tracks
    const vpopNewest = await request('GET', '/genres/v-pop/');
    assert.equal(vpopNewest.status, 200);
    assert.deepEqual(vpopNewest.body.data.genre, {
      id: g1.id,
      name: 'V-Pop',
      slug: 'v-pop',
      description: 'Nhạc Việt hiện đại',
    });
    assert.deepEqual(vpopNewest.body.pagination, { page: 1, limit: 10, total: 3 });
    assert.deepEqual(
      vpopNewest.body.data.tracks.map((t) => t.id),
      [tTieHighId.id, tTieLowId.id, tOld.id],
    );
    for (const item of vpopNewest.body.data.tracks) {
      assertTrackSummaryShape(item);
    }
    // Admin without approved creator profile has channelName: null; approved creator has channelName
    const adminTrackItem = vpopNewest.body.data.tracks.find((t) => t.id === tTieHighId.id);
    const creatorTrackItem = vpopNewest.body.data.tracks.find((t) => t.id === tOld.id);
    assert.equal(adminTrackItem.creator.channelName, null);
    assert.equal(creatorTrackItem.creator.channelName, 'V-Pop Studio');

    // API-14 sort=trending (play_count DESC, id DESC) + pagination
    const vpopTrending = await request('GET', '/genres/v-pop?sort=trending&page=1&limit=2');
    assert.equal(vpopTrending.status, 200);
    assert.deepEqual(vpopTrending.body.pagination, { page: 1, limit: 2, total: 3 });
    assert.deepEqual(vpopTrending.body.data.tracks.map((t) => t.id), [tOld.id, tTieHighId.id]);

    const vpopPage2 = await request('GET', '/genres/v-pop?sort=trending&page=2&limit=2');
    assert.equal(vpopPage2.status, 200);
    assert.deepEqual(vpopPage2.body.pagination, { page: 2, limit: 2, total: 3 });
    assert.deepEqual(vpopPage2.body.data.tracks.map((t) => t.id), [tTieLowId.id]);

    // API-14 empty genre returns 200 with tracks: []
    const emptyGenreDetail = await request('GET', '/genres/empty-genre');
    assert.equal(emptyGenreDetail.status, 200);
    assert.deepEqual(emptyGenreDetail.body.data.tracks, []);
    assert.deepEqual(emptyGenreDetail.body.pagination, { page: 1, limit: 10, total: 0 });

    // API-14 valid slug absent in DB -> 404 NOT_FOUND
    assertError(await request('GET', '/genres/non-existent-slug-2026'), 404, 'NOT_FOUND');

    // API-14 invalid slugs -> 400 VALIDATION_ERROR
    for (const badSlug of ['V-Pop', '-v-pop', 'v-pop-', 'v--pop', 'v_pop', 'a'.repeat(51)]) {
      const res = await request('GET', `/genres/${badSlug}`);
      const err = assertError(res, 400, 'VALIDATION_ERROR');
      assert.ok(err.details.fields.some((f) => f.field === 'params.slug'));
    }

    // API-14 rejects keyword, type, repeated sort, invalid sort/limit/page
    const badGenreQuery = await request(
      'GET',
      '/genres/v-pop?keyword=abc&type=music&sort=newest&sort=trending&page=0&limit=101',
    );
    const badGenreErr = assertError(badGenreQuery, 400, 'VALIDATION_ERROR');
    const badGenreFields = new Set(badGenreErr.details.fields.map((f) => f.field));
    assert.ok(badGenreFields.has('query.keyword'));
    assert.ok(badGenreFields.has('query.type'));
    assert.ok(badGenreFields.has('query.sort'));
    assert.ok(badGenreFields.has('query.page'));
    assert.ok(badGenreFields.has('query.limit'));
  } finally {
    await app.close();
    await cleanupFixture({ emails, genreSlugs });
  }
});

test('API-06 returns trending music and podcasts groups with independent limits and validation (TC-06)', async () => {
  const emails = [];
  const genreSlugs = [];
  const { app, request } = await startApp();
  try {
    // Empty catalog -> { music: [], podcasts: [] } without pagination
    const emptyTrending = await request('GET', '/tracks/trending');
    assert.equal(emptyTrending.status, 200);
    assert.deepEqual(emptyTrending.body.data, { music: [], podcasts: [] });
    assert.equal(Object.hasOwn(emptyTrending.body, 'pagination'), false);

    const admin = await createAccount(emails, { username: 'Admin Trend', role: 'admin' });
    const creator = await createAccount(emails, { username: 'Creator Trend', role: 'creator' });
    const banned = await createAccount(emails, { username: 'Banned Trend', role: 'creator', deleted: true });
    await createApprovedCreatorApplication({
      userId: creator.id,
      reviewedBy: admin.id,
      channelName: 'Trend Channel',
    });

    const musicGenre = await createGenre(genreSlugs, { name: 'Pop Trend', slug: 'pop-trend' });
    const podGenre = await createGenre(genreSlugs, { name: 'Talkshow Trend', slug: 'talkshow-trend' });

    const mLow = await createTrack({
      title: 'Music Low',
      artistName: 'Artist 1',
      genreId: musicGenre.id,
      creatorId: creator.id,
      trackType: 'music',
      playCount: 100,
    });
    const mTie1 = await createTrack({
      title: 'Music Tie 1',
      artistName: 'Artist 2',
      genreId: musicGenre.id,
      creatorId: creator.id,
      trackType: 'music',
      playCount: 300,
    });
    const mTie2 = await createTrack({
      title: 'Music Tie 2',
      artistName: 'Admin Artist',
      genreId: musicGenre.id,
      creatorId: admin.id,
      trackType: 'music',
      playCount: 300,
    });
    const p1 = await createTrack({
      title: 'Podcast 1',
      artistName: 'Host 1',
      genreId: podGenre.id,
      creatorId: creator.id,
      trackType: 'podcast',
      playCount: 50,
    });
    const p2 = await createTrack({
      title: 'Podcast 2',
      artistName: 'Host 2',
      genreId: podGenre.id,
      creatorId: creator.id,
      trackType: 'podcast',
      playCount: 400,
    });
    // Hidden tracks with higher play_count must be excluded
    await createTrack({
      title: 'Deleted Viral',
      artistName: 'Artist X',
      genreId: musicGenre.id,
      creatorId: creator.id,
      trackType: 'music',
      playCount: 99999,
      deletedAt: '2026-12-10T00:00:00.000Z',
    });
    await createTrack({
      title: 'Banned Viral Podcast',
      artistName: 'Host X',
      genreId: podGenre.id,
      creatorId: banned.id,
      trackType: 'podcast',
      playCount: 88888,
    });

    // Both groups sorted by play_count DESC, id DESC + trailing slash works
    const both = await request('GET', '/tracks/trending/');
    assert.equal(both.status, 200);
    assert.equal(Object.hasOwn(both.body, 'pagination'), false);
    assert.deepEqual(both.body.data.music.map((t) => t.id), [mTie2.id, mTie1.id, mLow.id]);
    assert.deepEqual(both.body.data.podcasts.map((t) => t.id), [p2.id, p1.id]);
    for (const item of [...both.body.data.music, ...both.body.data.podcasts]) {
      assertTrackSummaryShape(item);
    }

    // limit=1 applies independently per group
    const limitOne = await request('GET', '/tracks/trending?limit=1');
    assert.equal(limitOne.status, 200);
    assert.deepEqual(limitOne.body.data.music.map((t) => t.id), [mTie2.id]);
    assert.deepEqual(limitOne.body.data.podcasts.map((t) => t.id), [p2.id]);

    // Filter by type=music -> podcasts is []
    const onlyMusic = await request('GET', '/tracks/trending?type=music&limit=2');
    assert.equal(onlyMusic.status, 200);
    assert.deepEqual(onlyMusic.body.data.music.map((t) => t.id), [mTie2.id, mTie1.id]);
    assert.deepEqual(onlyMusic.body.data.podcasts, []);

    // Filter by type=podcast -> music is []
    const onlyPodcast = await request('GET', '/tracks/trending?type=podcast&limit=1');
    assert.equal(onlyPodcast.status, 200);
    assert.deepEqual(onlyPodcast.body.data.music, []);
    assert.deepEqual(onlyPodcast.body.data.podcasts.map((t) => t.id), [p2.id]);

    // Validation errors: limit out of range, repeated type, unexpected page/sort
    const badTrending = await request('GET', '/tracks/trending?type=music&type=podcast&limit=101&page=1');
    const badErr = assertError(badTrending, 400, 'VALIDATION_ERROR');
    const badFields = new Set(badErr.details.fields.map((f) => f.field));
    assert.ok(badFields.has('query.type'));
    assert.ok(badFields.has('query.limit'));
    assert.ok(badFields.has('query.page'));
    assert.equal(badErr.details.fields.filter((f) => f.field === 'query.page').length, 1);

    assertError(await request('GET', '/tracks/trending?limit=0'), 400, 'VALIDATION_ERROR');
    assertError(await request('GET', '/tracks/trending?type=video'), 400, 'VALIDATION_ERROR');
  } finally {
    await app.close();
    await cleanupFixture({ emails, genreSlugs });
  }
});

test('API-05 supports filtering, sorting, pagination, BR-009 Vietnamese search, and live metadata updates (TC-06, TC-07)', async () => {
  const emails = [];
  const genreSlugs = [];
  const { app, request, loginAs } = await startApp();
  try {
    const admin = await createAccount(emails, { username: 'Admin Search', role: 'admin' });
    const creator = await createAccount(emails, { username: 'Creator Search', role: 'creator' });
    await createApprovedCreatorApplication({
      userId: creator.id,
      reviewedBy: admin.id,
      channelName: 'M-TP Official',
    });

    const popGenre = await createGenre(genreSlugs, { name: 'Pop Ballad', slug: 'pop-ballad' });
    const podGenre = await createGenre(genreSlugs, { name: 'Kinh Doanh', slug: 'kinh-doanh' });

    const tiedTime = '2026-12-08T10:00:00.000Z';
    const tSonTung = await createTrack({
      title: 'Nơi Này Có Anh',
      artistName: 'Sơn   Tùng   M-TP',
      genreId: popGenre.id,
      creatorId: creator.id,
      trackType: 'music',
      playCount: 42100,
      createdAt: tiedTime,
      coverImagePath: '/uploads/images/custom-cover.jpg',
    });
    const tDang = await createTrack({
      title: 'Đường Đến Đỉnh 100%_\\Wildcard',
      artistName: 'Đặng Hồng Đức',
      genreId: popGenre.id,
      creatorId: creator.id,
      trackType: 'music',
      playCount: 500,
      createdAt: tiedTime,
    });
    const tPod = await createTrack({
      title: 'Tâm sự kinh doanh #88',
      artistName: 'Vietcetera Host',
      genreId: podGenre.id,
      creatorId: admin.id,
      trackType: 'podcast',
      playCount: 11200,
      createdAt: '2026-12-09T10:00:00.000Z',
    });
    // Soft-deleted track must never appear
    await createTrack({
      title: 'Nơi Này Có Anh (Removed)',
      artistName: 'Sơn Tùng M-TP',
      genreId: popGenre.id,
      creatorId: creator.id,
      trackType: 'music',
      playCount: 99999,
      createdAt: '2026-12-10T10:00:00.000Z',
      deletedAt: '2026-12-10T12:00:00.000Z',
    });

    // Default sort=newest (created_at DESC, id DESC) + trailing slash
    const newest = await request('GET', '/tracks/');
    assert.equal(newest.status, 200);
    assert.deepEqual(newest.body.pagination, { page: 1, limit: 10, total: 3 });
    assert.deepEqual(newest.body.data.map((t) => t.id), [tPod.id, tDang.id, tSonTung.id]);
    for (const item of newest.body.data) {
      assertTrackSummaryShape(item);
    }
    const sonTungItem = newest.body.data.find((t) => t.id === tSonTung.id);
    assert.equal(sonTungItem.coverImagePath, '/uploads/images/custom-cover.jpg');
    assert.equal(sonTungItem.creator.channelName, 'M-TP Official');
    const podItem = newest.body.data.find((t) => t.id === tPod.id);
    assert.equal(podItem.coverImagePath, '/uploads/images/default-cover.png');
    assert.equal(podItem.creator.channelName, null);

    // sort=trending + pagination boundaries
    const trendingP1 = await request('GET', '/tracks?sort=trending&page=1&limit=2');
    assert.equal(trendingP1.status, 200);
    assert.deepEqual(trendingP1.body.pagination, { page: 1, limit: 2, total: 3 });
    assert.deepEqual(trendingP1.body.data.map((t) => t.id), [tSonTung.id, tPod.id]);

    const trendingP2 = await request('GET', '/tracks?sort=trending&page=2&limit=2');
    assert.equal(trendingP2.status, 200);
    assert.deepEqual(trendingP2.body.data.map((t) => t.id), [tDang.id]);

    // Filter by genreId & type
    const filtered = await request('GET', `/tracks?genreId=${popGenre.id}&type=music`);
    assert.equal(filtered.status, 200);
    assert.deepEqual(filtered.body.data.map((t) => t.id), [tDang.id, tSonTung.id]);

    const absentGenre = await request('GET', '/tracks?genreId=999999');
    assert.equal(absentGenre.status, 200);
    assert.deepEqual(absentGenre.body.data, []);
    assert.deepEqual(absentGenre.body.pagination, { page: 1, limit: 10, total: 0 });

    // BR-009 Vietnamese search: no diacritics, reversed word order, cross title+artist
    const noAccent = await request('GET', `/tracks?keyword=${encodeURIComponent('tung   son   anh')}`);
    assert.equal(noAccent.status, 200);
    assert.deepEqual(noAccent.body.data.map((t) => t.id), [tSonTung.id]);

    // NFD decomposed Vietnamese
    const nfdRes = await request('GET', `/tracks?keyword=${encodeURIComponent('Sơn Tùng'.normalize('NFD'))}`);
    assert.equal(nfdRes.status, 200);
    assert.deepEqual(nfdRes.body.data.map((t) => t.id), [tSonTung.id]);

    // đ/Đ -> d and literal %, _, \ escaping
    const dangRes = await request(
      'GET',
      `/tracks?keyword=${encodeURIComponent('duc dang duong 100%_\\wildcard')}`,
    );
    assert.equal(dangRes.status, 200);
    assert.deepEqual(dangRes.body.data.map((t) => t.id), [tDang.id]);

    // Literal % only matches track actually containing %
    const percentOnly = await request('GET', `/tracks?keyword=${encodeURIComponent('%')}`);
    assert.equal(percentOnly.status, 200);
    assert.deepEqual(percentOnly.body.data.map((t) => t.id), [tDang.id]);

    // Empty / whitespace keyword returns full list
    const blankKeyword = await request('GET', `/tracks?keyword=${encodeURIComponent('   ')}`);
    assert.equal(blankKeyword.status, 200);
    assert.equal(blankKeyword.body.pagination.total, 3);

    // Keyword boundaries: 100/101 non-BMP Unicode code points & 10/11 words
    assert.equal((await request('GET', `/tracks?keyword=${encodeURIComponent('🎵'.repeat(100))}`)).status, 200);
    const over100 = await request('GET', `/tracks?keyword=${encodeURIComponent('🎵'.repeat(101))}`);
    assert.ok(assertError(over100, 400, 'VALIDATION_ERROR').details.fields.some((f) => f.field === 'query.keyword'));

    assert.equal((await request('GET', `/tracks?keyword=${encodeURIComponent('a b c d e f g h i j')}`)).status, 200);
    const over10Words = await request('GET', `/tracks?keyword=${encodeURIComponent('a b c d e f g h i j k')}`);
    assert.ok(assertError(over10Words, 400, 'VALIDATION_ERROR').details.fields.some((f) => f.field === 'query.keyword'));

    // Update metadata via API-10 -> API-05 reflects updated search_text immediately
    const creatorSession = await loginAs(creator);
    const patchRes = await request('PATCH', `/tracks/${tDang.id}`, {
      origin: appOrigin,
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      body: { title: 'Giai Điệu Mùa Đông', artistName: 'Đỗ Hoàng Dương' },
    });
    assert.equal(patchRes.status, 200);

    const searchNew = await request('GET', `/tracks?keyword=${encodeURIComponent('giai dieu duong do')}`);
    assert.equal(searchNew.status, 200);
    assert.deepEqual(searchNew.body.data.map((t) => t.id), [tDang.id]);

    const searchOld = await request('GET', `/tracks?keyword=${encodeURIComponent('100%_\\wildcard')}`);
    assert.equal(searchOld.status, 200);
    assert.deepEqual(searchOld.body.data, []);

    // Invalid query params: unknown, repeated, invalid genreId/type/sort/page/limit
    const badTracksQuery = await request(
      'GET',
      '/tracks?genreId=2147483648&type=invalid&sort=popular&keyword=a&keyword=b&page=0&limit=101&extra=1',
    );
    const badTracksErr = assertError(badTracksQuery, 400, 'VALIDATION_ERROR');
    const badTracksFields = new Set(badTracksErr.details.fields.map((f) => f.field));
    assert.ok(badTracksFields.has('query.genreId'));
    assert.ok(badTracksFields.has('query.type'));
    assert.ok(badTracksFields.has('query.sort'));
    assert.ok(badTracksFields.has('query.keyword'));
    assert.ok(badTracksFields.has('query.page'));
    assert.ok(badTracksFields.has('query.limit'));
    assert.ok(badTracksFields.has('query.extra'));
  } finally {
    await app.close();
    await cleanupFixture({ emails, genreSlugs });
  }
});

test('API-07 returns TrackDetail and enforces soft-delete and creator ban/unban visibility across API-05/06/07/14 (TC-08, TC-15)', async () => {
  const emails = [];
  const genreSlugs = [];
  const { app, request, loginAs } = await startApp();
  try {
    const admin = await createAccount(emails, { username: 'Admin Detail', role: 'admin' });
    const creator = await createAccount(emails, { username: 'Creator Detail', role: 'creator' });
    await createApprovedCreatorApplication({
      userId: creator.id,
      reviewedBy: admin.id,
      submittedChannelName: 'Old Submitted Name',
      channelName: 'Initial Approved Channel',
    });

    const genre = await createGenre(genreSlugs, { name: 'Acoustic', slug: 'acoustic' });

    const musicTrack = await createTrack({
      title: 'Bản Acoustic',
      artistName: 'Nghệ Sĩ Acoustic',
      genreId: genre.id,
      creatorId: creator.id,
      trackType: 'music',
      duration: 244,
      playCount: 77,
      coverImagePath: '/uploads/images/acoustic-cover.png',
      lyrics: 'Dòng 1: 2 < 3\nDòng 2: Chạm vào bầu trời',
      description: 'Bản thu mộc',
    });
    const separatelyDeletedTrack = await createTrack({
      title: 'Bài Sẽ Gỡ Riêng',
      artistName: 'Nghệ Sĩ Acoustic',
      genreId: genre.id,
      creatorId: creator.id,
      trackType: 'music',
      playCount: 10,
    });
    const podcastTrack = await createTrack({
      title: 'Tập Podcast #1',
      artistName: 'Admin Host',
      genreId: genre.id,
      creatorId: admin.id,
      trackType: 'podcast',
      duration: 1560,
      playCount: 55,
      lyrics: null,
      description: '[05:20] Mở đầu chương trình (2 < 3)',
    });

    // Update creator channel via API-37 -> API-07 shows latest approved channelName
    const creatorSession = await loginAs(creator);
    const channelRes = await request('PATCH', '/creator/channel', {
      origin: appOrigin,
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      body: { channelName: 'Updated Acoustic Channel' },
    });
    assert.equal(channelRes.status, 200);

    // API-07 music detail + trailing slash
    const musicDetail = await request('GET', `/tracks/${musicTrack.id}/`);
    assert.equal(musicDetail.status, 200);
    assertTrackDetailShape(musicDetail.body.data);
    assert.equal(musicDetail.body.data.id, musicTrack.id);
    assert.equal(musicDetail.body.data.coverImagePath, '/uploads/images/acoustic-cover.png');
    assert.equal(musicDetail.body.data.creator.channelName, 'Updated Acoustic Channel');
    assert.equal(musicDetail.body.data.lyrics, 'Dòng 1: 2 < 3\nDòng 2: Chạm vào bầu trời');
    assert.equal(musicDetail.body.data.description, 'Bản thu mộc');

    // API-07 podcast detail (lyrics null, default cover, admin channelName null)
    const podDetail = await request('GET', `/tracks/${podcastTrack.id}`);
    assert.equal(podDetail.status, 200);
    assertTrackDetailShape(podDetail.body.data);
    assert.equal(podDetail.body.data.coverImagePath, '/uploads/images/default-cover.png');
    assert.equal(podDetail.body.data.creator.channelName, null);
    assert.equal(podDetail.body.data.lyrics, null);
    assert.equal(podDetail.body.data.description, '[05:20] Mở đầu chương trình (2 < 3)');

    // API-07 validation errors and absent track 404
    const badId = await request('GET', '/tracks/2147483648?foo=1');
    const badIdErr = assertError(badId, 400, 'VALIDATION_ERROR');
    const badIdFields = new Set(badIdErr.details.fields.map((f) => f.field));
    assert.ok(badIdFields.has('params.id'));
    assert.ok(badIdFields.has('query.foo'));

    assertError(await request('GET', '/tracks/abc'), 400, 'VALIDATION_ERROR');
    assertError(await request('GET', '/tracks/999999'), 404, 'NOT_FOUND');

    // Soft-delete one track via API-11 -> hidden on API-07 and lists
    const deleteRes = await request('DELETE', `/tracks/${separatelyDeletedTrack.id}`, {
      origin: appOrigin,
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
    });
    assert.equal(deleteRes.status, 204);
    assertError(await request('GET', `/tracks/${separatelyDeletedTrack.id}`), 404, 'NOT_FOUND');

    // Ban creator via API-23 -> creator's active track disappears from API-05/06/07/14
    const adminSession = await loginAs(admin);
    const banRes = await request('PATCH', `/admin/users/${creator.id}/status`, {
      origin: appOrigin,
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { action: 'ban' },
    });
    assert.equal(banRes.status, 200);

    assertError(await request('GET', `/tracks/${musicTrack.id}`), 404, 'NOT_FOUND');
    assert.deepEqual((await request('GET', `/tracks?genreId=${genre.id}`)).body.data.map((t) => t.id), [podcastTrack.id]);
    assert.deepEqual((await request('GET', '/tracks/trending')).body.data.music, []);
    assert.deepEqual((await request('GET', '/genres/acoustic')).body.data.tracks.map((t) => t.id), [podcastTrack.id]);

    // Unban creator via API-23 -> active track reappears; separately soft-deleted track stays hidden
    const unbanRes = await request('PATCH', `/admin/users/${creator.id}/status`, {
      origin: appOrigin,
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { action: 'unban' },
    });
    assert.equal(unbanRes.status, 200);

    assert.equal((await request('GET', `/tracks/${musicTrack.id}`)).status, 200);
    assertError(await request('GET', `/tracks/${separatelyDeletedTrack.id}`), 404, 'NOT_FOUND');
    assert.deepEqual(
      (await request('GET', `/tracks?genreId=${genre.id}`)).body.data.map((t) => t.id).sort((a, b) => a - b),
      [musicTrack.id, podcastTrack.id].sort((a, b) => a - b),
    );
    assert.deepEqual((await request('GET', '/tracks/trending')).body.data.music.map((t) => t.id), [musicTrack.id]);
    assert.deepEqual(
      (await request('GET', '/genres/acoustic')).body.data.tracks.map((t) => t.id).sort((a, b) => a - b),
      [musicTrack.id, podcastTrack.id].sort((a, b) => a - b),
    );
  } finally {
    await app.close();
    await cleanupFixture({ emails, genreSlugs });
  }
});

test('API-05/06/07/13/14 return 503 SERVICE_UNAVAILABLE when PostgreSQL becomes unreachable', async () => {
  const proxy = await startTcpProxy(databaseUrl);
  const { app, request } = await startApp({ DATABASE_URL: proxy.url });
  try {
    await proxy.stop();
    assertError(await request('GET', '/genres'), 503, 'SERVICE_UNAVAILABLE');
    assertError(await request('GET', '/genres/v-pop'), 503, 'SERVICE_UNAVAILABLE');
    assertError(await request('GET', '/tracks'), 503, 'SERVICE_UNAVAILABLE');
    assertError(await request('GET', '/tracks/trending'), 503, 'SERVICE_UNAVAILABLE');
    assertError(await request('GET', '/tracks/1'), 503, 'SERVICE_UNAVAILABLE');
  } finally {
    await app.close();
  }
});
