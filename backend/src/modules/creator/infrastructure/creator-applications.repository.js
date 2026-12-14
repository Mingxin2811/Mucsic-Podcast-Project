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
  };
}
