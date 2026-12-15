import { acquirePlaylistVisibilityLock } from '../../../shared/postgres.js';

const DEFAULT_AVATAR_URL = '/uploads/images/default-avatar.png';
const DEFAULT_CREATOR_PROFILE = { creatorStatus: 'none', channelName: null, bio: null };

export class AdminUsersError extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

function unauthenticated(message = 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.') {
  return new AdminUsersError('UNAUTHENTICATED', message);
}

function forbidden(message = 'Bạn không có quyền thực hiện thao tác này.') {
  return new AdminUsersError('FORBIDDEN', message);
}

function notFound(message = 'Không tìm thấy tài khoản người dùng.') {
  return new AdminUsersError('NOT_FOUND', message);
}

function isActiveVerified(user) {
  return Boolean(user && user.emailVerifiedAt && !user.deletedAt);
}

function formatAdminUser(user, creatorProfile) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    role: user.role,
    creatorStatus: creatorProfile.creatorStatus,
    channelName: creatorProfile.channelName,
    createdAt: user.createdAt.toISOString(),
    deletedAt: user.deletedAt ? user.deletedAt.toISOString() : null,
    avatarUrl: user.avatarUrl ?? DEFAULT_AVATAR_URL,
    emailVerifiedAt: user.emailVerifiedAt ? user.emailVerifiedAt.toISOString() : null,
  };
}

export function createAdminUsersService({
  users,
  sessions,
  lockAccountsByIds,
  getCreatorProfiles,
  syncPlaylistVisibilityForCreator,
  withTransaction,
  databaseNow,
}) {
  return {
    async listUsers({ role, status, searchTerms, page, limit }) {
      const pageResult = await users.listForAdmin({ role, status, searchTerms, page, limit });
      const userIds = pageResult.items.map((user) => user.id);
      const profiles = userIds.length > 0 && getCreatorProfiles
        ? await getCreatorProfiles(userIds)
        : new Map();

      return {
        data: pageResult.items.map((user) =>
          formatAdminUser(user, profiles.get(user.id) ?? DEFAULT_CREATOR_PROFILE),
        ),
        pagination: {
          page,
          limit,
          total: pageResult.total,
        },
      };
    },

    async updateUserStatus({ adminUserId, targetUserId, action }) {
      return withTransaction(async (tx) => {
        await acquirePlaylistVisibilityLock(tx, 'exclusive');

        const lockedUsers = await lockAccountsByIds(tx, [adminUserId, targetUserId]);
        const admin = lockedUsers.get(adminUserId);
        if (!isActiveVerified(admin)) throw unauthenticated();
        if (admin.role !== 'admin') {
          throw forbidden('Bạn không có quyền quản trị tài khoản.');
        }

        const target = lockedUsers.get(targetUserId);
        if (!target) {
          throw notFound();
        }
        if (target.id === admin.id) {
          throw forbidden('Không thể thay đổi trạng thái khóa của chính mình.');
        }
        if (target.role === 'admin') {
          throw forbidden('Không thể thay đổi trạng thái khóa của tài khoản Admin khác.');
        }

        if (action === 'ban') {
          const now = await databaseNow(tx);
          await sessions.revokeAllForUser(tx, target.id, now);
          if (target.deletedAt === null) {
            const updated = await users.setDeletedAt(tx, target.id, now);
            if (syncPlaylistVisibilityForCreator) {
              await syncPlaylistVisibilityForCreator(tx, { creatorId: target.id, becameVisible: false });
            }
            return {
              message: 'Khóa tài khoản người dùng thành công.',
              data: {
                id: updated.id,
                deletedAt: updated.deletedAt.toISOString(),
              },
            };
          }
          return {
            message: 'Khóa tài khoản người dùng thành công.',
            data: {
              id: target.id,
              deletedAt: target.deletedAt.toISOString(),
            },
          };
        }

        if (target.deletedAt !== null) {
          const updated = await users.setDeletedAt(tx, target.id, null);
          if (syncPlaylistVisibilityForCreator) {
            await syncPlaylistVisibilityForCreator(tx, { creatorId: target.id, becameVisible: true });
          }
          return {
            message: 'Mở khóa tài khoản người dùng thành công.',
            data: {
              id: updated.id,
              deletedAt: null,
            },
          };
        }

        return {
          message: 'Mở khóa tài khoản người dùng thành công.',
          data: {
            id: target.id,
            deletedAt: null,
          },
        };
      });
    },
  };
}
