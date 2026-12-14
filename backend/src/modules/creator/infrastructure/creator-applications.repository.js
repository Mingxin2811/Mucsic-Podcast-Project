const APPLICATION_SELECT = {
  id: true,
  userId: true,
  submittedChannelName: true,
  submittedBio: true,
  activityField: true,
  status: true,
  submittedAt: true,
  reviewedBy: true,
  reviewedAt: true,
  rejectionReason: true,
  channelName: true,
  channelBio: true,
};

export function createCreatorApplicationsRepository(prisma) {
  return {
    async findProfileSummary(userId) {
      const latest = await prisma.creatorApplication.findFirst({
        where: { userId },
        orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
        select: { status: true, channelName: true, channelBio: true },
      });
      if (!latest) {
        return { creatorStatus: 'none', channelName: null, bio: null };
      }
      if (latest.status === 'approved') {
        return {
          creatorStatus: 'approved',
          channelName: latest.channelName ?? null,
          bio: latest.channelBio ?? null,
        };
      }
      const approved = await prisma.creatorApplication.findFirst({
        where: { userId, status: 'approved' },
        select: { channelName: true, channelBio: true },
      });
      return {
        creatorStatus: latest.status,
        channelName: approved?.channelName ?? null,
        bio: approved?.channelBio ?? null,
      };
    },

    findBlockingForSubmission(tx, userId) {
      return tx.creatorApplication.findFirst({
        where: { userId, status: { in: ['pending', 'approved'] } },
        select: { id: true, status: true },
      });
    },

    insertPending(tx, { userId, submittedChannelName, submittedBio, activityField, submittedAt }) {
      return tx.creatorApplication.create({
        data: {
          userId,
          submittedChannelName,
          submittedBio,
          activityField,
          status: 'pending',
          submittedAt,
        },
        select: APPLICATION_SELECT,
      });
    },

    async listByUser(userId, { page, limit }) {
      const total = await prisma.creatorApplication.count({ where: { userId } });
      const offset = (page - 1) * limit;
      if (total === 0 || offset >= total) {
        return { items: [], total };
      }
      const items = await prisma.creatorApplication.findMany({
        where: { userId },
        orderBy: [{ submittedAt: 'desc' }, { id: 'desc' }],
        skip: offset,
        take: limit,
        select: APPLICATION_SELECT,
      });
      return { items, total };
    },

    async lockApprovedByUserId(tx, userId) {
      const [row] = await tx.$queryRaw`
        SELECT id,
          user_id AS "userId",
          channel_name AS "channelName",
          channel_bio AS "channelBio"
        FROM public.creator_applications
        WHERE user_id = ${userId}::integer AND status = 'approved'
        FOR UPDATE
      `;
      return row;
    },

    updateApprovedChannel(tx, applicationId, data) {
      return tx.creatorApplication.update({
        where: { id: applicationId },
        data,
        select: { channelName: true, channelBio: true },
      });
    },

    async listPendingForActiveUsers({ page, limit }) {
      const where = {
        status: 'pending',
        applicant: {
          deletedAt: null,
          emailVerifiedAt: { not: null },
        },
      };
      const total = await prisma.creatorApplication.count({ where });
      const offset = (page - 1) * limit;
      if (total === 0 || offset >= total) {
        return { items: [], total };
      }
      const items = await prisma.creatorApplication.findMany({
        where,
        orderBy: [{ submittedAt: 'asc' }, { id: 'asc' }],
        skip: offset,
        take: limit,
        select: {
          ...APPLICATION_SELECT,
          applicant: {
            select: {
              username: true,
              email: true,
            },
          },
        },
      });
      return { items, total };
    },

    async findApplicantIdById(tx, applicationId) {
      const row = await tx.creatorApplication.findUnique({
        where: { id: applicationId },
        select: { userId: true },
      });
      return row?.userId;
    },

    async lockById(tx, applicationId) {
      const [row] = await tx.$queryRaw`
        SELECT id,
          user_id AS "userId",
          submitted_channel_name AS "submittedChannelName",
          submitted_bio AS "submittedBio",
          activity_field AS "activityField",
          status,
          submitted_at AS "submittedAt",
          reviewed_by AS "reviewedBy",
          reviewed_at AS "reviewedAt",
          rejection_reason AS "rejectionReason",
          channel_name AS "channelName",
          channel_bio AS "channelBio"
        FROM public.creator_applications
        WHERE id = ${applicationId}::integer
        FOR UPDATE
      `;
      return row;
    },

    markApproved(tx, { applicationId, reviewedBy, reviewedAt, channelName, channelBio }) {
      return tx.creatorApplication.update({
        where: { id: applicationId },
        data: {
          status: 'approved',
          reviewedBy,
          reviewedAt,
          rejectionReason: null,
          channelName,
          channelBio,
        },
        select: APPLICATION_SELECT,
      });
    },

    markRejected(tx, { applicationId, reviewedBy, reviewedAt, rejectionReason }) {
      return tx.creatorApplication.update({
        where: { id: applicationId },
        data: {
          status: 'rejected',
          reviewedBy,
          reviewedAt,
          rejectionReason,
          channelName: null,
          channelBio: null,
        },
        select: APPLICATION_SELECT,
      });
    },
  };
}
