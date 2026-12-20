import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import {
  access, mkdtemp, readdir, rm, utimes, writeFile,
} from 'node:fs/promises';
import { connect, createServer } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { migrateDatabase } from '../scripts/migrations.js';
import { startServer } from '../src/app.js';
import { createDatabasePool, createPrismaClient } from '../src/config/database.js';
import { readServerConfig, readTestDatabaseUrl } from '../src/config/env.js';
import { createAvatarService } from '../src/modules/auth/application/avatar.service.js';
import { hashPassword } from '../src/modules/auth/infrastructure/password.js';
import { createUsersRepository } from '../src/modules/auth/infrastructure/users.repository.js';
import { runMediaCleanupOnce } from '../src/modules/tracks/application/media-cleanup.js';
import { createMediaProcessor } from '../src/modules/tracks/infrastructure/media-processor.js';
import { createTracksRepository } from '../src/modules/tracks/infrastructure/tracks.repository.js';
import {
  AVATAR_MAX_BYTES,
  AVATAR_OUTPUT_SIZE,
  createImageProcessor,
  createMediaConcurrencyLimiter,
} from '../src/shared/media-processor.js';
import { createMediaStorage, DEFAULT_AVATAR_URL } from '../src/shared/media-storage.js';
import { withTransaction } from '../src/shared/postgres.js';

const databaseUrl = readTestDatabaseUrl();
const pool = createDatabasePool(databaseUrl);
const prisma = createPrismaClient(pool);
const appOrigin = 'http://127.0.0.1:5173';
const jwtSecretBytes = Buffer.alloc(32, 41);
const password = 'avatar upload test password 123';

let wideJpgWithExifBuffer;
let smallNonSquarePngBuffer;
let oversizedEdgePngBuffer;

before(async () => {
  await migrateDatabase(databaseUrl);

  wideJpgWithExifBuffer = await sharp({
    create: { width: 1600, height: 800, channels: 3, background: { r: 30, g: 120, b: 210 } },
  })
    .withExifMerge({
      IFD0: {
        Make: 'SoundwaveTestCam',
        Artist: 'PrivateMetadataShouldBeStripped',
      },
    })
    .jpeg({ quality: 82 })
    .toBuffer();

  smallNonSquarePngBuffer = await sharp({
    create: { width: 200, height: 100, channels: 4, background: { r: 45, g: 210, b: 125, alpha: 1 } },
  }).png().toBuffer();

  oversizedEdgePngBuffer = await sharp({
    create: { width: 4100, height: 100, channels: 3, background: { r: 10, g: 10, b: 10 } },
  }).png().toBuffer();
});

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

async function fileExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function startDatabaseProxy(targetUrl) {
  const parsed = new URL(targetUrl);
  const sockets = new Set();
  const proxy = createServer((client) => {
    const upstream = connect(Number(parsed.port || 5432), parsed.hostname);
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

async function createUser({ email, username = 'Avatar User', role = 'listener', verified = true, deletedAt = null }) {
  return prisma.user.create({
    data: {
      username,
      email,
      passwordHash: await hashPassword(password),
      role,
      emailVerifiedAt: verified ? new Date() : null,
      deletedAt,
    },
  });
}

async function startApp(envOverrides = {}) {
  const config = readServerConfig({
    HOST: '127.0.0.1',
    APP_ORIGIN: appOrigin,
    DATABASE_URL: databaseUrl,
    JWT_SECRET_BASE64URL: jwtSecretBytes.toString('base64url'),
    ...envOverrides,
  });
  const app = await startServer({ ...config, port: 0 });
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function request(method, routePath, {
    body,
    rawBody,
    formData,
    origin = appOrigin,
    cookie,
    csrfToken,
    contentType,
    rawBytes = false,
  } = {}) {
    const headers = {};
    if (origin !== undefined && origin !== false) headers.Origin = origin;
    if (cookie) headers.Cookie = cookie;
    if (csrfToken !== undefined) headers['X-CSRF-Token'] = csrfToken;

    let payload;
    if (formData !== undefined) {
      payload = formData;
    } else if (rawBody !== undefined) {
      payload = rawBody;
      if (contentType !== undefined) headers['Content-Type'] = contentType;
    } else if (body !== undefined) {
      payload = JSON.stringify(body);
      headers['Content-Type'] = contentType ?? 'application/json';
    } else if (contentType !== undefined) {
      headers['Content-Type'] = contentType;
    }

    const fullPath = routePath.startsWith('/uploads/') ? routePath : `/api${routePath}`;
    const response = await fetch(`${baseUrl}${fullPath}`, {
      method,
      headers,
      body: payload,
      redirect: 'manual',
    });

    if (rawBytes) {
      const buffer = Buffer.from(await response.arrayBuffer());
      return { status: response.status, headers: response.headers, buffer };
    }
    const text = await response.text();
    return {
      status: response.status,
      headers: response.headers,
      text,
      body: text ? JSON.parse(text) : undefined,
    };
  }

  async function loginAs(user) {
    const login = await request('POST', '/auth/login', {
      body: { email: user.email, password },
    });
    assert.equal(login.status, 200);
    const cookie = extractSessionCookiePair(login.headers);
    assert.ok(cookie);
    const csrf = await request('GET', '/auth/csrf', { cookie, origin: undefined });
    assert.equal(csrf.status, 200);
    return { cookie, csrfToken: csrf.body.data.csrfToken };
  }

  return { app, request, loginAs };
}

function buildAvatarForm({ buffer, filename, mime = 'image/jpeg', fieldName = 'avatar', extras = [] }) {
  const form = new FormData();
  if (buffer !== undefined) {
    form.append(fieldName, new Blob([buffer], { type: mime }), filename);
  }
  for (const [key, value] of extras) {
    if (typeof value === 'string') {
      form.append(key, value);
    } else {
      form.append(key, new Blob([value.buffer], { type: value.mime }), value.filename);
    }
  }
  return form;
}

async function cleanupFixture({ emails = [], mediaRoot } = {}) {
  if (emails.length) {
    const users = await prisma.user.findMany({ where: { email: { in: emails } }, select: { id: true } });
    const ids = users.map((u) => u.id);
    if (ids.length) {
      await prisma.creatorApplication.deleteMany({
        where: { OR: [{ userId: { in: ids } }, { reviewedBy: { in: ids } }] },
      });
      await prisma.authSession.deleteMany({ where: { userId: { in: ids } } });
      await prisma.user.deleteMany({ where: { id: { in: ids } } });
    }
  }
  if (mediaRoot) {
    await rm(mediaRoot, { recursive: true, force: true });
  }
}

test('API-40 enforces DEC-017 write-request order, JSON/multipart validation, MIME checks and 413 limits', async () => {
  const emails = [`avatar-val-${randomUUID()}@example.test`];
  const mediaRoot = await mkdtemp(path.join(os.tmpdir(), 'soundwave-avatar-val-'));
  const { app, request, loginAs } = await startApp({ MEDIA_ROOT: mediaRoot });
  try {
    const listener = await createUser({ email: emails[0], username: 'Listener Validation' });
    const session = await loginAs(listener);

    // 1. Origin checked before Content-Type and Auth
    assertError(
      await request('PATCH', '/auth/me/avatar', { origin: false, contentType: 'text/plain', rawBody: 'x' }),
      403,
      'FORBIDDEN',
    );
    assertError(
      await request('PATCH', '/auth/me/avatar', { origin: 'http://evil.example', body: { avatar: null } }),
      403,
      'FORBIDDEN',
    );
    assertError(
      await request('PATCH', '/auth/me/avatar', { origin: 'null', body: { avatar: null } }),
      403,
      'FORBIDDEN',
    );

    // 2. Content-Type checked before Auth
    assertError(
      await request('PATCH', '/auth/me/avatar', { contentType: 'text/plain', rawBody: 'hello' }),
      415,
      'UNSUPPORTED_MEDIA_TYPE',
    );

    // 3. Auth checked before CSRF (both JSON and multipart)
    assertUnauthorized(
      await request('PATCH', '/auth/me/avatar', { body: { avatar: null } }),
    );
    assertUnauthorized(
      await request('PATCH', '/auth/me/avatar', {
        formData: buildAvatarForm({ buffer: smallNonSquarePngBuffer, filename: 'a.png', mime: 'image/png' }),
      }),
    );

    // 4. CSRF checked before body validation
    assertError(
      await request('PATCH', '/auth/me/avatar', {
        cookie: session.cookie,
        csrfToken: 'wrong-token',
        body: {},
      }),
      403,
      'FORBIDDEN',
    );

    // 5. JSON validation cases
    const emptyJson = assertError(
      await request('PATCH', '/auth/me/avatar', { ...session, body: {} }),
      400,
      'VALIDATION_ERROR',
    );
    assert.ok(emptyJson.details.fields.some((f) => f.field === 'body.avatar'));

    const nonNullJson = assertError(
      await request('PATCH', '/auth/me/avatar', { ...session, body: { avatar: '/uploads/images/x.png' } }),
      400,
      'VALIDATION_ERROR',
    );
    assert.ok(nonNullJson.details.fields.some((f) => f.field === 'body.avatar'));

    const extraKeyJson = assertError(
      await request('PATCH', '/auth/me/avatar', { ...session, body: { avatar: null, username: 'Hacker' } }),
      400,
      'VALIDATION_ERROR',
    );
    assert.ok(extraKeyJson.details.fields.some((f) => f.field === 'body.username'));

    const queryJson = assertError(
      await request('PATCH', '/auth/me/avatar?unexpected=1', { ...session, body: { avatar: null } }),
      400,
      'VALIDATION_ERROR',
    );
    assert.ok(queryJson.details.fields.some((f) => f.field === 'query.unexpected'));

    assertError(
      await request('PATCH', '/auth/me/avatar', {
        ...session,
        contentType: 'application/json',
        rawBody: '{"avatar": ',
      }),
      400,
      'VALIDATION_ERROR',
    );

    assertError(
      await request('PATCH', '/auth/me/avatar', {
        ...session,
        contentType: 'application/json',
        rawBody: `{"avatar":"${'a'.repeat(130 * 1024)}"}`,
      }),
      413,
      'PAYLOAD_TOO_LARGE',
    );

    // 6. Multipart validation cases
    const missingAvatar = assertError(
      await request('PATCH', '/auth/me/avatar', {
        ...session,
        formData: buildAvatarForm({ extras: [['extra', 'val']] }),
      }),
      400,
      'VALIDATION_ERROR',
    );
    assert.ok(missingAvatar.details.fields.some((f) => f.field === 'body.avatar'));
    assert.ok(missingAvatar.details.fields.some((f) => f.field === 'body.extra'));

    assertError(
      await request('PATCH', '/auth/me/avatar', {
        ...session,
        formData: buildAvatarForm({
          buffer: smallNonSquarePngBuffer,
          filename: 'a.png',
          mime: 'image/png',
          fieldName: 'coverImage',
        }),
      }),
      400,
      'VALIDATION_ERROR',
    );

    const duplicateAvatar = buildAvatarForm({
      buffer: smallNonSquarePngBuffer,
      filename: 'a.png',
      mime: 'image/png',
      extras: [['avatar', { buffer: smallNonSquarePngBuffer, filename: 'b.png', mime: 'image/png' }]],
    });
    assertError(
      await request('PATCH', '/auth/me/avatar', { ...session, formData: duplicateAvatar }),
      400,
      'VALIDATION_ERROR',
    );

    const unexpectedQueryMultipart = assertError(
      await request('PATCH', '/auth/me/avatar?foo=bar', {
        ...session,
        formData: buildAvatarForm({ buffer: smallNonSquarePngBuffer, filename: 'a.png', mime: 'image/png' }),
      }),
      400,
      'VALIDATION_ERROR',
    );
    assert.ok(unexpectedQueryMultipart.details.fields.some((f) => f.field === 'query.foo'));

    // Unsupported extension
    assertError(
      await request('PATCH', '/auth/me/avatar', {
        ...session,
        formData: buildAvatarForm({ buffer: Buffer.from('not-an-image'), filename: 'a.gif', mime: 'image/gif' }),
      }),
      400,
      'VALIDATION_ERROR',
    );

    // Extension mismatch: PNG bytes named .jpg
    assertError(
      await request('PATCH', '/auth/me/avatar', {
        ...session,
        formData: buildAvatarForm({ buffer: smallNonSquarePngBuffer, filename: 'fake.jpg', mime: 'image/jpeg' }),
      }),
      400,
      'VALIDATION_ERROR',
    );

    // MIME mismatch: JPEG bytes declared as image/png
    assertError(
      await request('PATCH', '/auth/me/avatar', {
        ...session,
        formData: buildAvatarForm({ buffer: wideJpgWithExifBuffer, filename: 'photo.jpg', mime: 'image/png' }),
      }),
      400,
      'VALIDATION_ERROR',
    );

    // Corrupt image bytes
    assertError(
      await request('PATCH', '/auth/me/avatar', {
        ...session,
        formData: buildAvatarForm({ buffer: Buffer.from('corrupt-jpeg-payload'), filename: 'bad.jpg', mime: 'image/jpeg' }),
      }),
      400,
      'VALIDATION_ERROR',
    );

    // Input dimension > 4,096 px
    assertError(
      await request('PATCH', '/auth/me/avatar', {
        ...session,
        formData: buildAvatarForm({ buffer: oversizedEdgePngBuffer, filename: 'wide.png', mime: 'image/png' }),
      }),
      400,
      'VALIDATION_ERROR',
    );

    // File exceeding 5 MiB returns 413 PAYLOAD_TOO_LARGE
    const oversizedBytes = Buffer.alloc(AVATAR_MAX_BYTES + 1024, 0xaa);
    assertError(
      await request('PATCH', '/auth/me/avatar', {
        ...session,
        formData: buildAvatarForm({ buffer: oversizedBytes, filename: 'huge.jpg', mime: 'image/jpeg' }),
      }),
      413,
      'PAYLOAD_TOO_LARGE',
    );

    // Temp directory must be empty after failed requests
    const tmpEntries = await readdir(path.join(mediaRoot, '.tmp'));
    assert.deepEqual(tmpEntries, []);
  } finally {
    await app.close();
    await cleanupFixture({ emails, mediaRoot });
  }
});

test('API-40 uploads JPG/PNG as 512x512 square cover, strips EXIF, serves /uploads/images and updates /me, /login and admin users', async () => {
  const emails = [
    `avatar-listener-${randomUUID()}@example.test`,
    `avatar-creator-${randomUUID()}@example.test`,
    `avatar-admin-${randomUUID()}@example.test`,
  ];
  const mediaRoot = await mkdtemp(path.join(os.tmpdir(), 'soundwave-avatar-upload-'));
  const { app, request, loginAs } = await startApp({ MEDIA_ROOT: mediaRoot });
  try {
    const listener = await createUser({ email: emails[0], username: 'Listener Avatar', role: 'listener' });
    const creator = await createUser({ email: emails[1], username: 'Creator Avatar', role: 'creator' });
    const admin = await createUser({ email: emails[2], username: 'Admin Avatar', role: 'admin' });
    await prisma.creatorApplication.create({
      data: {
        userId: creator.id,
        submittedChannelName: 'Original Channel',
        submittedBio: 'Original Bio',
        activityField: 'Âm nhạc',
        status: 'approved',
        submittedAt: new Date(Date.now() - 60_000),
        reviewedBy: admin.id,
        reviewedAt: new Date(),
        channelName: 'Approved Channel',
        channelBio: 'Approved Bio',
      },
    });

    const listenerSession = await loginAs(listener);
    const creatorSession = await loginAs(creator);
    const adminSession = await loginAs(admin);

    // Upload 1600x800 JPG with EXIF -> resized to 512x512 square and EXIF stripped
    const jpgUpload = await request('PATCH', '/auth/me/avatar', {
      ...listenerSession,
      formData: buildAvatarForm({ buffer: wideJpgWithExifBuffer, filename: 'portrait.jpg', mime: 'image/jpeg' }),
    });
    assert.equal(jpgUpload.status, 200);
    assert.equal(jpgUpload.headers.get('Cache-Control'), 'no-store');
    assert.equal(jpgUpload.body.success, true);
    assert.match(jpgUpload.body.data.avatarUrl, /^\/uploads\/images\/[0-9a-f-]{36}\.jpg$/);
    assert.equal(jpgUpload.body.data.id, listener.id);
    assert.equal(jpgUpload.body.data.role, 'listener');
    assert.equal(jpgUpload.body.data.creatorStatus, 'none');
    assert.equal(jpgUpload.body.data.channelName, null);
    assert.equal(jpgUpload.body.data.bio, null);

    // Served via /uploads/images/ (GET and HEAD) and verified via Sharp metadata
    const servedJpg = await request('GET', jpgUpload.body.data.avatarUrl, { origin: undefined, rawBytes: true });
    assert.equal(servedJpg.status, 200);
    assert.equal(servedJpg.headers.get('Content-Type'), 'image/jpeg');
    const jpgMeta = await sharp(servedJpg.buffer).metadata();
    assert.equal(jpgMeta.format, 'jpeg');
    assert.equal(jpgMeta.width, AVATAR_OUTPUT_SIZE);
    assert.equal(jpgMeta.height, AVATAR_OUTPUT_SIZE);
    assert.equal(jpgMeta.exif, undefined);

    const headJpg = await request('HEAD', jpgUpload.body.data.avatarUrl, { origin: undefined, rawBytes: true });
    assert.equal(headJpg.status, 200);
    assert.equal(headJpg.buffer.length, 0);

    // Upload 200x100 PNG with trailing slash -> resized to 512x512 square PNG
    const pngUpload = await request('PATCH', '/auth/me/avatar/', {
      ...creatorSession,
      formData: buildAvatarForm({ buffer: smallNonSquarePngBuffer, filename: 'logo.png', mime: 'image/png' }),
    });
    assert.equal(pngUpload.status, 200);
    assert.match(pngUpload.body.data.avatarUrl, /^\/uploads\/images\/[0-9a-f-]{36}\.png$/);
    assert.equal(pngUpload.body.data.role, 'creator');
    assert.equal(pngUpload.body.data.creatorStatus, 'approved');
    assert.equal(pngUpload.body.data.channelName, 'Approved Channel');
    assert.equal(pngUpload.body.data.bio, 'Approved Bio');

    const servedPng = await request('GET', pngUpload.body.data.avatarUrl, { origin: undefined, rawBytes: true });
    assert.equal(servedPng.status, 200);
    assert.equal(servedPng.headers.get('Content-Type'), 'image/png');
    const pngMeta = await sharp(servedPng.buffer).metadata();
    assert.equal(pngMeta.format, 'png');
    assert.equal(pngMeta.width, AVATAR_OUTPUT_SIZE);
    assert.equal(pngMeta.height, AVATAR_OUTPUT_SIZE);

    // Consistency across /auth/me, /auth/login and /admin/users
    const meCreator = await request('GET', '/auth/me', { cookie: creatorSession.cookie, origin: undefined });
    assert.equal(meCreator.status, 200);
    assert.deepEqual(meCreator.body.data, pngUpload.body.data);

    const reloginListener = await request('POST', '/auth/login', {
      body: { email: listener.email, password },
    });
    assert.equal(reloginListener.status, 200);
    assert.equal(reloginListener.body.data.avatarUrl, jpgUpload.body.data.avatarUrl);

    const adminList = await request('GET', `/admin/users?keyword=${encodeURIComponent(creator.email)}`, {
      cookie: adminSession.cookie,
      origin: undefined,
    });
    assert.equal(adminList.status, 200);
    assert.equal(adminList.body.data[0].avatarUrl, pngUpload.body.data.avatarUrl);

    // Admin updates own avatar without affecting listener/creator
    const adminUpload = await request('PATCH', '/auth/me/avatar', {
      ...adminSession,
      formData: buildAvatarForm({ buffer: smallNonSquarePngBuffer, filename: 'admin.png', mime: 'image/png' }),
    });
    assert.equal(adminUpload.status, 200);
    assert.equal(adminUpload.body.data.role, 'admin');
    assert.notEqual(adminUpload.body.data.avatarUrl, jpgUpload.body.data.avatarUrl);
  } finally {
    await app.close();
    await cleanupFixture({ emails, mediaRoot });
  }
});

test('API-40 resets avatar to default idempotently and handles concurrent updates safely', async () => {
  const emails = [`avatar-reset-${randomUUID()}@example.test`];
  const mediaRoot = await mkdtemp(path.join(os.tmpdir(), 'soundwave-avatar-reset-'));
  const { app, request, loginAs } = await startApp({ MEDIA_ROOT: mediaRoot });
  try {
    const user = await createUser({ email: emails[0], username: 'Reset User' });
    const session = await loginAs(user);

    // Concurrent uploads from same user (2 slots max) both serialize cleanly on row lock
    const [first, second] = await Promise.all([
      request('PATCH', '/auth/me/avatar', {
        ...session,
        formData: buildAvatarForm({ buffer: wideJpgWithExifBuffer, filename: 'one.jpg', mime: 'image/jpeg' }),
      }),
      request('PATCH', '/auth/me/avatar', {
        ...session,
        formData: buildAvatarForm({ buffer: smallNonSquarePngBuffer, filename: 'two.png', mime: 'image/png' }),
      }),
    ]);
    assert.equal(first.status, 200);
    assert.equal(second.status, 200);

    const dbUserAfterRace = await prisma.user.findUnique({ where: { id: user.id }, select: { avatarUrl: true } });
    assert.ok(
      dbUserAfterRace.avatarUrl === first.body.data.avatarUrl ||
      dbUserAfterRace.avatarUrl === second.body.data.avatarUrl,
    );
    const activeServe = await request('GET', dbUserAfterRace.avatarUrl, { origin: undefined, rawBytes: true });
    assert.equal(activeServe.status, 200);

    // Reset avatar to default via JSON { avatar: null }
    const reset1 = await request('PATCH', '/auth/me/avatar', {
      ...session,
      body: { avatar: null },
    });
    assert.equal(reset1.status, 200);
    assert.equal(reset1.headers.get('Cache-Control'), 'no-store');
    assert.equal(reset1.body.data.avatarUrl, DEFAULT_AVATAR_URL);

    const dbUserAfterReset = await prisma.user.findUnique({ where: { id: user.id }, select: { avatarUrl: true } });
    assert.equal(dbUserAfterReset.avatarUrl, null);

    // Repeat reset is idempotent
    const reset2 = await request('PATCH', '/auth/me/avatar', {
      ...session,
      body: { avatar: null },
    });
    assert.equal(reset2.status, 200);
    assert.equal(reset2.body.data.avatarUrl, DEFAULT_AVATAR_URL);

    // Default avatar is served via /uploads/images/default-avatar.png
    const defaultServe = await request('GET', DEFAULT_AVATAR_URL, { origin: undefined, rawBytes: true });
    assert.equal(defaultServe.status, 200);
    assert.equal(defaultServe.headers.get('Content-Type'), 'image/png');
  } finally {
    await app.close();
    await cleanupFixture({ emails, mediaRoot });
  }
});

test('Shared media infrastructure coordinates concurrency slots, active ops, cleanup, uncertain COMMIT and DB 503', async () => {
  const emails = [
    `avatar-life-${randomUUID()}@example.test`,
    `avatar-ban-${randomUUID()}@example.test`,
  ];
  const mediaRoot = await mkdtemp(path.join(os.tmpdir(), 'soundwave-avatar-life-'));
  try {
    // 1. Shared concurrency limiter coordinates slots across auth imageProcessor and tracks mediaProcessor
    const sharedLimiter = createMediaConcurrencyLimiter({ maxConcurrency: 2 });
    const sharedImageProcessor = createImageProcessor({ limiter: sharedLimiter });
    const tracksProcessor = createMediaProcessor({
      limiter: sharedLimiter,
      imageProcessor: sharedImageProcessor,
    });
    assert.equal(sharedImageProcessor.tryAcquireSlot(), true);
    assert.equal(tracksProcessor.tryAcquireSlot(), true);
    assert.equal(sharedImageProcessor.tryAcquireSlot(), false);
    assert.equal(tracksProcessor.tryAcquireSlot(), false);
    assert.equal(sharedImageProcessor.getActiveJobCount(), 2);
    tracksProcessor.releaseSlot();
    assert.equal(sharedImageProcessor.tryAcquireSlot(), true);
    sharedImageProcessor.releaseSlot();
    sharedImageProcessor.releaseSlot();
    assert.equal(sharedImageProcessor.getActiveJobCount(), 0);

    // 2. Active avatar, old unreferenced avatar (>24h), active op and default-avatar.png in media cleanup
    const storage = createMediaStorage(mediaRoot);
    await storage.ensureBaseDirs();
    const usersRepo = createUsersRepository(prisma);
    const tracksRepo = createTracksRepository(prisma);
    const avatarService = createAvatarService({
      users: usersRepo,
      storage,
      imageProcessor: sharedImageProcessor,
      getCreatorProfile: null,
      withTransaction: (run) => withTransaction(prisma, run),
    });

    const user = await createUser({ email: emails[0], username: 'Cleanup Avatar User' });
    const activeAvatarName = `${randomUUID()}.jpg`;
    const activeAvatarUrl = `/uploads/images/${activeAvatarName}`;
    await writeFile(path.join(storage.imagesDir, activeAvatarName), wideJpgWithExifBuffer);
    await prisma.user.update({ where: { id: user.id }, data: { avatarUrl: activeAvatarUrl } });

    const oldOrphanAvatarName = `${randomUUID()}.png`;
    const oldOrphanAvatarUrl = `/uploads/images/${oldOrphanAvatarName}`;
    const oldOrphanPath = path.join(storage.imagesDir, oldOrphanAvatarName);
    await writeFile(oldOrphanPath, smallNonSquarePngBuffer);

    const defaultAvatarPath = path.join(storage.imagesDir, 'default-avatar.png');
    await writeFile(defaultAvatarPath, smallNonSquarePngBuffer);

    const activeOp = await storage.beginOperation();
    const activeOpTmpFile = path.join(activeOp.tempDir, 'inflight.png');
    await writeFile(activeOpTmpFile, smallNonSquarePngBuffer);
    const inflightAvatarUrl = await storage.publishImage(activeOp, activeOpTmpFile, 'png');
    const inflightAvatarPath = storage.resolveImagePathByUrl(inflightAvatarUrl);

    const oldDate = new Date(Date.now() - 25 * 60 * 60 * 1000);
    await utimes(oldOrphanPath, oldDate, oldDate);
    await utimes(defaultAvatarPath, oldDate, oldDate);
    await utimes(inflightAvatarPath, oldDate, oldDate);
    await utimes(path.join(storage.imagesDir, activeAvatarName), oldDate, oldDate);

    const cleanup = await runMediaCleanupOnce({
      prisma,
      storage,
      tracksRepository: tracksRepo,
    });
    assert.equal(cleanup.deferred, false);
    assert.deepEqual(cleanup.deletedImages, [oldOrphanAvatarUrl]);
    assert.equal(await fileExists(oldOrphanPath), false);
    assert.equal(await fileExists(path.join(storage.imagesDir, activeAvatarName)), true);
    assert.equal(await fileExists(defaultAvatarPath), true);
    assert.equal(await fileExists(inflightAvatarPath), true);

    await storage.cleanupTempDir(activeOp);
    storage.endOperation(activeOp);

    // 3. Uncertain COMMIT reconciliation keeps referenced avatar and deletes rolled-back avatar
    const reconciled = await avatarService.reconcileUncertainPublish([activeAvatarUrl, inflightAvatarUrl]);
    assert.equal(reconciled.checked, true);
    assert.deepEqual(reconciled.deleted, [inflightAvatarUrl]);
    assert.equal(await fileExists(path.join(storage.imagesDir, activeAvatarName)), true);
    assert.equal(await fileExists(inflightAvatarPath), false);

    // 4. Confirmed rollback cleans up published file immediately & user banned mid-request gets 401
    const bannedUser = await createUser({
      email: emails[1],
      username: 'Banned Mid-Op',
      deletedAt: new Date(),
    });
    const opBanned = await storage.beginOperation();
    try {
      const tmpInput = path.join(opBanned.tempDir, 'input.png');
      await writeFile(tmpInput, smallNonSquarePngBuffer);
      await assert.rejects(
        () => avatarService.uploadAvatar({
          userId: bannedUser.id,
          avatarFile: { path: tmpInput, originalname: 'input.png', mimetype: 'image/png', size: smallNonSquarePngBuffer.length },
          op: opBanned,
        }),
        (err) => err.code === 'UNAUTHENTICATED',
      );
      assert.equal(opBanned.publishedPaths.size, 0);
    } finally {
      await storage.cleanupTempDir(opBanned);
      storage.endOperation(opBanned);
    }

    const failingUsersRepo = {
      ...usersRepo,
      async updateAvatarUrl() {
        throw new Error('simulated db constraint failure');
      },
    };
    const rollbackService = createAvatarService({
      users: failingUsersRepo,
      storage,
      imageProcessor: sharedImageProcessor,
      getCreatorProfile: null,
      withTransaction: (run) => withTransaction(prisma, run),
    });
    const opRollback = await storage.beginOperation();
    try {
      const tmpInput = path.join(opRollback.tempDir, 'rollback.png');
      await writeFile(tmpInput, smallNonSquarePngBuffer);
      await assert.rejects(
        () => rollbackService.uploadAvatar({
          userId: user.id,
          avatarFile: { path: tmpInput, originalname: 'rollback.png', mimetype: 'image/png', size: smallNonSquarePngBuffer.length },
          op: opRollback,
        }),
        /simulated db constraint failure/,
      );
      assert.equal(opRollback.publishedPaths.size, 1);
      for (const publishedUrl of opRollback.publishedPaths) {
        assert.equal(await fileExists(storage.resolveImagePathByUrl(publishedUrl)), false);
      }
    } finally {
      await storage.cleanupTempDir(opRollback);
      storage.endOperation(opRollback);
    }

    // 5. DB unavailable via TCP proxy returns 503 SERVICE_UNAVAILABLE
    const proxy = await startDatabaseProxy(databaseUrl);
    let proxyApp;
    try {
      proxyApp = await startApp({ DATABASE_URL: proxy.url, MEDIA_ROOT: mediaRoot });
      const session = await proxyApp.loginAs(user);
      await proxy.stop();

      assertError(
        await proxyApp.request('PATCH', '/auth/me/avatar', { ...session, body: { avatar: null } }),
        503,
        'SERVICE_UNAVAILABLE',
      );
    } finally {
      await proxy.stop().catch(() => {});
      if (proxyApp) await proxyApp.app.close();
    }
  } finally {
    await cleanupFixture({ emails, mediaRoot });
  }
});
