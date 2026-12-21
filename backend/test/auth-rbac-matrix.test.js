import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { SignJWT } from 'jose';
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
const jwtSecretBytes = Buffer.alloc(32, 31);
const defaultPassword = 'pb33 matrix password 123';
const updatedPassword = 'pb33 updated password 456';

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
  assert.equal(result.body?.success, false);
  assert.equal(result.body?.error?.code, code);
  return result.body.error;
}

function assertUnauthorized(result) {
  const error = assertError(result, 401, 'UNAUTHENTICATED');
  assert.equal(result.headers.get('WWW-Authenticate'), 'SoundwaveSession realm="Soundwave"');
  assert.equal(result.headers.get('Cache-Control'), 'no-store');
  return error;
}

async function createAccount(fixture, {
  username = 'PB33 User',
  email = `pb33-${randomUUID()}@example.test`,
  rawPassword = defaultPassword,
  role = 'listener',
  verified = true,
  deleted = false,
} = {}) {
  fixture.emails.push(email);
  const passwordHash = await hashPassword(rawPassword);
  const { rows: [user] } = await pool.query(`
    INSERT INTO public.users (username, email, password_hash, role, email_verified_at, deleted_at)
    VALUES ($1, $2, $3, $4,
      CASE WHEN $5::boolean THEN clock_timestamp() ELSE NULL END,
      CASE WHEN $6::boolean THEN clock_timestamp() ELSE NULL END)
    RETURNING id, username, email, role, avatar_url, deleted_at
  `, [username, email, passwordHash, role, verified, deleted]);
  return { ...user, rawPassword };
}

async function createApprovedCreatorApplication(userId, reviewerId, channelName = 'PB33 Creator Channel') {
  const { rows: [application] } = await pool.query(`
    INSERT INTO public.creator_applications (
      user_id, submitted_channel_name, submitted_bio, activity_field,
      status, submitted_at, reviewed_by, reviewed_at, channel_name, channel_bio
    )
    VALUES ($1, $2, 'Creator bio', 'Âm nhạc', 'approved', clock_timestamp(), $3, clock_timestamp(), $2, 'Creator bio')
    RETURNING id
  `, [userId, channelName, reviewerId]);
  return application;
}

async function createGenre(fixture, name = 'PB33 Pop', slug = `pb33-${randomUUID().slice(0, 8)}`) {
  fixture.genreSlugs.push(slug);
  const { rows: [genre] } = await pool.query(`
    INSERT INTO public.genres (name, slug, description)
    VALUES ($1, $2, 'Genre for PB33 matrix')
    RETURNING id, name, slug
  `, [name, slug]);
  return genre;
}

async function createTrack({ creatorId, genreId, title = 'PB33 Track', artistName = 'PB33 Artist' }) {
  const searchText = normalizeSearchText(`${title} ${artistName}`);
  const { rows: [track] } = await pool.query(`
    INSERT INTO public.tracks (
      title, artist_name, audio_file_path, duration, track_type,
      play_count, genre_id, creator_id, search_text
    )
    VALUES ($1, $2, $3, 120, 'music', 0, $4, $5, $6)
    RETURNING id, title, artist_name, creator_id, deleted_at
  `, [title, artistName, `audio/${randomUUID()}.mp3`, genreId, creatorId, searchText]);
  return track;
}

async function createPlaylistWithTrack({ userId, trackId, title = 'PB33 Playlist' }) {
  const { rows: [playlist] } = await pool.query(`
    INSERT INTO public.playlists (title, description, user_id)
    VALUES ($1, 'Owned playlist', $2)
    RETURNING id, title, user_id, deleted_at
  `, [title, userId]);
  if (trackId) {
    await pool.query(`
      INSERT INTO public.playlist_tracks (playlist_id, track_id, sort_order)
      VALUES ($1, $2, 1)
    `, [playlist.id, trackId]);
  }
  return playlist;
}

async function cleanupFixture({ emails = [], genreSlugs = [] }) {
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

async function startApp() {
  const mediaRoot = await mkdtemp(path.join(tmpdir(), 'soundwave-pb33-'));
  const config = readServerConfig({
    DATABASE_URL: databaseUrl,
    APP_ORIGIN: appOrigin,
    JWT_ISSUER: 'soundwave-api',
    JWT_AUDIENCE: 'soundwave-web',
    JWT_SECRET_BASE64URL: jwtSecretBytes.toString('base64url'),
    MEDIA_ROOT: mediaRoot,
  });
  const app = await startServer({ ...config, port: 0 });
  const baseUrl = `http://127.0.0.1:${app.server.address().port}/api`;

  async function request(method, routePath, {
    body, origin, contentType, cookie, csrfToken, extraHeaders,
  } = {}) {
    const headers = { ...(extraHeaders || {}) };
    if (origin !== undefined && origin !== false) headers.Origin = origin;
    if (contentType !== undefined && contentType !== false) headers['Content-Type'] = contentType;
    if (cookie) headers.Cookie = cookie;
    if (csrfToken !== undefined) headers['X-CSRF-Token'] = csrfToken;

    const init = { method, headers };
    if (body !== undefined) {
      init.body = typeof body === 'string' ? body : JSON.stringify(body);
    }

    const response = await fetch(`${baseUrl}${routePath}`, init);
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

  async function loginAs(account, rawPassword = account.rawPassword) {
    const login = await request('POST', '/auth/login', {
      origin: appOrigin,
      contentType: 'application/json',
      body: { email: account.email, password: rawPassword },
    });
    assert.equal(login.status, 200);
    const cookie = extractSessionCookiePair(login.headers);
    assert.ok(cookie);
    const csrf = await request('GET', '/auth/csrf', { cookie });
    assert.equal(csrf.status, 200);
    return { cookie, csrfToken: csrf.body.data.csrfToken, user: login.body.data };
  }

  return {
    request,
    loginAs,
    async close() {
      await app.close();
      await rm(mediaRoot, { recursive: true, force: true });
    },
  };
}

test('PB33 Guest and 4-role RBAC matrix across all mounted auth, creator, tracks, playlists and admin routes', async () => {
  const fixture = { emails: [], genreSlugs: [] };
  const app = await startApp();
  try {
    const adminA = await createAccount(fixture, { username: 'Admin A', role: 'admin' });
    const listenerA = await createAccount(fixture, { username: 'Listener A', role: 'listener' });
    const creatorA = await createAccount(fixture, { username: 'Creator A', role: 'creator' });
    await createApprovedCreatorApplication(creatorA.id, adminA.id, 'Creator A Channel');

    const genre = await createGenre(fixture);
    const trackA = await createTrack({ creatorId: creatorA.id, genreId: genre.id, title: 'Creator A Song' });
    const playlistA = await createPlaylistWithTrack({ userId: listenerA.id, trackId: trackA.id });

    // 1. Guest can access public discovery endpoints.
    assert.equal((await app.request('GET', '/tracks')).status, 200);
    assert.equal((await app.request('GET', '/tracks/trending')).status, 200);
    assert.equal((await app.request('GET', '/genres')).status, 200);
    assert.equal((await app.request('GET', `/tracks/${trackA.id}`)).status, 200);

    // 2. Guest receives 401 + challenge + no-store on every protected read and write route.
    const guestReadPaths = [
      '/auth/me',
      '/auth/csrf',
      '/playlists',
      `/playlists/${playlistA.id}`,
      '/creator-applications/me',
      '/tracks/my-uploads',
      '/admin/users',
      '/admin/creators/pending',
      '/admin/tracks',
    ];
    for (const routePath of guestReadPaths) {
      assertUnauthorized(await app.request('GET', routePath));
    }

    const guestWrites = [
      ['POST', '/auth/logout', false, undefined],
      ['POST', '/auth/change-password', 'application/json', { currentPassword: defaultPassword, newPassword: updatedPassword }],
      ['PATCH', '/auth/me/avatar', 'application/json', { avatar: null }],
      ['POST', '/playlists', 'application/json', { title: 'Guest Playlist' }],
      ['PATCH', `/playlists/${playlistA.id}`, 'application/json', { title: 'Guest Edit' }],
      ['DELETE', `/playlists/${playlistA.id}`, false, undefined],
      ['POST', `/playlists/${playlistA.id}/tracks`, 'application/json', { trackId: trackA.id }],
      ['DELETE', `/playlists/${playlistA.id}/tracks/${trackA.id}`, false, undefined],
      ['PATCH', `/playlists/${playlistA.id}/order`, 'application/json', { trackIds: [trackA.id] }],
      ['POST', '/creator-applications', 'application/json', { channelName: 'X', activityField: 'Music' }],
      ['PATCH', '/creator/channel', 'application/json', { channelName: 'X' }],
      ['PATCH', `/tracks/${trackA.id}`, 'application/json', { title: 'Guest Edit' }],
      ['DELETE', `/tracks/${trackA.id}`, false, undefined],
      ['PATCH', `/admin/users/${listenerA.id}/status`, 'application/json', { action: 'ban' }],
      ['PATCH', '/admin/creators/1/review', 'application/json', { decision: 'approve' }],
      ['DELETE', `/admin/tracks/${trackA.id}`, false, undefined],
    ];
    for (const [method, routePath, contentType, body] of guestWrites) {
      // Missing Origin rejected with 403 before session check (DEC-017).
      assertError(await app.request(method, routePath, { contentType, body }), 403, 'FORBIDDEN');
      // Valid Origin + Content-Type without session returns 401.
      assertUnauthorized(await app.request(method, routePath, { origin: appOrigin, contentType, body }));
    }

    const listenerSession = await app.loginAs(listenerA);
    const creatorSession = await app.loginAs(creatorA);
    const adminSession = await app.loginAs(adminA);

    // 3. Listener: allowed on own playlists/profile/avatar, denied (403) on creator & admin routes.
    assert.equal((await app.request('GET', '/playlists', { cookie: listenerSession.cookie })).status, 200);
    assert.equal((await app.request('GET', '/creator-applications/me', { cookie: listenerSession.cookie })).status, 200);
    assert.equal((await app.request('PATCH', '/auth/me/avatar', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: listenerSession.cookie,
      csrfToken: listenerSession.csrfToken,
      body: { avatar: null },
    })).status, 200);

    const listenerForbidden = [
      ['GET', '/tracks/my-uploads', false, undefined],
      ['PATCH', `/tracks/${trackA.id}`, 'application/json', { title: 'Listener Edit' }],
      ['DELETE', `/tracks/${trackA.id}`, false, undefined],
      ['PATCH', '/creator/channel', 'application/json', { channelName: 'Listener Channel' }],
      ['GET', '/admin/users', false, undefined],
      ['PATCH', `/admin/users/${creatorA.id}/status`, 'application/json', { action: 'ban' }],
      ['GET', '/admin/creators/pending', false, undefined],
      ['PATCH', '/admin/creators/1/review', 'application/json', { decision: 'approve' }],
      ['GET', '/admin/tracks', false, undefined],
      ['DELETE', `/admin/tracks/${trackA.id}`, false, undefined],
    ];
    for (const [method, routePath, contentType, body] of listenerForbidden) {
      assertError(await app.request(method, routePath, {
        origin: method === 'GET' ? false : appOrigin,
        contentType,
        cookie: listenerSession.cookie,
        csrfToken: method === 'GET' ? undefined : listenerSession.csrfToken,
        body,
      }), 403, 'FORBIDDEN');
    }

    // 4. Creator: allowed on creator studio/channel/own track, denied (403) on listener-only apply & admin routes.
    assert.equal((await app.request('GET', '/tracks/my-uploads', { cookie: creatorSession.cookie })).status, 200);
    assert.equal((await app.request('PATCH', '/creator/channel', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: creatorSession.cookie,
      csrfToken: creatorSession.csrfToken,
      body: { channelName: 'Creator A Updated' },
    })).status, 200);

    const creatorForbidden = [
      ['POST', '/creator-applications', 'application/json', { channelName: 'Again', activityField: 'Music' }],
      ['GET', '/admin/users', false, undefined],
      ['PATCH', `/admin/users/${listenerA.id}/status`, 'application/json', { action: 'ban' }],
      ['GET', '/admin/creators/pending', false, undefined],
      ['PATCH', '/admin/creators/1/review', 'application/json', { decision: 'approve' }],
      ['GET', '/admin/tracks', false, undefined],
      ['DELETE', `/admin/tracks/${trackA.id}`, false, undefined],
    ];
    for (const [method, routePath, contentType, body] of creatorForbidden) {
      assertError(await app.request(method, routePath, {
        origin: method === 'GET' ? false : appOrigin,
        contentType,
        cookie: creatorSession.cookie,
        csrfToken: method === 'GET' ? undefined : creatorSession.csrfToken,
        body,
      }), 403, 'FORBIDDEN');
    }

    // 5. Admin: allowed on admin portal & creator track management; denied (403) on listener-only apply & creator-only channel.
    assert.equal((await app.request('GET', '/admin/users', { cookie: adminSession.cookie })).status, 200);
    assert.equal((await app.request('GET', '/admin/creators/pending', { cookie: adminSession.cookie })).status, 200);
    assert.equal((await app.request('GET', '/admin/tracks', { cookie: adminSession.cookie })).status, 200);
    assert.equal((await app.request('GET', '/tracks/my-uploads', { cookie: adminSession.cookie })).status, 200);

    assertError(await app.request('POST', '/creator-applications', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { channelName: 'Admin Channel', activityField: 'Music' },
    }), 403, 'FORBIDDEN');
    assertError(await app.request('PATCH', '/creator/channel', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { channelName: 'Admin Channel' },
    }), 403, 'FORBIDDEN');
  } finally {
    await app.close();
    await cleanupFixture(fixture);
  }
});

test('PB33 Resource ownership enforcement across Listener, Creator and Admin (BR-007)', async () => {
  const fixture = { emails: [], genreSlugs: [] };
  const app = await startApp();
  try {
    const adminA = await createAccount(fixture, { username: 'Admin A', role: 'admin' });
    const listenerA = await createAccount(fixture, { username: 'Listener A', role: 'listener' });
    const listenerB = await createAccount(fixture, { username: 'Listener B', role: 'listener' });
    const creatorA = await createAccount(fixture, { username: 'Creator A', role: 'creator' });
    const creatorB = await createAccount(fixture, { username: 'Creator B', role: 'creator' });
    await createApprovedCreatorApplication(creatorA.id, adminA.id, 'Channel A');
    await createApprovedCreatorApplication(creatorB.id, adminA.id, 'Channel B');

    const genre = await createGenre(fixture);
    const trackA = await createTrack({ creatorId: creatorA.id, genreId: genre.id, title: 'Original A' });
    const trackB = await createTrack({ creatorId: creatorB.id, genreId: genre.id, title: 'Original B' });
    const playlistA = await createPlaylistWithTrack({ userId: listenerA.id, trackId: trackA.id, title: 'A Private List' });

    const listenerBSession = await app.loginAs(listenerB);
    const creatorBSession = await app.loginAs(creatorB);
    const adminSession = await app.loginAs(adminA);

    // 1. Both Listener B and Admin A receive 404 on every operation targeting Listener A's playlist.
    for (const actorSession of [listenerBSession, adminSession]) {
      assertError(await app.request('GET', `/playlists/${playlistA.id}`, { cookie: actorSession.cookie }), 404, 'NOT_FOUND');
      assertError(await app.request('PATCH', `/playlists/${playlistA.id}`, {
        origin: appOrigin,
        contentType: 'application/json',
        cookie: actorSession.cookie,
        csrfToken: actorSession.csrfToken,
        body: { title: 'Hijacked' },
      }), 404, 'NOT_FOUND');
      assertError(await app.request('POST', `/playlists/${playlistA.id}/tracks`, {
        origin: appOrigin,
        contentType: 'application/json',
        cookie: actorSession.cookie,
        csrfToken: actorSession.csrfToken,
        body: { trackId: trackB.id },
      }), 404, 'NOT_FOUND');
      assertError(await app.request('DELETE', `/playlists/${playlistA.id}/tracks/${trackA.id}`, {
        origin: appOrigin,
        cookie: actorSession.cookie,
        csrfToken: actorSession.csrfToken,
      }), 404, 'NOT_FOUND');
      assertError(await app.request('PATCH', `/playlists/${playlistA.id}/order`, {
        origin: appOrigin,
        contentType: 'application/json',
        cookie: actorSession.cookie,
        csrfToken: actorSession.csrfToken,
        body: { trackIds: [trackA.id] },
      }), 404, 'NOT_FOUND');
      assertError(await app.request('DELETE', `/playlists/${playlistA.id}`, {
        origin: appOrigin,
        cookie: actorSession.cookie,
        csrfToken: actorSession.csrfToken,
      }), 404, 'NOT_FOUND');
    }

    const { rows: [playlistRow] } = await pool.query(
      'SELECT title, deleted_at FROM public.playlists WHERE id = $1',
      [playlistA.id],
    );
    assert.equal(playlistRow.title, 'A Private List');
    assert.equal(playlistRow.deleted_at, null);

    // 2. Creator B cannot view in my-uploads, edit, or delete Creator A's track (404).
    const uploadsB = await app.request('GET', '/tracks/my-uploads', { cookie: creatorBSession.cookie });
    assert.equal(uploadsB.status, 200);
    assert.deepEqual(uploadsB.body.data.map((item) => item.id), [trackB.id]);

    assertError(await app.request('PATCH', `/tracks/${trackA.id}`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: creatorBSession.cookie,
      csrfToken: creatorBSession.csrfToken,
      body: { title: 'Creator B Hijack' },
    }), 404, 'NOT_FOUND');
    assertError(await app.request('DELETE', `/tracks/${trackA.id}`, {
      origin: appOrigin,
      cookie: creatorBSession.cookie,
      csrfToken: creatorBSession.csrfToken,
    }), 404, 'NOT_FOUND');

    // 3. Admin can edit Creator A's track metadata, cannot reassign creatorId, and ownership stays with Creator A.
    assertError(await app.request('PATCH', `/tracks/${trackA.id}`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { title: 'Admin Edit', creatorId: adminA.id },
    }), 400, 'VALIDATION_ERROR');

    const adminPatch = await app.request('PATCH', `/tracks/${trackA.id}`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { title: 'Admin Moderated Title' },
    });
    assert.equal(adminPatch.status, 200);
    assert.equal(adminPatch.body.data.creator.id, creatorA.id);

    // 4. Avatar update always scopes to current session user and rejects arbitrary userId fields.
    assertError(await app.request('PATCH', '/auth/me/avatar', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: listenerBSession.cookie,
      csrfToken: listenerBSession.csrfToken,
      body: { avatar: null, userId: listenerA.id },
    }), 400, 'VALIDATION_ERROR');
  } finally {
    await app.close();
    await cleanupFixture(fixture);
  }
});

test('PB33 DB-authoritative role anti-spoofing, live role changes, CSRF isolation, change-password and ban/unban revocation', async () => {
  const fixture = { emails: [], genreSlugs: [] };
  const app = await startApp();
  try {
    const adminA = await createAccount(fixture, { username: 'Admin A', role: 'admin' });
    const adminB = await createAccount(fixture, { username: 'Admin B', role: 'admin' });
    const listenerA = await createAccount(fixture, { username: 'Listener A', role: 'listener' });
    const listenerB = await createAccount(fixture, { username: 'Listener B', role: 'listener' });
    const unverified = await createAccount(fixture, { username: 'Unverified', verified: false });
    const bannedInit = await createAccount(fixture, { username: 'Banned', deleted: true });

    const sessionA1 = await app.loginAs(listenerA);
    const sessionA2 = await app.loginAs(listenerA);
    const sessionB = await app.loginAs(listenerB);
    const adminSession = await app.loginAs(adminA);

    // 1. Even if a signed JWT carries spoofed role='admin' claim + spoofed headers, backend trusts DB role only.
    const { rows: [dbSession] } = await pool.query(
      'SELECT id FROM public.auth_sessions WHERE user_id = $1 ORDER BY created_at ASC LIMIT 1',
      [listenerA.id],
    );
    const spoofedJwt = await new SignJWT({
      sid: dbSession.id,
      role: 'admin',
      isAdmin: true,
    })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(String(listenerA.id))
      .setIssuer('soundwave-api')
      .setAudience('soundwave-web')
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(jwtSecretBytes);

    const meSpoofed = await app.request('GET', '/auth/me', {
      cookie: `soundwave_session=${spoofedJwt}`,
      extraHeaders: { 'X-User-Role': 'admin', 'X-Role': 'admin' },
    });
    assert.equal(meSpoofed.status, 200);
    assert.equal(meSpoofed.body.data.role, 'listener');

    assertError(await app.request('GET', '/admin/users', {
      cookie: `soundwave_session=${spoofedJwt}`,
      extraHeaders: { 'X-User-Role': 'admin' },
    }), 403, 'FORBIDDEN');

    // 2. Live DB role promotion and demotion apply immediately to existing session without re-login.
    assertError(await app.request('GET', '/tracks/my-uploads', { cookie: sessionA1.cookie }), 403, 'FORBIDDEN');
    await pool.query("UPDATE public.users SET role = 'creator' WHERE id = $1", [listenerA.id]);
    assert.equal((await app.request('GET', '/tracks/my-uploads', { cookie: sessionA1.cookie })).status, 200);
    const promotedMe = await app.request('GET', '/auth/me', { cookie: sessionA1.cookie });
    assert.equal(promotedMe.body.data.role, 'creator');

    await pool.query("UPDATE public.users SET role = 'listener' WHERE id = $1", [listenerA.id]);
    assertError(await app.request('GET', '/tracks/my-uploads', { cookie: sessionA1.cookie }), 403, 'FORBIDDEN');

    // 3. Cross-session / cross-user CSRF isolation & single-session logout.
    assertError(await app.request('POST', '/playlists', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: sessionA1.cookie,
      csrfToken: sessionA2.csrfToken,
      body: { title: 'Wrong Session CSRF' },
    }), 403, 'FORBIDDEN');
    assertError(await app.request('POST', '/playlists', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: sessionA1.cookie,
      csrfToken: sessionB.csrfToken,
      body: { title: 'Wrong User CSRF' },
    }), 403, 'FORBIDDEN');

    const logoutA1 = await app.request('POST', '/auth/logout', {
      origin: appOrigin,
      cookie: sessionA1.cookie,
      csrfToken: sessionA1.csrfToken,
    });
    assert.equal(logoutA1.status, 204);
    assertUnauthorized(await app.request('GET', '/auth/me', { cookie: sessionA1.cookie }));
    assert.equal((await app.request('GET', '/auth/me', { cookie: sessionA2.cookie })).status, 200);
    assert.equal((await app.request('GET', '/auth/me', { cookie: sessionB.cookie })).status, 200);

    // 4. Change password revokes ALL active sessions for the user.
    const sessionA3 = await app.loginAs(listenerA);
    const changePass = await app.request('POST', '/auth/change-password', {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: sessionA2.cookie,
      csrfToken: sessionA2.csrfToken,
      body: { currentPassword: defaultPassword, newPassword: updatedPassword },
    });
    assert.equal(changePass.status, 204);
    assertUnauthorized(await app.request('GET', '/auth/me', { cookie: sessionA2.cookie }));
    assertUnauthorized(await app.request('GET', '/auth/me', { cookie: sessionA3.cookie }));
    assertUnauthorized(await app.request('POST', '/auth/login', {
      origin: appOrigin,
      contentType: 'application/json',
      body: { email: listenerA.email, password: defaultPassword },
    }));

    // 5. Re-login with new password (2 sessions), test Admin protection, then ban & unban.
    const sessionA4 = await app.loginAs(listenerA, updatedPassword);
    const sessionA5 = await app.loginAs(listenerA, updatedPassword);

    assertError(await app.request('PATCH', `/admin/users/${adminA.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { action: 'ban' },
    }), 403, 'FORBIDDEN');
    assertError(await app.request('PATCH', `/admin/users/${adminB.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { action: 'ban' },
    }), 403, 'FORBIDDEN');

    const banRes = await app.request('PATCH', `/admin/users/${listenerA.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { action: 'ban' },
    });
    assert.equal(banRes.status, 200);
    assert.ok(banRes.body.data.deletedAt);

    // All sessions of banned user immediately fail with 401; login fails identically to unverified/banned accounts.
    assertUnauthorized(await app.request('GET', '/auth/me', { cookie: sessionA4.cookie }));
    assertUnauthorized(await app.request('GET', '/auth/me', { cookie: sessionA5.cookie }));

    const failedBannedA = assertUnauthorized(await app.request('POST', '/auth/login', {
      origin: appOrigin,
      contentType: 'application/json',
      body: { email: listenerA.email, password: updatedPassword },
    }));
    const failedUnverified = assertUnauthorized(await app.request('POST', '/auth/login', {
      origin: appOrigin,
      contentType: 'application/json',
      body: { email: unverified.email, password: defaultPassword },
    }));
    const failedBannedInit = assertUnauthorized(await app.request('POST', '/auth/login', {
      origin: appOrigin,
      contentType: 'application/json',
      body: { email: bannedInit.email, password: defaultPassword },
    }));
    assert.equal(failedBannedA.message, failedUnverified.message);
    assert.equal(failedBannedA.message, failedBannedInit.message);

    // Unban keeps old sessions revoked; fresh login succeeds.
    const unbanRes = await app.request('PATCH', `/admin/users/${listenerA.id}/status`, {
      origin: appOrigin,
      contentType: 'application/json',
      cookie: adminSession.cookie,
      csrfToken: adminSession.csrfToken,
      body: { action: 'unban' },
    });
    assert.equal(unbanRes.status, 200);
    assert.equal(unbanRes.body.data.deletedAt, null);
    assertUnauthorized(await app.request('GET', '/auth/me', { cookie: sessionA4.cookie }));
    assertUnauthorized(await app.request('GET', '/auth/me', { cookie: sessionA5.cookie }));

    const relogin = await app.loginAs(listenerA, updatedPassword);
    assert.equal(relogin.user.id, listenerA.id);
  } finally {
    await app.close();
    await cleanupFixture(fixture);
  }
});
