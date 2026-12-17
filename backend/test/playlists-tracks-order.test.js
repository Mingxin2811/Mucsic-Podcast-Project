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
import { acquirePlaylistVisibilityLock, withTransaction } from '../src/shared/postgres.js';
import { normalizeSearchText } from '../src/shared/search.js';

const databaseUrl = readTestDatabaseUrl();
const pool = createDatabasePool(databaseUrl);
const prisma = createPrismaClient(pool);
const appOrigin = 'http://127.0.0.1:5173';
const jwtSecretBytes = Buffer.alloc(32, 67);
const password = 'playlists order test password 123';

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

async function createAccount(emails, {
  username = 'Playlist Order User',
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

async function getRawPlaylistLinks(playlistId) {
  const { rows } = await pool.query(`
    SELECT track_id AS "trackId", sort_order AS "sortOrder"
    FROM public.playlist_tracks
    WHERE playlist_id = $1::integer
    ORDER BY sort_order ASC
  `, [playlistId]);
  return rows;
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

  async function createPlaylist(session, title = 'Test Playlist') {
    const res = await requestRaw('/api/playlists', {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify({ title }),
    });
    assert.equal(res.status, 201);
    return res.body.data;
  }

  return { app, requestRaw, login, createPlaylist };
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

test('API-20 and API-21 add/repeat/reject unavailable tracks, keep hidden links at end, and remove idempotently (TC-13)', async () => {
  const emails = [];
  const genreIds = [];
  const { app, requestRaw, login, createPlaylist } = await startTestApp();
  try {
    const creator = await createAccount(emails, { username: 'Track Creator', role: 'creator' });
    const bannedCreator = await createAccount(emails, { username: 'Banned Creator', role: 'creator', deleted: true });
    const listener = await createAccount(emails, { username: 'Listener Member', role: 'listener' });
    const genre = await createGenre(genreIds, { name: 'Indie', slug: `indie-${randomUUID().slice(0, 6)}` });

    const creatorSession = await login(creator.email);
    const listenerSession = await login(listener.email);
    const playlist = await createPlaylist(listenerSession, 'Membership Mix');

    const t1 = await insertTrack({ title: 'Song 1', artistName: 'Artist', genreId: genre.id, creatorId: creator.id });
    const t2 = await insertTrack({ title: 'Song 2', artistName: 'Artist', genreId: genre.id, creatorId: creator.id });
    const t3 = await insertTrack({ title: 'Song 3', artistName: 'Artist', genreId: genre.id, creatorId: creator.id });
    const t4 = await insertTrack({ title: 'Song 4', artistName: 'Artist', genreId: genre.id, creatorId: creator.id });
    const deletedTrack = await insertTrack({
      title: 'Deleted Song',
      artistName: 'Artist',
      genreId: genre.id,
      creatorId: creator.id,
      deleted: true,
    });
    const bannedOwnerTrack = await insertTrack({
      title: 'Banned Owner Song',
      artistName: 'Banned',
      genreId: genre.id,
      creatorId: bannedCreator.id,
    });

    // Add 3 tracks -> 201 with sequential sortOrder 1, 2, 3 (including trailing slash)
    const add1 = await requestRaw(`/api/playlists/${playlist.id}/tracks`, {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
      body: JSON.stringify({ trackId: t1.id }),
    });
    assert.equal(add1.status, 201);
    assert.deepEqual(add1.body, {
      success: true,
      data: { playlistId: playlist.id, trackId: t1.id, sortOrder: 1 },
    });

    const add2 = await requestRaw(`/api/playlists/${playlist.id}/tracks/`, {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
      body: JSON.stringify({ trackId: t2.id }),
    });
    assert.equal(add2.status, 201);
    assert.deepEqual(add2.body.data, { playlistId: playlist.id, trackId: t2.id, sortOrder: 2 });

    const add3 = await requestRaw(`/api/playlists/${playlist.id}/tracks`, {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
      body: JSON.stringify({ trackId: t3.id }),
    });
    assert.equal(add3.status, 201);
    assert.deepEqual(add3.body.data, { playlistId: playlist.id, trackId: t3.id, sortOrder: 3 });

    // Re-add already-visible t2 -> 200 with existing sortOrder = 2, no duplicate link
    const add2Again = await requestRaw(`/api/playlists/${playlist.id}/tracks`, {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
      body: JSON.stringify({ trackId: t2.id }),
    });
    assert.equal(add2Again.status, 200);
    assert.deepEqual(add2Again.body, {
      success: true,
      data: { playlistId: playlist.id, trackId: t2.id, sortOrder: 2 },
    });

    // Reject unavailable tracks -> 404
    for (const unavailableId of [999999999, deletedTrack.id, bannedOwnerTrack.id]) {
      const res = await requestRaw(`/api/playlists/${playlist.id}/tracks`, {
        method: 'POST',
        headers: {
          Origin: appOrigin,
          'Content-Type': 'application/json',
          Cookie: listenerSession.cookie,
          'X-CSRF-Token': listenerSession.csrfToken,
        },
        body: JSON.stringify({ trackId: unavailableId }),
      });
      assertError(res, 404, 'NOT_FOUND');
    }

    // Soft-delete t2 via API-11 -> t2 moves to hidden tail [t1(1), t3(2), t2(3)]
    const softDeleteT2 = await requestRaw(`/api/tracks/${t2.id}`, {
      method: 'DELETE',
      headers: {
        Origin: appOrigin,
        Cookie: creatorSession.cookie,
        'X-CSRF-Token': creatorSession.csrfToken,
      },
    });
    assert.equal(softDeleteT2.status, 204);

    // Adding t4 inserts at end of visible group (sortOrder 3) and pushes hidden t2 to 4
    const add4 = await requestRaw(`/api/playlists/${playlist.id}/tracks`, {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
      body: JSON.stringify({ trackId: t4.id }),
    });
    assert.equal(add4.status, 201);
    assert.deepEqual(add4.body.data, { playlistId: playlist.id, trackId: t4.id, sortOrder: 3 });

    const rawAfterAdd4 = await getRawPlaylistLinks(playlist.id);
    assert.deepEqual(rawAfterAdd4, [
      { trackId: t1.id, sortOrder: 1 },
      { trackId: t3.id, sortOrder: 2 },
      { trackId: t4.id, sortOrder: 3 },
      { trackId: t2.id, sortOrder: 4 },
    ]);

    // Remove middle visible track t3 via API-21 (no Content-Type) -> 204, re-indexes [t1(1), t4(2), t2(3)]
    const removeT3 = await requestRaw(`/api/playlists/${playlist.id}/tracks/${t3.id}`, {
      method: 'DELETE',
      headers: {
        Origin: appOrigin,
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
    });
    assert.equal(removeT3.status, 204);
    assert.equal(removeT3.rawText, '');

    const rawAfterRemove = await getRawPlaylistLinks(playlist.id);
    assert.deepEqual(rawAfterRemove, [
      { trackId: t1.id, sortOrder: 1 },
      { trackId: t4.id, sortOrder: 2 },
      { trackId: t2.id, sortOrder: 3 },
    ]);

    // Track t3 still exists in public.tracks
    const { rows: [t3Row] } = await pool.query('SELECT id, deleted_at FROM public.tracks WHERE id = $1', [t3.id]);
    assert.equal(t3Row.id, t3.id);
    assert.equal(t3Row.deleted_at, null);

    // Repeat remove t3 (already absent) -> 204 idempotent
    const removeT3Again = await requestRaw(`/api/playlists/${playlist.id}/tracks/${t3.id}/`, {
      method: 'DELETE',
      headers: {
        Origin: appOrigin,
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
    });
    assert.equal(removeT3Again.status, 204);
    assert.equal(removeT3Again.rawText, '');

    // Validation failures on API-20 & API-21
    for (const invalidBody of [
      {},
      { trackId: '1' },
      { trackId: 1.5 },
      { trackId: 0 },
      { trackId: -1 },
      { trackId: 2147483648 },
      { trackId: t1.id, extra: true },
    ]) {
      const res = await requestRaw(`/api/playlists/${playlist.id}/tracks`, {
        method: 'POST',
        headers: {
          Origin: appOrigin,
          'Content-Type': 'application/json',
          Cookie: listenerSession.cookie,
          'X-CSRF-Token': listenerSession.csrfToken,
        },
        body: JSON.stringify(invalidBody),
      });
      assertError(res, 400, 'VALIDATION_ERROR');
    }

    const badDeleteParams = await requestRaw('/api/playlists/abc/tracks/0?extra=1', {
      method: 'DELETE',
      headers: {
        Origin: appOrigin,
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
    });
    const delErr = assertError(badDeleteParams, 400, 'VALIDATION_ERROR');
    assert.deepEqual(
      delErr.details.fields.map((f) => f.field),
      ['params.id', 'params.trackId', 'query.extra'],
    );

    // Deleted playlist rejects API-20 and API-21 with 404
    const delPlaylist = await requestRaw(`/api/playlists/${playlist.id}`, {
      method: 'DELETE',
      headers: {
        Origin: appOrigin,
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
    });
    assert.equal(delPlaylist.status, 204);

    assertError(await requestRaw(`/api/playlists/${playlist.id}/tracks`, {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
      body: JSON.stringify({ trackId: t3.id }),
    }), 404, 'NOT_FOUND');

    assertError(await requestRaw(`/api/playlists/${playlist.id}/tracks/${t1.id}`, {
      method: 'DELETE',
      headers: {
        Origin: appOrigin,
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
    }), 404, 'NOT_FOUND');
  } finally {
    await app.close();
    await cleanupFixtures({ emails, genreIds });
  }
});

test('API-38 reorders visible tracks, keeps hidden links at end, handles empty set, 400 validation and 409 conflicts (TC-13)', async () => {
  const emails = [];
  const genreIds = [];
  const { app, requestRaw, login, createPlaylist } = await startTestApp();
  try {
    const creator = await createAccount(emails, { username: 'Reorder Creator', role: 'creator' });
    const listener = await createAccount(emails, { username: 'Reorder Listener', role: 'listener' });
    const genre = await createGenre(genreIds, { name: 'Jazz', slug: `jazz-${randomUUID().slice(0, 6)}` });

    const creatorSession = await login(creator.email);
    const listenerSession = await login(listener.email);
    const playlist = await createPlaylist(listenerSession, 'Order Mix');

    // Empty playlist accepts { trackIds: [] } -> 200
    const emptyReorder = await requestRaw(`/api/playlists/${playlist.id}/order`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
      body: JSON.stringify({ trackIds: [] }),
    });
    assert.equal(emptyReorder.status, 200);
    assert.deepEqual(emptyReorder.body, {
      success: true,
      data: { playlistId: playlist.id, trackIds: [] },
    });

    const t1 = await insertTrack({ title: 'A', artistName: 'Art', genreId: genre.id, creatorId: creator.id });
    const t2 = await insertTrack({ title: 'B', artistName: 'Art', genreId: genre.id, creatorId: creator.id });
    const t3 = await insertTrack({ title: 'C', artistName: 'Art', genreId: genre.id, creatorId: creator.id });
    const tHidden = await insertTrack({ title: 'Hidden', artistName: 'Art', genreId: genre.id, creatorId: creator.id });
    const tOther = await insertTrack({ title: 'Other', artistName: 'Art', genreId: genre.id, creatorId: creator.id });

    for (const track of [t1, t2, t3, tHidden]) {
      const addRes = await requestRaw(`/api/playlists/${playlist.id}/tracks`, {
        method: 'POST',
        headers: {
          Origin: appOrigin,
          'Content-Type': 'application/json',
          Cookie: listenerSession.cookie,
          'X-CSRF-Token': listenerSession.csrfToken,
        },
        body: JSON.stringify({ trackId: track.id }),
      });
      assert.equal(addRes.status, 201);
    }

    // Soft-delete tHidden via API-11 -> hidden at sort_order 4
    const delHidden = await requestRaw(`/api/tracks/${tHidden.id}`, {
      method: 'DELETE',
      headers: {
        Origin: appOrigin,
        Cookie: creatorSession.cookie,
        'X-CSRF-Token': creatorSession.csrfToken,
      },
    });
    assert.equal(delHidden.status, 204);

    // Valid reorder of visible set [t3, t1, t2] -> 200, hidden stays at 4
    const reorder1 = await requestRaw(`/api/playlists/${playlist.id}/order/`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
      body: JSON.stringify({ trackIds: [t3.id, t1.id, t2.id] }),
    });
    assert.equal(reorder1.status, 200);
    assert.deepEqual(reorder1.body, {
      success: true,
      data: { playlistId: playlist.id, trackIds: [t3.id, t1.id, t2.id] },
    });

    const detail = await requestRaw(`/api/playlists/${playlist.id}`, {
      headers: { Cookie: listenerSession.cookie },
    });
    assert.deepEqual(detail.body.data.tracks.map((t) => t.id), [t3.id, t1.id, t2.id]);
    assert.deepEqual(detail.body.data.tracks.map((t) => t.sortOrder), [1, 2, 3]);

    const rawLinks = await getRawPlaylistLinks(playlist.id);
    assert.deepEqual(rawLinks, [
      { trackId: t3.id, sortOrder: 1 },
      { trackId: t1.id, sortOrder: 2 },
      { trackId: t2.id, sortOrder: 3 },
      { trackId: tHidden.id, sortOrder: 4 },
    ]);

    // 400 validation errors with body.trackIds[index] path format
    const badType = await requestRaw(`/api/playlists/${playlist.id}/order`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
      body: JSON.stringify({ trackIds: ['not-an-int'] }),
    });
    const badTypeErr = assertError(badType, 400, 'VALIDATION_ERROR');
    assert.equal(badTypeErr.details.fields[0].field, 'body.trackIds[0]');

    const dupIds = await requestRaw(`/api/playlists/${playlist.id}/order`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
      body: JSON.stringify({ trackIds: [t1.id, t2.id, t1.id] }),
    });
    const dupErr = assertError(dupIds, 400, 'VALIDATION_ERROR');
    assert.equal(dupErr.details.fields[0].field, 'body.trackIds[2]');

    for (const invalidBody of [
      {},
      { trackIds: '1,2,3' },
      { trackIds: [0] },
      { trackIds: [1.5] },
      { trackIds: [t1.id, t2.id, t3.id], extra: 1 },
    ]) {
      assertError(await requestRaw(`/api/playlists/${playlist.id}/order`, {
        method: 'PATCH',
        headers: {
          Origin: appOrigin,
          'Content-Type': 'application/json',
          Cookie: listenerSession.cookie,
          'X-CSRF-Token': listenerSession.csrfToken,
        },
        body: JSON.stringify(invalidBody),
      }), 400, 'VALIDATION_ERROR');
    }

    // 409 CONFLICT for mismatched visible sets (empty, missing, extra, includes hidden track)
    for (const mismatchedIds of [
      [],
      [t3.id, t1.id],
      [t3.id, t1.id, t2.id, tHidden.id],
      [t3.id, t1.id, tOther.id],
    ]) {
      const conflictRes = await requestRaw(`/api/playlists/${playlist.id}/order`, {
        method: 'PATCH',
        headers: {
          Origin: appOrigin,
          'Content-Type': 'application/json',
          Cookie: listenerSession.cookie,
          'X-CSRF-Token': listenerSession.csrfToken,
        },
        body: JSON.stringify({ trackIds: mismatchedIds }),
      });
      assertError(conflictRes, 409, 'CONFLICT');
    }

    // Remove all 3 visible tracks -> playlist has 0 visible tracks and 1 hidden track -> [] succeeds 200
    for (const id of [t1.id, t2.id, t3.id]) {
      const rmRes = await requestRaw(`/api/playlists/${playlist.id}/tracks/${id}`, {
        method: 'DELETE',
        headers: {
          Origin: appOrigin,
          Cookie: listenerSession.cookie,
          'X-CSRF-Token': listenerSession.csrfToken,
        },
      });
      assert.equal(rmRes.status, 204);
    }

    const emptyWithHidden = await requestRaw(`/api/playlists/${playlist.id}/order`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
      body: JSON.stringify({ trackIds: [] }),
    });
    assert.equal(emptyWithHidden.status, 200);
    assert.deepEqual(emptyWithHidden.body.data, { playlistId: playlist.id, trackIds: [] });
    assert.deepEqual(await getRawPlaylistLinks(playlist.id), [{ trackId: tHidden.id, sortOrder: 1 }]);
  } finally {
    await app.close();
    await cleanupFixtures({ emails, genreIds });
  }
});

test('API-38 and API-23 serialize via DEC-022 advisory/row locks, return 409 on stale reorder, and restore unbanned tracks without reorder (TC-13)', async () => {
  const emails = [];
  const genreIds = [];
  const { app, requestRaw, login, createPlaylist } = await startTestApp();
  try {
    const admin = await createAccount(emails, { username: 'Admin Lock', role: 'admin' });
    const creatorA = await createAccount(emails, { username: 'Creator A', role: 'creator' });
    const creatorB = await createAccount(emails, { username: 'Creator B', role: 'creator' });
    const listener = await createAccount(emails, { username: 'Listener Concurrency', role: 'listener' });
    const genre = await createGenre(genreIds, { name: 'Pop', slug: `pop-${randomUUID().slice(0, 6)}` });

    const adminSession = await login(admin.email);
    const creatorASession = await login(creatorA.email);
    const listenerSession = await login(listener.email);
    const playlist = await createPlaylist(listenerSession, 'Concurrent Mix');

    const a1 = await insertTrack({ title: 'A1', artistName: 'A', genreId: genre.id, creatorId: creatorA.id });
    const a2 = await insertTrack({ title: 'A2', artistName: 'A', genreId: genre.id, creatorId: creatorA.id });
    const aDel = await insertTrack({ title: 'ADel', artistName: 'A', genreId: genre.id, creatorId: creatorA.id });
    const b1 = await insertTrack({ title: 'B1', artistName: 'B', genreId: genre.id, creatorId: creatorB.id });

    for (const t of [a1, aDel, b1, a2]) {
      const res = await requestRaw(`/api/playlists/${playlist.id}/tracks`, {
        method: 'POST',
        headers: {
          Origin: appOrigin,
          'Content-Type': 'application/json',
          Cookie: listenerSession.cookie,
          'X-CSRF-Token': listenerSession.csrfToken,
        },
        body: JSON.stringify({ trackId: t.id }),
      });
      assert.equal(res.status, 201);
    }

    // Soft-delete aDel individually -> visible [a1, b1, a2], hidden [aDel]
    assert.equal((await requestRaw(`/api/tracks/${aDel.id}`, {
      method: 'DELETE',
      headers: {
        Origin: appOrigin,
        Cookie: creatorASession.cookie,
        'X-CSRF-Token': creatorASession.csrfToken,
      },
    })).status, 204);

    // 1. Two valid concurrent reorders serialize cleanly on playlist FOR UPDATE row lock
    const order1 = [a2.id, b1.id, a1.id];
    const order2 = [b1.id, a1.id, a2.id];
    const [r1, r2] = await Promise.all([
      requestRaw(`/api/playlists/${playlist.id}/order`, {
        method: 'PATCH',
        headers: {
          Origin: appOrigin,
          'Content-Type': 'application/json',
          Cookie: listenerSession.cookie,
          'X-CSRF-Token': listenerSession.csrfToken,
        },
        body: JSON.stringify({ trackIds: order1 }),
      }),
      requestRaw(`/api/playlists/${playlist.id}/order`, {
        method: 'PATCH',
        headers: {
          Origin: appOrigin,
          'Content-Type': 'application/json',
          Cookie: listenerSession.cookie,
          'X-CSRF-Token': listenerSession.csrfToken,
        },
        body: JSON.stringify({ trackIds: order2 }),
      }),
    ]);
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);

    const afterConcurrent = await requestRaw(`/api/playlists/${playlist.id}`, {
      headers: { Cookie: listenerSession.cookie },
    });
    const currentOrder = afterConcurrent.body.data.tracks.map((t) => t.id);
    assert.ok(
      JSON.stringify(currentOrder) === JSON.stringify(order1) ||
      JSON.stringify(currentOrder) === JSON.stringify(order2),
    );

    // Set deterministic order [a1, b1, a2]
    assert.equal((await requestRaw(`/api/playlists/${playlist.id}/order`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
      body: JSON.stringify({ trackIds: [a1.id, b1.id, a2.id] }),
    })).status, 200);

    // 2. Interleaving A: exclusive lock held -> reorder waits until ban commits -> stale payload gets 409
    let releaseShared;
    const sharedHeld = new Promise((resolve) => {
      releaseShared = resolve;
    });
    let sharedAcquired;
    const waitShared = new Promise((resolve) => {
      sharedAcquired = resolve;
    });

    const sharedTx = withTransaction(prisma, async (tx) => {
      await acquirePlaylistVisibilityLock(tx, 'shared');
      sharedAcquired();
      await sharedHeld;
    });
    await waitShared;

    // While shared lock is held, API-23 ban must wait for exclusive lock
    let banSettled = false;
    const banPromise = requestRaw(`/api/admin/users/${creatorA.id}/status`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: adminSession.cookie,
        'X-CSRF-Token': adminSession.csrfToken,
      },
      body: JSON.stringify({ action: 'ban' }),
    }).then((res) => {
      banSettled = true;
      return res;
    });

    await new Promise((resolve) => setTimeout(resolve, 120));
    assert.equal(banSettled, false, 'Ban should wait while shared visibility lock is held');

    releaseShared();
    await sharedTx;

    const banRes = await banPromise;
    assert.equal(banRes.status, 200);

    // Stale reorder payload containing hidden a1, a2 now returns 409 CONFLICT
    const staleReorder = await requestRaw(`/api/playlists/${playlist.id}/order`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: listenerSession.cookie,
        'X-CSRF-Token': listenerSession.csrfToken,
      },
      body: JSON.stringify({ trackIds: [a2.id, a1.id, b1.id] }),
    });
    assertError(staleReorder, 409, 'CONFLICT');

    // 3. Unban Creator A WITHOUT any reorder during ban -> [a1, a2] reappear AFTER b1, BEFORE still-hidden aDel
    const unbanRes = await requestRaw(`/api/admin/users/${creatorA.id}/status`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: adminSession.cookie,
        'X-CSRF-Token': adminSession.csrfToken,
      },
      body: JSON.stringify({ action: 'unban' }),
    });
    assert.equal(unbanRes.status, 200);

    const detailAfterUnban = await requestRaw(`/api/playlists/${playlist.id}`, {
      headers: { Cookie: listenerSession.cookie },
    });
    assert.deepEqual(
      detailAfterUnban.body.data.tracks.map((t) => t.id),
      [b1.id, a1.id, a2.id],
    );
    assert.deepEqual(
      detailAfterUnban.body.data.tracks.map((t) => t.sortOrder),
      [1, 2, 3],
    );

    const rawAfterUnban = await getRawPlaylistLinks(playlist.id);
    assert.deepEqual(rawAfterUnban, [
      { trackId: b1.id, sortOrder: 1 },
      { trackId: a1.id, sortOrder: 2 },
      { trackId: a2.id, sortOrder: 3 },
      { trackId: aDel.id, sortOrder: 4 },
    ]);
  } finally {
    await app.close();
    await cleanupFixtures({ emails, genreIds });
  }
});

test('API-20, API-21, API-38 enforce strict ownership (including Admin) and DEC-017 middleware order (TC-14 complete)', async () => {
  const emails = [];
  const genreIds = [];
  const { app, requestRaw, login, createPlaylist } = await startTestApp();
  try {
    const owner = await createAccount(emails, { username: 'Owner A', role: 'listener' });
    const other = await createAccount(emails, { username: 'Other B', role: 'listener' });
    const admin = await createAccount(emails, { username: 'Admin C', role: 'admin' });
    const genre = await createGenre(genreIds, { name: 'Rock', slug: `rock-${randomUUID().slice(0, 6)}` });

    const ownerSession = await login(owner.email);
    const otherSession = await login(other.email);
    const adminSession = await login(admin.email);

    const t1 = await insertTrack({ title: 'R1', artistName: 'Band', genreId: genre.id, creatorId: admin.id });
    const t2 = await insertTrack({ title: 'R2', artistName: 'Band', genreId: genre.id, creatorId: admin.id });

    const ownerPlaylist = await createPlaylist(ownerSession, 'Owner Playlist');
    assert.equal((await requestRaw(`/api/playlists/${ownerPlaylist.id}/tracks`, {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: ownerSession.cookie,
        'X-CSRF-Token': ownerSession.csrfToken,
      },
      body: JSON.stringify({ trackId: t1.id }),
    })).status, 201);

    // Other listener AND Admin get 404 on owner's playlist for API-20/21/38
    for (const actor of [otherSession, adminSession]) {
      assertError(await requestRaw(`/api/playlists/${ownerPlaylist.id}/tracks`, {
        method: 'POST',
        headers: {
          Origin: appOrigin,
          'Content-Type': 'application/json',
          Cookie: actor.cookie,
          'X-CSRF-Token': actor.csrfToken,
        },
        body: JSON.stringify({ trackId: t2.id }),
      }), 404, 'NOT_FOUND');

      assertError(await requestRaw(`/api/playlists/${ownerPlaylist.id}/tracks/${t1.id}`, {
        method: 'DELETE',
        headers: {
          Origin: appOrigin,
          Cookie: actor.cookie,
          'X-CSRF-Token': actor.csrfToken,
        },
      }), 404, 'NOT_FOUND');

      assertError(await requestRaw(`/api/playlists/${ownerPlaylist.id}/order`, {
        method: 'PATCH',
        headers: {
          Origin: appOrigin,
          'Content-Type': 'application/json',
          Cookie: actor.cookie,
          'X-CSRF-Token': actor.csrfToken,
        },
        body: JSON.stringify({ trackIds: [t1.id] }),
      }), 404, 'NOT_FOUND');
    }

    // Owner's links untouched
    assert.deepEqual(await getRawPlaylistLinks(ownerPlaylist.id), [{ trackId: t1.id, sortOrder: 1 }]);

    // Admin can manage tracks/order on Admin's OWN playlist
    const adminPlaylist = await createPlaylist(adminSession, 'Admin Playlist');
    assert.equal((await requestRaw(`/api/playlists/${adminPlaylist.id}/tracks`, {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: adminSession.cookie,
        'X-CSRF-Token': adminSession.csrfToken,
      },
      body: JSON.stringify({ trackId: t1.id }),
    })).status, 201);
    assert.equal((await requestRaw(`/api/playlists/${adminPlaylist.id}/tracks`, {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: adminSession.cookie,
        'X-CSRF-Token': adminSession.csrfToken,
      },
      body: JSON.stringify({ trackId: t2.id }),
    })).status, 201);
    assert.equal((await requestRaw(`/api/playlists/${adminPlaylist.id}/order`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: adminSession.cookie,
        'X-CSRF-Token': adminSession.csrfToken,
      },
      body: JSON.stringify({ trackIds: [t2.id, t1.id] }),
    })).status, 200);
    assert.equal((await requestRaw(`/api/playlists/${adminPlaylist.id}/tracks/${t1.id}`, {
      method: 'DELETE',
      headers: {
        Origin: appOrigin,
        Cookie: adminSession.cookie,
        'X-CSRF-Token': adminSession.csrfToken,
      },
    })).status, 204);

    // DEC-017 middleware order: Origin -> Content-Type -> Session -> CSRF
    for (const badOrigin of [undefined, 'http://evil.example', 'null']) {
      const headers = { 'Content-Type': 'application/json' };
      if (badOrigin !== undefined) headers.Origin = badOrigin;
      assertError(await requestRaw(`/api/playlists/${ownerPlaylist.id}/tracks`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ trackId: t2.id }),
      }), 403, 'FORBIDDEN');

      assertError(await requestRaw(`/api/playlists/${ownerPlaylist.id}/order`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ trackIds: [t1.id] }),
      }), 403, 'FORBIDDEN');

      const delHeaders = badOrigin === undefined ? {} : { Origin: badOrigin };
      assertError(await requestRaw(`/api/playlists/${ownerPlaylist.id}/tracks/${t1.id}`, {
        method: 'DELETE',
        headers: delHeaders,
      }), 403, 'FORBIDDEN');
    }

    // Wrong Content-Type -> 415 before session check
    assertError(await requestRaw(`/api/playlists/${ownerPlaylist.id}/tracks`, {
      method: 'POST',
      headers: { Origin: appOrigin, 'Content-Type': 'text/plain' },
      body: 'trackId=1',
    }), 415, 'UNSUPPORTED_MEDIA_TYPE');

    assertError(await requestRaw(`/api/playlists/${ownerPlaylist.id}/order`, {
      method: 'PATCH',
      headers: { Origin: appOrigin, 'Content-Type': 'text/plain' },
      body: 'trackIds=1',
    }), 415, 'UNSUPPORTED_MEDIA_TYPE');

    // Missing session -> 401 + challenge + no-store
    assertUnauthorized(await requestRaw(`/api/playlists/${ownerPlaylist.id}/tracks`, {
      method: 'POST',
      headers: { Origin: appOrigin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackId: t2.id }),
    }));
    assertUnauthorized(await requestRaw(`/api/playlists/${ownerPlaylist.id}/tracks/${t1.id}`, {
      method: 'DELETE',
      headers: { Origin: appOrigin },
    }));
    assertUnauthorized(await requestRaw(`/api/playlists/${ownerPlaylist.id}/order`, {
      method: 'PATCH',
      headers: { Origin: appOrigin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackIds: [t1.id] }),
    }));

    // Missing/wrong CSRF -> 403
    for (const badCsrf of [undefined, 'wrong-csrf']) {
      const jsonHeaders = {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: ownerSession.cookie,
      };
      const delHeaders = {
        Origin: appOrigin,
        Cookie: ownerSession.cookie,
      };
      if (badCsrf !== undefined) {
        jsonHeaders['X-CSRF-Token'] = badCsrf;
        delHeaders['X-CSRF-Token'] = badCsrf;
      }

      assertError(await requestRaw(`/api/playlists/${ownerPlaylist.id}/tracks`, {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ trackId: t2.id }),
      }), 403, 'FORBIDDEN');

      assertError(await requestRaw(`/api/playlists/${ownerPlaylist.id}/tracks/${t1.id}`, {
        method: 'DELETE',
        headers: delHeaders,
      }), 403, 'FORBIDDEN');

      assertError(await requestRaw(`/api/playlists/${ownerPlaylist.id}/order`, {
        method: 'PATCH',
        headers: jsonHeaders,
        body: JSON.stringify({ trackIds: [t1.id] }),
      }), 403, 'FORBIDDEN');
    }
  } finally {
    await app.close();
    await cleanupFixtures({ emails, genreIds });
  }
});

test('API-20, API-21, API-38 return 503 SERVICE_UNAVAILABLE when PostgreSQL connection drops', async () => {
  const emails = [];
  const genreIds = [];
  const parsedDb = new URL(databaseUrl);
  const proxy = await createTcpProxy(parsedDb.hostname, Number(parsedDb.port || 5432));
  const proxyDbUrl = new URL(databaseUrl);
  proxyDbUrl.hostname = '127.0.0.1';
  proxyDbUrl.port = String(proxy.port);

  let app;
  try {
    const started = await startTestApp({ dbUrl: proxyDbUrl.toString() });
    app = started.app;
    const { requestRaw, login, createPlaylist } = started;

    const owner = await createAccount(emails, { username: 'Outage Order User', role: 'creator' });
    const genre = await createGenre(genreIds, { name: 'Outage Genre', slug: `outage-${randomUUID().slice(0, 6)}` });
    const track = await insertTrack({ title: 'Outage Track', artistName: 'Art', genreId: genre.id, creatorId: owner.id });
    const session = await login(owner.email);
    const playlist = await createPlaylist(session, 'Outage Playlist');

    proxy.dropAll();

    assertError(await requestRaw(`/api/playlists/${playlist.id}/tracks`, {
      method: 'POST',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify({ trackId: track.id }),
    }), 503, 'SERVICE_UNAVAILABLE');

    assertError(await requestRaw(`/api/playlists/${playlist.id}/tracks/${track.id}`, {
      method: 'DELETE',
      headers: {
        Origin: appOrigin,
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
    }), 503, 'SERVICE_UNAVAILABLE');

    assertError(await requestRaw(`/api/playlists/${playlist.id}/order`, {
      method: 'PATCH',
      headers: {
        Origin: appOrigin,
        'Content-Type': 'application/json',
        Cookie: session.cookie,
        'X-CSRF-Token': session.csrfToken,
      },
      body: JSON.stringify({ trackIds: [] }),
    }), 503, 'SERVICE_UNAVAILABLE');
  } finally {
    if (app) await app.close();
    await proxy.close();
    await cleanupFixtures({ emails, genreIds });
  }
});
