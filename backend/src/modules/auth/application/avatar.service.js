import { DEFAULT_AVATAR_URL, findReferencedMediaPaths } from '../../../shared/media-storage.js';
import { acquireMediaLifecycleLock, isDatabaseUnavailable } from '../../../shared/postgres.js';

export class AvatarError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function unauthenticated() {
  return new AvatarError('UNAUTHENTICATED', 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
}

function isActiveVerified(user) {
  return Boolean(user && user.emailVerifiedAt && !user.deletedAt);
}

function formatAuthUser(user, creatorProfile) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    creatorStatus: creatorProfile?.creatorStatus ?? 'none',
    channelName: creatorProfile?.channelName ?? null,
    bio: creatorProfile?.bio ?? null,
    avatarUrl: user.avatarUrl ?? DEFAULT_AVATAR_URL,
    createdAt: user.createdAt.toISOString(),
  };
}

export function createAvatarService({
  users,
  storage,
  imageProcessor,
  getCreatorProfile,
  withTransaction,
}) {
  async function reconcileUncertainPublish(publishedPaths) {
    if (!publishedPaths.length) return { checked: true, deleted: [] };
    const deleted = [];
    await withTransaction(async (tx) => {
      await acquireMediaLifecycleLock(tx);
      const referenced = await findReferencedMediaPaths(tx);
      for (const storageKey of publishedPaths) {
        if (!referenced.has(storageKey)) {
          await storage.removePublishedPath(storageKey);
          deleted.push(storageKey);
        }
      }
    });
    return { checked: true, deleted };
  }

  async function handlePublishError(error, publishedPaths) {
    if (!publishedPaths.length) return;
    if (isDatabaseUnavailable(error)) {
      try {
        await reconcileUncertainPublish(publishedPaths);
      } catch {
        // Keep files until DB is reachable or scheduled cleanup confirms they are unreferenced.
      }
      return;
    }
    for (const storageKey of publishedPaths) {
      try {
        await storage.removePublishedPath(storageKey);
      } catch {
        // Leave cleanup to scheduled sweep if unlink fails.
      }
    }
  }

  return {
    reconcileUncertainPublish,

    async uploadAvatar({ userId, avatarFile, op }) {
      const processed = await imageProcessor.validateAndReencodeAvatar({
        tempPath: avatarFile.path,
        originalName: avatarFile.originalname,
        declaredMime: avatarFile.mimetype,
        size: avatarFile.size,
        outputDir: op.tempDir,
      });

      const publishedPaths = [];
      let updated;
      try {
        updated = await withTransaction(async (tx) => {
          await acquireMediaLifecycleLock(tx);

          const user = await users.lockAccountById(tx, userId);
          if (!isActiveVerified(user)) throw unauthenticated();

          const publishedAvatarUrl = await storage.publishImage(op, processed.outputPath, processed.ext);
          publishedPaths.push(publishedAvatarUrl);

          return users.updateAvatarUrl(tx, user.id, publishedAvatarUrl);
        });
      } catch (error) {
        await handlePublishError(error, publishedPaths);
        throw error;
      }

      const creatorProfile = getCreatorProfile ? await getCreatorProfile(updated.id) : null;
      return formatAuthUser(updated, creatorProfile);
    },

    async resetAvatar({ userId }) {
      const updated = await withTransaction(async (tx) => {
        await acquireMediaLifecycleLock(tx);

        const user = await users.lockAccountById(tx, userId);
        if (!isActiveVerified(user)) throw unauthenticated();

        return users.updateAvatarUrl(tx, user.id, null);
      });

      const creatorProfile = getCreatorProfile ? await getCreatorProfile(updated.id) : null;
      return formatAuthUser(updated, creatorProfile);
    },
  };
}
