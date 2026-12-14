import { isUniqueViolation } from '../../../shared/postgres.js';

export class CreatorError extends Error {
  constructor(code, message, details) {
    super(message);
    this.code = code;
    this.details = details;
  }
}

function unauthenticated(message = 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.') {
  return new CreatorError('UNAUTHENTICATED', message);
}

function forbidden(message = 'Bạn không có quyền thực hiện thao tác này.') {
  return new CreatorError('FORBIDDEN', message);
}

function conflict(message) {
  return new CreatorError('CONFLICT', message);
}

function isActiveVerified(user) {
  return Boolean(user && user.emailVerifiedAt && !user.deletedAt);
}

function formatApplication(record) {
  return {
    applicationId: record.id,
    status: record.status,
    submittedAt: record.submittedAt.toISOString(),
    submittedChannelName: record.submittedChannelName,
    submittedBio: record.submittedBio ?? null,
    activityField: record.activityField,
    reviewedAt: record.reviewedAt ? record.reviewedAt.toISOString() : null,
    reviewedBy: record.reviewedBy ?? null,
    rejectionReason: record.rejectionReason ?? null,
  };
}

export function createCreatorService({
  applications,
  userAccess,
  withTransaction,
  databaseNow,
}) {
  return {
    async submitApplication({ userId, channelName, activityField, bio }) {
      try {
        const created = await withTransaction(async (tx) => {
          const user = await userAccess.lockAccountById(tx, userId);
          if (!isActiveVerified(user)) throw unauthenticated();
          if (user.role !== 'listener') {
            throw forbidden('Chỉ tài khoản Listener mới có thể nộp hồ sơ Creator.');
          }

          const blocking = await applications.findBlockingForSubmission(tx, userId);
          if (blocking) {
            throw conflict(
              blocking.status === 'pending'
                ? 'Bạn đang có hồ sơ Creator chờ xét duyệt.'
                : 'Tài khoản đã có hồ sơ Creator được duyệt.',
            );
          }

          const submittedAt = await databaseNow(tx);
          return applications.insertPending(tx, {
            userId,
            submittedChannelName: channelName,
            submittedBio: bio,
            activityField,
            submittedAt,
          });
        });

        return formatApplication(created);
      } catch (error) {
        if (isUniqueViolation(error, 'creator_applications_pending_user_idx')) {
          throw conflict('Bạn đang có hồ sơ Creator chờ xét duyệt.');
        }
        if (isUniqueViolation(error, 'creator_applications_approved_user_idx')) {
          throw conflict('Tài khoản đã có hồ sơ Creator được duyệt.');
        }
        throw error;
      }
    },

    async getMyApplications({ userId, page, limit }) {
      const [profile, pageResult] = await Promise.all([
        applications.findProfileSummary(userId),
        applications.listByUser(userId, { page, limit }),
      ]);

      return {
        data: {
          creatorStatus: profile.creatorStatus,
          channel: profile.channelName !== null
            ? { channelName: profile.channelName, bio: profile.bio }
            : null,
          applications: pageResult.items.map(formatApplication),
        },
        pagination: {
          page,
          limit,
          total: pageResult.total,
        },
      };
    },

    async updateChannel({ userId, channelName, bio, hasChannelName, hasBio }) {
      const updated = await withTransaction(async (tx) => {
        const user = await userAccess.lockAccountById(tx, userId);
        if (!isActiveVerified(user)) throw unauthenticated();
        if (user.role !== 'creator') {
          throw forbidden('Chỉ Creator đã được duyệt mới có thể cập nhật thông tin kênh.');
        }

        const approved = await applications.lockApprovedByUserId(tx, userId);
        if (!approved) {
          throw forbidden('Tài khoản chưa có hồ sơ Creator được duyệt.');
        }

        const data = {};
        if (hasChannelName) data.channelName = channelName;
        if (hasBio) data.channelBio = bio;

        return applications.updateApprovedChannel(tx, approved.id, data);
      });

      return {
        channelName: updated.channelName,
        bio: updated.channelBio ?? null,
      };
    },
  };
}
