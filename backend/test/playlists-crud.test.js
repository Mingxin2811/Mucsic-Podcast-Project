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
import {
  DEFAULT_PLAYLIST_COVER_URL,
  PlaylistError,
  createPlaylistsService,
} from '../src/modules/playlists/application/playlists.service.js';
import { createPlaylistsRepository } from '../src/modules/playlists/infrastructure/playlists.repository.js';
import { acquirePlaylistVisibilityLock, databaseNow, withTransaction } from '../src/shared/postgres.js';
import { normalizeSearchText } from '../src/shared/search.js';

const databaseUrl = readTestDatabaseUrl();
const pool = createDatabasePool(databaseUrl);
const prisma = createPrismaClient(pool);
const appOrigin = 'http://127.0.0.1:5173';
const jwtSecretBytes = Buffer.alloc(32, 61);
const password = 'playlists crud test password 123';

const PLAYLIST_SUMMARY_KEYS = [
  'coverImagePath',
  'createdAt',
  'description',
  'id',
  'title',
  'trackCount',
];

const PLAYLIST_DETAIL_KEYS = [...PLAYLIST_SUMMARY_KEYS, 'tracks'].sort();

const PLAYLIST_TRACK_KEYS = [
  'addedAt',
  'artistName',
  'audioUrl',
  'coverImagePath',
  'duration',
  'id',
  'playCount',
  'sortOrder',
  'title',
  'trackType',
];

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

function extractCookiePair(headers, name) {
  const header = getSetCookies(headers).find((value) => value.startsWith(`${name}=`));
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

function assertPlaylistSummaryShape(item) {
  assert.deepEqual(Object.keys(item).sort(), PLAYLIST_SUMMARY_KEYS);
  assert.equal(typeof item.id, 'number');
  assert.equal(typeof item.title, 'string');
  assert.equal(item.description === null || typeof item.description === 'string', true);
  assert.equal(typeof item.coverImagePath, 'string');
  assert.equal(typeof item.trackCount, 'number');
  assert.equal(typeof item.createdAt, 'string');
  assert.equal(Number.isNaN(Date.parse(item.createdAt)), false);
}

function assertPlaylistDetailShape(item) {
  assert.deepEqual(Object.keys(item).sort(), PLAYLIST_DETAIL_KEYS);
  assertPlaylistSummaryShape({
    id: item.id,
    title: item.title,
    description: item.description,
    coverImagePath: item.coverImagePath,
    trackCount: item.trackCount,
    createdAt: item.createdAt,
  });
  assert.equal(Array.isArray(item.tracks), true);
  assert.equal(item.trackCount, item.tracks.length);
  for (const [index, track] of item.tracks.entries()) {
    assert.deepEqual(Object.keys(track).sort(), PLAYLIST_TRACK_KEYS);
    assert.equal(track.sortOrder, index + 1);
    assert.equal(track.audioUrl, `/api/tracks/${track.id}/audio`);
    assert.equal(Object.hasOwn(track, 'audioFilePath'), false);
    assert.equal(typeof track.coverImagePath, 'string');
    assert.equal(typeof track.addedAt, 'string');
    assert.equal(Number.isNaN(Date.parse(track.addedAt)), false);
  }
}

async function createAccount(emails, {
  username = 'Playlist User',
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

async function createGenre(genreIds, {
  name = `Genre ${randomUUID().slice(0, 8)}`,
  slug = `genre-${randomUUID().slice(0, 8)}`,
  description = null,
} = {}) {
  const { rows: [genre] } = await pool.query(`
    INSERT INTO public.genres (name, slug, description)
    VALUES ($1, $2, $3)
    RETURNING id, name, slug, description
  `, [name, slug, description]);
  genreIds.push(genre.id);
  return genre;
}

async function insertTrack({
  title,
  artistName,
  genreId,
  creatorId,
  trackType = 'music',
  duration = 180,
  audioFilePath = `audio/${randomUUID()}.mp3`,
  coverImagePath = null,
  playCount = 0,
  deleted = false,
}) {
  const searchText = normalizeSearchText(`${title} ${artistName}`);
  const { rows: [track] } = await pool.query(`
    INSERT INTO public.tracks (
      title, artist_name, genre_id, creator_id, track_type, duration,
      audio_file_path, cover_image_path, search_text, play_count, deleted_at
    )
    VALUES (
      $1, $2, $3, $4, $5, $6,
      $7, $8, $9, $10,
      CASE WHEN $11::boolean THEN clock_timestamp() ELSE NULL END
    )
    RETURNING id, title, artist_name AS "artistName", duration, track_type AS "trackType", play_count AS "playCount"
  `, [
    title,
    artistName,
    genreId,
    creatorId,
    trackType,
    duration,
    audioFilePath,
    coverImagePath,
    searchText,
    playCount,
    deleted,
  ]);
  return track;
}

async function cleanupFixtures({ emails = [], genreIds = [] }) {
  if (emails.length > 0) {
    await pool.query(`
      DELETE FROM public.listen_cooldowns
      WHERE user_id IN (SELECT id FROM public.users WHERE email = ANY($1))
         OR track_id IN (
           SELECT id FROM public.tracks WHERE creator_id IN (
             SELECT id FROM public.users WHERE email = ANY($1)
           )
         )
    `, [emails]);
    await pool.query(`
      DELETE FROM public.playlist_tracks
      WHERE playlist_id IN (
        SELECT id FROM public.playlists WHERE user_id IN (
          SELECT id FROM public.users WHERE email = ANY($1)
        )
      ) OR track_id IN (
        SELECT id FROM public.tracks WHERE creator_id IN (
          SELECT id FROM public.users WHERE email = ANY($1)
        )
      )
    `, [emails]);
    await pool.query(`
      DELETE FROM public.playlists
      WHERE user_id IN (SELECT id FROM public.users WHERE email = ANY($1))
    `, [emails]);
    await pool.query(`
      DELETE FROM public.tracks
      WHERE creator_id IN (SELECT id FROM public.users WHERE email = ANY($1))
    `, [emails]);
    await pool.query(`
      DELETE FROM public.creator_applications
      WHERE user_id IN (SELECT id FROM public.users WHERE email = ANY($1))
         OR reviewed_by IN (SELECT id FROM public.users WHERE email = ANY($1))
    `, [emails]);
    await pool.query(`
      DELETE FROM public.auth_sessions
      WHERE user_id IN (SELECT id FROM public.users WHERE email = ANY($1))
    `, [emails]);
    await pool.query(`
      DELETE FROM public.otp_challenges
      WHERE user_id IN (SELECT id FROM public.users WHERE email = ANY($1))
    `, [emails]);
    await pool.query('DELETE FROM public.users WHERE email = ANY($1)', [emails]);
  }
  if (genreIds.length > 0) {
    await pool.query('DELETE FROM public.genres WHERE id = ANY($1::integer[])', [genreIds]);
  }
}

async function startTestApp({ dbUrl = databaseUrl } = {}) {
  const config = {
    ...readServerConfig({
      HOST: '127.0.0.1',
      PORT: '3000',
      APP_ORIGIN: appOrigin,
      DATABASE_URL: dbUrl,
      JWT_SECRET_BASE64URL: jwtSecretBytes.toString('base64url'),
      JWT_ISSUER: 'soundwave-api',
      JWT_AUDIENCE: 'soundwave-web',
    }),
    port: 0,
  };
  const app = await startServer(config);
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function requestRaw(pathname, { method = 'GET', headers = {}, body } = {}) {
    const response = await fetch(`${baseUrl}${pathname}`, { method, headers, body });
    const text = await response.text();
    let parsed;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }
    return { status: response.status, headers: response.headers, body: parsed, rawText: text };
  }

  async function login(email, rawPassword = password) {
    const loginRes = await requestRaw('/api/auth/login', {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password: rawPassword }),
    });
    assert.equal(loginRes.status, 200);
    const cookie = extractCookiePair(loginRes.headers, 'soundwave_session');
    assert.ok(cookie);

    const csrfRes = await requestRaw('/api/auth/csrf', {
      method: 'GET',
      headers: { Cookie: cookie },
    });
    assert.equal(csrfRes.status, 200);
    return { cookie, csrfToken: csrfRes.body.data.csrfToken };
  }

  return { app, requestRaw, login };
}

async function createTcpProxy(targetHost, targetPort) {
  let blockTraffic = false;
  const sockets = new Set();
  const proxy = createServer((clientSocket) => {
    if (blockTraffic) {
      clientSocket.destroy();
      return;
    }
    const upstream = connect({ host: targetHost, port: targetPort });
    sockets.add(clientSocket);
    sockets.add(upstream);

    clientSocket.pipe(upstream);
    upstream.pipe(clientSocket);

    const clean = () => {
      sockets.delete(clientSocket);
      sockets.delete(upstream);
    };
    clientSocket.on('error', () => upstream.destroy());
    upstream.on('error', () => clientSocket.destroy());
    clientSocket.on('close', clean);
    upstream.on('close', clean);
  });
  proxy.listen(0, '127.0.0.1');
  await once(proxy, 'listening');
  return {
    port: proxy.address().port,
    dropAll() {
      blockTraffic = true;
      for (const socket of sockets) socket.destroy();
    },
    close() {
      this.dropAll();
      return new Promise((resolve) => proxy.close(() => resolve()));
    },
  };
}

test('API-15..API-19 playlist CRUD lifecycle, Unicode validation, ordering and idempotent soft delete (TC-12)', async () => {
  const emails = [];
  const genreIds = [];
  const { app, requestRaw, login } = await startTestApp();
  try {
    const listener = await createAccount(emails, { username: 'Listener CRUD' });
    const session = await login(listener.email);

    // Empty list initially
    const emptyList = await requestRaw('/api/playlists', {
      headers: { Cookie: session.cookie },
    });
    assert.equal(emptyList.status, 200);
    assert.equal(emptyList.headers.get('Cache-Control'), 'no-store');
    assert.deepEqual(emptyList.body, { success: true, data: [] });
    assert.equal(Object.hasOwn(emptyList.body, 'pagination'), false);

    // Create with omitted description -> null, default cover, trackCount 0
    const created1 = await requestRaw('/api/playlists', {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify({ title: '  🎵  ' }),
    });
    assert.equal(created1.status, 201);
    assert.equal(created1.body.success, true);
    assert.equal(typeof created1.body.message, 'string');
    assertPlaylistSummaryShape(created1.body.data);
    assert.equal(created1.body.data.title, '🎵');
    assert.equal(created1.body.data.description, null);
    assert.equal(created1.body.data.coverImagePath, DEFAULT_PLAYLIST_COVER_URL);
    assert.equal(created1.body.data.trackCount, 0);

    // Create with trailing slash, 100 Unicode code points (outside BMP) & whitespace description -> null
    const maxTitle = '🎵'.repeat(100);
    const created2 = await requestRaw('/api/playlists/', {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify({ title: maxTitle, description: '   \t\n  ' }),
    });
    assert.equal(created2.status, 201);
    assert.equal(created2.body.data.title, maxTitle);
    assert.equal(created2.body.data.description, null);

    // Create with 5000 Unicode code points description
    const maxDesc = 'ă'.repeat(5000);
    const created3 = await requestRaw('/api/playlists', {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify({ title: 'Playlist 3', description: `  ${maxDesc}  ` }),
    });
    assert.equal(created3.status, 201);
    assert.equal(created3.body.data.description, maxDesc);

    // Tie-break ordering: set created1 and created2 to identical created_at newer than created3
    await pool.query(`
      UPDATE public.playlists
      SET created_at = '2026-12-17T10:00:00.000Z'::timestamptz
      WHERE id = ANY($1::integer[])
    `, [[created1.body.data.id, created2.body.data.id]]);
    await pool.query(`
      UPDATE public.playlists
      SET created_at = '2026-12-17T09:00:00.000Z'::timestamptz
      WHERE id = $1::integer
    `, [created3.body.data.id]);

    const listRes = await requestRaw('/api/playlists/', {
      headers: { Cookie: session.cookie },
    });
    assert.equal(listRes.status, 200);
    assert.deepEqual(
      listRes.body.data.map((p) => p.id),
      [created2.body.data.id, created1.body.data.id, created3.body.data.id],
    );
    for (const item of listRes.body.data) assertPlaylistSummaryShape(item);

    // Validation failures on POST
    const invalidCreates = [
      { body: { title: '' }, field: 'body.title' },
      { body: { title: '   ' }, field: 'body.title' },
      { body: { title: null }, field: 'body.title' },
      { body: { title: '🎵'.repeat(101) }, field: 'body.title' },
      { body: { title: 'Bad\0Title' }, field: 'body.title' },
      { body: { title: 'Valid', description: 'ă'.repeat(5001) }, field: 'body.description' },
      { body: { title: 'Valid', description: 123 }, field: 'body.description' },
      { body: { title: 'Valid', extra: true }, field: 'body.extra' },
    ];
    for (const testCase of invalidCreates) {
      const res = await requestRaw('/api/playlists', {
        method: 'POST',
        headers: {
          Origin: appOrigin,
          'Content-Type': 'application/json',
          Cookie: session.cookie,
          'X-CSRF-Token': session.csrfToken,
        },
        body: JSON.stringify(testCase.body),
      });
      const err = assertError(res, 400, 'VALIDATION_ERROR');
      assert.ok(err.details.fields.some((f) => f.field === testCase.field));
    }

    // Unexpected query params on GET/POST/GET:id/PATCH:id/DELETE:id
    const badQueryList = await requestRaw('/api/playlists?page=1', {
      headers: { Cookie: session.cookie },
    });
    assertError(badQueryList, 400, 'VALIDATION_ERROR');
    assert.equal(badQueryList.body.error.details.fields[0].field, 'query.page');

    // Invalid IDs on GET/PATCH/DELETE
    for (const badId of ['0', '-5', 'abc', '2147483648']) {
      const badGet = await requestRaw(`/api/playlists/${badId}`, {
        headers: { Cookie: session.cookie },
      });
      const errGet = assertError(badGet, 400, 'VALIDATION_ERROR');
      assert.ok(errGet.details.fields.some((f) => f.field === 'params.id'));

      const badDelete = await requestRaw(`/api/playlists/${badId}`, {
        method: 'DELETE',
        headers: {
          Origin: appOrigin,
          Cookie: session.cookie,
          'X-CSRF-Token': session.csrfToken,
        },
      });
      const errDel = assertError(badDelete, 400, 'VALIDATION_ERROR');
      assert.ok(errDel.details.fields.some((f) => f.field === 'params.id'));
    }

    // Malformed JSON and >128KiB payload
    const malformed = await requestRaw('/api/playlists', {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
      body: '{"title":',
    });
    assertError(malformed, 400, 'VALIDATION_ERROR');

    const tooLarge = await requestRaw('/api/playlists', {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify({ title: 'Large', description: 'a'.repeat(140 * 1024) }),
    });
    assertError(tooLarge, 413, 'PAYLOAD_TOO_LARGE');

    // PATCH validation: empty body and title: null
    const emptyPatch = await requestRaw(`/api/playlists/${created3.body.data.id}`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify({}),
    });
    assertError(emptyPatch, 400, 'VALIDATION_ERROR');

    const nullTitlePatch = await requestRaw(`/api/playlists/${created3.body.data.id}`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify({ title: null }),
    });
    const nullTitleErr = assertError(nullTitlePatch, 400, 'VALIDATION_ERROR');
    assert.ok(nullTitleErr.details.fields.some((f) => f.field === 'body.title'));

    // PATCH title only -> preserves existing description
    const patchTitle = await requestRaw(`/api/playlists/${created3.body.data.id}/`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify({ title: '  Playlist 3 Updated  ' }),
    });
    assert.equal(patchTitle.status, 200);
    assertPlaylistSummaryShape(patchTitle.body.data);
    assert.equal(patchTitle.body.data.title, 'Playlist 3 Updated');
    assert.equal(patchTitle.body.data.description, maxDesc);

    // PATCH description null -> clears description, keeps title
    const patchClearDesc = await requestRaw(`/api/playlists/${created3.body.data.id}`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify({ description: null }),
    });
    assert.equal(patchClearDesc.status, 200);
    assert.equal(patchClearDesc.body.data.title, 'Playlist 3 Updated');
    assert.equal(patchClearDesc.body.data.description, null);

    // PATCH description whitespace -> sets description to null
    await requestRaw(`/api/playlists/${created3.body.data.id}`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify({ description: 'Temporary' }),
    });
    const patchBlankDesc = await requestRaw(`/api/playlists/${created3.body.data.id}`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify({ description: '   ' }),
    });
    assert.equal(patchBlankDesc.status, 200);
    assert.equal(patchBlankDesc.body.data.description, null);

    // DELETE without Content-Type -> 204 empty body; repeat DELETE -> 204 keeping original deleted_at
    const delete1 = await requestRaw(`/api/playlists/${created3.body.data.id}`, {
      method: 'DELETE',
      headers: {
        Origin: appOrigin,
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
    });
    assert.equal(delete1.status, 204);
    assert.equal(delete1.rawText, '');

    const { rows: [deletedRow1] } = await pool.query(
      'SELECT deleted_at AS "deletedAt" FROM public.playlists WHERE id = $1',
      [created3.body.data.id],
    );
    assert.ok(deletedRow1.deletedAt);

    const delete2 = await requestRaw(`/api/playlists/${created3.body.data.id}/`, {
      method: 'DELETE',
      headers: {
        Origin: appOrigin,
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
    });
    assert.equal(delete2.status, 204);
    assert.equal(delete2.rawText, '');

    const { rows: [deletedRow2] } = await pool.query(
      'SELECT deleted_at AS "deletedAt" FROM public.playlists WHERE id = $1',
      [created3.body.data.id],
    );
    assert.equal(deletedRow2.deletedAt.toISOString(), deletedRow1.deletedAt.toISOString());

    // After soft delete: hidden from GET /api/playlists, 404 on GET /:id and PATCH /:id
    const listAfterDelete = await requestRaw('/api/playlists', {
      headers: { Cookie: session.cookie },
    });
    assert.deepEqual(
      listAfterDelete.body.data.map((p) => p.id),
      [created2.body.data.id, created1.body.data.id],
    );

    const getDeleted = await requestRaw(`/api/playlists/${created3.body.data.id}`, {
      headers: { Cookie: session.cookie },
    });
    assertError(getDeleted, 404, 'NOT_FOUND');

    const patchDeleted = await requestRaw(`/api/playlists/${created3.body.data.id}`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify({ title: 'Should Fail' }),
    });
    assertError(patchDeleted, 404, 'NOT_FOUND');
  } finally {
    await app.close();
    await cleanupFixtures({ emails, genreIds });
  }
});

test('API-15, API-17, API-18, API-19 filter hidden/deleted tracks, keep contiguous sortOrder & preserve DB rows (TC-12, TC-16)', async () => {
  const emails = [];
  const genreIds = [];
  const { app, requestRaw, login } = await startTestApp();
  try {
    const admin = await createAccount(emails, { username: 'Admin Mod', role: 'admin' });
    const creator1 = await createAccount(emails, { username: 'Creator One', role: 'creator' });
    const creator2 = await createAccount(emails, { username: 'Creator Two', role: 'creator' });
    const listener = await createAccount(emails, { username: 'Playlist Owner', role: 'listener' });
    const genre = await createGenre(genreIds, { name: 'Lo-Fi', slug: `lofi-${randomUUID().slice(0, 6)}` });

    const adminSession = await login(admin.email);
    const creator1Session = await login(creator1.email);
    const listenerSession = await login(listener.email);

    const createRes = await requestRaw('/api/playlists', {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
      body: JSON.stringify({ title: 'My Mix', description: 'Chill tracks' }),
    });
    assert.equal(createRes.status, 201);
    const playlistId = createRes.body.data.id;

    // Empty playlist detail -> tracks: []
    const emptyDetail = await requestRaw(`/api/playlists/${playlistId}`, {
      headers: { Cookie: listenerSession.cookie },
    });
    assert.equal(emptyDetail.status, 200);
    assert.equal(emptyDetail.headers.get('Cache-Control'), 'no-store');
    assertPlaylistDetailShape(emptyDetail.body.data);
    assert.deepEqual(emptyDetail.body.data.tracks, []);

    const t1 = await insertTrack({
      title: 'Track 1',
      artistName: 'Artist 1',
      genreId: genre.id,
      creatorId: creator1.id,
      trackType: 'music',
      duration: 210,
      coverImagePath: '/uploads/images/custom-1.jpg',
      playCount: 15,
    });
    const t2 = await insertTrack({
      title: 'Track 2',
      artistName: 'Artist 1',
      genreId: genre.id,
      creatorId: creator1.id,
      trackType: 'podcast',
      duration: 600,
      coverImagePath: null,
      playCount: 7,
    });
    const t3 = await insertTrack({
      title: 'Track 3',
      artistName: 'Artist 2',
      genreId: genre.id,
      creatorId: creator2.id,
      trackType: 'music',
      duration: 185,
      coverImagePath: null,
      playCount: 42,
    });
    const t4 = await insertTrack({
      title: 'Track 4',
      artistName: 'Artist 2',
      genreId: genre.id,
      creatorId: creator2.id,
      trackType: 'music',
      duration: 240,
      coverImagePath: '/uploads/images/custom-4.png',
      playCount: 99,
    });

    await pool.query(`
      INSERT INTO public.playlist_tracks (playlist_id, track_id, sort_order)
      VALUES ($1, $2, 1), ($1, $3, 2), ($1, $4, 3), ($1, $5, 4)
    `, [playlistId, t1.id, t2.id, t3.id, t4.id]);

    // Full 4 visible tracks
    const detailAll = await requestRaw(`/api/playlists/${playlistId}`, {
      headers: { Cookie: listenerSession.cookie },
    });
    assert.equal(detailAll.status, 200);
    assertPlaylistDetailShape(detailAll.body.data);
    assert.deepEqual(detailAll.body.data.tracks.map((t) => t.id), [t1.id, t2.id, t3.id, t4.id]);
    assert.equal(detailAll.body.data.tracks[0].coverImagePath, '/uploads/images/custom-1.jpg');
    assert.equal(detailAll.body.data.tracks[1].coverImagePath, '/uploads/images/default-cover.png');
    assert.equal(detailAll.body.data.tracks[1].trackType, 'podcast');

    // Creator1 soft-deletes t2 via API-11; Admin soft-deletes t3 via API-27
    const delT2 = await requestRaw(`/api/tracks/${t2.id}`, {
      method: 'DELETE',
      headers: {
        Origin: appOrigin,
        Cookie: creator1Session.cookie,
        'X-CSRF-Token': creator1Session.csrfToken,
      },
    });
    assert.equal(delT2.status, 204);

    const delT3 = await requestRaw(`/api/admin/tracks/${t3.id}`, {
      method: 'DELETE',
      headers: {
        Origin: appOrigin,
        Cookie: adminSession.cookie,
        'X-CSRF-Token': adminSession.csrfToken,
      },
    });
    assert.equal(delT3.status, 204);

    // Now only [t1, t4] visible with contiguous sortOrder [1, 2]
    const detailAfterDelete = await requestRaw(`/api/playlists/${playlistId}`, {
      headers: { Cookie: listenerSession.cookie },
    });
    assert.equal(detailAfterDelete.status, 200);
    assertPlaylistDetailShape(detailAfterDelete.body.data);
    assert.deepEqual(detailAfterDelete.body.data.tracks.map((t) => t.id), [t1.id, t4.id]);
    assert.deepEqual(detailAfterDelete.body.data.tracks.map((t) => t.sortOrder), [1, 2]);

    // API-15 and API-18 report trackCount = 2
    const listAfterDelete = await requestRaw('/api/playlists', {
      headers: { Cookie: listenerSession.cookie },
    });
    assert.equal(listAfterDelete.body.data[0].trackCount, 2);

    const patchAfterDelete = await requestRaw(`/api/playlists/${playlistId}`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
      body: JSON.stringify({ title: 'My Mix v2' }),
    });
    assert.equal(patchAfterDelete.status, 200);
    assert.equal(patchAfterDelete.body.data.trackCount, 2);

    // Admin bans Creator1 via API-23 -> t1 hidden too, only [t4] visible
    const banCreator1 = await requestRaw(`/api/admin/users/${creator1.id}/status`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: adminSession.cookie,
        'X-CSRF-Token': adminSession.csrfToken,
      },
      body: JSON.stringify({ action: 'ban' }),
    });
    assert.equal(banCreator1.status, 200);

    const detailAfterBan = await requestRaw(`/api/playlists/${playlistId}`, {
      headers: { Cookie: listenerSession.cookie },
    });
    assertPlaylistDetailShape(detailAfterBan.body.data);
    assert.deepEqual(detailAfterBan.body.data.tracks.map((t) => t.id), [t4.id]);
    assert.deepEqual(detailAfterBan.body.data.tracks.map((t) => t.sortOrder), [1]);

    // Admin unbans Creator1 -> t1 reappears at the end of visible group ([t4, t1]), t2 stays hidden
    const unbanCreator1 = await requestRaw(`/api/admin/users/${creator1.id}/status`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: adminSession.cookie,
        'X-CSRF-Token': adminSession.csrfToken,
      },
      body: JSON.stringify({ action: 'unban' }),
    });
    assert.equal(unbanCreator1.status, 200);

    const detailAfterUnban = await requestRaw(`/api/playlists/${playlistId}`, {
      headers: { Cookie: listenerSession.cookie },
    });
    assertPlaylistDetailShape(detailAfterUnban.body.data);
    assert.deepEqual(detailAfterUnban.body.data.tracks.map((t) => t.id), [t4.id, t1.id]);
    assert.deepEqual(detailAfterUnban.body.data.tracks.map((t) => t.sortOrder), [1, 2]);

    // Owner soft-deletes playlist -> API-17 returns 404, tracks and playlist_tracks rows stay intact in DB
    const delPlaylist = await requestRaw(`/api/playlists/${playlistId}`, {
      method: 'DELETE',
      headers: {
        Origin: appOrigin,
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
    });
    assert.equal(delPlaylist.status, 204);

    const detailAfterPlaylistDelete = await requestRaw(`/api/playlists/${playlistId}`, {
      headers: { Cookie: listenerSession.cookie },
    });
    assertError(detailAfterPlaylistDelete, 404, 'NOT_FOUND');

    const { rows: [{ linkCount }] } = await pool.query(
      'SELECT COUNT(*)::integer AS "linkCount" FROM public.playlist_tracks WHERE playlist_id = $1',
      [playlistId],
    );
    assert.equal(linkCount, 4);

    const { rows: [{ trackCount }] } = await pool.query(
      'SELECT COUNT(*)::integer AS "trackCount" FROM public.tracks WHERE id = ANY($1::integer[])',
      [[t1.id, t2.id, t3.id, t4.id]],
    );
    assert.equal(trackCount, 4);
  } finally {
    await app.close();
    await cleanupFixtures({ emails, genreIds });
  }
});

test('API-15..API-19 enforce strict ownership (including Admin) and DEC-017 security middleware order (TC-14 CRUD)', async () => {
  const emails = [];
  const { app, requestRaw, login } = await startTestApp();
  try {
    const owner = await createAccount(emails, { username: 'Owner A', role: 'listener' });
    const other = await createAccount(emails, { username: 'Other B', role: 'listener' });
    const admin = await createAccount(emails, { username: 'Admin User', role: 'admin' });

    const ownerSession = await login(owner.email);
    const otherSession = await login(other.email);
    const adminSession = await login(admin.email);

    const ownerPlaylistRes = await requestRaw('/api/playlists', {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: ownerSession.cookie,
        'X-CSRF-Token': ownerSession.csrfToken,
      },
      body: JSON.stringify({ title: 'Owner Secret Playlist', description: 'Private' }),
    });
    assert.equal(ownerPlaylistRes.status, 201);
    const ownerPlaylistId = ownerPlaylistRes.body.data.id;

    // Other listener and Admin get 404 on GET/PATCH/DELETE of owner's playlist
    for (const actor of [otherSession, adminSession]) {
      const getOther = await requestRaw(`/api/playlists/${ownerPlaylistId}`, {
        headers: { Cookie: actor.cookie },
      });
      assertError(getOther, 404, 'NOT_FOUND');

      const patchOther = await requestRaw(`/api/playlists/${ownerPlaylistId}`, {
        method: 'PATCH',
        headers: {
          Origin: appOrigin,
          'Content-Type': 'application/json',
          Cookie: actor.cookie,
          'X-CSRF-Token': actor.csrfToken,
        },
        body: JSON.stringify({ title: 'Hijacked' }),
      });
      assertError(patchOther, 404, 'NOT_FOUND');

      const deleteOther = await requestRaw(`/api/playlists/${ownerPlaylistId}`, {
        method: 'DELETE',
        headers: {
          Origin: appOrigin,
          Cookie: actor.cookie,
          'X-CSRF-Token': actor.csrfToken,
        },
      });
      assertError(deleteOther, 404, 'NOT_FOUND');
    }

    // Owner's playlist remains intact
    const verifyOwner = await requestRaw(`/api/playlists/${ownerPlaylistId}`, {
      headers: { Cookie: ownerSession.cookie },
    });
    assert.equal(verifyOwner.status, 200);
    assert.equal(verifyOwner.body.data.title, 'Owner Secret Playlist');

    // Admin can manage ONLY Admin's own playlists
    const adminPlaylistRes = await requestRaw('/api/playlists', {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: adminSession.cookie,
        'X-CSRF-Token': adminSession.csrfToken,
      },
      body: JSON.stringify({ title: 'Admin Own Playlist' }),
    });
    assert.equal(adminPlaylistRes.status, 201);
    const adminPlaylistId = adminPlaylistRes.body.data.id;

    const adminList = await requestRaw('/api/playlists', {
      headers: { Cookie: adminSession.cookie },
    });
    assert.deepEqual(adminList.body.data.map((p) => p.id), [adminPlaylistId]);

    const adminPatch = await requestRaw(`/api/playlists/${adminPlaylistId}`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: adminSession.cookie,
        'X-CSRF-Token': adminSession.csrfToken,
      },
      body: JSON.stringify({ title: 'Admin Own Playlist Updated' }),
    });
    assert.equal(adminPatch.status, 200);

    const adminDelete = await requestRaw(`/api/playlists/${adminPlaylistId}`, {
      method: 'DELETE',
      headers: {
        Origin: appOrigin,
        Cookie: adminSession.cookie,
        'X-CSRF-Token': adminSession.csrfToken,
      },
    });
    assert.equal(adminDelete.status, 204);

    // DEC-017 middleware order: Origin -> Content-Type -> Session -> CSRF
    // 1. Missing / wrong / null Origin returns 403 even without session
    for (const badOrigin of [undefined, 'http://evil.example', 'null']) {
      const headers = { 'Content-Type': 'application/json' };
      if (badOrigin !== undefined) headers.Origin = badOrigin;
      const res = await requestRaw('/api/playlists', {
        method: 'POST',
        headers,
        body: JSON.stringify({ title: 'No Origin' }),
      });
      assertError(res, 403, 'FORBIDDEN');
    }

    // 2. Valid Origin + wrong Content-Type returns 415 before session check
    const wrongContentType = await requestRaw('/api/playlists', {
      method: 'POST',
      headers: { Origin: appOrigin, 'Content-Type': 'text/plain' },
      body: 'title=test',
    });
    assertError(wrongContentType, 415, 'UNSUPPORTED_MEDIA_TYPE');

    const wrongPatchContentType = await requestRaw(`/api/playlists/${ownerPlaylistId}`, {
      method: 'PATCH',
      headers: { Origin: appOrigin, 'Content-Type': 'text/plain' },
      body: 'title=test',
    });
    assertError(wrongPatchContentType, 415, 'UNSUPPORTED_MEDIA_TYPE');

    // 3. Unauthenticated returns 401 + WWW-Authenticate + no-store
    assertUnauthorized(await requestRaw('/api/playlists'));
    assertUnauthorized(await requestRaw(`/api/playlists/${ownerPlaylistId}`));
    assertUnauthorized(await requestRaw('/api/playlists', {
      method: 'POST',
      headers: { Origin: appOrigin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Guest' }),
    }));
    assertUnauthorized(await requestRaw(`/api/playlists/${ownerPlaylistId}`, {
      method: 'PATCH',
      headers: { Origin: appOrigin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Guest' }),
    }));
    assertUnauthorized(await requestRaw(`/api/playlists/${ownerPlaylistId}`, {
      method: 'DELETE',
      headers: { Origin: appOrigin },
    }));

    // 4. Valid session + missing/wrong CSRF returns 403
    for (const badCsrf of [undefined, 'invalid-csrf-token']) {
      const postHeaders = {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: ownerSession.cookie,
      };
      const delHeaders = {
        Origin: appOrigin,
        Cookie: ownerSession.cookie,
      };
      if (badCsrf !== undefined) {
        postHeaders['X-CSRF-Token'] = badCsrf;
        delHeaders['X-CSRF-Token'] = badCsrf;
      }

      assertError(await requestRaw('/api/playlists', {
        method: 'POST',
        headers: postHeaders,
        body: JSON.stringify({ title: 'No CSRF' }),
      }), 403, 'FORBIDDEN');

      assertError(await requestRaw(`/api/playlists/${ownerPlaylistId}`, {
        method: 'PATCH',
        headers: postHeaders,
        body: JSON.stringify({ title: 'No CSRF' }),
      }), 403, 'FORBIDDEN');

      assertError(await requestRaw(`/api/playlists/${ownerPlaylistId}`, {
        method: 'DELETE',
        headers: delHeaders,
      }), 403, 'FORBIDDEN');
    }
  } finally {
    await app.close();
    await cleanupFixtures({ emails });
  }
});

test('API-19 acquires shared playlist visibility advisory lock and service re-checks locked user state (DEC-022)', async () => {
  const emails = [];
  const { app, requestRaw, login } = await startTestApp();
  try {
    const owner = await createAccount(emails, { username: 'Lock Owner' });
    const session = await login(owner.email);

    const created = await requestRaw('/api/playlists', {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify({ title: 'Lock Test Playlist' }),
    });
    assert.equal(created.status, 201);
    const playlistId = created.body.data.id;

    // Hold exclusive advisory lock in another transaction and verify DELETE waits cleanly
    let releaseExclusiveLock;
    const exclusiveLockHeld = new Promise((resolve) => {
      releaseExclusiveLock = resolve;
    });
    let exclusiveAcquired;
    const waitExclusiveAcquired = new Promise((resolve) => {
      exclusiveAcquired = resolve;
    });

    const holder = withTransaction(prisma, async (tx) => {
      await acquirePlaylistVisibilityLock(tx, 'exclusive');
      exclusiveAcquired();
      await exclusiveLockHeld;
    });

    await waitExclusiveAcquired;

    let deleteSettled = false;
    const deletePromise = requestRaw(`/api/playlists/${playlistId}`, {
      method: 'DELETE',
      headers: {
        Origin: appOrigin,
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
    }).then((res) => {
      deleteSettled = true;
      return res;
    });

    await new Promise((resolve) => setTimeout(resolve, 120));
    assert.equal(deleteSettled, false, 'DELETE should wait while exclusive visibility lock is held');

    releaseExclusiveLock();
    await holder;

    const deleteRes = await deletePromise;
    assert.equal(deleteRes.status, 204);

    // Direct service check: locked/deleted user fails re-check inside transaction with UNAUTHENTICATED
    const lockedUser = await createAccount(emails, { username: 'Locked User', deleted: true });
    const service = createPlaylistsService({
      playlists: createPlaylistsRepository(prisma),
      userAccess: {
        async lockAccountById(tx, userId) {
          const [row] = await tx.$queryRaw`
            SELECT id, role, email_verified_at AS "emailVerifiedAt", deleted_at AS "deletedAt"
            FROM public.users
            WHERE id = ${userId}::integer
            FOR UPDATE
          `;
          return row;
        },
      },
      withTransaction: (run) => withTransaction(prisma, run),
      databaseNow,
    });

    await assert.rejects(
      () => service.createPlaylist({ userId: lockedUser.id, title: 'Blocked', description: null }),
      (error) => error instanceof PlaylistError && error.code === 'UNAUTHENTICATED',
    );
  } finally {
    await app.close();
    await cleanupFixtures({ emails });
  }
});

test('API-15..API-19 return 503 SERVICE_UNAVAILABLE when PostgreSQL connection drops', async () => {
  const emails = [];
  const parsedDb = new URL(databaseUrl);
  const proxy = await createTcpProxy(parsedDb.hostname, Number(parsedDb.port || 5432));
  const proxyDbUrl = new URL(databaseUrl);
  proxyDbUrl.hostname = '127.0.0.1';
  proxyDbUrl.port = String(proxy.port);

  let app;
  try {
    const started = await startTestApp({ dbUrl: proxyDbUrl.toString() });
    app = started.app;
    const { requestRaw, login } = started;
    const owner = await createAccount(emails, { username: 'DB Outage User' });
    const session = await login(owner.email);

    const created = await requestRaw('/api/playlists', {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify({ title: 'Before Outage' }),
    });
    assert.equal(created.status, 201);
    const playlistId = created.body.data.id;

    // Drop PostgreSQL connectivity
    proxy.dropAll();

    const listOutage = await requestRaw('/api/playlists', {
      headers: { Cookie: session.cookie },
    });
    assertError(listOutage, 503, 'SERVICE_UNAVAILABLE');

    const detailOutage = await requestRaw(`/api/playlists/${playlistId}`, {
      headers: { Cookie: session.cookie },
    });
    assertError(detailOutage, 503, 'SERVICE_UNAVAILABLE');

    const createOutage = await requestRaw('/api/playlists', {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify({ title: 'During Outage' }),
    });
    assertError(createOutage, 503, 'SERVICE_UNAVAILABLE');

    const updateOutage = await requestRaw(`/api/playlists/${playlistId}`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify({ title: 'During Outage' }),
    });
    assertError(updateOutage, 503, 'SERVICE_UNAVAILABLE');

    const deleteOutage = await requestRaw(`/api/playlists/${playlistId}`, {
      method: 'DELETE',
      headers: {
        Origin: appOrigin,
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
    });
    assertError(deleteOutage, 503, 'SERVICE_UNAVAILABLE');
  } finally {
    if (app) await app.close();
    await proxy.close();
    await cleanupFixtures({ emails });
  }
});
